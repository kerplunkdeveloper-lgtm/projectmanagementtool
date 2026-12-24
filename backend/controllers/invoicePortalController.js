// Invoice SaaS module (slice 5): the customer portal (no sign-in, reached by a private link) and the Razorpay webhook.
const Invoice = require("../models/Invoice");
const InvoiceQuote = require("../models/InvoiceQuote");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoicePayment = require("../models/InvoicePayment");
const InvoiceSetting = require("../models/InvoiceSetting");
const InvoiceCounter = require("../models/InvoiceCounter");
const InvoiceGatewayEvent = require("../models/InvoiceGatewayEvent");
const calc = require("../utils/invoiceCalc");
const secrets = require("../utils/invoiceSecrets");
const gateway = require("../utils/invoiceGateway");
const pdfController = require("./invoicePdfController");
const { fail, isId, startOfDay } = require("./invoiceController").shared;

const { r2 } = calc;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;
const SECRETS = "+integrations.razorpay.keySecretEnc +integrations.razorpay.webhookSecretEnc";
const gone = (res) => fail(res, 404, "This link is not available any more");

const wrap = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) { console.error("[portal]", e); fail(res, 500, "Something went wrong. Please try again."); }
};

// Only what a customer needs to see. Internal notes, activity, ids of staff and the account id never leave the server.
const publicBusiness = (settings, supplier = {}) => ({
  name: supplier.businessName || settings?.businessName || "", gstin: supplier.gstin || "", phone: supplier.phone || settings?.phone || "", email: supplier.email || settings?.email || "",
  address: [supplier.address, [supplier.city, supplier.pincode].filter(Boolean).join(" "), supplier.state].filter(Boolean),
});
const publicLines = (lines = []) => lines.map((l) => ({ name: l.name, description: l.description, hsnSac: l.hsnSac, unit: l.unit, quantity: l.quantity, rate: l.rate, taxRate: l.taxRate, discount: l.discount, taxable: l.taxable, cgst: l.cgst, sgst: l.sgst, igst: l.igst, total: l.total }));

const gatewayOn = async (org) => {
  const s = await InvoiceSetting.findOne({ org }).select("integrations.razorpay.enabled integrations.razorpay.keyId").lean();
  return !!(s?.integrations?.razorpay?.enabled && s.integrations.razorpay.keyId);
};

const invoiceView = async (inv) => {
  const o = inv.toObject ? inv.toObject() : inv;
  const [settings, payments, online] = await Promise.all([
    InvoiceSetting.findOne({ org: o.org }).select("-integrations").lean(),
    InvoicePayment.find({ invoice: o._id }).sort({ date: 1 }).select("receiptNumber date amount mode").lean(),
    gatewayOn(o.org),
  ]);
  const pay = calc.payState(o);
  return {
    kind: "invoice", _id: o._id, number: o.number, date: o.date, dueDate: o.dueDate, orderNumber: o.orderNumber, placeOfSupply: o.placeOfSupply, supplyKind: o.supplyKind,
    business: publicBusiness(settings, o.supplier), bank: o.supplier?.bank || null, customer: { name: o.customerName, gstin: o.customerInfo?.gstin, billing: o.customerInfo?.billing },
    lines: publicLines(o.lines), totals: o.totals, taxSummary: o.taxSummary, notes: o.notes, terms: o.terms, status: pay.displayStatus, balance: pay.balance, paid: pay.paid, credits: pay.credits,
    eInvoice: o.eInvoice?.irn && !o.eInvoice.cancelledAt ? { irn: o.eInvoice.irn, ackNo: o.eInvoice.ackNo, ackDate: o.eInvoice.ackDate } : null,
    payments, canPay: online && o.status === "Sent" && pay.balance >= 1, template: settings?.template || null,
  };
};

const touchViewed = (Model, doc) => Model.updateOne({ _id: doc._id, viewedAt: { $exists: false } }, { $set: { viewedAt: new Date() }, $push: { activity: { at: new Date(), byName: "Customer", action: "Viewed online" } } }).catch(() => {});

const invoiceByToken = async (token) => (TOKEN_RE.test(token) ? Invoice.findOne({ shareToken: token, status: "Sent" }) : null);
const customerByToken = async (token) => (TOKEN_RE.test(token) ? InvoiceCustomer.findOne({ portalToken: token }).lean() : null);

exports.viewInvoice = wrap(async (req, res) => {
  const inv = await invoiceByToken(req.params.token);
  if (!inv) return gone(res);
  touchViewed(Invoice, inv);
  res.json({ success: true, data: await invoiceView(inv) });
});

exports.viewCustomer = wrap(async (req, res) => {
  const c = await customerByToken(req.params.token);
  if (!c) return gone(res);
  const [settings, list] = await Promise.all([
    InvoiceSetting.findOne({ org: c.org }).select("-integrations").lean(),
    Invoice.find({ org: c.org, customer: c._id, status: "Sent" }).sort({ date: -1 }).limit(100).lean(),
  ]);
  const rows = list.map((i) => { const p = calc.payState(i); return { _id: i._id, number: i.number, date: i.date, dueDate: i.dueDate, total: i.totals.payable, balance: p.balance, status: p.displayStatus }; });
  res.json({ success: true, data: { kind: "customer", customerName: c.displayName, business: publicBusiness(settings), invoices: rows, outstanding: r2(rows.reduce((s, r) => s + r.balance, 0)) } });
});

