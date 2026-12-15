const mongoose = require("mongoose");
const QualityErrorLog = require("../models/QualityErrorLog");
const ClientEscalation = require("../models/ClientEscalation");
const QcReview = require("../models/QcReview");
const Client = require("../models/Client");
const User = require("../models/User");

const CLOSED_STATUSES = ["Resolved", "Closed"];
const PROTECTED_FIELDS = ["_id", "createdBy", "createdAt", "updatedAt", "overallScore", "resolvedAt", "__v"];

const isValidId = (v) => v && mongoose.Types.ObjectId.isValid(String(v));

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Admin / Operation Manager see every team member's entries; everyone else sees only their own
const isQualityAdmin = (user) => {
  const role = (user?.role || "").toLowerCase();
  const dept = (user?.department || "").toLowerCase();
  return (
    ["admin", "operationmanager", "operation manager"].includes(role) ||
    dept.includes("managing partner") ||
    dept.includes("operation manager")
  );
};
exports.isQualityAdmin = isQualityAdmin;

// Social Media Manager / Head (not Executive)
// People a quality record can be assigned to:
// Social Media Executive / Manager / Head, Graphic Designer and Cinematographer
const isQualityMember = (u) => {
  const dept = (u?.department || "").toLowerCase();
  const role = (u?.role || "").toLowerCase();
  return (
    dept.includes("social media") ||
    role === "socialmediamanager" ||
    role === "socialmediahead" ||
    dept.includes("graphic") ||
    dept.includes("design") ||
    dept.includes("cinema") ||
    dept.includes("video") ||
    dept.includes("edit") ||
    dept.includes("shoot") ||
    dept.includes("camera")
  );
};

const isSmManager = (user) => {
  const role = (user?.role || "").toLowerCase();
  const dept = (user?.department || "").toLowerCase();
  if (dept.includes("executive")) return false;
  return (
    role === "socialmediamanager" ||
    role === "socialmediahead" ||
    dept.includes("social media head") ||
    dept.includes("social media manager")
  );
};

/**
 * Whose records the user may see / change.
 *  - Admin / Ops          -> null (everyone)
 *  - SM Manager / Head    -> themselves + every active Social Media team member
 *  - everyone else        -> only themselves
 */
const getOwnerIds = async (user) => {
  if (isQualityAdmin(user)) return null;
  if (isSmManager(user)) {
    const team = await User.find({
      employmentStatus: { $ne: "relieved" },
      $or: [{ department: /social media/i }, { role: { $in: ["socialmediamanager", "socialmediahead"] } }],
    })
      .select("_id")
      .lean();
    const ids = new Map(team.map((u) => [String(u._id), u._id]));
    ids.set(String(user._id), user._id);
    return [...ids.values()];
  }
  return [user._id];
};

// Records the user can fully edit / delete (their own, or their team's for SM Managers)
const scopeFilter = (ownerIds) => (ownerIds ? { createdBy: { $in: ownerIds } } : {});

/**
 * Records the user can SEE. Besides their own (team's) records, a Social Media
 * Executive / Manager also sees anything logged by Admin, Ops or a Manager against
 * a client that is assigned to them (or their team).
 */
const ACCESS_TTL_MS = 60 * 1000;
const accessCache = new Map();

const getAccess = async (user) => {
  const key = String(user._id);
  const hit = accessCache.get(key);
  if (hit && Date.now() - hit.at < ACCESS_TTL_MS) return hit.value;
  const value = await computeAccess(user);
  accessCache.set(key, { at: Date.now(), value });
  if (accessCache.size > 1000) accessCache.delete(accessCache.keys().next().value);
  return value;
};

const computeAccess = async (user) => {
  const ownerIds = await getOwnerIds(user);
  if (!ownerIds) return { ownerIds: null, clientIds: null, chennaiOnly: false };
  if (isSmManager(user)) {
    // SM Manager: every record on a Chennai-branch client (any status, so history stays visible)
    const clients = await Client.find({ branch: CHENNAI_BRANCH }).select("_id").lean();
    return { ownerIds, clientIds: clients.map((c) => c._id), chennaiOnly: true };
  }
  const clients = await Client.find({ assignedTo: { $in: ownerIds } }).select("_id").lean();
  return { ownerIds, clientIds: clients.map((c) => c._id), chennaiOnly: false };
};

