// Invoice SaaS slice 2: quotes, credit notes and recurring invoices.
// Same rules as the invoice controller: everything is scoped to req.org and every amount is worked out on the server.
const Invoice = require("../models/Invoice");
const InvoiceQuote = require("../models/InvoiceQuote");
const InvoiceCreditNote = require("../models/InvoiceCreditNote");
const InvoiceRecurring = require("../models/InvoiceRecurring");
const InvoiceCounter = require("../models/InvoiceCounter");
const calc = require("../utils/invoiceCalc");
const rec = require("../utils/invoiceRecurring");
const { shared } = require("./invoiceController");

const { handle, fail, isId, esc, str, toDate, startOfDay, act, getSettings, prepare, issue, shape: shapeInvoice } = shared;
const { r2 } = calc;
const MODES = ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Other"];

const supplierSnapshot = (s) => ({
  businessName: s.businessName, gstin: s.gstin, pan: s.pan, state: s.state, address: s.address, city: s.city, pincode: s.pincode,
  phone: s.phone, email: s.email, bank: s.toObject().bank, lutNumber: s.lutNumber, signatureName: s.signatureName,
});

// Gives a quote or credit note its number from its own series, and freezes who issued it
const stamp = async (req, doc, settings, series, prefix) => {
  if (!settings.businessName) return "Add your business name in Settings before issuing a document";
  const seq = await InvoiceCounter.next(req.org, series);
  doc.seq = seq;
  doc.number = `${prefix}${String(seq).padStart(5, "0")}`;
  doc.issuedAt = new Date();
  doc.supplier = supplierSnapshot(settings);
  return null;
};

const pageOf = (req) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  return { limit, page, skip: (page - 1) * limit };
};
const LIST_HIDE = "-lines -activity -taxSummary -supplier -customerInfo";
const load = (Model) => async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const doc = await Model.findOne({ _id: req.params.id, org: req.org });
  if (!doc) { fail(res, 404, "Not found"); return null; }
  return doc;
};
const dateRange = (q) => {
  const from = q.from && toDate(q.from);
  const to = q.to && toDate(q.to);
  return from || to ? { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } : null;
};
const sharedVia = (v) => (["Email", "WhatsApp", "Download", "Print"].includes(v) ? v : "Shared");

// ───────────────────────── quotes ─────────────────────────
const quoteState = (q, today = new Date()) => {
  const o = q.toObject ? q.toObject() : q;
  const expired = o.status === "Sent" && startOfDay(o.expiryDate) < startOfDay(today);
  return { ...o, displayStatus: expired ? "Expired" : o.status, expired };
};

// The invoice form sends a due date; a quote has an expiry date, so it is mapped onto the same checks
const quoteInput = (b, settings) => {
  const date = b.date ? toDate(b.date) : new Date();
  const expiry = b.expiryDate ? toDate(b.expiryDate) : date ? calc.dueDateFrom(date, settings.quoteValidDays) : null;
  return { ...b, dueDate: expiry, paymentTermsDays: 0, tdsPercent: 0, orderNumber: b.referenceNumber };
};
const quoteFields = (p) => {
  const f = { ...p.fields, expiryDate: p.fields.dueDate, referenceNumber: p.fields.orderNumber };
  delete f.dueDate; delete f.paymentTermsDays; delete f.orderNumber; delete f.tdsPercent;
  return f;
};
const prepQuote = async (req, b) => {
  const settings = await getSettings(req.org);
  const p = await prepare(req, quoteInput(b, settings), { strict: true });
  if (p.error) return { error: p.error.replace("Due date cannot be before the invoice date", "Expiry date cannot be before the quote date").replace("Due date", "Expiry date") };
  return { p, settings };
};
const loadQuote = load(InvoiceQuote);

exports.listQuotes = handle(async (req, res) => {
  const q = { org: req.org };
  const f = String(req.query.status || "all");
  const today = startOfDay();
  if (["Draft", "Accepted", "Declined", "Invoiced"].includes(f)) q.status = f;
  else if (f === "Sent") { q.status = "Sent"; q.expiryDate = { $gte: today }; }
  else if (f === "Expired") { q.status = "Sent"; q.expiryDate = { $lt: today }; }
  if (isId(req.query.customer)) q.customer = req.query.customer;
  const range = dateRange(req.query);
  if (range) q.date = range;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ number: re }, { customerName: re }, { referenceNumber: re }];
  }
  const { limit, page, skip } = pageOf(req);
  const [list, total] = await Promise.all([InvoiceQuote.find(q).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit).select(LIST_HIDE).lean(), InvoiceQuote.countDocuments(q)]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list.map((d) => quoteState(d)) });
});

