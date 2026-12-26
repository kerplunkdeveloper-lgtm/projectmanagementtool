const mongoose = require("mongoose");
const M = require("../models/invoicing");
const { calc, r2 } = require("../utils/invoicingCalc");
const { STATES, checkGstin } = require("../utils/indiaStates");
const { cleanCustomer } = require("../utils/invoicingCustomer");

const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (e) {
    if (!e.status && e.name !== "ValidationError" && e.name !== "CastError") console.error("invoicing:", e);
    res.status(e.status || (e.name === "ValidationError" || e.name === "CastError" ? 400 : 500))
      .json({ success: false, message: e.status ? e.message : e.name === "ValidationError" ? "Fill in the required fields" : "Something went wrong" });
  }
};
const pick = (body, keys) => Object.fromEntries(keys.filter((k) => body?.[k] !== undefined).map((k) => [k, body[k]]));
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const oid = (id) => { if (!mongoose.isValidObjectId(id)) throw fail(404, "Not found"); return id; };
const ownCustomer = async (org, id) => {
  if (!id) return null;
  const c = await M.Customer.findOne({ _id: oid(id), org }).lean();
  if (!c) throw fail(400, "Choose a customer from your list");
  return c;
};
const checkedGstin = (body) => {
  if (body.gstin === undefined) return body;
  const g = checkGstin(body.gstin);
  if (!g.ok) throw fail(400, g.message);
  return { ...body, gstin: g.gstin, state: body.state || g.state?.name || "" };
};