exports.viewCustomerInvoice = wrap(async (req, res) => {
  const c = await customerByToken(req.params.token);
  if (!c || !isId(req.params.id)) return gone(res);
  const inv = await Invoice.findOne({ _id: req.params.id, org: c.org, customer: c._id, status: "Sent" });
  if (!inv) return gone(res);
  res.json({ success: true, data: await invoiceView(inv) });
});

// Starts an online payment: a Razorpay payment link for the balance
const startPayment = async (inv, res) => {
  const s = await InvoiceSetting.findOne({ org: inv.org }).select(`integrations.razorpay.enabled integrations.razorpay.keyId ${SECRETS}`);
  const cfg = s?.integrations?.razorpay;
  if (!cfg?.enabled || !cfg.keyId || !cfg.keySecretEnc) return fail(res, 409, "Online payment is not available for this invoice");
  const balance = calc.payState(inv).balance;
  if (balance < 1) return fail(res, 409, "Nothing is due on this invoice");
  try {
    const base = String(process.env.FRONTEND_URL || "").replace(/\/+$/, "");
    const link = await gateway.createPaymentLink({
      keyId: cfg.keyId, keySecret: secrets.decrypt(cfg.keySecretEnc), amount: balance, invoice: { id: inv._id, number: inv.number },
      customer: { name: inv.customerName, email: inv.customerInfo?.email, phone: String(inv.customerInfo?.phone || "").replace(/\D/g, "").slice(-10) },
      callbackUrl: inv.shareToken && base ? `${base}/portal/i/${inv.shareToken}` : undefined,
    });
    res.json({ success: true, data: { url: link.url } });
  } catch (e) {
    console.error("[portal pay]", e.message);
    fail(res, 502, "Could not start the online payment. Please try again later or pay by bank transfer.");
  }
};
exports.payInvoice = wrap(async (req, res) => { const inv = await invoiceByToken(req.params.token); if (!inv) return gone(res); await startPayment(inv, res); });
exports.payCustomerInvoice = wrap(async (req, res) => {
  const c = await customerByToken(req.params.token);
  if (!c || !isId(req.params.id)) return gone(res);
  const inv = await Invoice.findOne({ _id: req.params.id, org: c.org, customer: c._id, status: "Sent" });
  if (!inv) return gone(res);
  await startPayment(inv, res);
});

// ── quotes ──
exports.viewQuote = wrap(async (req, res) => {
  const q = TOKEN_RE.test(req.params.token) ? await InvoiceQuote.findOne({ shareToken: req.params.token, status: { $ne: "Draft" } }) : null;
  if (!q) return gone(res);
  touchViewed(InvoiceQuote, q);
  const o = q.toObject();
  const settings = await InvoiceSetting.findOne({ org: o.org }).select("-integrations").lean();
  const expired = o.status === "Sent" && startOfDay(o.expiryDate) < startOfDay();
  res.json({ success: true, data: {
    kind: "quote", number: o.number, date: o.date, expiryDate: o.expiryDate, referenceNumber: o.referenceNumber, placeOfSupply: o.placeOfSupply, supplyKind: o.supplyKind,
    business: publicBusiness(settings, o.supplier), customer: { name: o.customerName, gstin: o.customerInfo?.gstin, billing: o.customerInfo?.billing },
    lines: publicLines(o.lines), totals: o.totals, taxSummary: o.taxSummary, notes: o.notes, terms: o.terms, status: expired ? "Expired" : o.status, canRespond: o.status === "Sent" && !expired, template: settings?.template || null,
  } });
});

const decide = (to) => wrap(async (req, res) => {
  if (!TOKEN_RE.test(req.params.token)) return gone(res);
  const reason = String(req.body?.reason || "").trim().slice(0, 300);
  const set = { status: to, decidedAt: new Date() };
  if (to === "Declined" && reason) set.declineReason = reason;
  const done = await InvoiceQuote.findOneAndUpdate(
    { shareToken: req.params.token, status: "Sent", expiryDate: { $gte: startOfDay() } },
    { $set: set, $push: { activity: { at: new Date(), byName: "Customer", action: `${to} online`, note: reason } } }, { new: true }
  );
  if (!done) return fail(res, 409, "This quote can no longer be answered. It may have expired or already have a reply.");
  res.json({ success: true, data: { status: done.status } });
});
exports.acceptQuote = decide("Accepted");
exports.declineQuote = decide("Declined");