exports.createQuote = handle(async (req, res) => {
  const { error, p, settings } = await prepQuote(req, req.body || {});
  if (error) return fail(res, 400, error);
  const doc = new InvoiceQuote({ ...quoteFields(p), org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created")] });
  await doc.validate();
  if (req.body.send) {
    const err = await stamp(req, doc, settings, "quote", settings.quotePrefix);
    if (err) return fail(res, 400, err);
    doc.status = "Sent";
    doc.activity.push(act(req, "Sent", doc.number));
  }
  await doc.save();
  res.status(201).json({ success: true, data: quoteState(doc) });
});

exports.getQuote = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  const data = quoteState(doc);
  if (doc.status === "Draft") data.supplier = supplierSnapshot(await getSettings(req.org));
  res.json({ success: true, data });
});

exports.updateQuote = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  if (!["Draft", "Sent"].includes(doc.status)) return fail(res, 409, `A quote that is ${doc.status.toLowerCase()} cannot be edited`);
  const { error, p } = await prepQuote(req, req.body || {});
  if (error) return fail(res, 400, error);
  doc.set(quoteFields(p));
  doc.activity.push(act(req, "Edited"));
  await doc.save();
  res.json({ success: true, data: quoteState(doc) });
});

exports.sendQuote = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  if (doc.status !== "Draft") return fail(res, 409, "Only a draft can be sent");
  if (startOfDay(doc.expiryDate) < startOfDay()) return fail(res, 400, "The expiry date has passed. Edit the quote first.");
  const settings = await getSettings(req.org);
  const err = await stamp(req, doc, settings, "quote", settings.quotePrefix);
  if (err) return fail(res, 400, err);
  doc.status = "Sent";
  doc.activity.push(act(req, "Sent", doc.number));
  await doc.save();
  res.json({ success: true, data: quoteState(doc) });
});

// Records that the quote was shared by email, WhatsApp or print
exports.quoteShared = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  if (doc.status === "Draft") return fail(res, 409, "Send the quote first");
  doc.activity.push(act(req, `Shared by ${sharedVia(req.body?.via)}`));
  await doc.save();
  res.json({ success: true });
});

exports.decideQuote = (decision) => handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  if (doc.status !== "Sent") return fail(res, 409, "Only a sent quote can be accepted or declined");
  if (decision === "Accepted" && startOfDay(doc.expiryDate) < startOfDay()) return fail(res, 409, "This quote has expired. Edit the expiry date to accept it.");
  const reason = str(req.body?.reason);
  if (decision === "Declined" && !reason) return fail(res, 400, "Enter the reason the customer declined");
  doc.status = decision;
  doc.decidedAt = new Date();
  if (decision === "Declined") doc.declineReason = reason;
  doc.activity.push(act(req, decision, reason));
  await doc.save();
  res.json({ success: true, data: quoteState(doc) });
});

// Turns a quote into a DRAFT invoice. The quote is claimed first, so two clicks can never make two invoices.
exports.convertQuote = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const prev = await InvoiceQuote.findOne({ _id: req.params.id, org: req.org }).select("status").lean();
  if (!prev) return fail(res, 404, "Quote not found");
  const claimed = await InvoiceQuote.findOneAndUpdate({ _id: req.params.id, org: req.org, status: { $in: ["Sent", "Accepted"] } }, { $set: { status: "Invoiced" } }, { new: true });
  if (!claimed) return fail(res, 409, prev.status === "Invoiced" ? "This quote is already converted to an invoice" : "Send the quote before converting it. A declined quote cannot be converted.");
  try {
    const q = claimed.toObject();
    const p = await prepare(req, {
      customer: String(q.customer), date: new Date(), orderNumber: q.referenceNumber || q.number, salesperson: q.salesperson, placeOfSupply: q.placeOfSupply, gstTreatment: q.gstTreatment,
      discountType: q.discountType, discountValue: q.discountValue, shipping: q.shipping, adjustment: q.adjustment, roundOff: q.roundOff, notes: q.notes, terms: q.terms,
      lines: q.lines.map((l) => ({ ...l, item: l.item ? String(l.item) : undefined })),
    }, { strict: true });
    if (p.error) throw new Error(p.error);
    const inv = new Invoice({ ...p.fields, org: req.org, status: "Draft", sourceQuote: claimed._id, createdBy: req.user._id, activity: [act(req, "Created", `From quote ${q.number}`)] });
    await inv.save();
    claimed.invoice = inv._id;
    claimed.activity.push(act(req, "Converted to invoice"));
    await claimed.save();
    res.status(201).json({ success: true, data: { invoice: shapeInvoice(inv), quote: quoteState(claimed) } });
  } catch (e) {
    await InvoiceQuote.updateOne({ _id: claimed._id }, { $set: { status: prev.status } });
    return fail(res, 400, `Could not convert: ${e.message}`);
  }
});

