// Vendors, consumable stock, management dashboard, duplicate warning, invoice files and asset checks
const ResourceRequest = require("../models/ResourceRequest");
const Vendor = require("../models/ResourceVendor");
const Stock = require("../models/ResourceStock");
const Asset = require("../models/ResourceAsset");
const Subscription = require("../models/ResourceSubscription");
const User = require("../models/User");
const { uploadMedia } = require("../config/s3");
const rules = require("../utils/resourceRules");
const vendors = require("../utils/resourceVendors");
const finance = require("../utils/resourceFinance");
const subscriptions = require("../utils/resourceSubscriptions");
const planning = require("../utils/resourcePlanning");
const { monthIndex, outstanding } = require("../utils/resourceFunds");
const { late } = require("../utils/resourceReports");
const { handle, fail, getSettings, loadVisible, transition, historyRow, present } = require("./resourceController").shared;

const DAY = 86400000;
const text = (b, k, max = 200) => String(b[k] || "").trim().slice(0, max);
const mayMoney = async (user) => rules.canSeeFunds(await getSettings(), user);
const activeDocs = () => ResourceRequest.find({}).select("-history -attachments -justification -specifications").limit(10000).lean();

// ---------- vendors ----------
exports.listVendors = handle(async (req, res) => {
  if (!(await mayMoney(req.user))) return fail(res, 403, "Vendors are for management and accounts");
  const [rows, docs] = await Promise.all([Vendor.find({}).sort({ name: 1 }).limit(2000).lean(), activeDocs()]);
  const history = vendors.stats(docs);
  const known = new Set(rows.map((v) => v.nameKey));
  res.json({
    success: true,
    data: [
      ...rows.map((v) => ({ ...v, stats: history.get(v.nameKey) || null })),
      // Names typed on quotations or orders that have no record yet
      ...[...history].filter(([k]) => !known.has(k)).map(([k, s]) => ({ nameKey: k, name: s.name, unsaved: true, active: true, stats: s })),
    ],
    canManage: rules.isAdmin(req.user),
  });
});

exports.saveVendor = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can edit vendors");
  const b = req.body || {};
  const name = text(b, "name");
  if (!name) return fail(res, 400, "Enter the vendor name");
  const fields = {
    name, nameKey: vendors.key(name), active: b.active !== false && b.active !== "false",
    ...Object.fromEntries(["contactPerson", "phone", "email", "category", "address", "gst", "paymentTerms", "remarks"].map((k) => [k, text(b, k, 500)])),
  };
  if (await Vendor.exists({ nameKey: fields.nameKey, ...(req.params.id ? { _id: { $ne: req.params.id } } : {}) })) return fail(res, 400, "A vendor with this name already exists");
  const saved = req.params.id
    ? await Vendor.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: "after" })
    : await Vendor.create(fields);
  if (!saved) return fail(res, 404, "Vendor not found");
  res.json({ success: true, data: saved });
});

// ---------- consumable stock ----------
exports.listStock = handle(async (req, res) => {
  if (!rules.seesEverything(await getSettings(), req.user)) return fail(res, 403, "Not available");
  res.json({ success: true, data: await Stock.find({}).sort({ name: 1 }).limit(1000).lean(), canManage: rules.isAdmin(req.user) });
});

const count = (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1e6 ? Number(v) : null);

exports.saveStock = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can edit stock");
  const b = req.body || {};
  const minimum = count(b.minimum || 0);
  const opening = count(b.quantity || 0);
  if (!text(b, "name") || minimum === null || opening === null) return fail(res, 400, "Enter a name and whole numbers");
  const fields = { name: text(b, "name"), unit: text(b, "unit", 20) || "Nos", location: text(b, "location"), minimum, lowNotified: false };
  const saved = req.params.id
    ? await Stock.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: "after" })
    : await Stock.create({ ...fields, quantity: opening, history: [{ change: opening, note: "Opening count", byName: req.user.name }] });
  if (!saved) return fail(res, 404, "Item not found");
  res.json({ success: true, data: saved });
});

// Added or given out; the guard keeps the count from going below zero even with two people at once
exports.adjustStock = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can change stock");
  const change = Number(req.body.change);
  if (!Number.isInteger(change) || !change || Math.abs(change) > 1e6) return fail(res, 400, "Enter how many were added or given out");
  const saved = await Stock.findOneAndUpdate(
    { _id: req.params.id, quantity: { $gte: -change } },
    { $inc: { quantity: change }, $set: change > 0 ? { lowNotified: false } : {}, $push: { history: { change, note: text(req.body, "note"), byName: req.user.name, at: new Date() } } },
    { returnDocument: "after" }
  );
  if (!saved) return fail(res, 409, "There is not enough stock");
  res.json({ success: true, data: saved });
});