// ───────────────────────── Razorpay webhook ─────────────────────────
// Mounted with express.raw, because the signature is checked against the exact bytes Razorpay sent.
exports.razorpayWebhook = async (req, res) => {
  const bad = () => res.status(400).json({ success: false, message: "Invalid request" });
  try {
    if (!isId(req.params.org) || !Buffer.isBuffer(req.body)) return bad();
    const s = await InvoiceSetting.findOne({ org: req.params.org }).select(SECRETS);
    const enc = s?.integrations?.razorpay?.webhookSecretEnc;
    if (!enc) return bad();
    if (!gateway.verifySignature(req.body, req.get("x-razorpay-signature"), secrets.decrypt(enc))) return bad();

    let payload;
    try { payload = JSON.parse(req.body.toString("utf8")); } catch { return bad(); }
    if (payload.event !== "payment_link.paid") return res.json({ success: true, ignored: true });
    const link = payload.payload?.payment_link?.entity || {};
    const pay = payload.payload?.payment?.entity || {};
    const gatewayId = String(pay.id || "");
    const invoiceId = String(link.notes?.invoice || "");
    if (!gatewayId) return bad();
    const amount = r2(Number(link.amount_paid ?? pay.amount) / 100);
    const org = s.org;

    // Claim this payment id first: a repeated webhook finds it taken and does nothing
    try {
      await InvoiceGatewayEvent.create({ org, gatewayId, event: payload.event, amount, invoice: isId(invoiceId) ? invoiceId : undefined });
    } catch (e) {
      if (e.code === 11000) return res.json({ success: true, duplicate: true });
      throw e;
    }
    const finish = (status, note, extra = {}) => InvoiceGatewayEvent.updateOne({ org, gatewayId }, { $set: { status, note, ...extra } });

    try {
      const inv = isId(invoiceId) ? await Invoice.findOne({ _id: invoiceId, org }) : null;
      if (!inv) { await finish("Needs review", "Money received but the invoice was not found"); return res.json({ success: true }); }
      if (!(amount > 0)) { await finish("Needs review", "Amount is missing", { invoiceNumber: inv.number }); return res.json({ success: true }); }
      const updated = await Invoice.findOneAndUpdate(
        { _id: inv._id, org, status: "Sent", $expr: { $lte: [{ $add: [{ $ifNull: ["$amountPaid", 0] }, { $ifNull: ["$creditApplied", 0] }, { $ifNull: ["$writeOff.amount", 0] }, amount] }, { $add: ["$totals.payable", 0.004] }] } },
        { $inc: { amountPaid: amount } }, { new: true }
      );
      if (!updated) { await finish("Needs review", "Money received, but the invoice is already paid, void or the amount is more than the balance. Refund it or record it by hand.", { invoiceNumber: inv.number }); return res.json({ success: true }); }
      try {
        const settings = await InvoiceSetting.findOne({ org }).select("receiptPrefix");
        const seq = await InvoiceCounter.next(org, "receipt");
        const p = await InvoicePayment.create({
          org, invoice: inv._id, invoiceNumber: inv.number, customer: inv.customer, customerName: inv.customerName, receiptNumber: `${settings.receiptPrefix}${String(seq).padStart(5, "0")}`,
          amount, date: new Date(), mode: "Online", reference: gatewayId, notes: "Paid online (Razorpay)", gatewayId,
        });
        updated.activity.push({ at: new Date(), byName: "Razorpay", action: "Payment received", note: `${amount.toFixed(2)} online (${p.receiptNumber})` });
        await updated.save();
        await finish("Recorded", `Receipt ${p.receiptNumber}`, { invoiceNumber: inv.number });
      } catch (e) {
        await Invoice.updateOne({ _id: inv._id }, { $inc: { amountPaid: -amount } });
        throw e;
      }
      return res.json({ success: true });
    } catch (e) {
      // Let Razorpay try again: give the claim back
      await InvoiceGatewayEvent.deleteOne({ org, gatewayId }).catch(() => {});
      throw e;
    }
  } catch (e) {
    console.error("[razorpay webhook]", e.message);
    return res.status(500).json({ success: false, message: "Could not process" });
  }
};

// ── PDF downloads (same private links as the pages) ──
const portalSettings = (org) => InvoiceSetting.findOne({ org }).select("-integrations").lean();
exports.pdfInvoice = wrap(async (req, res) => {
  const inv = await invoiceByToken(req.params.token);
  if (!inv) return gone(res);
  await pdfController.send(res, "invoice", inv.toObject(), await portalSettings(inv.org) || {});
});
exports.pdfQuote = wrap(async (req, res) => {
  const q = TOKEN_RE.test(req.params.token) ? await InvoiceQuote.findOne({ shareToken: req.params.token, status: { $ne: "Draft" } }) : null;
  if (!q) return gone(res);
  await pdfController.send(res, "quote", q.toObject(), await portalSettings(q.org) || {});
});
exports.pdfCustomerInvoice = wrap(async (req, res) => {
  const c = await customerByToken(req.params.token);
  if (!c || !isId(req.params.id)) return gone(res);
  const inv = await Invoice.findOne({ _id: req.params.id, org: c.org, customer: c._id, status: "Sent" });
  if (!inv) return gone(res);
  await pdfController.send(res, "invoice", inv.toObject(), await portalSettings(c.org) || {});
});