exports.duplicateQuote = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  const o = doc.toObject();
  const { error, p } = await prepQuote(req, { ...o, customer: String(o.customer), date: undefined, expiryDate: undefined, lines: o.lines.map((l) => ({ ...l, item: l.item ? String(l.item) : undefined })) });
  if (error) return fail(res, 400, error);
  const copy = new InvoiceQuote({ ...quoteFields(p), org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created", `Copy of ${o.number || "draft"}`)] });
  await copy.save();
  res.status(201).json({ success: true, data: quoteState(copy) });
});

exports.deleteQuote = handle(async (req, res) => {
  const doc = await loadQuote(req, res);
  if (!doc) return;
  if (doc.status !== "Draft") return fail(res, 409, "Only a draft quote can be deleted");
  await doc.deleteOne();
  res.json({ success: true });
});

// ───────────────────────── credit notes ─────────────────────────
const cnState = (c) => {
  const o = c.toObject ? c.toObject() : c;
  const total = o.totals?.total || 0;
  const balance = o.status === "Open" ? Math.max(0, r2(total - (o.applied || 0) - (o.refunded || 0))) : o.status === "Draft" ? total : 0;
  return { ...o, balance };
};
const loadCn = load(InvoiceCreditNote);

const prepCn = async (req, b, existingId) => {
  let invoice = null;
  const body = { ...b };
  if (b.invoice) {
    if (!isId(b.invoice)) return { error: "Choose a valid invoice" };
    invoice = await Invoice.findOne({ _id: b.invoice, org: req.org }).lean();
    if (!invoice || invoice.status !== "Sent") return { error: "A credit note can only be linked to an issued invoice" };
    if (!body.customer) body.customer = String(invoice.customer);
    if (String(invoice.customer) !== String(body.customer)) return { error: "The invoice belongs to a different customer" };
  }
  if (!str(b.reason)) return { error: "Enter the reason for the credit note" };
  const p = await prepare(req, { ...body, dueDate: body.date || undefined, paymentTermsDays: 0, tdsPercent: 0 }, { strict: true });
  if (p.error) return { error: p.error };
  if (p.result.totals.total <= 0) return { error: "Credit note total must be more than 0" };
  if (invoice) {
    const match = { org: req.org, invoice: invoice._id, status: { $ne: "Void" } };
    if (existingId) match._id = { $ne: existingId };
    const others = await InvoiceCreditNote.aggregate([{ $match: match }, { $group: { _id: null, sum: { $sum: "$totals.total" } } }]);
    const already = others[0]?.sum || 0;
    if (r2(already + p.result.totals.total) > r2(invoice.totals.total) + 0.004) {
      return { error: `Credit notes for ${invoice.number} would be more than the invoice total (${invoice.totals.total.toFixed(2)}; ${already.toFixed(2)} already credited)` };
    }
  }
  const f = { ...p.fields };
  for (const k of ["dueDate", "paymentTermsDays", "orderNumber", "salesperson", "tdsPercent", "terms"]) delete f[k];
  return { p, fields: { ...f, invoice: invoice?._id, invoiceNumber: invoice?.number || "", reason: str(b.reason) } };
};

