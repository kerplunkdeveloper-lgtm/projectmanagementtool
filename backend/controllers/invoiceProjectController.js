// Invoice SaaS module (slice 4): projects and timesheets, with logged hours billed to the customer on a draft invoice.
const crypto = require("crypto");
const Invoice = require("../models/Invoice");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceProject = require("../models/InvoiceProject");
const InvoiceTimeEntry = require("../models/InvoiceTimeEntry");
const calc = require("../utils/invoiceCalc");
const { handle, fail, isId, oid, esc, str, toDate, startOfDay, act, prepare, shape } = require("./invoiceController").shared;

const { r2 } = calc;
const METHODS = ["Hourly", "Fixed", "Non-billable"];
const STATUSES = ["Active", "On Hold", "Completed"];

// ───────────────────────── projects ─────────────────────────
const readProject = async (org, b) => {
  const name = str(b.name);
  if (!name) return { error: "Enter the project name" };
  if (!isId(b.customer)) return { error: "Choose the customer" };
  const cust = await InvoiceCustomer.findOne({ _id: b.customer, org }).select("displayName").lean();
  if (!cust) return { error: "Customer not found" };
  const billingMethod = METHODS.includes(b.billingMethod) ? b.billingMethod : "Hourly";
  const rate = r2(Number(b.rate) || 0);
  if (billingMethod === "Hourly" && !(rate > 0)) return { error: "Enter the hourly rate" };
  if (rate < 0) return { error: "Rate cannot be negative" };
  const taxRate = b.taxRate === undefined || b.taxRate === "" ? 18 : Number(b.taxRate);
  if (!calc.GST_RATES.includes(taxRate)) return { error: `GST rate must be one of ${calc.GST_RATES.join(", ")}%` };
  const hsnSac = str(b.hsnSac).replace(/\s+/g, "");
  if (hsnSac && !/^\d{4,8}$/.test(hsnSac)) return { error: "HSN/SAC must be 4 to 8 digits" };
  const budgetHours = Number(b.budgetHours) || 0;
  const fixedAmount = r2(Number(b.fixedAmount) || 0);
  if (budgetHours < 0 || fixedAmount < 0) return { error: "Budget cannot be negative" };
  const status = STATUSES.includes(b.status) ? b.status : "Active";
  const startDate = b.startDate ? toDate(b.startDate) : undefined;
  const endDate = b.endDate ? toDate(b.endDate) : undefined;
  if ((b.startDate && !startDate) || (b.endDate && !endDate)) return { error: "Project dates are not valid" };
  if (startDate && endDate && endDate < startDate) return { error: "The end date is before the start date" };
  const tasks = [...new Set((Array.isArray(b.tasks) ? b.tasks : []).map(str).filter(Boolean).map((t) => t.slice(0, 60)))].slice(0, 30);
  return {
    value: { name, customer: cust._id, customerName: cust.displayName, description: str(b.description), billingMethod, rate: billingMethod === "Hourly" ? rate : 0, taxRate, hsnSac, budgetHours, fixedAmount: billingMethod === "Fixed" ? fixedAmount : 0, status, startDate, endDate, tasks },
  };
};

// Hours and money per project, worked out in the database
const statsFor = async (org, ids) => {
  if (!ids.length) return new Map();
  const rows = await InvoiceTimeEntry.aggregate([
    { $match: { org, project: { $in: ids } } },
    { $group: {
      _id: "$project", hours: { $sum: "$hours" }, entries: { $sum: 1 },
      billableHours: { $sum: { $cond: ["$billable", "$hours", 0] } },
      unbilledHours: { $sum: { $cond: [{ $eq: ["$billingStatus", "Unbilled"] }, "$hours", 0] } },
      unbilled: { $sum: { $cond: [{ $eq: ["$billingStatus", "Unbilled"] }, { $multiply: ["$hours", "$rate"] }, 0] } },
      billed: { $sum: { $cond: [{ $eq: ["$billingStatus", "Invoiced"] }, { $multiply: ["$hours", "$rate"] }, 0] } },
    } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { entries: r.entries, hours: r2(r.hours), billableHours: r2(r.billableHours), unbilledHours: r2(r.unbilledHours), unbilled: r2(r.unbilled), billed: r2(r.billed) }]));
};
const zeroStats = { entries: 0, hours: 0, billableHours: 0, unbilledHours: 0, unbilled: 0, billed: 0 };

