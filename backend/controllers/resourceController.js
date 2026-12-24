const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const Asset = require("../models/ResourceAsset");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { uploadMedia, getMediaSignedUrl, deleteMedia } = require("../config/s3");
const cfg = require("../config/resource");
const rules = require("../utils/resourceRules");
const { budgetFor, parseMonth } = require("../utils/resourcePlanning");
const { forecast, monthIndex, outstanding } = require("../utils/resourceFunds");
const subscriptions = require("../utils/resourceSubscriptions");
const { toCsv, parseCsv, toIsoDate, IMPORT_COLUMNS } = require("../utils/resourceCsv");

const { idOf } = rules;
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Turns unexpected errors into a clean JSON reply
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err.name === "ValidationError") return fail(res, 400, err.message);
    if (err.name === "CastError") return fail(res, 404, "Not found");
    console.error("Resource module error:", err);
    fail(res, 500, "Something went wrong. Please try again.");
  }
};

const getSettings = async () =>
  (await ResourceSetting.findOne({ key: "global" }).lean()) || { customCategories: [], departmentManagers: [], allowSelfApproval: false };

const categoriesOf = (settings) => [...new Set([...cfg.CATEGORIES, ...(settings.customCategories || [])])];

// A failed notification must never break the workflow that triggered it
const notify = async (req, recipients, doc, message) => {
  const ids = [...new Set(recipients.map(idOf).filter((r) => r && r !== idOf(req.user)))];
  await Promise.all(ids.map(async (recipient) => {
    try {
      const n = await Notification.create({
        recipient, sender: req.user._id, type: "resource_alert",
        message, link: `resources?request=${doc._id}`,
      });
      const io = req.app.get("io");
      if (io) {
        io.to(recipient).emit("notification", n);
        io.to(recipient).emit("new_notification", n);
      }
    } catch (_) { /* relieved user, etc. */ }
  }));
};

const reviewerIds = async (settings, doc) => {
  const manager = rules.managerFor(settings, doc.department, doc.location);
  if (manager && (manager !== idOf(doc.requester) || settings.allowSelfApproval)) return [manager];
  // No manager mapped (or the manager raised it): the admins review it
  const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
  return admins.map((a) => a._id);
};

const historyRow = (user, action, from, to, remarks = "") => ({ by: user._id, byName: user.name, action, from, to, remarks, at: new Date() });

const present = (settings, user, doc) => ({
  ...doc,
  attachments: (doc.attachments || []).map(({ _id, name, size, mimetype }) => ({ _id, name, size, mimetype })),
  next: rules.nextStep(settings, user, doc),
  can: {
    stock: rules.isAdmin(user) && doc.status === "Costing Pending",
    register: rules.isAdmin(user) && !doc.assetsRegistered && doc.approvedCost != null && ["Delivered", "Acknowledged", "Closed"].includes(doc.status),
    procure: rules.procurementActions(user, doc),
    quick: (rules.isAdmin(user) || rules.isOps(user) || rules.isFinance(user)) && !(["Closed", "Cancelled"].includes(doc.status)),
    edit: rules.canEdit(user, doc),
    delete: rules.canDelete(user, doc),
    cost: rules.isAdmin(user) && doc.status === "Costing Pending",
    decide: rules.canDecideSpend(settings, user, doc)
      ? Object.keys(rules.FINANCE_ACTIONS).filter((a) => rules.FINANCE_ACTIONS[a].from.includes(doc.status))
      : [],
    review: rules.canReview(settings, user, doc)
      ? Object.keys(rules.REVIEW_ACTIONS).filter((a) => rules.REVIEW_ACTIONS[a].from.includes(doc.status))
      : [],
    respond: idOf(doc.requester) === idOf(user) && doc.status === "Additional Information Required",
    cancel: rules.canCancel(user, doc),
  },
});