// ---------- management dashboard ----------
const leavers = async () => {
  const gone = await User.find({ $or: [{ accountStatus: "inactive" }, { employmentStatus: "relieved" }] }).select("name").lean();
  const ids = gone.map((u) => u._id);
  if (!ids.length) return [];
  const [assets, subs] = await Promise.all([
    Asset.find({ assignedTo: { $in: ids }, status: { $nin: ["Retired", "Disposed"] } }).select("assetId name assignedName assignedTo").lean(),
    Subscription.find({ assignedTo: { $in: ids }, status: "Active" }).select("name assignedName assignedTo").lean(),
  ]);
  return [
    ...assets.map((a) => ({ who: a.assignedName, item: `${a.assetId} ${a.name}`, asset: a._id })),
    ...subs.map((s) => ({ who: s.assignedName, item: `${s.name} (subscription)` })),
  ];
};

exports.getDashboard = handle(async (req, res) => {
  const settings = await getSettings();
  if (!rules.canSeeFunds(settings, req.user)) return fail(res, 403, "The dashboard is for management and accounts");
  const now = new Date();
  // Whole dashboard follows one date range; this month when none is given
  const first = planning.dayStart(now);
  const [fy, fm] = [new Date(first.getTime() + 5.5 * 3600000).getUTCFullYear(), new Date(first.getTime() + 5.5 * 3600000).getUTCMonth()];
  const pad = (n) => String(n).padStart(2, "0");
  const defaults = [`${fy}-${pad(fm + 1)}-01`, `${fy}-${pad(fm + 1)}-${pad(new Date(Date.UTC(fy, fm + 1, 0)).getUTCDate())}`];
  const from = istStart(req.query.from || defaults[0]);
  const last = istStart(req.query.to || defaults[1]);
  if (!from || !last || last < from || last - from > 366 * DAY) return fail(res, 400, "Choose a valid date range of up to a year");
  const to = new Date(last.getTime() + DAY);
  const within = (d) => d && new Date(d) >= from && new Date(d) < to;

  const [docs, subs, stock, held] = await Promise.all([activeDocs(), Subscription.find({}).limit(2000).lean(), Stock.find({}).select("name quantity minimum unit").lean(), leavers()]);
  const all = [...docs, ...subscriptions.toDocs(subs, now)];
  const money = planning.windowPlan(all, settings, { from, to, now });
  // The chart shows the chosen months, or a 6-month window around a short range
  const start = monthIndex(from);
  const end = monthIndex(last);
  const span = end - start >= 2 ? [start, Math.min(end, start + 11)] : [start - 3, start + 2];
  const trend = planning.plan(all, settings, { from: span[0], to: span[1], now }).months;
  const open = docs.filter((d) => !["Rejected", "Cancelled"].includes(d.status));
  const raised = open.filter((d) => within(d.createdAt));
  const approvals = raised.filter((d) => d.status === "Awaiting Financial Approval");
  const due = open.filter((d) => d.approvedCost !== null && d.approvedCost !== undefined)
    .flatMap((d) => outstanding(d).filter((p) => within(p.date))
      .map((p) => ({ id: d._id, label: `${d.requestId} ${d.name}`, amount: p.amount, date: p.date })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  res.json({
    success: true,
    data: {
      range: { from: req.query.from || defaults[0], to: req.query.to || defaults[1] },
      month: money,
      trend: trend.map((m) => ({ month: m.month, paid: m.paid, committed: m.committed, likely: m.likely, budget: m.budget })),
      pipeline: [
        ["Waiting for review", ["Submitted", "Under Review", "Additional Information Required", "On Hold"]],
        ["Getting price", ["Requirement Approved", "Costing Pending"]],
        ["Money approval", ["Awaiting Financial Approval", "Deferred"]],
        ["Buying", ["Purchase Approved", "Purchase Scheduled"]],
        ["On the way", ["Ordered", "Partially Delivered"]],
        ["Delivered", ["Delivered", "Acknowledged", "Closed"]],
      ].map(([stage, statuses]) => ({ stage, count: raised.filter((d) => statuses.includes(d.status)).length })),
      pendingApprovals: { count: approvals.length, amount: approvals.reduce((a, d) => a + (d.estimatedTotal || 0), 0) },
      raisedCount: raised.length,
      dueSoon: due.slice(0, 10),
      dueCount: due.length,
      late: open.filter((d) => late(d, now)).slice(0, 10).map((d) => ({ id: d._id, label: `${d.requestId} ${d.name}`, note: d.vendorName || "", date: d.expectedDeliveryDate })),
      renewals: subs.filter((s) => s.status === "Active" && within(s.nextRenewal))
        .sort((a, b) => a.nextRenewal - b.nextRenewal).map((s) => ({ name: s.name, amount: s.amount, date: s.nextRenewal })),
      lowStock: stock.filter((s) => s.quantity <= s.minimum),
      leavers: held,
    },
  });
});

// ---------- spending by department, with who asked and when ----------
const istStart = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s)) ? new Date(`${s}T00:00:00+05:30`) : null);