exports.listProjects = handle(async (req, res) => {
  const q = { org: req.org };
  if (STATUSES.includes(req.query.status)) q.status = req.query.status;
  if (isId(req.query.customer)) q.customer = req.query.customer;
  if (req.query.search) q.name = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
  const list = await InvoiceProject.find(q).sort({ status: 1, name: 1 }).limit(300).lean();
  const stats = await statsFor(req.org, list.map((p) => p._id));
  res.json({ success: true, data: list.map((p) => ({ ...p, stats: stats.get(String(p._id)) || zeroStats })) });
});

const loadProject = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const p = await InvoiceProject.findOne({ _id: req.params.id, org: req.org });
  if (!p) { fail(res, 404, "Project not found"); return null; }
  return p;
};

exports.getProject = handle(async (req, res) => {
  const p = await loadProject(req, res);
  if (!p) return;
  const stats = await statsFor(req.org, [p._id]);
  res.json({ success: true, data: { ...p.toObject(), stats: stats.get(String(p._id)) || zeroStats } });
});

exports.createProject = handle(async (req, res) => {
  const r = await readProject(req.org, req.body || {});
  if (r.error) return fail(res, 400, r.error);
  if (await InvoiceProject.exists({ org: req.org, customer: r.value.customer, name: new RegExp(`^${esc(r.value.name)}$`, "i") })) return fail(res, 409, "This customer already has a project with this name");
  res.status(201).json({ success: true, data: await InvoiceProject.create({ ...r.value, org: req.org, createdBy: req.user._id }) });
});

exports.updateProject = handle(async (req, res) => {
  const p = await loadProject(req, res);
  if (!p) return;
  const r = await readProject(req.org, { ...p.toObject(), customer: String(p.customer), ...req.body });
  if (r.error) return fail(res, 400, r.error);
  if (String(r.value.customer) !== String(p.customer) && (await InvoiceTimeEntry.exists({ org: req.org, project: p._id }))) return fail(res, 409, "Time is already logged on this project, so the customer cannot be changed");
  if (await InvoiceProject.exists({ org: req.org, _id: { $ne: p._id }, customer: r.value.customer, name: new RegExp(`^${esc(r.value.name)}$`, "i") })) return fail(res, 409, "This customer already has a project with this name");
  p.set(r.value);
  if (!r.value.startDate) p.startDate = undefined;
  if (!r.value.endDate) p.endDate = undefined;
  await p.save();
  res.json({ success: true, data: p });
});

exports.deleteProject = handle(async (req, res) => {
  const p = await loadProject(req, res);
  if (!p) return;
  if (await InvoiceTimeEntry.exists({ org: req.org, project: p._id })) return fail(res, 409, "Time is logged on this project. Mark it Completed instead of deleting.");
  await p.deleteOne();
  res.json({ success: true });
});

// ───────────────────────── time entries ─────────────────────────
const DAY_LIMIT = 24;

// The hours logged on one calendar day (all projects) may not pass 24
const dayTotal = async (org, date, exceptId) => {
  const start = new Date(date); start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start); end.setUTCDate(end.getUTCDate() + 1);
  const q = { org, date: { $gte: start, $lt: end } };
  if (exceptId) q._id = { $ne: exceptId };
  const rows = await InvoiceTimeEntry.aggregate([{ $match: q }, { $group: { _id: null, hours: { $sum: "$hours" } } }]);
  return rows[0]?.hours || 0;
};