/* ---------- settings ---------- */
const SETTING_KEYS = ["businessName", "address", "state", "gstin", "email", "phone", "logo", "template", "colors", "upiId", "bankDetails", "notes", "terms", "setupDone", "features", "prefs", "customFields"];
const PREFS = ["discount", "adjustment", "tds", "orgAddress", "orgState", "orgGstin", "orgEmail", "orgPhone", "billCompany", "billAddress", "billState", "billGstin", "shipping"];
const getSetting = (org) => M.Setting.findOneAndUpdate({ org }, { $setOnInsert: { org } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();

exports.getSettings = wrap(async (req) => ({ settings: await getSetting(req.org), states: STATES.map((s) => s.name) }));
exports.saveSettings = wrap(async (req) => {
  const d = checkedGstin(pick(req.body, SETTING_KEYS));
  if (d.logo && (!/^data:image\/(png|jpeg|webp);base64,/.test(d.logo) || d.logo.length > 350000)) throw fail(400, "Logo must be a PNG, JPG or WebP under 250 KB");
  if (d.colors && Object.values(d.colors).some((c) => !/^#[0-9a-f]{6}$/i.test(c))) throw fail(400, "Invalid colour");
  if (d.prefs) d.prefs = Object.fromEntries(PREFS.filter((k) => typeof d.prefs[k] === "boolean").map((k) => [k, d.prefs[k]]));
  if (d.customFields) d.customFields = [...new Set((Array.isArray(d.customFields) ? d.customFields : []).map((x) => String(x).trim().slice(0, 60)).filter(Boolean))].slice(0, 10);
  await getSetting(req.org);
  return M.Setting.findOneAndUpdate({ org: req.org }, { $set: d }, { new: true, runValidators: true }).lean();
});

/* ---------- simple lists: customers, items, expenses, time ---------- */
const LISTS = {
  customers: { Model: M.Customer, keys: [], sort: { name: 1 } },
  items: { Model: M.Item, keys: ["name", "itemType", "description", "hsn", "unit", "rate", "taxPct"], sort: { name: 1 } },
  expenses: { Model: M.Expense, keys: ["date", "category", "vendor", "amount", "customer", "notes"], sort: { date: -1, _id: -1 }, billable: true },
  time: { Model: M.Time, keys: ["date", "project", "task", "hours", "rate", "customer"], sort: { date: -1, _id: -1 }, billable: true },
};
const listOf = (type) => { const l = LISTS[type]; if (!l) throw fail(404, "Not found"); return l; };
const clean = async (req, l) => {
  if (req.params.type === "customers") return cleanCustomer(req.body || {});
  const d = pick(req.body, l.keys);
  for (const k of ["rate", "taxPct", "amount", "hours"]) if (d[k] !== undefined && !(Number(d[k]) >= 0)) throw fail(400, "Numbers cannot be negative");
  if (l.billable) { d.customer = d.customer || null; await ownCustomer(req.org, d.customer); d.date = d.date || today(); }
  return d;
};
exports.list = wrap(async (req) => {
  const l = listOf(req.params.type);
  if (req.params.type === "customers") return customersWithBalances(req.org);
  let q = l.Model.find({ org: req.org }).sort(l.sort);
  if (l.billable) q = q.populate("customer", "name");
  return q.lean();
});
// Each customer with what they still owe, and how much of that is past its due date
const customersWithBalances = async (org) => {
  const [customers, invoices] = await Promise.all([
    M.Customer.find({ org }).sort({ name: 1 }).lean(),
    M.Doc.find({ org, kind: "invoices", status: "Sent" }).select("customer total paid dueDate kind status").lean(),
  ]);
  const sums = new Map();
  invoices.map(view).forEach((i) => {
    const key = String(i.customer);
    const s = sums.get(key) || { receivables: 0, overdue: 0 };
    s.receivables = r2(s.receivables + i.balance);
    if (i.display === "Overdue") s.overdue = r2(s.overdue + i.balance);
    sums.set(key, s);
  });
  return customers.map((c) => ({ ...c, receivables: 0, overdue: 0, ...sums.get(String(c._id)) }));
};

/* ---------- one customer: transactions, comments, active / inactive ---------- */
exports.customerOverview = wrap(async (req) => {
  const _id = oid(req.params.id);
  const customer = await M.Customer.findOne({ _id, org: req.org }).lean();
  if (!customer) throw fail(404, "Customer not found");
  const filter = { org: req.org, customer: _id };
  const [docs, payments, expenses, time] = await Promise.all([
    M.Doc.find(filter).select("-lines").sort({ date: -1, _id: -1 }).lean(),
    findPayments(filter),
    M.Expense.find(filter).sort({ date: -1 }).lean(),
    M.Time.find(filter).sort({ date: -1 }).lean(),
  ]);
  return { customer, docs: docs.map(view), payments, expenses, time };
});
exports.addComment = wrap(async (req) => {
  const text = String(req.body?.text || "").trim().slice(0, 2000);
  if (!text) throw fail(400, "Write a comment first");
  const r = await M.Customer.updateOne({ _id: oid(req.params.id), org: req.org }, { $push: { comments: { text } } });
  if (!r.matchedCount) throw fail(404, "Customer not found");
  return true;
});
exports.removeComment = wrap(async (req) => {
  await M.Customer.updateOne({ _id: oid(req.params.id), org: req.org }, { $pull: { comments: { _id: oid(req.params.commentId) } } });
  return true;
});
exports.setActive = wrap(async (req) => {
  const r = await M.Customer.updateOne({ _id: oid(req.params.id), org: req.org }, { $set: { inactive: req.body?.inactive === true } });
  if (!r.matchedCount) throw fail(404, "Customer not found");
  return true;
});

/* ---------- one item: where it was sold, active / inactive ---------- */
exports.itemOverview = wrap(async (req) => {
  const item = await M.Item.findOne({ _id: oid(req.params.id), org: req.org }).lean();
  if (!item) throw fail(404, "Item not found");
  // Lines saved before items were linked by id are matched by name
  const mine = (l) => String(l.item || "") === String(item._id) || (!l.item && l.name === item.name);
  const docs = await M.Doc.find({ org: req.org, $or: [{ "lines.item": item._id }, { lines: { $elemMatch: { name: item.name, item: null } } }] })
    .sort({ date: -1, _id: -1 }).populate("customer", "name").lean();
  return {
    item,
    docs: docs.map(({ lines, ...d }) => {
      const own = lines.filter(mine);
      return { ...view(d), qty: r2(own.reduce((s, l) => s + l.qty, 0)), amount: r2(own.reduce((s, l) => s + l.amount, 0)) };
    }),
  };
});
exports.setItemActive = wrap(async (req) => {
  const inactive = req.body?.inactive === true;
  const r = await M.Item.updateOne({ _id: oid(req.params.id), org: req.org }, { $set: { inactive }, $push: { history: { text: inactive ? "Marked as inactive" : "Marked as active" } } });
  if (!r.matchedCount) throw fail(404, "Item not found");
  return true;
});

exports.create = wrap(async (req) => {
  const l = listOf(req.params.type);
  const data = await clean(req, l);
  if (req.params.type === "items") data.history = [{ text: `Item created with a selling price of ${r2(data.rate)}` }];
  return l.Model.create({ ...data, org: req.org });
});
exports.update = wrap(async (req) => {
  const l = listOf(req.params.type);
  const filter = { _id: oid(req.params.id), org: req.org, ...(l.billable ? { invoice: null } : {}) };
  const change = { $set: await clean(req, l) };
  if (req.params.type === "items") {
    const before = await M.Item.findOne(filter).lean();
    const changed = before ? l.keys.filter((k) => change.$set[k] !== undefined && String(change.$set[k]) !== String(before[k] ?? "")) : [];
    const names = { name: "name", itemType: "type", description: "description", hsn: "HSN / SAC", unit: "unit", rate: "selling price", taxPct: "GST %" };
    if (changed.length) change.$push = { history: { text: `Updated ${changed.map((k) => names[k]).join(", ")}` } };
  }
  const row = await l.Model.findOneAndUpdate(filter, change, { new: true, runValidators: true });
  if (!row) throw fail(404, "Not found, or already invoiced");
  return row;
});
exports.remove = wrap(async (req) => {
  const l = listOf(req.params.type);
  const _id = oid(req.params.id);
  if (req.params.type === "customers") {
    const used = (await M.Doc.exists({ org: req.org, customer: _id })) || (await M.Expense.exists({ org: req.org, customer: _id })) || (await M.Time.exists({ org: req.org, customer: _id })) || (await M.Payment.exists({ org: req.org, customer: _id }));
    if (used) throw fail(409, "This customer has transactions and cannot be deleted");
  }
  const row = await l.Model.findOneAndDelete({ _id, org: req.org, ...(l.billable ? { invoice: null } : {}) });
  if (!row) throw fail(404, "Not found, or already invoiced");
  if (req.params.type === "customers") await M.File.deleteMany({ org: req.org, customer: _id });
  return true;
});

/* ---------- quotes, invoices, challans ---------- */
const KINDS = {
  quotes: { prefix: "QT", statuses: { Draft: ["Sent"], Sent: ["Accepted", "Declined"], Accepted: [], Declined: ["Sent"] } },
  invoices: { prefix: "INV", statuses: { Draft: ["Sent", "Void"], Sent: ["Void"], Void: [] } },
  challans: { prefix: "DC", statuses: { Draft: ["Open"], Open: ["Delivered", "Returned"], Delivered: ["Returned"], Returned: [] } },
};
const kindOf = (kind) => { const k = KINDS[kind]; if (!k) throw fail(404, "Not found"); return k; };
// format carries the person's own prefix and number of digits, when set
const formatNumber = (series, seq, format) => `${format?.prefix ?? `${series}-`}${String(seq).padStart(format?.pad || 6, "0")}`;
const nextNumber = async (org, series, format) => {
  const c = await M.Counter.findOneAndUpdate({ org, series }, { $inc: { seq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return formatNumber(series, c.seq, format);
};
// What the screen shows: payment state and overdue are worked out, never stored
const view = (d) => {
  const balance = r2(d.total - d.paid);
  let display = d.status;
  if (d.kind === "invoices" && d.status === "Sent") display = balance <= 0 ? "Paid" : d.dueDate && d.dueDate < today() ? "Overdue" : d.paid > 0 ? "Partially Paid" : "Sent";
  return { ...d, balance: d.status === "Void" ? 0 : balance, display };
};
const CHALLAN_TYPES = ["Job Work", "Supply on Approval", "Supply of Liquid Gas", "Others"];
const docData = async (org, body, kind) => {
  const customer = await ownCustomer(org, body.customer);
  if (!customer) throw fail(400, "Choose a customer");
  // A delivery challan carries no tax. Its lines keep their rate so an invoice made from it is taxed correctly.
  const challan = kind === "challans";
  const totals = calc(body.lines, body.discountPct, challan ? { adjustment: body.adjustment } : body);
  if (challan) {
    totals.total = r2(totals.total - totals.tax);
    totals.tax = 0;
    if (!CHALLAN_TYPES.includes(body.challanType)) throw fail(400, "Choose the challan type");
  }
  if (totals.total < 0) throw fail(400, "The total cannot be less than zero");
  if (!totals.lines.length) throw fail(400, "Add at least one item");
  const s = await getSetting(org);
  return {
    ...totals,
    challanType: challan ? body.challanType : "",
    customer: customer._id,
    date: body.date || today(),
    reference: String(body.reference || "").trim().slice(0, 100),
    subject: String(body.subject || "").trim().slice(0, 500),
    salesperson: String(body.salesperson || "").trim().slice(0, 100),
    project: String(body.project || "").trim().slice(0, 100),
    customFields: (Array.isArray(body.customFields) ? body.customFields : []).slice(0, 10)
      .map((x) => ({ label: String(x?.label || "").trim().slice(0, 60), value: String(x?.value || "").trim().slice(0, 300) }))
      .filter((x) => x.label && x.value),
    dueDate: body.dueDate || "",
    notes: String(body.notes || ""),
    terms: String(body.terms || ""),
    interState: !!(s.state && customer.state && s.state !== customer.state),
  };
};
const createDoc = async (org, kind, data) => {
  // An invoice without a due date gets one from the customer's payment terms
  let { dueDate } = data;
  if (kind === "invoices" && !dueDate) {
    const c = await M.Customer.findOne({ _id: data.customer, org }).select("paymentTerms").lean();
    const due = new Date(`${data.date}T00:00:00Z`);
    due.setUTCDate(due.getUTCDate() + (c?.paymentTerms || 0));
    if (!Number.isNaN(due.getTime())) dueDate = due.toISOString().slice(0, 10);
  }
  let number = String(data.number || "").trim().slice(0, 40);
  if (number) {
    if (await M.Doc.exists({ org, kind, number })) throw fail(409, `${number} is already used`);
  } else {
    const format = (await getSetting(org)).numbering?.[kind];
    do { number = await nextNumber(org, KINDS[kind].prefix, format); } while (await M.Doc.exists({ org, kind, number }));
  }
  return M.Doc.create({ ...data, dueDate, org, kind, number });
};
const findDoc = async (req) => {
  kindOf(req.params.kind);
  const d = await M.Doc.findOne({ _id: oid(req.params.id), org: req.org, kind: req.params.kind }).populate("customer").lean();
  if (!d) throw fail(404, "Not found");
  return d;
};

exports.docs = wrap(async (req) => {
  kindOf(req.params.kind);
  const rows = await M.Doc.find({ org: req.org, kind: req.params.kind }).select("-lines").sort({ date: -1, _id: -1 }).populate("customer", "name").lean();
  return rows.map(view);
});
exports.doc = wrap(async (req) => {
  const d = await findDoc(req);
  const linked = d.kind === "invoices" ? await M.Payment.find({ org: req.org, status: POSTED, $or: [{ invoice: d._id }, { "allocations.invoice": d._id }] }).sort({ date: 1 }).lean() : [];
  // Each one shows only the share that went to this invoice
  const payments = linked.map((p) => ({ ...p, amount: r2(allocationsOf(p).filter((a) => String(a.invoice) === String(d._id)).reduce((s, a) => s + a.amount + (a.tds || 0), 0)) }));
  return { ...view(d), payments };
});
exports.createDoc = wrap(async (req) => { kindOf(req.params.kind); return createDoc(req.org, req.params.kind, { ...(await docData(req.org, req.body, req.params.kind)), number: req.body.number }); });
// What the next automatic number will look like; nothing is reserved
exports.nextNumber = wrap(async (req) => {
  const payments = req.params.kind === "payments";
  const prefix = payments ? "PAY" : kindOf(req.params.kind).prefix;
  const c = await M.Counter.findOne({ org: req.org, series: prefix }).lean();
  const format = payments ? await paymentFormat(req.org) : (await getSetting(req.org)).numbering?.[req.params.kind];
  return formatNumber(prefix, (c?.seq || 0) + 1, format);
});
exports.saveNumbering = wrap(async (req) => {
  const series = req.params.kind === "payments" ? "PAY" : kindOf(req.params.kind).prefix;
  const manual = req.body?.manual === true;
  const format = { manual };
  if (!manual) {
    const prefix = String(req.body?.prefix ?? "").trim();
    const next = String(req.body?.next ?? "").trim();
    if (prefix.length > 20) throw fail(400, "The prefix is too long");
    if (!/^\d{1,9}$/.test(next) || Number(next) < 1) throw fail(400, "Next number must be digits, 1 or higher");
    Object.assign(format, { prefix, pad: next.length });
    await M.Counter.updateOne({ org: req.org, series }, { $set: { seq: Number(next) - 1 } }, { upsert: true });
  }
  await getSetting(req.org);
  await M.Setting.updateOne({ org: req.org }, { $set: { [`numbering.${req.params.kind}`]: format } });
  return true;
});
// Only drafts can be edited, so what the customer has received never changes underneath them
exports.updateDoc = wrap(async (req) => {
  kindOf(req.params.kind);
  const d = await M.Doc.findOneAndUpdate({ _id: oid(req.params.id), org: req.org, kind: req.params.kind, status: "Draft", paid: 0 }, { $set: await docData(req.org, req.body, req.params.kind) }, { new: true });
  if (!d) throw fail(409, "Only a draft can be edited");
  return d;
});
const release = (org, invoice) => Promise.all([M.Expense, M.Time].map((m) => m.updateMany({ org, invoice }, { $set: { invoice: null } })));
exports.removeDoc = wrap(async (req) => {
  kindOf(req.params.kind);
  const d = await M.Doc.findOneAndDelete({ _id: oid(req.params.id), org: req.org, kind: req.params.kind, status: "Draft", paid: 0 });
  if (!d) throw fail(409, "Only a draft can be deleted");
  await release(req.org, d._id);
  await M.File.deleteMany({ org: req.org, doc: d._id });
  // A quote or challan whose draft invoice is deleted can be converted again
  if (d.source) await M.Doc.updateOne({ _id: d.source, org: req.org, status: "Invoiced" }, [{ $set: { status: { $cond: [{ $eq: ["$kind", "quotes"] }, "Accepted", "Delivered"] } } }], { updatePipeline: true });
  return true;
});
exports.setStatus = wrap(async (req) => {
  const k = kindOf(req.params.kind);
  const to = String(req.body?.status || "");
  const from = Object.keys(k.statuses).filter((s) => k.statuses[s].includes(to));
  const d = await M.Doc.findOneAndUpdate(
    { _id: oid(req.params.id), org: req.org, kind: req.params.kind, status: { $in: from }, ...(to === "Void" ? { paid: 0 } : {}) },
    { $set: { status: to } }, { new: true },
  );
  if (!d) throw fail(409, to === "Void" ? "Remove the payments before voiding" : "That change is not allowed now");
  if (to === "Void") await release(req.org, d._id);
  return d;
});
// Quote or challan -> draft invoice. The status is claimed first so two clicks cannot make two invoices.
exports.convert = wrap(async (req) => {
  const src = await findDoc(req);
  if (src.kind === "invoices") throw fail(400, "Already an invoice");
  const claimed = await M.Doc.findOneAndUpdate({ _id: src._id, org: req.org, status: { $nin: ["Invoiced", "Declined", "Returned"] } }, { $set: { status: "Invoiced" } });
  if (!claimed) throw fail(409, "This cannot be converted");
  try {
    const data = pick(src, ["reference", "subject", "salesperson", "project", "lines", "discountPct", "subTotal", "discount", "tax", "adjustment", "deductType", "deductRate", "deductAmount", "total", "interState", "notes", "terms", "customFields"]);
    // Worked out again so that a challan, which carries no tax, becomes a taxed invoice
    const { lines, ...totals } = calc(src.lines, src.discountPct, src);
    Object.assign(data, totals, { lines });
    return await createDoc(req.org, "invoices", { ...data, customer: src.customer._id, date: today(), source: src._id });
  } catch (e) {
    await M.Doc.updateOne({ _id: src._id }, { $set: { status: claimed.status } });
    throw e;
  }
});

// Unbilled time or expenses of one customer -> one draft invoice
exports.bill = wrap(async (req) => {
  const l = listOf(req.params.type);
  if (!l.billable) throw fail(404, "Not found");
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(oid);
  const rows = await l.Model.find({ _id: { $in: ids }, org: req.org, invoice: null }).lean();
  if (!rows.length || rows.length !== ids.length) throw fail(409, "Some rows are already invoiced. Refresh and try again.");
  const customer = String(rows[0].customer || "");
  if (!customer || rows.some((r) => String(r.customer) !== customer)) throw fail(400, "Choose rows of a single customer");
  const lines = rows.map((r) => (req.params.type === "time"
    ? { name: r.project, description: [r.task, r.date].filter(Boolean).join(" · "), qty: r.hours, rate: r.rate }
    : { name: r.category, description: [r.vendor, r.date].filter(Boolean).join(" · "), qty: 1, rate: r.amount }));
  const invoiceId = new mongoose.Types.ObjectId();
  const claim = await l.Model.updateMany({ _id: { $in: ids }, org: req.org, invoice: null }, { $set: { invoice: invoiceId } });
  try {
    if (claim.modifiedCount !== rows.length) throw fail(409, "Some rows were just invoiced. Refresh and try again.");
    return await createDoc(req.org, "invoices", { _id: invoiceId, ...(await docData(req.org, { customer, lines }, "invoices")) });
  } catch (e) {
    await release(req.org, invoiceId);
    throw e;
  }
});

/* ---------- payments ---------- */
const MODES = ["Cash", "Bank Transfer", "UPI", "Cheque", "Card"];
const POSTED = { $nin: ["Draft", "Void"] }; // what counts as money received
const allocationsOf = (p) => (p.allocations?.length ? p.allocations : p.invoice ? [{ invoice: p.invoice, amount: p.amount, tds: 0, date: p.date }] : []);
const WITH_NAMES = [{ path: "customer", select: "name email" }, { path: "allocations.invoice", select: "number date total" }, { path: "invoice", select: "number date total" }];
const paymentView = (p) => {
  const allocations = allocationsOf(p);
  const status = p.status || "Paid";
  const applied = r2(allocations.reduce((s, a) => s + a.amount, 0));
  return { ...p, allocations, status, applied, unused: status === "Paid" ? r2(p.amount - applied) : 0, invoiceNumbers: allocations.map((a) => a.invoice?.number).filter(Boolean).join(", ") };
};
const findPayments = async (filter) => (await M.Payment.find(filter).sort({ date: -1, _id: -1 }).populate(WITH_NAMES).lean()).map(paymentView);

// Takes the money off the invoices one by one, each step refusing to go past the balance; undone if any fails
const shift = (org, invoice, by) => M.Doc.updateOne({ _id: invoice, org }, [{ $set: { paid: { $max: [0, { $round: [{ $add: ["$paid", by] }, 2] }] } } }], { updatePipeline: true });
const unapply = (org, allocations) => Promise.all(allocations.map((a) => shift(org, a.invoice, -r2(a.amount + (a.tds || 0)))));
const apply = async (org, allocations) => {
  const done = [];
  for (const a of allocations) {
    const value = r2(a.amount + (a.tds || 0));
    const inv = await M.Doc.findOneAndUpdate(
      { _id: a.invoice, org, kind: "invoices", status: { $ne: "Void" }, $expr: { $lte: [{ $add: ["$paid", value] }, { $add: ["$total", 0.001] }] } },
      [{ $set: { paid: { $round: [{ $add: ["$paid", value] }, 2] }, status: "Sent" } }],
      { new: true, updatePipeline: true },
    );
    if (!inv) {
      await unapply(org, done);
      throw fail(409, "An amount is more than the balance due on its invoice");
    }
    done.push(a);
  }
};

const paymentData = async (org, body) => {
  if (!body?.customer) throw fail(400, "Choose a customer");
  await ownCustomer(org, body.customer);
  const amount = r2(body.amount);
  if (!(amount > 0)) throw fail(400, "Enter the amount received");
  const bankCharges = r2(body.bankCharges || 0);
  if (!(bankCharges >= 0) || bankCharges > amount) throw fail(400, "Bank charges cannot be more than the amount received");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : today();
  const tds = body.tds === true;
  const allocations = [];
  for (const row of Array.isArray(body.allocations) ? body.allocations : []) {
    const a = { invoice: oid(row.invoice), amount: r2(row.amount || 0), tds: tds ? r2(row.tds || 0) : 0, date: /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : date };
    if (!(a.amount >= 0) || !(a.tds >= 0)) throw fail(400, "Amounts cannot be negative");
    if (!a.amount && !a.tds) continue;
    if (allocations.some((x) => x.invoice === a.invoice)) throw fail(400, "An invoice is listed twice");
    const inv = await M.Doc.findOne({ _id: a.invoice, org, kind: "invoices", customer: body.customer, status: { $ne: "Void" } }).select("number total paid").lean();
    if (!inv) throw fail(400, "Choose invoices of this customer");
    if (r2(a.amount + a.tds) > r2(inv.total - inv.paid)) throw fail(409, `Amount is more than the balance due on ${inv.number}`);
    allocations.push(a);
  }
  if (r2(allocations.reduce((s, a) => s + a.amount, 0)) > amount) throw fail(400, "The amount applied to invoices is more than the amount received");
  return {
    customer: body.customer, amount, bankCharges, date, tds, allocations,
    mode: MODES.includes(body.mode) ? body.mode : "Cash", reference: String(body.reference || "").slice(0, 100), notes: String(body.notes || "").slice(0, 2000),
  };
};
const PAY_FORMAT = { prefix: "", pad: 1 };
const paymentFormat = async (org) => (await getSetting(org)).numbering?.payments || PAY_FORMAT;
const paymentNumber = async (org, asked, self) => {
  const taken = (number) => M.Payment.exists({ org, number, ...(self ? { _id: { $ne: self } } : {}) });
  const own = String(asked || "").trim().slice(0, 40);
  if (own) {
    if (await taken(own)) throw fail(409, `Payment ${own} already exists`);
    return own;
  }
  const format = await paymentFormat(org);
  if (format.manual) throw fail(400, "Enter the payment number");
  let number;
  do { number = await nextNumber(org, "PAY", format); } while (await taken(number));
  return number;
};
// Draft -> Paid. The status is claimed first so two clicks cannot apply the money twice.
const post = async (org, _id) => {
  const p = await M.Payment.findOneAndUpdate({ _id, org, status: "Draft" }, { $set: { status: "Paid" } }, { new: true }).lean();
  if (!p) throw fail(409, "Only a draft can be marked as paid");
  try {
    await apply(org, p.allocations);
  } catch (e) {
    await M.Payment.updateOne({ _id, org }, { $set: { status: "Draft" } });
    throw e;
  }
};

exports.payments = wrap(async (req) => findPayments({ org: req.org }));
exports.payment = wrap(async (req) => {
  const [p] = await findPayments({ _id: oid(req.params.id), org: req.org });
  if (!p) throw fail(404, "Payment not found");
  return p;
});
exports.addPayment = wrap(async (req) => {
  const data = await paymentData(req.org, req.body);
  const p = await M.Payment.create({ ...data, org: req.org, number: await paymentNumber(req.org, req.body.number), status: "Draft" });
  if (req.body.status !== "Draft") {
    try {
      await post(req.org, p._id);
    } catch (e) {
      await M.Payment.deleteOne({ _id: p._id });
      throw e;
    }
  }
  return { _id: p._id };
});
// Only drafts can be edited; a paid one is voided or deleted and entered again
exports.updatePayment = wrap(async (req) => {
  const _id = oid(req.params.id);
  const data = await paymentData(req.org, req.body);
  data.number = await paymentNumber(req.org, req.body.number, _id);
  const p = await M.Payment.findOneAndUpdate({ _id, org: req.org, status: "Draft" }, { $set: data }, { new: true });
  if (!p) throw fail(409, "Only a draft can be edited");
  if (req.body.status !== "Draft") await post(req.org, _id);
  return { _id };
});
exports.markPaid = wrap(async (req) => { await post(req.org, oid(req.params.id)); return true; });
exports.voidPayment = wrap(async (req) => {
  const p = await M.Payment.findOneAndUpdate({ _id: oid(req.params.id), org: req.org, status: POSTED }, { $set: { status: "Void" } }).lean();
  if (!p) throw fail(409, "Only a paid payment can be voided");
  await unapply(req.org, allocationsOf(p));
  return true;
});
exports.removePayment = wrap(async (req) => {
  const p = await M.Payment.findOneAndDelete({ _id: oid(req.params.id), org: req.org }).lean();
  if (!p) throw fail(404, "Payment not found");
  if (!["Draft", "Void"].includes(p.status)) await unapply(req.org, allocationsOf(p));
  await M.File.deleteMany({ org: req.org, payment: p._id });
  return true;
});

/* ---------- reports (also feeds Home) ---------- */
exports.reports = wrap(async (req) => {
  const from = String(req.query.from || "0000-00-00");
  const to = String(req.query.to || "9999-99-99");
  const within = (d) => d >= from && d <= to;
  const [invoices, payments, expenses] = await Promise.all([
    M.Doc.find({ org: req.org, kind: "invoices", status: "Sent" }).populate("customer", "name").lean(),
    M.Payment.find({ org: req.org, status: POSTED }).lean(),
    M.Expense.find({ org: req.org }).lean(),
  ]);
  const group = (rows, key, val) => {
    const m = new Map();
    rows.forEach((r) => m.set(key(r), r2((m.get(key(r)) || 0) + val(r))));
    return [...m].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  };
  const open = invoices.map(view).filter((i) => i.balance > 0);
  const age = (i) => {
    const days = i.dueDate ? Math.floor((new Date(today()) - new Date(i.dueDate)) / 86400000) : 0;
    return days <= 0 ? "Current" : days <= 30 ? "1-30 days overdue" : days <= 60 ? "31-60 days overdue" : "60+ days overdue";
  };
  const sales = invoices.filter((i) => within(i.date));
  return {
    totals: {
      sales: r2(sales.reduce((s, i) => s + i.total, 0)),
      received: r2(payments.filter((p) => within(p.date)).reduce((s, p) => s + p.amount, 0)),
      expenses: r2(expenses.filter((e) => within(e.date)).reduce((s, e) => s + e.amount, 0)),
      receivable: r2(open.reduce((s, i) => s + i.balance, 0)),
      overdue: r2(open.filter((i) => i.display === "Overdue").reduce((s, i) => s + i.balance, 0)),
    },
    "Sales by customer": group(sales, (i) => i.customer?.name || "Unknown", (i) => i.total),
    "Sales by item": group(sales.flatMap((i) => i.lines), (l) => l.name, (l) => l.amount),
    "Receivables aging": group(open, age, (i) => i.balance),
    "Payments by mode": group(payments.filter((p) => within(p.date)), (p) => p.mode, (p) => p.amount),
    "Expenses by category": group(expenses.filter((e) => within(e.date)), (e) => e.category, (e) => e.amount),
  };
});

/* ---------- attachments of a customer or a document (max 3, 10 MB each) ---------- */
const MAX_FILES = 3;
const fileOwner = (req) => {
  if (req.params.pid) {
    const pid = oid(req.params.pid);
    return { Model: M.Payment, filter: { _id: pid, org: req.org }, field: "attachments", link: { payment: pid } };
  }
  const _id = oid(req.params.id);
  if (!req.params.kind) return { Model: M.Customer, filter: { _id, org: req.org }, field: "documents", link: { customer: _id } };
  kindOf(req.params.kind);
  return { Model: M.Doc, filter: { _id, org: req.org, kind: req.params.kind }, field: "attachments", link: { doc: _id } };
};
exports.addDocument = wrap(async (req) => {
  const o = fileOwner(req);
  if (!req.file) throw fail(400, "Choose a file");
  if (!(await o.Model.exists(o.filter))) throw fail(404, "Not found");
  const fileId = new mongoose.Types.ObjectId();
  const meta = { _id: fileId, name: req.file.originalname.slice(0, 200), size: req.file.size };
  // Takes a slot only while fewer than three are used, so parallel uploads cannot pass the limit
  const claimed = await o.Model.updateOne({ ...o.filter, [`${o.field}.${MAX_FILES - 1}`]: { $exists: false } }, { $push: { [o.field]: meta } });
  if (!claimed.modifiedCount) throw fail(409, "A maximum of 3 files is allowed");
  try {
    await M.File.create({ ...meta, ...o.link, org: req.org, data: req.file.buffer });
  } catch (e) {
    await o.Model.updateOne(o.filter, { $pull: { [o.field]: { _id: fileId } } });
    throw e;
  }
  return meta;
});
exports.getDocument = async (req, res) => {
  try {
    const f = await M.File.findOne({ _id: oid(req.params.fileId), ...fileOwner(req).link, org: req.org });
    if (!f) return res.status(404).json({ success: false, message: "File not found" });
    res.attachment(f.name);
    res.set({ "Content-Type": "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.send(f.data);
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: "Could not download the file" });
  }
};
exports.removeDocument = wrap(async (req) => {
  const o = fileOwner(req);
  const _id = oid(req.params.fileId);
  const f = await M.File.findOneAndDelete({ _id, ...o.link, org: req.org });
  if (!f) throw fail(404, "File not found");
  await o.Model.updateOne(o.filter, { $pull: { [o.field]: { _id } } });
  return true;
});

/* ---------- home dashboard ---------- */
const shiftDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const total = (rows, val) => r2(rows.reduce((s, r) => s + val(r), 0));

exports.dashboard = wrap(async (req) => {
  const now = today();
  const [year, month] = now.split("-").map(Number);
  const fiscal = month >= 4 ? year : year - 1; // the Indian fiscal year starts on 1 April
  const fy = req.query.fy === "previous" ? fiscal - 1 : fiscal;
  const [docs, payments, expenses, time, customers] = await Promise.all([
    M.Doc.find({ org: req.org }).select("-lines").populate("customer", "name").lean(),
    findPayments({ org: req.org, status: POSTED }),
    M.Expense.find({ org: req.org }).lean(),
    M.Time.find({ org: req.org }).lean(),
    M.Customer.find({ org: req.org }).select("name createdAt").lean(),
  ]);
  const sales = docs.filter((d) => d.kind === "invoices" && d.status === "Sent").map(view);
  const open = sales.filter((i) => i.balance > 0);
  const late = (i) => (i.dueDate && i.dueDate < now ? Math.round((new Date(now) - new Date(i.dueDate)) / 86400000) : 0);
  const bucket = (min, max) => total(open.filter((i) => late(i) >= min && late(i) <= max), (i) => i.balance);

  const months = Array.from({ length: 12 }, (_, i) => {
    const m = ((3 + i) % 12) + 1;
    const key = `${m >= 4 ? fy : fy + 1}-${String(m).padStart(2, "0")}`;
    const inMonth = (r) => String(r.date).startsWith(key);
    return { key, sales: total(sales.filter(inMonth), (r) => r.total), receipts: total(payments.filter(inMonth), (r) => r.amount), expenses: total(expenses.filter(inMonth), (r) => r.amount) };
  });
  const inYear = (r) => r.date >= `${fy}-04-01` && r.date <= `${fy + 1}-03-31`;

  const categories = new Map();
  expenses.filter(inYear).forEach((e) => categories.set(e.category, r2((categories.get(e.category) || 0) + e.amount)));
  const projects = new Map();
  time.forEach((t) => {
    const p = projects.get(t.project) || { name: t.project, hours: 0, unbilled: 0 };
    p.hours = r2(p.hours + t.hours);
    if (!t.invoice) p.unbilled = r2(p.unbilled + t.hours * t.rate);
    projects.set(t.project, p);
  });

  const weekStart = shiftDays(now, -((new Date(`${now}T00:00:00Z`).getUTCDay() + 6) % 7)); // Monday
  const quarter = `${year}-${String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
  const periods = [["Today", now], ["This Week", weekStart], ["This Month", `${now.slice(0, 7)}-01`], ["This Quarter", quarter], ["This Year", `${fiscal}-04-01`]].map(([name, from]) => {
    const within = (r) => r.date >= from && r.date <= now;
    return { name, sales: total(sales.filter(within), (r) => r.total), receipts: total(payments.filter(within), (r) => r.amount), due: total(sales.filter(within), (r) => r.balance) };
  });

  const KIND = { quotes: "Quote", invoices: "Invoice", challans: "Delivery challan" };
  const updates = [
    ...docs.map((d) => ({ _id: d._id, at: d.createdAt, text: `${KIND[d.kind]} ${d.number} created for ${d.customer?.name || "a customer"}`, amount: d.total, path: `${d.kind}/${d._id}` })),
    ...payments.map((p) => ({ _id: p._id, at: p.createdAt, text: `Payment received${p.invoiceNumbers ? ` for ${p.invoiceNumbers}` : ""}`, amount: p.amount, path: `payments/${p._id}` })),
    ...customers.map((c) => ({ _id: c._id, at: c.createdAt, text: `Customer ${c.name} added`, path: `customers/${c._id}` })),
  ].sort((a, b) => b.at - a.at).slice(0, 20);

  return {
    receivables: { total: total(open, (i) => i.balance), current: total(open.filter((i) => late(i) === 0), (i) => i.balance), overdue: [["1-15 Days", bucket(1, 15)], ["16-30 Days", bucket(16, 30)], ["31-45 Days", bucket(31, 45)], ["Above 45 days", bucket(46, Infinity)]] },
    fy,
    months,
    topExpenses: [...categories].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 5),
    projects: [...projects.values()].sort((a, b) => b.unbilled - a.unbilled).slice(0, 5),
    periods,
    updates,
  };
});