exports.getMeta = handle(async (req, res) => {
  const settings = await getSettings();
  const managerId = rules.managerFor(settings, req.user.department, req.user.location);
  const isAdmin = rules.isAdmin(req.user);
  const seeAll = rules.seesEverything(settings, req.user) || rules.managedConditions(settings, req.user._id).length > 0;
  const [manager, allDepartments] = await Promise.all([
    managerId ? User.findById(managerId).select("name").lean() : null,
    seeAll ? ResourceRequest.distinct("department") : [],
  ]);
  const departments = allDepartments.filter(Boolean).sort();
  res.json({
    success: true,
    data: {
      categories: categoriesOf(settings),
      departments,
      priorities: cfg.PRIORITIES,
      requestTypes: cfg.REQUEST_TYPES,
      units: cfg.UNITS,
      statuses: cfg.STATUSES,
      me: {
        name: req.user.name,
        department: req.user.department || "",
        designation: req.user.designation || "",
        location: req.user.location || "",
        manager: manager?.name || "",
      },
      caps: {
        admin: isAdmin,
        seeAll,
        funds: rules.canSeeFunds(settings, req.user),
        budget: rules.canSeeFunds(settings, req.user) || rules.isOps(req.user),
        reports: rules.canSeeFunds(settings, req.user) || rules.isOps(req.user),
      },
    },
  });
});

// Validates one request typed in the form or read from an import file
const readFields = (b, categories) => {
  const text = (k) => String(b[k] || "").trim();
  const quantity = Number(b.quantity);
  const requiredBy = new Date(b.requiredBy);
  const unitPrice = rules.toPaise(b.estimatedUnitPrice);
  const link = text("referenceLink");

  if (!categories.includes(b.category)) return { error: "Choose a resource category" };
  if (!text("name")) return { error: "Enter the product or resource name" };
  if (text("name").length > 200) return { error: "The resource name is too long" };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) return { error: "Quantity must be a whole number from 1 to 10000" };
  if (!b.requiredBy || Number.isNaN(requiredBy.getTime())) return { error: "Choose the required-by date" };
  if (!text("justification")) return { error: "Explain why this is needed" };
  if (["justification", "specifications"].some((k) => text(k).length > 4000) || text("remarks").length > 2000) return { error: "Some of the text is too long" };
  if (Number.isNaN(unitPrice)) return { error: "Estimated unit price must be a positive amount" };
  if (link && !/^https?:\/\//i.test(link)) return { error: "The reference link must start with http:// or https://" };

  return {
    fields: {
      category: b.category,
      name: text("name"),
      quantity,
      unit: cfg.UNITS.includes(b.unit) ? b.unit : "Nos",
      requiredBy,
      priority: cfg.PRIORITIES.includes(b.priority) ? b.priority : "Normal",
      requestType: cfg.REQUEST_TYPES.includes(b.requestType) ? b.requestType : "New Requirement",
      specifications: text("specifications"),
      justification: text("justification"),
      estimatedUnitPrice: unitPrice,
      estimatedTotal: unitPrice === null ? null : unitPrice * quantity,
      referenceLink: link,
      remarks: text("remarks"),
    },
  };
};

// Who is asking, copied onto the request at submission
const requesterFields = async (settings, user) => {
  const managerId = rules.managerFor(settings, user.department, user.location);
  const manager = managerId ? await User.findById(managerId).select("name").lean() : null;
  return {
    requester: user._id,
    requesterName: user.name,
    department: user.department || "",
    designation: user.designation || "",
    location: user.location || "",
    reportingManager: manager?._id || null,
    reportingManagerName: manager?.name || "",
  };
};