exports.listCreditNotes = handle(async (req, res) => {
  const q = { org: req.org };
  if (["Draft", "Open", "Closed", "Void"].includes(req.query.status)) q.status = req.query.status;
  if (isId(req.query.customer)) q.customer = req.query.customer;
  if (isId(req.query.invoice)) q.invoice = req.query.invoice;
  const range = dateRange(req.query);
  if (range) q.date = range;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ number: re }, { customerName: re }, { invoiceNumber: re }, { reason: re }];
  }
  const { limit, page, skip } = pageOf(req);
  const [list, total] = await Promise.all([InvoiceCreditNote.find(q).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit).select(LIST_HIDE).lean(), InvoiceCreditNote.countDocuments(q)]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list.map(cnState) });
});

exports.createCreditNote = handle(async (req, res) => {
  const { error, fields } = await prepCn(req, req.body || {});
  if (error) return fail(res, 400, error);
  const doc = new InvoiceCreditNote({ ...fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created")] });
  await doc.validate();
  if (req.body.issue) {
    const settings = await getSettings(req.org);
    const err = await stamp(req, doc, settings, "creditnote", settings.creditNotePrefix);
    if (err) return fail(res, 400, err);
    doc.status = "Open";
    doc.activity.push(act(req, "Issued", doc.number));
  }
  await doc.save();
  res.status(201).json({ success: true, data: cnState(doc) });
});

exports.getCreditNote = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  const data = cnState(doc);
  if (doc.status === "Draft") data.supplier = supplierSnapshot(await getSettings(req.org));
  res.json({ success: true, data });
});

exports.updateCreditNote = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  if (doc.status !== "Draft") return fail(res, 409, "An issued credit note cannot be edited. Void it and create a new one.");
  const { error, fields } = await prepCn(req, req.body || {}, doc._id);
  if (error) return fail(res, 400, error);
  doc.set(fields);
  doc.activity.push(act(req, "Edited"));
  await doc.save();
  res.json({ success: true, data: cnState(doc) });
});

exports.issueCreditNote = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  if (doc.status !== "Draft") return fail(res, 409, "Only a draft can be issued");
  const settings = await getSettings(req.org);
  const err = await stamp(req, doc, settings, "creditnote", settings.creditNotePrefix);
  if (err) return fail(res, 400, err);
  doc.status = "Open";
  doc.activity.push(act(req, "Issued", doc.number));
  await doc.save();
  res.json({ success: true, data: cnState(doc) });
});

// True only while applied + refunded + this amount still fits inside the credit note total
const creditFits = (amount) => ({ $lte: [{ $add: [{ $ifNull: ["$applied", 0] }, { $ifNull: ["$refunded", 0] }, amount] }, { $add: ["$totals.total", 0.004] }] });
const closeIfUsed = async (id) => {
  const c = await InvoiceCreditNote.findById(id);
  if (c && c.status === "Open" && r2(c.totals.total - c.applied - c.refunded) <= 0.004) {
    c.status = "Closed";
    await c.save();
  }
  return c;
};

