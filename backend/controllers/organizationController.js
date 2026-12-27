const Organization = require("../models/Organization");
const User = require("../models/User");
const Profile = require("../models/Profile");
const { DEFAULT_ORG_ID, current } = require("../utils/tenant");
const { uploadMedia, deleteMedia, getMediaSignedUrl } = require("../config/s3");

// Creates Kerplunk Media's record the first time; never overwrites it
exports.ensureDefaultOrganization = () =>
  Organization.updateOne(
    { _id: DEFAULT_ORG_ID },
    { $setOnInsert: { name: "Kerplunk Media" } },
    { upsert: true }
  );

const text = (value) => (typeof value === "string" ? value.trim() : "");

// A new company and its first admin. Gives back { organization, user }, or { error } to show the person.
const createCompany = async (body) => {
  const companyName = text(body.companyName);
  const name = text(body.name);
  const email = text(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!companyName || !name) return { error: "Company name and your name are required" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address" };
  if (password.length < 8) return { error: "Password needs at least 8 characters" };

  let organization;
  try {
    if (await User.findOne({ email })) return { error: "An account with this email already exists" };

    organization = await Organization.create({
      name: companyName,
      ownerName: name,
      ownerEmail: email,
      phone: text(body.phone),
      city: text(body.city),
    });
    const user = await User.create({ name, email, password, role: "admin", organization: organization._id });
    const profile = await Profile.create({ user: user._id, organization: organization._id });
    user.profile = profile._id;
    await user.save();

    return { organization, user };
  } catch (err) {
    if (organization) await Organization.deleteOne({ _id: organization._id }).catch(() => {});
    console.error("Company registration failed:", err.message);
    return { error: "Could not register the company. Please try again." };
  }
};
exports.createCompany = createCompany;

// POST /api/auth/register-organization (public)
exports.registerOrganization = async (req, res, next) => {
  const { user, error } = await createCompany(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  req.newUser = user;
  next();
};

// The signed-in user's own company: protect has already put the request inside it
const findOwnCompany = () => Organization.findById(current() || DEFAULT_ORG_ID);

// The bucket is private, so the browser is given a signed address. The signing time is rounded down to
// the day, so the address stays the same all day (the image stays cached) and works for one to two days.
const DAY = 24 * 60 * 60;
const logoAddress = async (organization) => {
  const key = organization.logo?.public_id;
  if (!key) return "";
  try {
    const signingDate = new Date(Math.floor(Date.now() / (DAY * 1000)) * DAY * 1000);
    return await getMediaSignedUrl(key, 2 * DAY, { signingDate });
  } catch (err) {
    console.error("Logo address failed:", err.message);
    return "";
  }
};
exports.logoAddress = logoAddress;

const ownView = async (organization) => ({ name: organization.name, logoUrl: await logoAddress(organization) });
const missing = (res) => res.status(404).json({ success: false, message: "Company not found" });

// GET /api/organization
exports.getMyOrganization = async (req, res, next) => {
  try {
    const organization = await findOwnCompany();
    if (!organization) return missing(res);
    res.json({ success: true, data: await ownView(organization) });
  } catch (err) {
    next(err);
  }
};

// Saves the new logo (or none), then removes the file it replaced
const setLogo = async (organization, logo) => {
  const old = { url: organization.logo?.url, public_id: organization.logo?.public_id };
  organization.logo = logo;
  await organization.save();
  if (old.url) await deleteMedia(old);
};

// PUT /api/organization/logo (admin)
exports.updateLogo = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Choose an image to upload" });
    const organization = await findOwnCompany();
    if (!organization) return missing(res);
    const uploaded = await uploadMedia(req.file, "organization_logos");
    await setLogo(organization, { url: uploaded.secure_url, public_id: uploaded.public_id });
    res.json({ success: true, data: await ownView(organization) });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/organization/logo (admin)
exports.removeLogo = async (req, res, next) => {
  try {
    const organization = await findOwnCompany();
    if (!organization) return missing(res);
    await setLogo(organization, { url: "", public_id: "" });
    res.json({ success: true, data: await ownView(organization) });
  } catch (err) {
    next(err);
  }
};
