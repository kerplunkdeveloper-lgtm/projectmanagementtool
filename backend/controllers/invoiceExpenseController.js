// Invoice SaaS module (slice 3): expenses, with billable expenses that can be charged to a customer on an invoice.
const crypto = require("crypto");
const Invoice = require("../models/Invoice");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceExpense = require("../models/InvoiceExpense");
const calc = require("../utils/invoiceCalc");
const { handle, fail, isId, oid, esc, str, toDate, startOfDay, act, prepare, shape } = require("./invoiceController").shared;

const { r2 } = calc;
const CATEGORIES = ["Advertising & Marketing", "Travel", "Meals & Entertainment", "Office Supplies", "Software & Subscriptions", "Rent", "Utilities & Internet", "Salaries & Wages", "Professional Fees", "Equipment", "Repairs & Maintenance", "Bank Charges", "Other"];
const MODES = ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Other"];
exports.CATEGORIES = CATEGORIES;

const readExpense = async (org, b) => {
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return { error: "Expense date is not valid" };
  if (startOfDay(date) > startOfDay()) return { error: "Expense date cannot be in the future" };
  const category = str(b.category);
  if (!CATEGORIES.includes(category)) return { error: "Choose a category" };
  const description = str(b.description);
  if (!description) return { error: "Enter what the expense was for" };
  const amount = r2(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter the amount before GST" };
  const taxRate = Number(b.taxRate) || 0;
  if (!calc.GST_RATES.includes(taxRate)) return { error: `GST rate must be one of ${calc.GST_RATES.join(", ")}%` };
  const taxAmount = r2((amount * taxRate) / 100);
  const billable = !!b.billable;

  const out = {
    date, category, description, vendor: str(b.vendor), amount, taxRate, taxAmount, total: r2(amount + taxAmount),
    paymentMode: MODES.includes(b.paymentMode) ? b.paymentMode : "UPI", reference: str(b.reference), notes: str(b.notes), billable,
  };
  if (billable) {
    if (!isId(b.customer)) return { error: "Choose the customer to bill this expense to" };
    const cust = await InvoiceCustomer.findOne({ _id: b.customer, org }).select("displayName").lean();
    if (!cust) return { error: "Customer not found" };
    out.customer = cust._id;
    out.customerName = cust.displayName;
    out.billingStatus = "Unbilled";
  } else {
    // A non-billable expense may still be tagged to a customer for reports
    const cust = isId(b.customer) ? await InvoiceCustomer.findOne({ _id: b.customer, org }).select("displayName").lean() : null;
    out.customer = cust ? cust._id : undefined;
    out.customerName = cust ? cust.displayName : "";
    out.billingStatus = "Non-billable";
  }
  return { value: out };
};

exports.listExpenses = handle(async (req, res) => {
  const q = { org: req.org };
  if (CATEGORIES.includes(req.query.category)) q.category = req.query.category;
  if (["Non-billable", "Unbilled", "Invoiced"].includes(req.query.billing)) q.billingStatus = req.query.billing;
  if (isId(req.query.customer)) q.customer = req.query.customer;
  const from = req.query.from && toDate(req.query.from);
  const to = req.query.to && toDate(req.query.to);
  if (from || to) q.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ description: re }, { vendor: re }, { reference: re }, { customerName: re }];
  }
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [list, total, agg] = await Promise.all([
    InvoiceExpense.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    InvoiceExpense.countDocuments(q),
    InvoiceExpense.aggregate([{ $match: q }, { $group: { _id: null, amount: { $sum: "$amount" }, tax: { $sum: "$taxAmount" }, total: { $sum: "$total" } } }]),
  ]);
  const t = agg[0] || { amount: 0, tax: 0, total: 0 };
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list, summary: { amount: r2(t.amount), tax: r2(t.tax), total: r2(t.total) } });
});

exports.createExpense = handle(async (req, res) => {
  const r = await readExpense(req.org, req.body || {});
  if (r.error) return fail(res, 400, r.error);
  const doc = await InvoiceExpense.create({ ...r.value, org: req.org, createdBy: req.user._id });
  res.status(201).json({ success: true, data: doc });
});