// Uses part or all of the credit against an unpaid invoice of the same customer
exports.applyCredit = handle(async (req, res) => {
  const cn = await loadCn(req, res);
  if (!cn) return;
  if (cn.status !== "Open") return fail(res, 409, "Only an open credit note can be applied");
  const amount = r2(Number(req.body?.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the amount to apply");
  if (!isId(req.body?.invoice)) return fail(res, 400, "Choose an invoice");
  const inv = await Invoice.findOne({ _id: req.body.invoice, org: req.org });
  if (!inv || inv.status !== "Sent") return fail(res, 400, "Choose an issued invoice");
  if (String(inv.customer) !== String(cn.customer)) return fail(res, 400, "The invoice belongs to a different customer");
  const balance = calc.payState(inv).balance;
  if (amount > balance + 0.004) return fail(res, 400, `Amount is more than the invoice balance (${balance.toFixed(2)})`);

  const at = new Date();
  // Step 1: take it from the credit note, only if enough is left
  const took = await InvoiceCreditNote.findOneAndUpdate(
    { _id: cn._id, org: req.org, status: "Open", $expr: creditFits(amount) },
    { $inc: { applied: amount }, $push: { allocations: { invoice: inv._id, invoiceNumber: inv.number, amount, at } } },
    { new: true }
  );
  if (!took) return fail(res, 400, `Amount is more than the credit left (${cnState(cn).balance.toFixed(2)})`);
  // Step 2: give it to the invoice, only if the balance still allows it
  const gave = await Invoice.findOneAndUpdate(
    { _id: inv._id, org: req.org, status: "Sent", $expr: { $lte: [{ $add: [{ $ifNull: ["$amountPaid", 0] }, { $ifNull: ["$creditApplied", 0] }, { $ifNull: ["$writeOff.amount", 0] }, amount] }, { $add: ["$totals.payable", 0.004] }] } },
    { $inc: { creditApplied: amount }, $push: { activity: act(req, "Credit applied", `${amount.toFixed(2)} from ${cn.number}`) } },
    { new: true }
  );
  if (!gave) {
    await InvoiceCreditNote.updateOne({ _id: cn._id }, { $inc: { applied: -amount }, $pull: { allocations: { invoice: inv._id, at } } });
    return fail(res, 400, "The invoice balance changed. Please try again.");
  }
  took.activity.push(act(req, "Applied", `${amount.toFixed(2)} to ${inv.number}`));
  await took.save();
  const done = await closeIfUsed(cn._id);
  res.json({ success: true, data: { creditNote: cnState(done), invoice: shapeInvoice(gave) } });
});

exports.refundCredit = handle(async (req, res) => {
  const cn = await loadCn(req, res);
  if (!cn) return;
  if (cn.status !== "Open") return fail(res, 409, "Only an open credit note can be refunded");
  const b = req.body || {};
  const amount = r2(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the refund amount");
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return fail(res, 400, "Refund date is not valid");
  if (startOfDay(date) > startOfDay()) return fail(res, 400, "Refund date cannot be in the future");
  if (startOfDay(date) < startOfDay(cn.date)) return fail(res, 400, "Refund date cannot be before the credit note date");
  const mode = MODES.includes(b.mode) ? b.mode : "Bank Transfer";
  const took = await InvoiceCreditNote.findOneAndUpdate(
    { _id: cn._id, org: req.org, status: "Open", $expr: creditFits(amount) },
    { $inc: { refunded: amount }, $push: { refunds: { amount, date, mode, reference: str(b.reference) }, activity: act(req, "Refunded", `${amount.toFixed(2)} by ${mode}`) } },
    { new: true }
  );
  if (!took) return fail(res, 400, `Amount is more than the credit left (${cnState(cn).balance.toFixed(2)})`);
  const done = await closeIfUsed(cn._id);
  res.json({ success: true, data: cnState(done) });
});

exports.voidCreditNote = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  const reason = str(req.body?.reason);
  if (doc.status !== "Open") return fail(res, 409, doc.status === "Closed" ? "This credit note has been fully used and cannot be voided" : "Only an issued credit note can be voided");
  if (!reason) return fail(res, 400, "Enter the reason for voiding");
  if (doc.applied > 0 || doc.refunded > 0) return fail(res, 409, "This credit note has been applied or refunded and cannot be voided");
  doc.status = "Void";
  doc.voidedAt = new Date();
  doc.voidReason = reason;
  doc.activity.push(act(req, "Voided", reason));
  await doc.save();
  res.json({ success: true, data: cnState(doc) });
});

exports.deleteCreditNote = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  if (doc.status !== "Draft") return fail(res, 409, "Only a draft credit note can be deleted");
  await doc.deleteOne();
  res.json({ success: true });
});

exports.creditNoteShared = handle(async (req, res) => {
  const doc = await loadCn(req, res);
  if (!doc) return;
  if (doc.status === "Draft") return fail(res, 409, "Issue the credit note first");
  doc.activity.push(act(req, `Shared by ${sharedVia(req.body?.via)}`));
  await doc.save();
  res.json({ success: true });
});

// ───────────────────────── recurring invoices ─────────────────────────
const TEMPLATE_KEYS = ["name", "description", "hsnSac", "unit", "quantity", "rate", "discountType", "discountValue", "taxRate"];
const recState = (r) => {
  const o = r.toObject ? r.toObject() : r;
  return { ...o, runs: [...(o.runs || [])].reverse().slice(0, 20) };
};
const loadRec = load(InvoiceRecurring);