const visibleFilter = ({ ownerIds, clientIds, chennaiOnly }) => {
  if (!ownerIds) return {};
  if (chennaiOnly) {
    // Every record on a Chennai client, plus ALL records created by the team (any client)
    return { $or: [{ client: { $in: clientIds } }, { createdBy: { $in: ownerIds } }] };
  }
  return { $or: [{ createdBy: { $in: ownerIds } }, { client: { $in: clientIds } }] };
};

const canEditDoc = (ownerIds, doc) =>
  !ownerIds || ownerIds.some((id) => String(id) === String(doc.createdBy?._id || doc.createdBy));

// Social Media Manager department works only with Chennai-branch clients (same rule as /api/clients)
const CHENNAI_BRANCH = /^chennai$/i;

// Active clients selectable by this user
//  - Admin / Ops : all active clients
//  - SM Manager  : active Chennai-branch clients
//  - others      : active clients assigned to / created by them
const allowedClientFilter = (ownerIds, user) => {
  if (!ownerIds) return { status: "Active" };
  if (isSmManager(user)) return { status: "Active", branch: CHENNAI_BRANCH };
  return { status: "Active", $or: [{ assignedTo: { $in: ownerIds } }, { createdBy: { $in: ownerIds } }] };
};

const assertClientAllowed = async (ownerIds, user, clientId) => {
  if (!isValidId(clientId) || !ownerIds) return true;
  return Boolean(await Client.exists({ _id: clientId, ...allowedClientFilter(ownerIds, user) }));
};

const reportCache = new Map();

const emitQualitySync = (req, type) => {
  reportCache.clear();
  const io = req.app.get("io");
  if (io) io.emit("quality_updated", { type });
};

// Build a {date: {$gte, $lte}} filter from ?from=&to= (YYYY-MM-DD)
const buildDateFilter = (from, to) => {
  const range = {};
  if (from) {
    const d = new Date(from);
    if (!isNaN(d)) {
      d.setHours(0, 0, 0, 0);
      range.$gte = d;
    }
  }
  if (to) {
    const d = new Date(to);
    if (!isNaN(d)) {
      d.setHours(23, 59, 59, 999);
      range.$lte = d;
    }
  }
  return Object.keys(range).length ? { date: range } : {};
};

// Keep only fields that exist on the schema and are user-editable
const pickEditable = (Model, body = {}) => {
  const out = {};
  Object.keys(body).forEach((key) => {
    if (PROTECTED_FIELDS.includes(key)) return;
    if (Model.schema.path(key) || Model.schema.nested[key]) out[key] = body[key];
  });
  return out;
};

// Resolve client / employee ids into denormalised names for fast listing & reports
const resolveRefs = async (data) => {
  if ("client" in data) {
    if (isValidId(data.client)) {
      const c = await Client.findById(data.client).select("companyName").lean();
      data.clientName = c?.companyName || data.clientName || "";
    } else {
      data.client = null;
    }
  }
  if ("employee" in data) {
    if (isValidId(data.employee)) {
      const u = await User.findById(data.employee).select("name department").lean();
      data.employeeName = u?.name || data.employeeName || "";
      // Ignored by schemas that have no department field (strict mode)
      data.department = u?.department || data.department || "";
    } else {
      data.employee = null;
    }
  }
  // Multi-select "Responsible Team Members": first one is mirrored into employee / employeeName
  if ("employees" in data) {
    const ids = [...new Set((Array.isArray(data.employees) ? data.employees : []).filter(isValidId).map(String))];
    const users = ids.length ? await User.find({ _id: { $in: ids } }).select("name department").lean() : [];
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    data.employees = ordered.map((u) => u._id);
    data.employeeNames = ordered.map((u) => u.name || "");
    data.employee = ordered[0]?._id || null;
    data.employeeName = ordered[0]?.name || "";
    data.department = [...new Set(ordered.map((u) => u.department).filter(Boolean))].join(", ");
  }
  return data;
};

