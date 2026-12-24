// Invoice SaaS module (slice 5): connections to outside services (email, WhatsApp, Razorpay), customer portal links,
// sending documents, and the e-invoice / e-way bill records.
const crypto = require("crypto");
const Invoice = require("../models/Invoice");
const InvoiceQuote = require("../models/InvoiceQuote");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceSetting = require("../models/InvoiceSetting");
const InvoiceGatewayEvent = require("../models/InvoiceGatewayEvent");
const calc = require("../utils/invoiceCalc");
const secrets = require("../utils/invoiceSecrets");
const mailer = require("../utils/invoiceMailer");
const einv = require("../utils/invoiceEinvoice");
const pdfUtil = require("../utils/invoicePdf");
const { handle, fail, isId, str, toDate, startOfDay, act } = require("./invoiceController").shared;

const { r2 } = calc;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const money = (n) => `Rs ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const SECRET_FIELDS = "+integrations.email.passEnc +integrations.whatsapp.tokenEnc +integrations.razorpay.keySecretEnc +integrations.razorpay.webhookSecretEnc";
const loadSecrets = async (org) => (await InvoiceSetting.findOne({ org }).select(SECRET_FIELDS)) || null;

// Where the browser pages live (for links the customer opens)
const frontBase = (req) => {
  const b = String(process.env.FRONTEND_URL || req.get("origin") || "").replace(/\/+$/, "");
  return /^https?:\/\//.test(b) ? b : "";
};
const apiBase = (req) => String(process.env.API_PUBLIC_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
exports.frontBase = frontBase;
// Used by the reminder scheduler (no request there)
exports.internals = { loadSecrets: (org) => loadSecrets(org) };

// ───────────────────────── integrations settings ─────────────────────────
const view = (s, req) => {
  const i = s?.integrations || {};
  const e = i.email || {};
  const w = i.whatsapp || {};
  const r = i.razorpay || {};
  return {
    email: { host: e.host || "", port: e.port || 587, secure: !!e.secure, user: e.user || "", hasPassword: !!e.passEnc, fromName: e.fromName || "", fromEmail: e.fromEmail || "", enabled: !!e.enabled },
    whatsapp: { phoneNumberId: w.phoneNumberId || "", hasToken: !!w.tokenEnc, templateName: w.templateName || "", language: w.language || "en", enabled: !!w.enabled },
    razorpay: { keyId: r.keyId || "", hasSecret: !!r.keySecretEnc, hasWebhookSecret: !!r.webhookSecretEnc, enabled: !!r.enabled, webhookUrl: `${apiBase(req)}/api/invoice-webhooks/razorpay/${s?.org || ""}` },
  };
};

exports.getIntegrations = handle(async (req, res) => {
  let s = await loadSecrets(req.org);
  if (!s) s = await InvoiceSetting.create({ org: req.org });
  res.json({ success: true, data: view(s, req) });
});

exports.saveIntegrations = handle(async (req, res) => {
  const b = req.body || {};
  let s = await loadSecrets(req.org);
  if (!s) s = await InvoiceSetting.create({ org: req.org });
  if (!s.integrations) s.integrations = {};
  const secretOrKeep = (value, label) => {
    const v = str(value);
    if (!v) return undefined;
    if (v.length < 6 || v.length > 500) throw Object.assign(new Error(`${label} does not look right`), { user: true });
    return secrets.encrypt(v);
  };
  try {
    if (b.email) {
      const e = b.email;
      if (e.reset) s.integrations.email = {};
      else {
        const host = str(e.host).toLowerCase();
        const port = Number(e.port);
        if (!HOST_RE.test(host) || secrets.isPrivateHost(host)) return fail(res, 400, "Enter your mail server name, for example smtp.gmail.com");
        if (!Number.isInteger(port) || port < 1 || port > 65535) return fail(res, 400, "Mail server port is not valid");
        if (!EMAIL_RE.test(str(e.fromEmail))) return fail(res, 400, "Enter the email address mails are sent from");
        const keep = s.integrations.email?.passEnc;
        const pass = secretOrKeep(e.password, "Mail password");
        if (!pass && !keep) return fail(res, 400, "Enter the mail account password");
        s.integrations.email = { host, port, secure: !!e.secure, user: str(e.user), passEnc: pass || keep, fromName: str(e.fromName).slice(0, 80), fromEmail: str(e.fromEmail).toLowerCase(), enabled: e.enabled !== false };
      }
    }
    if (b.whatsapp) {
      const w = b.whatsapp;
      if (w.reset) s.integrations.whatsapp = {};
      else {
        if (!/^\d{8,20}$/.test(str(w.phoneNumberId))) return fail(res, 400, "Phone number ID must be digits (from Meta WhatsApp Manager)");
        if (!/^[a-z0-9_]{1,512}$/.test(str(w.templateName))) return fail(res, 400, "Template name uses small letters, digits and _ only");
        if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(str(w.language) || "en")) return fail(res, 400, "Language code looks like en or en_US");
        const keep = s.integrations.whatsapp?.tokenEnc;
        const token = secretOrKeep(w.token, "Access token");
        if (!token && !keep) return fail(res, 400, "Enter the WhatsApp access token");
        s.integrations.whatsapp = { phoneNumberId: str(w.phoneNumberId), tokenEnc: token || keep, templateName: str(w.templateName), language: str(w.language) || "en", enabled: w.enabled !== false };
      }
    }
    if (b.razorpay) {
      const r = b.razorpay;
      if (r.reset) s.integrations.razorpay = {};
      else {
        if (!/^rzp_(test|live)_[A-Za-z0-9]{6,}$/.test(str(r.keyId))) return fail(res, 400, "Key ID looks like rzp_test_xxxx or rzp_live_xxxx");
        const keepS = s.integrations.razorpay?.keySecretEnc;
        const keepW = s.integrations.razorpay?.webhookSecretEnc;
        const sec = secretOrKeep(r.keySecret, "Key secret");
        const wh = secretOrKeep(r.webhookSecret, "Webhook secret");
        if (!sec && !keepS) return fail(res, 400, "Enter the Razorpay key secret");
        if (!wh && !keepW) return fail(res, 400, "Enter a webhook secret (you set the same one in the Razorpay dashboard)");
        s.integrations.razorpay = { keyId: str(r.keyId), keySecretEnc: sec || keepS, webhookSecretEnc: wh || keepW, enabled: r.enabled !== false };
      }
    }
  } catch (e) {
    if (e.user) return fail(res, 400, e.message);
    return fail(res, 500, e.message);
  }
  s.markModified("integrations");
  await s.save();
  res.json({ success: true, data: view(await loadSecrets(req.org), req) });
});

exports.testEmail = handle(async (req, res) => {
  const s = await loadSecrets(req.org);
  const cfg = s?.integrations?.email;
  if (!cfg?.host) return fail(res, 400, "Save the email settings first");
  const to = str(req.body?.to) || cfg.fromEmail;
  if (!EMAIL_RE.test(to)) return fail(res, 400, "Enter a valid email address");
  try {
    await mailer.sendEmail({ cfg, pass: secrets.decrypt(cfg.passEnc), to, subject: "Test email from your invoicing workspace", text: "This is a test. Your email settings work." });
  } catch (e) { return fail(res, 400, e.message); }
  res.json({ success: true, message: `Test email sent to ${to}` });
});

exports.gatewayEvents = handle(async (req, res) => {
  const list = await InvoiceGatewayEvent.find({ org: req.org }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ success: true, data: list });
});

// ───────────────────────── portal links ─────────────────────────
const makeToken = () => crypto.randomBytes(24).toString("base64url");
const linkPath = { invoice: "i", quote: "q", customer: "c" };

const linkFor = (kind) => handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const Model = { invoice: Invoice, quote: InvoiceQuote, customer: InvoiceCustomer }[kind];
  const field = kind === "customer" ? "portalToken" : "shareToken";
  const doc = await Model.findOne({ _id: req.params.id, org: req.org });
  if (!doc) return fail(res, 404, "Not found");
  if (kind === "invoice" && doc.status !== "Sent") return fail(res, 409, "Issue the invoice before sharing a link");
  if (kind === "quote" && doc.status === "Draft") return fail(res, 409, "Send the quote before sharing a link");
  const action = req.body?.action;
  if (action === "revoke") {
    await Model.updateOne({ _id: doc._id }, { $unset: { [field]: 1 } });
    return res.json({ success: true, data: { url: null } });
  }
  let token = doc[field];
  if (!token || action === "new") {
    token = makeToken();
    await Model.updateOne({ _id: doc._id }, { $set: { [field]: token } });
  }
  res.json({ success: true, data: { url: `${frontBase(req)}/portal/${linkPath[kind]}/${token}`, token } });
});
exports.invoiceLink = linkFor("invoice");
exports.quoteLink = linkFor("quote");
exports.customerLink = linkFor("customer");

// ───────────────────────── sending ─────────────────────────
const normalisePhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : "";
};

const sendDoc = (kind) => handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const Model = kind === "invoice" ? Invoice : InvoiceQuote;
  const doc = await Model.findOne({ _id: req.params.id, org: req.org });
  if (!doc) return fail(res, 404, "Not found");
  if (kind === "invoice" && doc.status !== "Sent") return fail(res, 409, "Issue the invoice before sending it");
  if (kind === "quote" && doc.status === "Draft") return fail(res, 409, "Send the quote before sharing it");
  const channel = req.body?.channel;
  if (!["email", "whatsapp"].includes(channel)) return fail(res, 400, "Choose email or WhatsApp");
  const s = await loadSecrets(req.org);
  const cfg = s?.integrations?.[channel];
  if (!cfg?.enabled || !(channel === "email" ? cfg.host : cfg.phoneNumberId)) return fail(res, 409, `${channel === "email" ? "Email" : "WhatsApp"} sending is not set up. Open Business Settings, then Connections.`);

  let token = doc.shareToken;
  if (!token) { token = makeToken(); await Model.updateOne({ _id: doc._id }, { $set: { shareToken: token } }); }
  const base = frontBase(req);
  if (!base) return fail(res, 400, "Cannot work out the website address for the link. Set FRONTEND_URL on the server.");
  const link = `${base}/portal/${linkPath[kind]}/${token}`;

  const label = kind === "invoice" ? "Invoice" : "Quote";
  const due = kind === "invoice" ? calc.payState(doc).balance : doc.totals.total;
  const isReminder = kind === "invoice" && req.body?.reminder === true;
  if (isReminder && due <= 0.004) return fail(res, 409, "Nothing is due on this invoice");
  const business = doc.supplier?.businessName || s?.businessName || "us";
  const phrase = kind === "invoice" ? `${money(due)} is ${isReminder ? "due" : "due by " + new Date(doc.dueDate).toISOString().slice(0, 10)}` : `total ${money(due)}`;

  try {
    if (channel === "email") {
      const to = str(req.body?.to) || doc.customerInfo?.email;
      if (!EMAIL_RE.test(to || "")) return fail(res, 400, "Enter a valid email address");
      const subject = isReminder ? `Reminder: invoice ${doc.number} (${money(due)} due)` : `${label} ${doc.number} from ${business}`;
      const text = `Hi ${doc.customerName},\n\n${isReminder ? "A friendly reminder that" : "Please find"} ${label.toLowerCase()} ${doc.number} (${phrase}).\n\nView ${kind === "invoice" ? "and pay" : "and respond"} here:\n${link}\n\nThank you,\n${business}`;
      const html = `<p>Hi ${escHtml(doc.customerName)},</p><p>${isReminder ? "A friendly reminder that" : "Please find"} ${label.toLowerCase()} <b>${escHtml(doc.number)}</b> (${escHtml(phrase)}).</p><p><a href="${escHtml(link)}">View ${kind === "invoice" ? "and pay" : "and respond"}</a></p><p>Thank you,<br>${escHtml(business)}</p>`;
      let attachments;
      if (req.body?.attachPdf !== false) {
        try {
          const plain = await InvoiceSetting.findOne({ org: req.org }).select("-integrations").lean();
          const buf = await pdfUtil.buildPdf(kind, doc.toObject(), plain || {});
          attachments = [{ filename: pdfUtil.fileName(kind, doc), content: buf, contentType: "application/pdf" }];
        } catch (e) { console.error("[invoice pdf]", e.message); }
      }
      await mailer.sendEmail({ cfg, pass: secrets.decrypt(cfg.passEnc), to, subject, text, html, attachments });
      doc.activity.push(act(req, isReminder ? "Reminder sent by Email" : "Sent by Email", to));
    } else {
      const to = normalisePhone(req.body?.to || doc.customerInfo?.whatsapp || doc.customerInfo?.phone);
      if (!to) return fail(res, 400, "Enter a valid WhatsApp number with country code");
      await mailer.sendWhatsapp({ cfg, token: secrets.decrypt(cfg.tokenEnc), to, params: [doc.customerName, doc.number, money(due), link] });
      doc.activity.push(act(req, isReminder ? "Reminder sent by WhatsApp" : "Sent by WhatsApp", `+${to}`));
    }
  } catch (e) {
    return fail(res, 400, e.message);
  }
  await doc.save();
  res.json({ success: true, message: `${label} sent by ${channel === "email" ? "email" : "WhatsApp"}` });
});
exports.sendInvoice = sendDoc("invoice");
exports.sendQuote = sendDoc("quote");

// ───────────────────────── e-invoice and e-way bill ─────────────────────────
const loadInv = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const inv = await Invoice.findOne({ _id: req.params.id, org: req.org });
  if (!inv) { fail(res, 404, "Invoice not found"); return null; }
  return inv;
};
const active = (x, key) => !!x?.[key] && !x.cancelledAt;

exports.einvoiceJson = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  const o = inv.toObject();
  res.json({ success: true, data: { ...einv.buildEinvoice(o), record: o.eInvoice || null } });
});

exports.recordEinvoice = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  const b = req.body || {};
  if (inv.status !== "Sent") return fail(res, 409, "Only an issued invoice can have an IRN");
  const irn = str(b.irn).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(irn)) return fail(res, 400, "IRN is 64 letters and digits (a-f, 0-9). Copy it from the portal.");
  if (!/^\d{6,20}$/.test(str(b.ackNo))) return fail(res, 400, "Acknowledgement number is digits only");
  const ackDate = toDate(b.ackDate);
  if (!ackDate) return fail(res, 400, "Acknowledgement date is not valid");
  if (startOfDay(ackDate) > startOfDay()) return fail(res, 400, "Acknowledgement date cannot be in the future");
  if (startOfDay(ackDate) < startOfDay(inv.date)) return fail(res, 400, "Acknowledgement date cannot be before the invoice date");
  const done = await Invoice.findOneAndUpdate(
    { _id: inv._id, org: req.org, status: "Sent", $or: [{ "eInvoice.irn": { $exists: false } }, { "eInvoice.cancelledAt": { $exists: true } }] },
    { $set: { eInvoice: { irn, ackNo: str(b.ackNo), ackDate, signedQr: str(b.signedQr).slice(0, 4000) } }, $push: { activity: act(req, "IRN saved", `${irn.slice(0, 12)}...`) } },
    { new: true }
  );
  if (!done) return fail(res, 409, "This invoice already has an IRN");
  res.json({ success: true, data: done.eInvoice });
});

exports.cancelEinvoice = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  const reason = str(req.body?.reason);
  if (!active(inv.eInvoice, "irn")) return fail(res, 409, "This invoice has no active IRN");
  if (!reason) return fail(res, 400, "Enter the reason");
  if (Date.now() - new Date(inv.eInvoice.ackDate).getTime() > 24 * 3600 * 1000) return fail(res, 409, "An IRN can be cancelled only within 24 hours. Raise a credit note instead.");
  inv.eInvoice.cancelledAt = new Date();
  inv.eInvoice.cancelReason = reason;
  inv.activity.push(act(req, "IRN cancelled", reason));
  await inv.save();
  res.json({ success: true, data: inv.eInvoice });
});

exports.ewayJson = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  const q = req.query;
  const o = inv.toObject();
  res.json({ success: true, data: { ...einv.buildEway(o, { mode: q.mode, distanceKm: q.distanceKm, vehicleNo: q.vehicleNo, transporterId: str(q.transporterId).toUpperCase(), transporterName: q.transporterName, docNo: q.docNo }), record: o.eWayBill || null } });
});

exports.recordEway = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  const b = req.body || {};
  if (inv.status !== "Sent") return fail(res, 409, "Only an issued invoice can have an e-way bill");
  if (!/^\d{12}$/.test(str(b.number))) return fail(res, 400, "E-way bill number is 12 digits");
  const date = toDate(b.date);
  const validUpto = toDate(b.validUpto);
  if (!date || !validUpto) return fail(res, 400, "Enter the generated date and the valid-until date");
  if (validUpto < date) return fail(res, 400, "Valid-until cannot be before the generated date");
  const done = await Invoice.findOneAndUpdate(
    { _id: inv._id, org: req.org, status: "Sent", $or: [{ "eWayBill.number": { $exists: false } }, { "eWayBill.cancelledAt": { $exists: true } }] },
    { $set: { eWayBill: { number: str(b.number), date, validUpto, vehicleNo: str(b.vehicleNo).toUpperCase() } }, $push: { activity: act(req, "E-way bill saved", str(b.number)) } },
    { new: true }
  );
  if (!done) return fail(res, 409, "This invoice already has an e-way bill");
  res.json({ success: true, data: done.eWayBill });
});

exports.cancelEway = handle(async (req, res) => {
  const inv = await loadInv(req, res);
  if (!inv) return;
  if (!active(inv.eWayBill, "number")) return fail(res, 409, "This invoice has no active e-way bill");
  inv.eWayBill.cancelledAt = new Date();
  inv.activity.push(act(req, "E-way bill cancelled", inv.eWayBill.number));
  await inv.save();
  res.json({ success: true, data: inv.eWayBill });
});