// Checks the whole profile by building one invoice from it (not saved), so a broken profile is caught now, not at 3 am
const readProfile = async (req, b, existing) => {
  const name = str(b.name);
  if (!name) return { error: "Enter a profile name" };
  const frequency = rec.FREQUENCIES.includes(b.frequency) ? b.frequency : null;
  if (!frequency) return { error: "Choose how often to bill" };
  const interval = Math.round(Number(b.interval) || 1);
  if (interval < 1 || interval > 52) return { error: "Repeat every must be between 1 and 52" };
  const startDate = str(b.startDate);
  if (!rec.parseDay(startDate)) return { error: "Choose a valid start date" };
  if (!existing && startDate < rec.todayStr()) return { error: "Start date cannot be in the past" };
  const endDate = str(b.endDate);
  if (endDate && (!rec.parseDay(endDate) || endDate < startDate)) return { error: "End date cannot be before the start date" };
  const terms = Math.max(0, Math.round(Number(b.paymentTermsDays) || 0));
  const p = await prepare(req, { ...b, date: startDate, dueDate: undefined, paymentTermsDays: terms }, { strict: true });
  if (p.error) return { error: p.error };
  const f = p.fields;
  return {
    value: {
      name, frequency, interval, startDate, endDate, autoIssue: b.autoIssue !== false, paymentTermsDays: terms, customer: f.customer, customerName: f.customerName,
      template: {
        placeOfSupply: f.placeOfSupply, gstTreatment: f.gstTreatment, salesperson: f.salesperson, orderNumber: f.orderNumber,
        lines: f.lines.map((l) => ({ ...Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, l[k]])), item: l.item || null })),
        discountType: f.discountType, discountValue: f.discountValue, shipping: f.shipping, adjustment: f.adjustment, tdsPercent: f.tdsPercent, roundOff: f.roundOff, notes: f.notes, terms: f.terms,
      },
    },
    preview: p.result.totals,
  };
};

exports.listRecurring = handle(async (req, res) => {
  const q = { org: req.org };
  if (["Active", "Paused", "Ended"].includes(req.query.status)) q.status = req.query.status;
  const list = await InvoiceRecurring.find(q).sort({ status: 1, nextRunDate: 1 }).limit(500).select("-template -runs").lean();
  res.json({ success: true, count: list.length, data: list });
});

exports.createRecurring = handle(async (req, res) => {
  const { error, value, preview } = await readProfile(req, req.body || {});
  if (error) return fail(res, 400, error);
  const doc = await InvoiceRecurring.create({ ...value, org: req.org, runCount: 0, nextRunDate: value.startDate, createdBy: req.user._id });
  res.status(201).json({ success: true, data: { ...recState(doc), preview } });
});

exports.getRecurring = handle(async (req, res) => {
  const doc = await loadRec(req, res);
  if (!doc) return;
  res.json({ success: true, data: recState(doc) });
});

exports.updateRecurring = handle(async (req, res) => {
  const doc = await loadRec(req, res);
  if (!doc) return;
  if (doc.status === "Ended") return fail(res, 409, "This profile has ended. Create a new one.");
  const b = { ...req.body };
  // After the first run the schedule is fixed: changing it would make the run dates jump
  if (doc.runCount > 0) for (const k of ["frequency", "interval", "startDate"]) b[k] = doc[k];
  const { error, value } = await readProfile(req, b, doc);
  if (error) return fail(res, 400, error);
  doc.set(value);
  if (doc.runCount === 0) doc.nextRunDate = value.startDate;
  if (doc.endDate && doc.nextRunDate && doc.nextRunDate > doc.endDate) { doc.status = "Ended"; doc.nextRunDate = ""; }
  await doc.save();
  res.json({ success: true, data: recState(doc) });
});

exports.pauseRecurring = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const r = await InvoiceRecurring.updateOne({ _id: req.params.id, org: req.org, status: "Active" }, { $set: { status: "Paused" } });
  if (!r.modifiedCount) return fail(res, 409, "Only an active profile can be paused");
  res.json({ success: true });
});

// Resume either skips the runs missed while paused (default) or lets the scheduler create them
exports.resumeRecurring = handle(async (req, res) => {
  const doc = await loadRec(req, res);
  if (!doc) return;
  if (doc.status !== "Paused") return fail(res, 409, "Only a paused profile can be resumed");
  const today = rec.todayStr();
  let run = doc.runCount;
  if (req.body?.skipMissed !== false) {
    while (rec.occurrence(doc.startDate, doc.frequency, doc.interval, run) < today) run++;
  }
  const date = rec.occurrence(doc.startDate, doc.frequency, doc.interval, run);
  doc.runCount = run;
  if (doc.endDate && date > doc.endDate) { doc.status = "Ended"; doc.nextRunDate = ""; } else { doc.status = "Active"; doc.nextRunDate = date; }
  doc.lastError = "";
  await doc.save();
  res.json({ success: true, data: recState(doc) });
});