const readEntry = (b, project, existing) => {
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return { error: "Date is not valid" };
  if (startOfDay(date) > startOfDay()) return { error: "You cannot log time in the future" };
  const hours = r2(Number(b.hours));
  if (!Number.isFinite(hours) || hours < 0.25 || hours > DAY_LIMIT) return { error: "Hours must be between 0.25 and 24" };
  if (Math.abs(hours * 4 - Math.round(hours * 4)) > 1e-9) return { error: "Log time in steps of 15 minutes (0.25 hour)" };
  const canBill = project.billingMethod === "Hourly";
  const billable = canBill && b.billable !== false;
  const rate = billable ? (existing?.billable && existing.rate > 0 ? existing.rate : project.rate) : 0;
  return { value: { date, hours, task: str(b.task).slice(0, 60), notes: str(b.notes).slice(0, 500), billable, rate, billingStatus: billable ? "Unbilled" : "Non-billable" } };
};

exports.listEntries = handle(async (req, res) => {
  const q = { org: req.org };
  if (isId(req.query.project)) q.project = oid(req.query.project);
  if (isId(req.query.customer)) q.customer = oid(req.query.customer);
  if (["Non-billable", "Unbilled", "Invoiced"].includes(req.query.billing)) q.billingStatus = req.query.billing;
  const from = req.query.from && toDate(req.query.from);
  const to = req.query.to && toDate(req.query.to);
  if (from || to) q.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [list, total, agg] = await Promise.all([
    InvoiceTimeEntry.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    InvoiceTimeEntry.countDocuments(q),
    InvoiceTimeEntry.aggregate([{ $match: q }, { $group: { _id: null, hours: { $sum: "$hours" }, amount: { $sum: { $multiply: ["$hours", "$rate"] } } } }]),
  ]);
  const t = agg[0] || { hours: 0, amount: 0 };
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list, summary: { hours: r2(t.hours), amount: r2(t.amount) } });
});

exports.createEntry = handle(async (req, res) => {
  const b = req.body || {};
  if (!isId(b.project)) return fail(res, 400, "Choose the project");
  const project = await InvoiceProject.findOne({ _id: b.project, org: req.org }).lean();
  if (!project) return fail(res, 404, "Project not found");
  if (project.status === "Completed") return fail(res, 409, "This project is Completed. Set it to Active to log more time.");
  const r = readEntry(b, project);
  if (r.error) return fail(res, 400, r.error);
  const already = await dayTotal(req.org, r.value.date);
  if (already + r.value.hours > DAY_LIMIT + 1e-9) return fail(res, 400, `That day already has ${already} hours logged. A day cannot pass 24 hours.`);
  const doc = await InvoiceTimeEntry.create({ ...r.value, org: req.org, project: project._id, projectName: project.name, customer: project.customer, customerName: project.customerName, createdBy: req.user._id });
  res.status(201).json({ success: true, data: doc });
});

const loadEntry = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const e = await InvoiceTimeEntry.findOne({ _id: req.params.id, org: req.org });
  if (!e) { fail(res, 404, "Time entry not found"); return null; }
  return e;
};

exports.updateEntry = handle(async (req, res) => {
  const e = await loadEntry(req, res);
  if (!e) return;
  if (e.billingStatus === "Invoiced") return fail(res, 409, "This time is already on an invoice. Delete that draft invoice, or void it, to change it.");
  if (e.claimToken) return fail(res, 409, "This time is being billed right now. Try again in a moment.");
  const project = await InvoiceProject.findOne({ _id: e.project, org: req.org }).lean();
  if (!project) return fail(res, 404, "Project not found");
  const r = readEntry({ ...e.toObject(), ...req.body }, project, e);
  if (r.error) return fail(res, 400, r.error);
  const already = await dayTotal(req.org, r.value.date, e._id);
  if (already + r.value.hours > DAY_LIMIT + 1e-9) return fail(res, 400, `That day already has ${already} hours logged. A day cannot pass 24 hours.`);
  e.set(r.value);
  await e.save();
  res.json({ success: true, data: e });
});

