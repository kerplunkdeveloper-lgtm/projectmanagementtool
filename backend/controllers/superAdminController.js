// The platform owner's view across all companies. These routes run outside any company context,
// so every query here sees everything: keep the selected fields deliberate.
const mongoose = require("mongoose");
const Organization = require("../models/Organization");
const User = require("../models/User");
const Project = require("../models/Project");
const Task = require("../models/Task");
const Client = require("../models/Client");
const { DEFAULT_ORG_ID } = require("../utils/tenant");
const { createCompany, logoAddress } = require("./organizationController");

const HIDDEN_ROLES = ["superadmin", "invoiceuser"]; // not people in a company
const PAGE_SIZE = 25;
const TIME_ZONE = "Asia/Kolkata";

const text = (value) => (typeof value === "string" ? value.trim() : "");
const oid = (id) => new mongoose.Types.ObjectId(id);
const isId = (id) => /^[a-f0-9]{24}$/i.test(id);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

// The default company also owns everything saved before companies existed
const ownedBy = (id) => ({ organization: id === DEFAULT_ORG_ID ? { $in: [oid(id), null] } : oid(id) });

const countByCompany = async (Model, match = {}) => {
  const rows = await Model.aggregate([
    { $match: match },
    { $group: { _id: { $ifNull: ["$organization", DEFAULT_ORG_ID] }, count: { $sum: 1 } } },
  ]);
  const counts = {};
  for (const row of rows) counts[String(row._id)] = (counts[String(row._id)] || 0) + row.count;
  return counts;
};

const view = async (organization) => ({
  _id: organization._id,
  name: organization.name,
  ownerName: organization.ownerName || "",
  ownerEmail: organization.ownerEmail || "",
  phone: organization.phone || "",
  city: organization.city || "",
  status: organization.status || "active",
  logoUrl: await logoAddress(organization),
  createdAt: organization.createdAt,
  isDefault: String(organization._id) === DEFAULT_ORG_ID,
});