exports.deleteRecurring = handle(async (req, res) => {
  const doc = await loadRec(req, res);
  if (!doc) return;
  await doc.deleteOne(); // invoices already created keep their own data
  res.json({ success: true });
});

// Creates the invoice for one run. The run is claimed first (runCount moves forward only if nobody else did),
// and the key on the invoice is a second guard, so the same run can never produce two invoices.
const generate = async (profile, run, date, invoiceDate) => {
  const id = profile._id;
  const nextDate = rec.occurrence(profile.startDate, profile.frequency, profile.interval, run + 1);
  const ends = !nextDate || (profile.endDate && nextDate > profile.endDate);
  const claimed = await InvoiceRecurring.findOneAndUpdate(
    { _id: id, status: "Active", runCount: run },
    { $set: { runCount: run + 1, nextRunDate: ends ? "" : nextDate, ...(ends ? { status: "Ended" } : {}) } },
    { new: false }
  );
  if (!claimed) return { skipped: true };
  const key = `${id}:${date}`;
  try {
    const req = { org: profile.org, user: { _id: profile.org, name: "Recurring billing" } };
    let inv = await Invoice.findOne({ org: profile.org, recurringKey: key });
    if (!inv) {
      const t = profile.template.toObject ? profile.template.toObject() : profile.template;
      const p = await prepare(req, { ...t, customer: String(profile.customer), date: invoiceDate, dueDate: undefined, paymentTermsDays: profile.paymentTermsDays }, { strict: true });
      if (p.error) throw new Error(p.error);
      inv = new Invoice({ ...p.fields, org: profile.org, status: "Draft", recurringKey: key, recurring: id, createdBy: profile.org, activity: [act(req, "Created", `Recurring: ${profile.name}`)] });
      await inv.validate();
      if (profile.autoIssue) {
        const err = await issue(req, inv, p.settings);
        if (err) throw new Error(err);
      }
      await inv.save();
    }
    await InvoiceRecurring.updateOne({ _id: id }, { $set: { lastRunAt: new Date(), lastError: "" }, $push: { runs: { $each: [{ run, date, invoice: inv._id, number: inv.number }], $slice: -60 } } });
    return { invoice: inv };
  } catch (e) {
    // Give the run back and pause, so a person looks at it instead of it failing every hour
    await InvoiceRecurring.updateOne({ _id: id }, { $set: { runCount: run, nextRunDate: date, status: "Paused", lastError: `Run for ${date} failed: ${e.message}` } });
    return { error: e.message };
  }
};

exports.runNow = handle(async (req, res) => {
  const doc = await loadRec(req, res);
  if (!doc) return;
  if (doc.status !== "Active") return fail(res, 409, "Resume the profile before generating an invoice");
  const run = doc.runCount;
  const date = rec.occurrence(doc.startDate, doc.frequency, doc.interval, run);
  const today = rec.todayStr();
  const out = await generate(doc, run, date, date < today ? date : today);
  if (out.skipped) return fail(res, 409, "Another run just happened. Refresh and check.");
  if (out.error) return fail(res, 400, `Could not create the invoice: ${out.error}`);
  res.status(201).json({ success: true, data: { invoice: shapeInvoice(out.invoice), profile: recState(await InvoiceRecurring.findById(doc._id)) } });
});

// Called by the scheduler: creates every invoice that is due, up to `cap` per profile
exports.runDue = async (today = rec.todayStr(), cap = 12) => {
  const profiles = await InvoiceRecurring.find({ status: "Active", nextRunDate: { $ne: "", $lte: today } }).limit(500);
  const summary = { profiles: profiles.length, created: 0, failed: 0 };
  for (const p of profiles) {
    for (const { run, date } of rec.dueRuns(p, p.runCount, today, cap)) {
      const out = await generate(p, run, date, date);
      if (out.invoice) summary.created++;
      if (out.error) { summary.failed++; break; }
      if (out.skipped) break;
    }
  }
  return summary;
};