const nextRequestId = async () => {
  const year = new Date().getFullYear();
  const counter = await ResourceSetting.findOneAndUpdate(
    { key: `counter:${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" }
  );
  return `REQ-${year}-${String(counter.seq).padStart(4, "0")}`;
};

exports.createRequest = handle(async (req, res) => {
  const b = req.body || {};
  const settings = await getSettings();

  const clientKey = String(b.clientKey || "").trim() || undefined;
  if (clientKey) {
    const existing = await ResourceRequest.findOne({ requester: req.user._id, clientKey }).lean();
    if (existing) return res.json({ success: true, data: present(settings, req.user, existing) });
  }

  const { fields, error } = readFields(b, categoriesOf(settings));
  if (error) return fail(res, 400, error);

  // Only equipment the requester actually holds can be linked
  if (b.linkedAsset) {
    if (!(await Asset.exists({ _id: b.linkedAsset, assignedTo: req.user._id }))) return fail(res, 400, "That asset is not allocated to you");
    fields.linkedAsset = b.linkedAsset;
  }

  const who = await requesterFields(settings, req.user);
  const requestId = await nextRequestId();

  const attachments = [];
  if (req.file) {
    const up = await uploadMedia(req.file, "resource_requests");
    attachments.push({ key: up.key, name: req.file.originalname, size: up.size, mimetype: up.mimetype, uploadedBy: req.user._id });
  }

  let doc;
  try {
    doc = await ResourceRequest.create({
      requestId, clientKey, ...who, ...fields, attachments,
      history: [historyRow(req.user, "Submitted", "", "Submitted")],
    });
  } catch (err) {
    if (attachments.length) await deleteMedia(attachments[0].key);
    // Two identical submits raced: return the one that won
    if (err.code === 11000 && clientKey) {
      const existing = await ResourceRequest.findOne({ requester: req.user._id, clientKey }).lean();
      if (existing) return res.json({ success: true, data: present(settings, req.user, existing) });
    }
    throw err;
  }

  await notify(req, await reviewerIds(settings, doc), doc,
    `${doc.priority === "Urgent" ? "URGENT: " : ""}${req.user.name} requested ${doc.quantity} x ${doc.name} (${doc.requestId}). Awaiting your review.`);

  res.status(201).json({ success: true, data: present(settings, req.user, doc.toObject()) });
});

// Bulk raise from a CSV file. Every row becomes a normal "Submitted" request of the person importing,
// so an import can never skip approval. Nothing is created unless every row is valid.
exports.importRequests = handle(async (req, res) => {
  const settings = await getSettings();
  const importKey = String(req.body.importKey || "").trim().slice(0, 80);
  if (!importKey) return fail(res, 400, "Choose the file again");

  const [header, ...lines] = parseCsv(req.body.csv);
  if (!header || !lines.length) return fail(res, 400, "The file has no rows to import");
  if (lines.length > 100) return fail(res, 400, "Import at most 100 rows at a time");

  const names = header.map((h) => h.trim().toLowerCase());
  const columns = IMPORT_COLUMNS.map(([title, key]) => [key, names.indexOf(title.toLowerCase())]);
  const missing = IMPORT_COLUMNS.filter(([title, key]) =>
    ["category", "name", "quantity", "requiredBy", "justification"].includes(key) && !names.includes(title.toLowerCase()));
  if (missing.length) return fail(res, 400, `Missing column: ${missing.map(([t]) => t).join(", ")}`);

  const categories = categoriesOf(settings);
  const errors = [];
  const parsed = lines.map((line, i) => {
    const raw = Object.fromEntries(columns.map(([key, at]) => [key, at < 0 ? "" : String(line[at] || "").trim()]));
    raw.requiredBy = toIsoDate(raw.requiredBy);
    const { fields, error } = readFields(raw, categories);
    if (error) errors.push(`Row ${i + 2}: ${error}`);
    return fields;
  });
  if (errors.length) return fail(res, 400, errors.slice(0, 5).join(" | ") + (errors.length > 5 ? ` | and ${errors.length - 5} more` : ""));

  const who = await requesterFields(settings, req.user);
  let created = 0;
  let first;
  for (let i = 0; i < parsed.length; i++) {
    const clientKey = `${importKey}-${i}`;
    // A retry of the same import skips the rows that already went in
    if (await ResourceRequest.findOne({ requester: req.user._id, clientKey }).lean()) continue;
    const doc = await ResourceRequest.create({
      requestId: await nextRequestId(), clientKey, ...who, ...parsed[i],
      history: [historyRow(req.user, "Submitted", "", "Submitted", "Imported from file")],
    });
    first = first || doc;
    created++;
  }

  // One notification for the whole file, not one per row
  if (first) await notify(req, await reviewerIds(settings, first), first, `${req.user.name} imported ${created} resource request(s). Awaiting your review.`);
  res.status(201).json({ success: true, created });
});

// scope=mine: my own requests. scope=all: everything I am allowed to see besides that.
// Used by the list and the export, so an export never contains more than the screen may show.
const buildQuery = async (req, res) => {
  const settings = await getSettings();
  let base;
  if (req.query.scope === "all") {
    if (rules.seesEverything(settings, req.user)) base = {};
    else {
      const managed = rules.managedConditions(settings, req.user._id);
      if (!managed.length) {
        fail(res, 403, "You do not manage any department's requests");
        return {};
      }
      base = { $or: managed };
    }
  } else {
    base = { requester: req.user._id };
  }

  const filter = [base];
  const { status, group, priority, category, department, search } = req.query;
  if (status) filter.push({ status: String(status) });
  if (group === "open") filter.push({ status: { $nin: cfg.CLOSED } });
  if (group === "waiting") filter.push({ status: { $in: cfg.WAITING } });
  // Approved, but the cost or the delivery date is still missing
  if (group === "unfixed") filter.push({ status: "Costing Pending" }, { $or: [{ estimatedTotal: null }, { expectedDeliveryDate: null }] });
  if (cfg.SUMMARY_GROUPS[group]) filter.push({ status: { $in: cfg.SUMMARY_GROUPS[group] } });
  if (priority) filter.push({ priority: String(priority) });
  if (category) filter.push({ category: String(category) });
  if (department) filter.push({ department: String(department) });
  // One calendar month in India time, on the chosen date of the request
  const picked = String(req.query.month || "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (picked) {
    const field = ["requiredBy", "expectedDeliveryDate"].includes(req.query.dateField) ? req.query.dateField : "createdAt";
    const start = (y, m) => new Date(Date.UTC(y, m, 1) - 5.5 * 60 * 60 * 1000);
    const [, y, m] = picked.map(Number);
    filter.push({ [field]: { $gte: start(y, m - 1), $lt: start(y, m) } });
  }
  if (search) {
    const rx = new RegExp(String(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.push({ $or: [{ requestId: rx }, { name: rx }, { requesterName: rx }] });
  }
  return { settings, base, where: { $and: filter } };
};

exports.exportRequests = handle(async (req, res) => {
  const { where } = await buildQuery(req, res);
  if (!where) return;
  const docs = await ResourceRequest.find(where).select("-history -approvals -attachments").sort({ createdAt: -1 }).limit(5000).lean();

  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
  const amount = (p) => (p === null || p === undefined ? "" : (p / 100).toFixed(2));
  const rows = [
    ["Request ID", "Requested Date", "Requested By", "Department", "Location", "Category", "Resource Name", "Quantity",
      "Approved Quantity", "Unit", "Required By", "Priority", "Request Type", "Status", "Approval Status",
      "Procurement Status", "Estimated Unit Price", "Estimated Total", "Expected Delivery", "Justification",
      "Specifications", "Reference Link", "Remarks"],
    ...docs.map((d) => [d.requestId, day(d.createdAt), d.requesterName, d.department, d.location, d.category, d.name, d.quantity,
      d.approvedQuantity, d.unit, day(d.requiredBy), d.priority, d.requestType, d.status, d.approvalStatus,
      d.procurementStatus, amount(d.estimatedUnitPrice), amount(d.estimatedTotal), day(d.expectedDeliveryDate), d.justification,
      d.specifications, d.referenceLink, d.remarks]),
  ];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="resource-requests.csv"');
  res.send(toCsv(rows));
});

exports.listRequests = handle(async (req, res) => {
  const { settings, base, where } = await buildQuery(req, res);
  if (!where) return;

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = req.query.view === "board" ? 100 : 20;
  const sort = { oldest: { createdAt: 1 }, required: { requiredBy: 1 } }[req.query.sort] || { createdAt: -1 };

  // The cards count the whole scope, not the filtered list: one grouped query covers all of them
  const [rows, total, byStatus] = await Promise.all([
    ResourceRequest.find(where)
      .select("-history -approvals -attachments -specifications -justification")
      .populate({ path: "requester", select: "profile", populate: { path: "profile", select: "profileImage" } })
      .sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    ResourceRequest.countDocuments(where),
    ResourceRequest.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const all = byStatus.reduce((a, g) => a + g.n, 0);
  const groups = Object.keys(cfg.SUMMARY_GROUPS);
  const counts = groups.map((g) => byStatus.reduce((a, s) => a + (cfg.SUMMARY_GROUPS[g].includes(s._id) ? s.n : 0), 0));

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r,
      requester: idOf(r.requester),
      photo: r.requester?.profile?.profileImage?.url || "",
      next: rules.nextStep(settings, req.user, { ...r, requester: idOf(r.requester) }),
      can: {
        approve: rules.canReview(settings, req.user, r) && rules.REVIEW_ACTIONS.approve.from.includes(r.status),
        cost: rules.isAdmin(req.user) && r.status === "Costing Pending",
        quick: (rules.isAdmin(req.user) || rules.isOps(req.user) || rules.isFinance(req.user)) && !["Closed", "Cancelled"].includes(r.status),
        edit: rules.canEdit(req.user, r),
        delete: rules.canDelete(req.user, r),
      },
    })),
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    summary: { total: all, ...Object.fromEntries(groups.map((g, i) => [g, counts[i]])) },
  });
});

// Each month carries its own budget, since budgets can change from month to month
const withMonthBudgets = (result, settings, whole) => {
  const months = result.months.map((m) => ({ ...m, budget: whole ? budgetFor(settings, parseMonth(m.month)) : null }));
  return { ...result, months, budget: months[0].budget };
};

// Cards, monthly fund table and team split of All Requests, over everything the user may see
exports.getOverview = handle(async (req, res) => {
  const { department, category } = req.query;
  const { where } = await buildQuery({ user: req.user, query: { scope: "all", department, category } }, res);
  if (!where) return;
  const [settings, docs] = await Promise.all([
    getSettings(),
    ResourceRequest.find({ $and: [where, { status: { $nin: ["Rejected", "Cancelled"] } }] })
      .select("status priority department requiredBy expectedDeliveryDate estimatedTotal estimatedUnitPrice approvedQuantity approvedCost expectedPaymentDate orderAmount invoiceAmount payments instalments createdAt")
      .limit(5000).lean(),
  ]);
  const waiting = docs.filter((d) => cfg.WAITING.includes(d.status));
  const oldest = waiting.reduce((a, d) => Math.min(a, new Date(d.createdAt).getTime()), Date.now());
  // The budget is for the whole company, so it is only compared with the unfiltered company total
  const whole = rules.seesAll(req.user) && !department && !category;
  const renewals = rules.canSeeFunds(settings, req.user) && !category ? await subscriptions.load(department) : [];
  res.json({
    success: true,
    data: {
      waiting: waiting.length,
      urgent: waiting.filter((d) => d.priority === "Urgent").length,
      oldestDays: waiting.length ? Math.floor((Date.now() - oldest) / 86400000) : 0,
      unfixed: docs.filter((d) => d.status === "Costing Pending" && (d.estimatedTotal === null || !d.expectedDeliveryDate)).length,
      ...withMonthBudgets(forecast(renewals.length ? [...docs, ...renewals] : docs), settings, whole),
    },
  });
});

const loadVisible = async (req, res) => {
  const settings = await getSettings();
  const doc = await ResourceRequest.findById(req.params.id).lean();
  // Same answer for "missing" and "not yours", so ids cannot be probed
  if (!doc || !rules.canView(settings, req.user, doc)) {
    fail(res, 404, "Request not found");
    return {};
  }
  return { settings, doc };
};

exports.getRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  const data = present(settings, req.user, doc);
  // What the finance approver weighs it against: money already committed in the same payment month
  if (data.can.decide.length && doc.expectedPaymentDate) {
    const others = await ResourceRequest.find({ approvedCost: { $ne: null }, status: { $nin: ["Rejected", "Cancelled"] }, _id: { $ne: doc._id } })
      .select("status department requester approvedCost orderAmount invoiceAmount payments instalments estimatedTotal expectedPaymentDate expectedDeliveryDate requiredBy").limit(5000).lean();
    const month = monthIndex(doc.expectedPaymentDate);
    data.budgetContext = {
      budget: budgetFor(settings, month),
      departmentBudget: budgetFor(settings, month, doc.department),
      userBudget: budgetFor(settings, month, "", "", idOf(doc.requester)),
      userCommitted: others.filter((o) => idOf(o.requester) === idOf(doc.requester)).flatMap(outstanding).filter((p) => monthIndex(p.date) === month).reduce((a, p) => a + p.amount, 0),
      departmentCommitted: others.filter((o) => o.department === doc.department).flatMap(outstanding).filter((p) => monthIndex(p.date) === month).reduce((a, p) => a + p.amount, 0),
      committed: others.flatMap(outstanding).filter((p) => monthIndex(p.date) === month).reduce((a, p) => a + p.amount, 0),
    };
  }
  res.json({ success: true, data });
});

exports.getAttachment = handle(async (req, res) => {
  const { doc } = await loadVisible(req, res);
  if (!doc) return;
  const file = (doc.attachments || []).find((a) => idOf(a._id) === req.params.attachmentId);
  if (!file) return fail(res, 404, "Attachment not found");
  res.json({ success: true, url: await getMediaSignedUrl(file.key, 300) });
});

// Applies a change only if the status is still what the user was looking at
const transition = async (res, doc, set, push) => {
  const updated = await ResourceRequest.findOneAndUpdate(
    { _id: doc._id, status: doc.status }, { $set: set, $push: push }, { returnDocument: "after" }
  ).lean();
  if (!updated) fail(res, 409, "This request was just updated by someone else. Reload and try again.");
  return updated;
};

exports.reviewRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  const action = String(req.body.action || "");
  const rule = rules.REVIEW_ACTIONS[action];
  if (!rule) return fail(res, 400, "Unknown action");
  if (!rules.canReview(settings, req.user, doc)) return fail(res, 403, "You are not allowed to review this request");
  if (!rule.from.includes(doc.status)) return fail(res, 409, `This is not possible while the request is "${doc.status}"`);

  let remarks = String(req.body.remarks || "").trim().slice(0, 2000);
  if (rule.needsRemarks && !remarks) return fail(res, 400, "Please give a reason");

  const set = { status: rule.to };
  if (rule.approvalStatus) set.approvalStatus = rule.approvalStatus;
  const approval = { stage: "Department", decision: rule.decision, by: req.user._id, byName: req.user.name, at: new Date() };

  if (action === "approve") {
    const quantity = req.body.quantity === undefined || req.body.quantity === "" ? doc.quantity : Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) return fail(res, 400, "Approved quantity must be a whole number from 1 to 10000");
    if (quantity !== doc.quantity && !remarks) return fail(res, 400, "Please explain why the quantity was changed");
    set.approvedQuantity = quantity;
    set.procurementStatus = "Not Started";
    approval.quantity = quantity;
    if (quantity !== doc.quantity) remarks = `Quantity ${doc.quantity} -> ${quantity}. ${remarks}`;
  }
  if (action === "reject") set.rejectionReason = remarks;
  if (action === "alternative") set.alternativeSuggestion = remarks;
  approval.remarks = remarks;

  const rows = action === "approve"
    // Both steps are recorded: the requirement is approved, then it waits for costing
    ? [historyRow(req.user, rule.decision, doc.status, "Requirement Approved", remarks), historyRow(req.user, "Sent for costing", "Requirement Approved", rule.to)]
    : [historyRow(req.user, rule.decision, doc.status, rule.to, remarks)];

  const push = { history: { $each: rows } };
  if (action !== "start") push.approvals = approval;

  const updated = await transition(res, doc, set, push);
  if (!updated) return;

  const what = `${doc.requestId} (${doc.name})`;
  const messages = {
    approve: `Your request ${what} was approved by ${req.user.name}. Cost estimation is next.`,
    reject: `Your request ${what} was rejected: ${remarks}`,
    info: `More information is needed for ${what}: ${remarks}`,
    hold: `Your request ${what} was put on hold: ${remarks}`,
    alternative: `An alternative was suggested for ${what}: ${remarks}`,
  };
  if (messages[action]) await notify(req, [doc.requester], doc, messages[action]);

  res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.respondRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (idOf(doc.requester) !== idOf(req.user)) return fail(res, 403, "Only the requester can reply");
  if (doc.status !== "Additional Information Required") return fail(res, 409, "No information is being asked for right now");
  const message = String(req.body.message || "").trim().slice(0, 2000);
  if (!message) return fail(res, 400, "Write your reply");

  const updated = await transition(res, doc, { status: "Under Review" },
    { history: historyRow(req.user, "Information provided", doc.status, "Under Review", message) });
  if (!updated) return;
  await notify(req, await reviewerIds(settings, doc), doc, `${req.user.name} replied on ${doc.requestId} (${doc.name}).`);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.cancelRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.canCancel(req.user, doc)) return fail(res, 403, "This request can no longer be cancelled");
  const reason = String(req.body.reason || "").trim().slice(0, 2000);
  if (!reason) return fail(res, 400, "Please give a reason");

  const updated = await transition(res, doc, { status: "Cancelled", approvalStatus: "Cancelled" },
    { history: historyRow(req.user, "Cancelled", doc.status, "Cancelled", reason) });
  if (!updated) return;
  const others = [...(await reviewerIds(settings, doc)), doc.requester];
  await notify(req, others, doc, `${doc.requestId} (${doc.name}) was cancelled by ${req.user.name}.`);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.updateRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.canEdit(req.user, doc)) return fail(res, 403, "This request can no longer be edited");
  // A category removed from settings since submission stays valid for this request
  const { fields, error } = readFields(req.body || {}, [...categoriesOf(settings), doc.category]);
  if (error) return fail(res, 400, error);

  const updated = await transition(res, doc, fields,
    { history: historyRow(req.user, "Edited", doc.status, doc.status, `${doc.quantity} x ${doc.name} -> ${fields.quantity} x ${fields.name}`) });
  if (!updated) return;
  await notify(req, await reviewerIds(settings, doc), doc, `${req.user.name} edited ${doc.requestId} (${fields.name}).`);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.deleteRequest = handle(async (req, res) => {
  const { doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.canDelete(req.user, doc)) return fail(res, 403, "Only a request that nobody has acted on can be deleted. Cancel it instead.");
  // The status is checked again in the delete itself, in case a review started meanwhile
  const gone = await ResourceRequest.findOneAndDelete({ _id: doc._id, status: "Submitted" }).lean();
  if (!gone) return fail(res, 409, "This request was just updated by someone else. Reload and try again.");
  await Promise.all((gone.attachments || []).map((a) => deleteMedia(a.key)));
  await Notification.deleteMany({ type: "resource_alert", link: `resources?request=${doc._id}` });
  res.json({ success: true });
});

exports.getSettingsForAdmin = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can change these settings");
  const [settings, users, departments, locations] = await Promise.all([
    getSettings(),
    User.find({ accountStatus: "active", employmentStatus: { $ne: "relieved" } }).select("name department").sort({ name: 1 }).lean(),
    User.distinct("department"),
    User.distinct("location"),
  ]);
  const clean = (list) => [...new Set(list.map((v) => String(v || "").trim()).filter(Boolean))].sort();
  res.json({
    success: true,
    data: {
      customCategories: settings.customCategories || [],
      departmentManagers: settings.departmentManagers || [],
      allowSelfApproval: !!settings.allowSelfApproval,
      financeApprovers: (settings.financeApprovers || []).map((a) => ({ user: a.user, limit: a.limit == null ? "" : a.limit / 100 })),
      monthlyBudget: settings.monthlyBudget == null ? "" : settings.monthlyBudget / 100,
      users,
      departments: clean(departments),
      locations: clean(locations),
    },
  });
});

exports.saveSettings = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can change these settings");
  const b = req.body || {};

  const customCategories = [...new Set((Array.isArray(b.customCategories) ? b.customCategories : [])
    .map((c) => String(c).trim().slice(0, 60)).filter((c) => c && !cfg.CATEGORIES.includes(c)))].slice(0, 50);

  const monthlyBudget = rules.toPaise(b.monthlyBudget);
  if (Number.isNaN(monthlyBudget)) return fail(res, 400, "Monthly budget must be a positive amount");

  const seen = new Set();
  const departmentManagers = [];
  for (const row of Array.isArray(b.departmentManagers) ? b.departmentManagers : []) {
    const department = String(row?.department || "").trim();
    const location = String(row?.location || "").trim();
    if (!department || !row?.manager) return fail(res, 400, "Every manager row needs a department and a manager");
    const key = `${rules.norm(department)}|${rules.norm(location)}`;
    if (seen.has(key)) return fail(res, 400, `${department} ${location || "(all locations)"} is listed twice`);
    seen.add(key);
    departmentManagers.push({ department, location, manager: row.manager });
  }

  const financeApprovers = [];
  for (const row of Array.isArray(b.financeApprovers) ? b.financeApprovers : []) {
    const limit = rules.toPaise(row?.limit);
    if (!row?.user || Number.isNaN(limit)) return fail(res, 400, "Every finance approver needs a person, and a valid limit or none");
    if (financeApprovers.some((a) => a.user === row.user)) return fail(res, 400, "A finance approver is listed twice");
    financeApprovers.push({ user: row.user, limit });
  }

  await ResourceSetting.findOneAndUpdate(
    { key: "global" },
    { $set: { customCategories, departmentManagers, monthlyBudget, financeApprovers, allowSelfApproval: b.allowSelfApproval === true, updatedBy: req.user._id } },
    { upsert: true, runValidators: true }
  );
  res.json({ success: true });
});

// Used by the finance controller, so both follow the same visibility and history rules
exports.shared = { handle, fail, getSettings, notify, present, transition, loadVisible, historyRow };
