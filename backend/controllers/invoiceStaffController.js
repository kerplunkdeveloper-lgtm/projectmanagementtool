// Invoice SaaS module (slice 7): the account owner adds and manages staff logins.
const User = require("../models/User");
const Profile = require("../models/Profile");
const access = require("../utils/invoiceAccess");
const { handle, fail, isId, str } = require("./invoiceController").shared;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_STAFF = 25;
const shape = (u) => ({ _id: u._id, name: u.name, email: u.email, invoiceRole: u.invoiceRole, active: u.accountStatus !== "inactive", createdAt: u.createdAt });

exports.roles = handle(async (req, res) => {
  res.json({ success: true, data: access.STAFF_ROLES.map((k) => ({ key: k, label: access.ROLES[k].label, about: access.ROLES[k].about })) });
});

exports.list = handle(async (req, res) => {
  const list = await User.find({ invoiceOrg: req.org }).sort({ createdAt: 1 }).select("name email invoiceRole accountStatus createdAt").lean();
  res.json({ success: true, data: list.map(shape) });
});

exports.create = handle(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name);
  const email = str(b.email).toLowerCase();
  const password = String(b.password || "");
  if (!name) return fail(res, 400, "Enter the name");
  if (!EMAIL_RE.test(email)) return fail(res, 400, "Enter a valid email");
  if (!access.STAFF_ROLES.includes(b.invoiceRole)) return fail(res, 400, "Choose a role");
  if (password.length < 8) return fail(res, 400, "Password must be at least 8 characters");
  if (await User.countDocuments({ invoiceOrg: req.org }) >= MAX_STAFF) return fail(res, 409, `You can add up to ${MAX_STAFF} staff`);
  if (await User.exists({ email })) return fail(res, 409, "This email already has an account");
  // plainPassword is left empty on purpose: staff passwords are never stored in readable form
  const user = new User({ name, email, password, role: "invoiceuser", department: "Accounts", invoiceOrg: req.org, invoiceRole: b.invoiceRole });
  await user.save();
  const profile = await Profile.create({ user: user._id });
  user.profile = profile._id;
  await user.save();
  res.status(201).json({ success: true, data: shape(user) });
});

const mine = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const u = await User.findOne({ _id: req.params.id, invoiceOrg: req.org });
  if (!u) { fail(res, 404, "Staff member not found"); return null; }
  return u;
};

exports.update = handle(async (req, res) => {
  const u = await mine(req, res);
  if (!u) return;
  const b = req.body || {};
  if (b.name !== undefined) { if (!str(b.name)) return fail(res, 400, "Enter the name"); u.name = str(b.name); }
  if (b.invoiceRole !== undefined) { if (!access.STAFF_ROLES.includes(b.invoiceRole)) return fail(res, 400, "Choose a role"); u.invoiceRole = b.invoiceRole; }
  if (b.active !== undefined) u.accountStatus = b.active ? "active" : "inactive";
  await u.save();
  res.json({ success: true, data: shape(u) });
});

exports.resetPassword = handle(async (req, res) => {
  const u = await mine(req, res);
  if (!u) return;
  const password = String(req.body?.password || "");
  if (password.length < 8) return fail(res, 400, "Password must be at least 8 characters");
  u.password = password;
  await u.save();
  res.json({ success: true, message: "Password changed" });
});

exports.remove = handle(async (req, res) => {
  const u = await mine(req, res);
  if (!u) return;
  await Profile.deleteOne({ user: u._id });
  await User.deleteOne({ _id: u._id });
  res.json({ success: true, message: "Staff member removed" });
});