const loadExpense = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const e = await InvoiceExpense.findOne({ _id: req.params.id, org: req.org });
  if (!e) { fail(res, 404, "Expense not found"); return null; }
  return e;
};

exports.updateExpense = handle(async (req, res) => {
  const e = await loadExpense(req, res);
  if (!e) return;
  if (e.billingStatus === "Invoiced") return fail(res, 409, "This expense is already on an invoice. Delete that draft invoice, or void it, to change the expense.");
  const r = await readExpense(req.org, { ...e.toObject(), customer: e.customer ? String(e.customer) : "", ...req.body });
  if (r.error) return fail(res, 400, r.error);
  e.set(r.value);
  if (!r.value.customer) e.customer = undefined;
  await e.save();
  res.json({ success: true, data: e });
});

exports.deleteExpense = handle(async (req, res) => {
  const e = await loadExpense(req, res);
  if (!e) return;
  if (e.billingStatus === "Invoiced") return fail(res, 409, "This expense is already on an invoice, so it cannot be deleted");
  if (e.claimToken) return fail(res, 409, "This expense is being billed right now. Try again in a moment.");
  await e.deleteOne();
  res.json({ success: true });
});

// Puts billable expenses on a new DRAFT invoice for the customer, one line per expense.
// The expenses are claimed first (one atomic step), so two quick clicks can never bill the same expense twice.
exports.billExpenses = handle(async (req, res) => {
  const b = req.body || {};
  if (!isId(b.customer)) return fail(res, 400, "Choose a customer");
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))];
  if (!ids.length) return fail(res, 400, "Select at least one expense");
  if (ids.length > 100) return fail(res, 400, "Bill up to 100 expenses at a time");
  if (!ids.every(isId)) return fail(res, 400, "Invalid expense");

  const token = crypto.randomBytes(8).toString("hex");
  const mine = { _id: { $in: ids.map(oid) }, org: req.org, customer: oid(b.customer), billingStatus: "Unbilled", claimToken: { $exists: false } };
  const claim = await InvoiceExpense.updateMany(mine, { $set: { claimToken: token } });
  const release = () => InvoiceExpense.updateMany({ org: req.org, claimToken: token }, { $unset: { claimToken: 1 } });
  if (claim.modifiedCount !== ids.length) {
    await release();
    return fail(res, 409, "Some of these expenses are not billable to this customer, or are already billed. Refresh and try again.");
  }

  let inv = null;
  try {
    const expenses = await InvoiceExpense.find({ org: req.org, claimToken: token }).sort({ date: 1, createdAt: 1 }).lean();
    const lines = expenses.map((e) => ({
      name: e.description, description: [e.category, e.vendor, e.date.toISOString().slice(0, 10)].filter(Boolean).join(" · "),
      quantity: 1, rate: e.amount, unit: "nos", taxRate: e.taxRate, discountType: "percent", discountValue: 0,
    }));
    const p = await prepare(req, { customer: b.customer, lines }, { strict: true });
    if (p.error) { await release(); return fail(res, 400, p.error); }
    inv = new Invoice({ ...p.fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created", `From ${expenses.length} billable expense${expenses.length > 1 ? "s" : ""}`)] });
    await inv.save();
    await InvoiceExpense.updateMany({ org: req.org, claimToken: token }, { $set: { billingStatus: "Invoiced", invoice: inv._id }, $unset: { claimToken: 1 } });
    res.status(201).json({ success: true, data: shape(inv) });
  } catch (e) {
    // Do not leave a draft behind whose expenses can be billed again
    if (inv) await inv.deleteOne().catch(() => {});
    await release();
    throw e;
  }
});

exports.customersWithUnbilled = handle(async (req, res) => {
  const rows = await InvoiceExpense.aggregate([
    { $match: { org: req.org, billingStatus: "Unbilled" } },
    { $group: { _id: "$customer", customerName: { $first: "$customerName" }, count: { $sum: 1 }, total: { $sum: "$total" } } },
    { $sort: { total: -1 } },
  ]);
  res.json({ success: true, data: rows.map((r) => ({ customer: r._id, customerName: r.customerName, count: r.count, total: r2(r.total) })) });
});
