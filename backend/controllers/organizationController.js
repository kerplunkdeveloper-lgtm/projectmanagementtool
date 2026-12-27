const Organization = require("../models/Organization");
const User = require("../models/User");
const Profile = require("../models/Profile");
const { DEFAULT_ORG_ID } = require("../utils/tenant");

// Creates Kerplunk Media's record the first time; never overwrites it
exports.ensureDefaultOrganization = () =>
  Organization.updateOne(
    { _id: DEFAULT_ORG_ID },
    { $setOnInsert: { name: "Kerplunk Media" } },
    { upsert: true }
  );

const text = (value) => (typeof value === "string" ? value.trim() : "");

// POST /api/auth/register-organization (public): a new company and its first admin
exports.registerOrganization = async (req, res, next) => {
  const companyName = text(req.body.companyName);
  const name = text(req.body.name);
  const email = text(req.body.email).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const fail = (message) => res.status(400).json({ success: false, message });

  if (!companyName || !name) return fail("Company name and your name are required");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address");
  if (password.length < 8) return fail("Password needs at least 8 characters");

  let organization;
  try {
    if (await User.findOne({ email })) return fail("An account with this email already exists");

    organization = await Organization.create({
      name: companyName,
      ownerName: name,
      ownerEmail: email,
      phone: text(req.body.phone),
      city: text(req.body.city),
    });
    const user = await User.create({ name, email, password, role: "admin", organization: organization._id });
    const profile = await Profile.create({ user: user._id, organization: organization._id });
    user.profile = profile._id;
    await user.save();

    req.newUser = user;
    next();
  } catch (err) {
    if (organization) await Organization.deleteOne({ _id: organization._id }).catch(() => {});
    console.error("Company registration failed:", err.message);
    fail("Could not register the company. Please try again.");
  }
};

// GET /api/superadmin/organizations
exports.listOrganizations = async (req, res, next) => {
  try {
    const [organizations, counts] = await Promise.all([
      Organization.find().sort({ createdAt: 1 }).lean(),
      User.aggregate([
        { $match: { role: { $nin: ["superadmin", "invoiceuser"] } } },
        { $group: { _id: { $ifNull: ["$organization", DEFAULT_ORG_ID] }, users: { $sum: 1 } } },
      ]),
    ]);
    const users = {};
    for (const c of counts) users[String(c._id)] = (users[String(c._id)] || 0) + c.users;
    res.json({
      success: true,
      data: organizations.map((o) => ({
        ...o,
        users: users[String(o._id)] || 0,
        isDefault: String(o._id) === DEFAULT_ORG_ID,
      })),
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/superadmin/organizations/:id/status
exports.setStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["active", "suspended"].includes(status) || req.params.id === DEFAULT_ORG_ID) {
      return res.status(400).json({ success: false, message: "That change is not allowed" });
    }
    const organization = await Organization.findByIdAndUpdate(req.params.id, { status }, { returnDocument: "after" });
    if (!organization) return res.status(404).json({ success: false, message: "Company not found" });
    if (status === "suspended") req.app.get("io")?.in(`org:${req.params.id}`).disconnectSockets(true);
    res.json({ success: true, data: organization });
  } catch (err) {
    next(err);
  }
};