// GET /api/superadmin/organizations
exports.listOrganizations = async (req, res, next) => {
  try {
    const [organizations, users, projects, tasks] = await Promise.all([
      Organization.find().sort({ createdAt: 1 }).lean(),
      countByCompany(User, { role: { $nin: HIDDEN_ROLES } }),
      countByCompany(Project),
      countByCompany(Task),
    ]);
    res.json({
      success: true,
      data: await Promise.all(
        organizations.map(async (organization) => {
          const id = String(organization._id);
          return { ...(await view(organization)), users: users[id] || 0, projects: projects[id] || 0, tasks: tasks[id] || 0 };
        }),
      ),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/organizations/:id
exports.getOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organization = isId(id) && (await Organization.findById(id).lean());
    if (!organization) return fail(res, 404, "Company not found");

    const [people, projects, tasks, clients, lastTask] = await Promise.all([
      User.find({ ...ownedBy(id), role: { $nin: HIDDEN_ROLES } })
        .select("name email role accountStatus employmentStatus createdAt")
        .sort({ name: 1 })
        .lean(),
      Project.countDocuments(ownedBy(id)),
      Task.countDocuments(ownedBy(id)),
      Client.countDocuments(ownedBy(id)),
      Task.findOne(ownedBy(id)).sort({ updatedAt: -1 }).select("updatedAt").lean(),
    ]);
    res.json({
      success: true,
      data: {
        ...(await view(organization)),
        users: people.length,
        projects,
        tasks,
        clients,
        lastTaskAt: lastTask?.updatedAt || null,
        people,
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/organizations: a company and its first admin, added by the platform owner
exports.createOrganization = async (req, res, next) => {
  try {
    const { organization, error } = await createCompany(req.body);
    if (error) return fail(res, 400, error);
    res.status(201).json({ success: true, data: await view(organization) });
  } catch (err) {
    next(err);
  }
};

// PUT /api/superadmin/organizations/:id: contact details only
exports.updateOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
    const update = {};
    for (const field of ["name", "ownerName", "phone", "city"]) {
      if (typeof req.body[field] === "string") update[field] = req.body[field].trim().slice(0, 100);
    }
    if (update.name === "") return fail(res, 400, "Company name is required");
    const organization = isId(id) && (await Organization.findByIdAndUpdate(id, update, { returnDocument: "after" }));
    if (!organization) return fail(res, 404, "Company not found");
    res.json({ success: true, data: await view(organization) });
  } catch (err) {
    next(err);
  }
};

// PUT /api/superadmin/organizations/:id/status
exports.setStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!["active", "suspended"].includes(status) || id === DEFAULT_ORG_ID) {
      return fail(res, 400, "That change is not allowed");
    }
    const organization = isId(id) && (await Organization.findByIdAndUpdate(id, { status }, { returnDocument: "after" }));
    if (!organization) return fail(res, 404, "Company not found");
    if (status === "suspended") req.app.get("io")?.in(`org:${id}`).disconnectSockets(true);
    res.json({ success: true, data: await view(organization) });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/overview: sign-ups in each of the last six months, and in the last 30 days
exports.getOverview = async (req, res, next) => {
  try {
    const now = new Date();
    const local = new Date(now.getTime() + 330 * 60 * 1000); // India time, to name the months
    const months = [5, 4, 3, 2, 1, 0].map((back) =>
      new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - back, 1)).toISOString().slice(0, 7));
    const since = new Date(`${months[0]}-01T00:00:00+05:30`);
    const recent = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const people = { role: { $nin: HIDDEN_ROLES } };

    const perMonth = async (Model, match) => {
      const rows = await Model.aggregate([
        { $match: { ...match, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TIME_ZONE } }, count: { $sum: 1 } } },
      ]);
      return Object.fromEntries(rows.map((row) => [row._id, row.count]));
    };

    const [companies, users, newCompanies, newUsers] = await Promise.all([
      perMonth(Organization, {}),
      perMonth(User, people),
      Organization.countDocuments({ createdAt: { $gte: recent } }),
      User.countDocuments({ ...people, createdAt: { $gte: recent } }),
    ]);
    res.json({
      success: true,
      data: {
        months: months.map((month) => ({ month, companies: companies[month] || 0, users: users[month] || 0 })),
        newCompanies,
        newUsers,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/users?q=&company=&role=&page=
exports.listUsers = async (req, res, next) => {
  try {
    const q = text(req.query.q).slice(0, 100);
    const company = text(req.query.company);
    const role = text(req.query.role);
    const page = Math.max(1, parseInt(text(req.query.page), 10) || 1);

    const filter = { role: { $nin: HIDDEN_ROLES } };
    if (role && !HIDDEN_ROLES.includes(role)) filter.role = role;
    if (isId(company)) Object.assign(filter, ownedBy(company));
    if (q) {
      const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const [users, total, organizations] = await Promise.all([
      User.find(filter)
        .select("name email role organization accountStatus employmentStatus createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
      User.countDocuments(filter),
      Organization.find().select("name").lean(),
    ]);
    const names = Object.fromEntries(organizations.map((o) => [String(o._id), o.name]));
    res.json({
      success: true,
      data: {
        users: users.map((user) => ({ ...user, company: names[String(user.organization || DEFAULT_ORG_ID)] || "" })),
        total,
        page,
        pageSize: PAGE_SIZE,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/system
exports.getSystem = (req, res) => {
  res.json({
    success: true,
    data: {
      database: mongoose.connection.readyState === 1,
      fileStorage: Boolean(process.env.AWS_BUCKET_NAME && process.env.AWS_ACCESS_KEY_ID),
      uptimeSeconds: Math.round(process.uptime()),
      node: process.version,
      environment: process.env.NODE_ENV || "not set",
      serverTime: new Date(),
    },
  });
};

// PUT /api/superadmin/password
exports.changePassword = async (req, res, next) => {
  try {
    const current = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
    const replacement = typeof req.body.newPassword === "string" ? req.body.newPassword : "";
    if (replacement.length < 10) return fail(res, 400, "The new password needs at least 10 characters");
    if (/password|superadmin|admin@123|12345/i.test(replacement)) {
      return fail(res, 400, "That password is too easy to guess. Let your browser suggest one.");
    }
    if (replacement === current) return fail(res, 400, "Choose a password different from the current one");

    const user = await User.findById(req.user._id).select("+password");
    // 400, not 401: the app signs people out on a 401
    if (!user || !(await user.matchPassword(current))) return fail(res, 400, "The current password is not right");
    user.password = replacement;
    await user.save();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};