const applyResolvedAt = (doc) => {
  if (!doc.schema.path("resolvedAt")) return;
  if (CLOSED_STATUSES.includes(doc.status)) {
    if (!doc.resolvedAt) doc.resolvedAt = new Date();
  } else {
    doc.resolvedAt = null;
  }
};

const applyQcScore = (doc) => {
  if (!doc.schema.path("overallScore")) return;
  const criteria = QcReview.CRITERIA;
  const s = doc.scores || {};
  const total = criteria.reduce((sum, k) => sum + (Number(s[k]) || 0), 0);
  doc.overallScore = Math.round((total / (criteria.length * 5)) * 100);
};

const sendError = (res, err) => {
  const status = err.name === "ValidationError" || err.name === "CastError" ? 400 : 500;
  res.status(status).json({ success: false, message: err.message || "Server error" });
};

// Generic CRUD handlers shared by the three quality modules
const makeCrud = (Model, { type, searchFields }) => ({
  list: async (req, res) => {
    try {
      const { search = "", status = "", client = "", employee = "", owner = "", from, to, page = 1, limit = 50 } = req.query;

      // ObjectIds are cast explicitly because the same filter feeds an aggregate()
      const toId = (v) => new mongoose.Types.ObjectId(String(v));
      const access = await getAccess(req.user);
      const { ownerIds } = access;
      const baseFilter = { ...buildDateFilter(from, to) };
      const and = [];
      if (ownerIds) and.push(visibleFilter(access));
      const ownerAllowed = isValidId(owner) && (!ownerIds || ownerIds.some((id) => String(id) === String(owner)));
      if (ownerAllowed) baseFilter.createdBy = toId(owner);
      if (isValidId(client)) baseFilter.client = toId(client);
      if (isValidId(employee)) {
        if (Model.schema.path("employees")) and.push({ $or: [{ employee: toId(employee) }, { employees: toId(employee) }] });
        else baseFilter.employee = toId(employee);
      }
      if (search.trim()) {
        const regex = new RegExp(escapeRegex(search.trim()), "i");
        and.push({ $or: searchFields.map((f) => ({ [f]: regex })) });
      }
      if (and.length) baseFilter.$and = and;

      const queryFilter = { ...baseFilter };
      if (status && status !== "All") queryFilter.status = status;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

      const [items, total, statusAgg] = await Promise.all([
        Model.find(queryFilter)
          .sort({ date: -1, createdAt: -1 })
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .populate("createdBy", "name")
          .lean(),
        Model.countDocuments(queryFilter),
        Model.aggregate([{ $match: baseFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      ]);

      const counts = { all: 0 };
      statusAgg.forEach((s) => {
        counts[s._id] = s.count;
        counts.all += s.count;
      });

      res.json({
        success: true,
        // _canEdit: false = visible via an assigned client, status-only for this user
        data: items.map((it) => ({ ...it, _canEdit: canEditDoc(ownerIds, it) })),
        counts,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
      });
    } catch (err) {
      sendError(res, err);
    }
  },

  create: async (req, res) => {
    try {
      const data = await resolveRefs(pickEditable(Model, req.body));
      if (!(await assertClientAllowed((await getAccess(req.user)).ownerIds, req.user, data.client))) {
        return res.status(403).json({ success: false, message: "You can only add records for your assigned active clients" });
      }
      const doc = new Model({ ...data, createdBy: req.user?._id });
      applyResolvedAt(doc);
      applyQcScore(doc);
      await doc.save();
      emitQualitySync(req, type);
      res.status(201).json({ success: true, data: doc });
    } catch (err) {
      sendError(res, err);
    }
  },

  update: async (req, res) => {
    try {
      if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
      const access = await getAccess(req.user);
      const { ownerIds } = access;
      const doc = await Model.findOne({ _id: req.params.id, ...visibleFilter(access) });
      if (!doc) return res.status(404).json({ success: false, message: "Record not found" });

      if (!canEditDoc(ownerIds, doc)) {
        // Record shared via an assigned client: the executive may only move its status
        const keys = Object.keys(pickEditable(Model, req.body));
        if (keys.length !== 1 || keys[0] !== "status") {
          return res.status(403).json({ success: false, message: "You can only change the status of this record" });
        }
      }

      const data = await resolveRefs(pickEditable(Model, req.body));
      if ("client" in data && String(data.client || "") !== String(doc.client || "") && !(await assertClientAllowed(ownerIds, req.user, data.client))) {
        return res.status(403).json({ success: false, message: "You can only use your assigned active clients" });
      }
      doc.set(data);
      applyResolvedAt(doc);
      applyQcScore(doc);
      await doc.save();
      emitQualitySync(req, type);
      res.json({ success: true, data: doc });
    } catch (err) {
      sendError(res, err);
    }
  },

  remove: async (req, res) => {
    try {
      if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
      const access = await getAccess(req.user);
      const doc = await Model.findOneAndDelete({
        _id: req.params.id,
        $and: [scopeFilter(access.ownerIds), visibleFilter(access)],
      });
      if (!doc) return res.status(404).json({ success: false, message: "Record not found" });
      emitQualitySync(req, type);
      res.json({ success: true, message: "Deleted" });
    } catch (err) {
      sendError(res, err);
    }
  },
});

exports.errorLog = makeCrud(QualityErrorLog, {
  type: "errors",
  searchFields: ["title", "deliverable", "clientName", "employeeName", "employeeNames", "description"],
});

exports.escalations = makeCrud(ClientEscalation, {
  type: "escalations",
  searchFields: ["subject", "clientName", "employeeName", "description"],
});

exports.qcReviews = makeCrud(QcReview, {
  type: "qc",
  searchFields: ["title", "clientName", "employeeName", "feedback"],
});

// @desc  Dropdown data (clients, active users, enum options)
// @route GET /api/quality/meta
exports.getMeta = async (req, res) => {
  try {
    const { ownerIds } = await getAccess(req.user);
    const [clients, users] = await Promise.all([
      Client.find(allowedClientFilter(ownerIds, req.user)).select("companyName").sort({ companyName: 1 }).lean(),
      User.find({ employmentStatus: { $ne: "relieved" } })
        .select("name department role")
        .sort({ name: 1 })
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        // Admin / Ops see every team member's entries (and can filter by Owner)
        isAdminView: !ownerIds,
        // "Responsible Team Member" / "Created By" / "Assigned To" pickers
        members: users.filter(isQualityMember),
        // Owner filter: Admin / Ops (everyone) and SM Manager (their team)
        canFilterOwner: !ownerIds || ownerIds.length > 1,
        owners: ownerIds ? users.filter((u) => ownerIds.some((id) => String(id) === String(u._id))) : users,
        clients: clients.filter((c) => c.companyName),
        users,
        options: {
          errors: {
            statuses: QualityErrorLog.STATUSES,
            categories: QualityErrorLog.CATEGORIES,
            severities: QualityErrorLog.SEVERITIES,
            caughtBy: ["Internal", "Client"],
          },
          escalations: {
            statuses: ClientEscalation.STATUSES,
            categories: ClientEscalation.CATEGORIES,
            priorities: ClientEscalation.PRIORITIES,
            channels: ClientEscalation.CHANNELS,
          },
          qc: {
            statuses: QcReview.STATUSES,
            deliverables: QcReview.DELIVERABLES,
            criteria: QcReview.CRITERIA,
          },
        },
      },
    });
  } catch (err) {
    sendError(res, err);
  }
};

// $facet helpers: one aggregation per collection instead of one query per metric
const facetGroup = (field, limit = 20) => [
  { $group: { _id: { $ifNull: [`$${field}`, ""] }, count: { $sum: 1 } } },
  { $sort: { count: -1 } },
  { $limit: limit },
];
const facetMonthly = [
  { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$date" } }, count: { $sum: 1 } } },
  { $sort: { _id: 1 } },
];
const facetCount = (cond) => [{ $match: cond }, { $count: "n" }];
const num = (rows) => rows?.[0]?.n || 0;
const labelled = (rows = []) => rows.map((r) => ({ label: r._id || "Unassigned", count: r.count }));

// Short-lived cache so switching presets back and forth does not re-run the aggregations
const REPORT_TTL_MS = 30 * 1000;

// @desc  Combined quality analytics for a date range
// @route GET /api/quality/reports?from=&to=
exports.getReports = async (req, res) => {
  try {
    const { from, to } = req.query;
    const cacheKey = `${req.user._id}|${from || ""}|${to || ""}`;
    const hit = reportCache.get(cacheKey);
    if (hit && Date.now() - hit.at < REPORT_TTL_MS) {
      return res.json({ success: true, data: hit.data, cached: true });
    }

    const match = buildDateFilter(from, to);
    Object.assign(match, visibleFilter(await getAccess(req.user)));

    const [[err = {}], [esc = {}], [qc = {}]] = await Promise.all([
      QualityErrorLog.aggregate([
        { $match: match },
        {
          $facet: {
            total: [{ $count: "n" }],
            open: facetCount({ status: { $ne: "Resolved" } }),
            clientCaught: facetCount({ caughtBy: "Client" }),
            byCategory: facetGroup("category"),
            bySeverity: facetGroup("severity"),
            byEmployee: facetGroup("employeeName", 10),
            monthly: facetMonthly,
          },
        },
      ]),
      ClientEscalation.aggregate([
        { $match: match },
        {
          $facet: {
            total: [{ $count: "n" }],
            open: facetCount({ status: { $nin: CLOSED_STATUSES } }),
            byCategory: facetGroup("category"),
            byClient: facetGroup("clientName", 10),
            resolution: [
              { $match: { resolvedAt: { $ne: null } } },
              { $group: { _id: null, avg: { $avg: { $divide: [{ $subtract: ["$resolvedAt", "$date"] }, 3600000] } } } },
            ],
            monthly: facetMonthly,
          },
        },
      ]),
      QcReview.aggregate([
        { $match: match },
        {
          $facet: {
            total: [{ $count: "n" }],
            byResult: facetGroup("status"),
            avg: [{ $group: { _id: null, avg: { $avg: "$overallScore" } } }],
            byEmployee: [
              {
                $group: {
                  _id: { $ifNull: ["$employeeName", ""] },
                  reviews: { $sum: 1 },
                  avgScore: { $avg: "$overallScore" },
                  passed: { $sum: { $cond: [{ $eq: ["$status", "Pass"] }, 1, 0] } },
                },
              },
              { $sort: { reviews: -1 } },
              { $limit: 15 },
            ],
            monthly: facetMonthly,
          },
        },
      ]),
    ]);

    const qcTotal = num(qc.total);
    const qcByResult = labelled(qc.byResult);
    const passed = qcByResult.find((r) => r.label === "Pass")?.count || 0;

    // Merge the three monthly series into one timeline
    const months = new Map();
    const addSeries = (rows = [], key) =>
      rows.forEach((r) => {
        if (!months.has(r._id)) months.set(r._id, { month: r._id, errors: 0, escalations: 0, qc: 0 });
        months.get(r._id)[key] = r.count;
      });
    addSeries(err.monthly, "errors");
    addSeries(esc.monthly, "escalations");
    addSeries(qc.monthly, "qc");

    const data = {
      errors: {
        total: num(err.total),
        open: num(err.open),
        clientCaught: num(err.clientCaught),
        byCategory: labelled(err.byCategory),
        bySeverity: labelled(err.bySeverity),
        byEmployee: labelled(err.byEmployee),
      },
      escalations: {
        total: num(esc.total),
        open: num(esc.open),
        byCategory: labelled(esc.byCategory),
        byClient: labelled(esc.byClient),
        avgResolutionHours: esc.resolution?.[0] ? Math.round(esc.resolution[0].avg * 10) / 10 : null,
      },
      qc: {
        total: qcTotal,
        passRate: qcTotal ? Math.round((passed / qcTotal) * 100) : null,
        avgScore: qc.avg?.[0] ? Math.round(qc.avg[0].avg) : null,
        byResult: qcByResult,
        byEmployee: (qc.byEmployee || []).map((r) => ({
          label: r._id || "Unassigned",
          reviews: r.reviews,
          avgScore: Math.round(r.avgScore || 0),
          passRate: r.reviews ? Math.round((r.passed / r.reviews) * 100) : 0,
        })),
      },
      monthly: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    };

    reportCache.set(cacheKey, { at: Date.now(), data });
    if (reportCache.size > 500) reportCache.delete(reportCache.keys().next().value);
    res.json({ success: true, data });
  } catch (err) {
    sendError(res, err);
  }
};