exports.getSpending = handle(async (req, res) => {
  if (!(await mayMoney(req.user))) return fail(res, 403, "Spending is for management and accounts");
  const from = istStart(req.query.from);
  const to = istStart(req.query.to);
  if (!from || !to || to < from || to - from > 366 * DAY) return fail(res, 400, "Choose a valid date range of up to a year");
  const docs = await ResourceRequest.find({ createdAt: { $gte: from, $lt: new Date(to.getTime() + DAY) }, status: { $nin: ["Rejected", "Cancelled"] } })
    .select("requestId name requesterName department status createdAt estimatedTotal approvedCost orderAmount invoiceAmount payments deliveries")
    .sort({ createdAt: -1 }).limit(5000).lean();
  const groups = new Map();
  for (const d of docs) {
    const amount = d.invoiceAmount ?? d.orderAmount ?? d.approvedCost ?? d.estimatedTotal ?? null;
    const paid = (d.payments || []).reduce((a, p) => a + p.amount, 0);
    const name = String(d.department || "").trim() || "No department";
    const g = groups.get(name) || { name, amount: 0, paid: 0, unpriced: 0, items: [] };
    g.amount += amount || 0;
    g.paid += paid;
    if (amount === null) g.unpriced++;
    g.items.push({
      id: d._id, requestId: d.requestId, name: d.name, person: d.requesterName, status: d.status, at: d.createdAt, amount, paid,
      received: (d.deliveries || []).length ? d.deliveries[d.deliveries.length - 1].date : null,
    });
    groups.set(name, g);
  }
  res.json({ success: true, data: [...groups.values()].sort((a, b) => b.amount - a.amount) });
});

// ---------- duplicate warning ----------
exports.similar = handle(async (req, res) => {
  const name = vendors.key(req.query.name);
  if (name.length < 3) return res.json({ success: true, data: [], free: 0 });
  const rx = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const mine = [{ requester: req.user._id }, ...(req.user.department ? [{ department: req.user.department }] : [])];
  const [rows, free] = await Promise.all([
    ResourceRequest.find({ $or: mine, name: rx, status: { $nin: ["Rejected", "Cancelled", "Closed"] } })
      .select("requestId name requesterName status").limit(5).lean(),
    Asset.countDocuments({ name: rx, assignedTo: null, status: { $in: ["Available", "In Storage", "Returned"] } }),
  ]);
  res.json({ success: true, data: rows, free });
});

// ---------- invoice file ----------
exports.uploadInvoice = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user) && !rules.isFinance(req.user)) return fail(res, 403, "Only an admin or Accounts can attach invoices");
  if (doc.approvedCost === null || doc.approvedCost === undefined) return fail(res, 409, "Invoices are attached after the purchase is approved");
  if (!req.file) return fail(res, 400, "Choose a file");
  if ((doc.attachments || []).length >= 10) return fail(res, 400, "This request already has 10 files");
  const up = await uploadMedia(req.file, "resource_requests");
  const updated = await transition(res, doc, {}, {
    attachments: { key: up.key, name: req.file.originalname, size: up.size, mimetype: up.mimetype, uploadedBy: req.user._id },
    history: historyRow(req.user, "Invoice file attached", doc.status, doc.status, req.file.originalname),
  });
  if (updated) res.json({ success: true, data: present(settings, req.user, updated) });
});

// ---------- physical check of an asset ----------
exports.verifyAsset = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can verify assets");
  const saved = await Asset.findByIdAndUpdate(
    req.params.id,
    { $set: { lastVerifiedAt: new Date(), lastVerifiedBy: req.user.name }, $push: { history: { action: "Physically verified", byName: req.user.name, at: new Date() } } },
    { returnDocument: "after" }
  );
  if (!saved) return fail(res, 404, "Asset not found");
  res.json({ success: true });
});

// ---------- finance desk ----------
exports.getFinance = handle(async (req, res) => {
  if (!(await mayMoney(req.user))) return fail(res, 403, "The finance desk is for management and accounts");
  const docs = await ResourceRequest.find({ approvedCost: { $ne: null } }).select("-history -justification -specifications").limit(10000).lean();
  const list = finance.payables(docs);
  res.json({
    success: true,
    data: {
      buckets: finance.BUCKETS.map((name) => ({ name, amount: list.filter((p) => p.bucket === name).reduce((a, p) => a + p.amount, 0) })),
      payables: list.slice(0, 200),
      checks: docs.map((d) => ({
        id: d._id, requestId: d.requestId, name: d.name, vendor: d.vendorName || "", approved: d.approvedCost,
        invoice: d.invoiceAmount ?? null, issues: finance.issues(d),
        canVerify: d.invoiceAmount !== null && d.invoiceAmount !== undefined && !d.invoiceVerified?.at,
      })).filter((c) => c.issues.length).slice(0, 200),
      canAct: rules.isAdmin(req.user) || rules.isFinance(req.user),
    },
  });
});

exports.verifyInvoice = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user) && !rules.isFinance(req.user)) return fail(res, 403, "Only an admin or Accounts can verify invoices");
  if (doc.invoiceAmount === null || doc.invoiceAmount === undefined) return fail(res, 409, "Record the invoice first");
  if (doc.invoiceVerified?.at) return fail(res, 409, "This invoice is already verified");
  const updated = await transition(res, doc, { invoiceVerified: { at: new Date(), byName: req.user.name } },
    { history: historyRow(req.user, "Invoice verified", doc.status, doc.status, doc.invoiceNumber || "") });
  if (updated) res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.leavers = leavers;