exports.deleteEntry = handle(async (req, res) => {
  const e = await loadEntry(req, res);
  if (!e) return;
  if (e.billingStatus === "Invoiced") return fail(res, 409, "This time is already on an invoice, so it cannot be deleted");
  if (e.claimToken) return fail(res, 409, "This time is being billed right now. Try again in a moment.");
  await e.deleteOne();
  res.json({ success: true });
});

// Bills unbilled hours of one project on a new DRAFT invoice: one line per task and rate.
// Entries are claimed first in one atomic step, so two quick clicks can never bill the same hours twice.
exports.billTime = handle(async (req, res) => {
  const b = req.body || {};
  if (!isId(b.project)) return fail(res, 400, "Choose the project");
  const project = await InvoiceProject.findOne({ _id: b.project, org: req.org }).lean();
  if (!project) return fail(res, 404, "Project not found");
  if (project.billingMethod !== "Hourly") return fail(res, 400, "Only hourly projects are billed from logged time");

  const filter = { org: req.org, project: project._id, billingStatus: "Unbilled", billable: true, claimToken: { $exists: false } };
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String))] : null;
  if (ids) {
    if (!ids.length) return fail(res, 400, "Select at least one entry");
    if (ids.length > 300) return fail(res, 400, "Bill up to 300 entries at a time");
    if (!ids.every(isId)) return fail(res, 400, "Invalid entry");
    filter._id = { $in: ids.map(oid) };
  } else {
    const from = b.from && toDate(b.from);
    const to = b.to && toDate(b.to);
    if ((b.from && !from) || (b.to && !to)) return fail(res, 400, "Dates are not valid");
    if (from || to) filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  }

  const token = crypto.randomBytes(8).toString("hex");
  const claim = await InvoiceTimeEntry.updateMany(filter, { $set: { claimToken: token } });
  const release = () => InvoiceTimeEntry.updateMany({ org: req.org, claimToken: token }, { $unset: { claimToken: 1 } });
  if (!claim.modifiedCount || (ids && claim.modifiedCount !== ids.length)) {
    await release();
    return fail(res, 409, ids ? "Some of these entries are already billed or not billable. Refresh and try again." : "There is no unbilled time to bill");
  }

  let inv = null;
  try {
    const entries = await InvoiceTimeEntry.find({ org: req.org, claimToken: token }).sort({ date: 1, createdAt: 1 }).lean();
    const groups = new Map();
    for (const e of entries) {
      const key = `${e.task}|${e.rate}`;
      const g = groups.get(key) || { task: e.task, rate: e.rate, hours: 0, from: e.date, to: e.date };
      g.hours = r2(g.hours + e.hours);
      if (e.date < g.from) g.from = e.date;
      if (e.date > g.to) g.to = e.date;
      groups.set(key, g);
    }
    const dd = (d) => d.toISOString().slice(0, 10);
    const lines = [...groups.values()].map((g) => ({
      name: g.task ? `${project.name} - ${g.task}` : project.name, description: `${dd(g.from)}${dd(g.from) === dd(g.to) ? "" : ` to ${dd(g.to)}`}`,
      hsnSac: project.hsnSac, unit: "hrs", quantity: g.hours, rate: g.rate, taxRate: project.taxRate, discountType: "percent", discountValue: 0,
    }));
    const p = await prepare(req, { customer: String(project.customer), lines }, { strict: true });
    if (p.error) { await release(); return fail(res, 400, p.error); }
    inv = new Invoice({ ...p.fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created", `From ${entries.length} time entr${entries.length > 1 ? "ies" : "y"} on ${project.name}`)] });
    await inv.save();
    await InvoiceTimeEntry.updateMany({ org: req.org, claimToken: token }, { $set: { billingStatus: "Invoiced", invoice: inv._id }, $unset: { claimToken: 1 } });
    res.status(201).json({ success: true, data: shape(inv) });
  } catch (e) {
    // Do not leave a draft behind whose time can be billed again
    if (inv) await inv.deleteOne().catch(() => {});
    await release();
    throw e;
  }
});
