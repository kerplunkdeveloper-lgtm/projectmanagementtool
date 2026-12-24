// Invoice SaaS module (slice 5): retainers, i.e. advance payments kept as a balance on the customer and applied to invoices later.
const Invoice = require("../models/Invoice");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceRetainer = require("../models/InvoiceRetainer");
const InvoiceCounter = require("../models/InvoiceCounter");
const calc = require("../utils/invoiceCalc");
const { handle, fail, isId, oid, esc, str, toDate, startOfDay, act, getSettings, shape: shapeInvoice } = require("./invoiceController").shared;

const { r2 } = calc;
const MODES = ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Online", "Other"];

const state = (r) => {
  const o = r.toObject ? r.toObject() : r;
  const balance = Math.max(0, r2(o.amount - (o.applied || 0) - (o.refunded || 0)));
  return { ...o, balance };
};
// Is there still `amount` left on the retainer? (as a Mongo expression, so the check and the update are one step)
const fits = (amount) => ({ $lte: [{ $add: [{ $ifNull: ["$applied", 0] }, { $ifNull: ["$refunded", 0] }, amount] }, { $add: ["$amount", 0.004] }] });

exports.listRetainers = handle(async (req, res) => {
  const q = { org: req.org };
  if (["Open", "Closed", "Void"].includes(req.query.status)) q.status = req.query.status;
  if (isId(req.query.customer)) q.customer = req.query.customer;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ number: re }, { customerName: re }, { reference: re }];
  }
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [list, total, agg] = await Promise.all([
    InvoiceRetainer.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-activity").lean(),
    InvoiceRetainer.countDocuments(q),
    InvoiceRetainer.aggregate([{ $match: { org: req.org, status: "Open" } }, { $group: { _id: null, held: { $sum: { $subtract: ["$amount", { $add: [{ $ifNull: ["$applied", 0] }, { $ifNull: ["$refunded", 0] }] }] } } } }]),
  ]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list.map(state), held: r2(agg[0]?.held || 0) });
});

const load = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const r = await InvoiceRetainer.findOne({ _id: req.params.id, org: req.org });
  if (!r) { fail(res, 404, "Advance not found"); return null; }
  return r;
};

exports.getRetainer = handle(async (req, res) => {
  const r = await load(req, res);
  if (r) res.json({ success: true, data: state(r) });
});

exports.createRetainer = handle(async (req, res) => {
  const b = req.body || {};
  if (!isId(b.customer)) return fail(res, 400, "Choose a customer");
  const cust = await InvoiceCustomer.findOne({ _id: b.customer, org: req.org }).select("displayName").lean();
  if (!cust) return fail(res, 400, "Customer not found");
  const amount = r2(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the amount received");
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return fail(res, 400, "Date is not valid");
  if (startOfDay(date) > startOfDay()) return fail(res, 400, "Date cannot be in the future");
  const settings = await getSettings(req.org);
  const seq = await InvoiceCounter.next(req.org, "retainer");
  const r = await InvoiceRetainer.create({
    org: req.org, number: `${settings.retainerPrefix}${String(seq).padStart(5, "0")}`, seq, customer: cust._id, customerName: cust.displayName, date, amount,
    mode: MODES.includes(b.mode) ? b.mode : "UPI", reference: str(b.reference), notes: str(b.notes), createdBy: req.user._id, activity: [act(req, "Received", amount.toFixed(2))],
  });
  res.status(201).json({ success: true, data: state(r) });
});

const closeIfUsed = async (id) => {
  const r = await InvoiceRetainer.findById(id);
  if (r && r.status === "Open" && r2(r.amount - r.applied - r.refunded) <= 0.004) { r.status = "Closed"; await r.save(); }
  return r;
};

exports.applyRetainer = handle(async (req, res) => {
  const r = await load(req, res);
  if (!r) return;
  if (r.status !== "Open") return fail(res, 409, "Only an open advance can be applied");
  const amount = r2(Number(req.body?.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the amount to apply");
  if (!isId(req.body?.invoice)) return fail(res, 400, "Choose an invoice");
  const inv = await Invoice.findOne({ _id: req.body.invoice, org: req.org });
  if (!inv || inv.status !== "Sent") return fail(res, 400, "Choose an issued invoice");
  if (String(inv.customer) !== String(r.customer)) return fail(res, 400, "The invoice belongs to a different customer");
  const balance = calc.payState(inv).balance;
  if (amount > balance + 0.004) return fail(res, 400, `Amount is more than the invoice balance (${balance.toFixed(2)})`);

  const at = new Date();
  // Step 1: take it from the advance, only if enough is left
  const took = await InvoiceRetainer.findOneAndUpdate(
    { _id: r._id, org: req.org, status: "Open", $expr: fits(amount) },
    { $inc: { applied: amount }, $push: { allocations: { invoice: inv._id, invoiceNumber: inv.number, amount, at } } },
    { new: true }
  );
  if (!took) return fail(res, 400, `Amount is more than the advance left (${state(r).balance.toFixed(2)})`);
  // Step 2: give it to the invoice, only if its balance still allows it
  const gave = await Invoice.findOneAndUpdate(
    { _id: inv._id, org: req.org, status: "Sent", $expr: { $lte: [{ $add: [{ $ifNull: ["$amountPaid", 0] }, { $ifNull: ["$creditApplied", 0] }, { $ifNull: ["$writeOff.amount", 0] }, amount] }, { $add: ["$totals.payable", 0.004] }] } },
    { $inc: { creditApplied: amount }, $push: { activity: act(req, "Advance applied", `${amount.toFixed(2)} from ${r.number}`) } },
    { new: true }
  );
  if (!gave) {
    await InvoiceRetainer.updateOne({ _id: r._id }, { $inc: { applied: -amount }, $pull: { allocations: { invoice: inv._id, at } } });
    return fail(res, 400, "The invoice balance changed. Please try again.");
  }
  took.activity.push(act(req, "Applied", `${amount.toFixed(2)} to ${inv.number}`));
  await took.save();
  const done = await closeIfUsed(r._id);
  res.json({ success: true, data: { retainer: state(done), invoice: shapeInvoice(gave) } });
});

exports.refundRetainer = handle(async (req, res) => {
  const r = await load(req, res);
  if (!r) return;
  if (r.status !== "Open") return fail(res, 409, "Only an open advance can be refunded");
  const b = req.body || {};
  const amount = r2(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the refund amount");
  const date = b.date ? toDate(b.date) : new Date();
  if (!date || startOfDay(date) > startOfDay()) return fail(res, 400, "Refund date is not valid");
  const took = await InvoiceRetainer.findOneAndUpdate(
    { _id: r._id, org: req.org, status: "Open", $expr: fits(amount) },
    { $inc: { refunded: amount }, $push: { refunds: { amount, date, mode: MODES.includes(b.mode) ? b.mode : "Bank Transfer", reference: str(b.reference) }, activity: act(req, "Refunded", amount.toFixed(2)) } },
    { new: true }
  );
  if (!took) return fail(res, 400, `Amount is more than the advance left (${state(r).balance.toFixed(2)})`);
  res.json({ success: true, data: state(await closeIfUsed(r._id)) });
});

exports.voidRetainer = handle(async (req, res) => {
  const r = await load(req, res);
  if (!r) return;
  const reason = str(req.body?.reason);
  if (r.status !== "Open") return fail(res, 409, "Only an open advance can be voided");
  if (!reason) return fail(res, 400, "Enter the reason");
  if (r.applied > 0 || r.refunded > 0) return fail(res, 409, "Part of this advance is already used or refunded, so it cannot be voided");
  const done = await InvoiceRetainer.findOneAndUpdate({ _id: r._id, org: req.org, status: "Open", applied: { $lte: 0 }, refunded: { $lte: 0 } }, { $set: { status: "Void", voidedAt: new Date(), voidReason: reason }, $push: { activity: act(req, "Voided", reason) } }, { new: true });
  if (!done) return fail(res, 409, "This advance changed. Refresh and try again.");
  res.json({ success: true, data: state(done) });
});

// Open advances of one customer, for the "use advance" picker
exports.customerAdvances = handle(async (req, res) => {
  if (!isId(req.params.customer)) return fail(res, 400, "Invalid id");
  const list = await InvoiceRetainer.find({ org: req.org, customer: oid(req.params.customer), status: "Open" }).sort({ date: 1 }).select("number date amount applied refunded").lean();
  res.json({ success: true, data: list.map(state) });
});
