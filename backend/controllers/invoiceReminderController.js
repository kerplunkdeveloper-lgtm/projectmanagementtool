// Invoice SaaS module (slice 7): automatic payment reminders. Rules and wording are in utils/invoiceReminders.js.
const crypto = require("crypto");
const Invoice = require("../models/Invoice");
const InvoiceSetting = require("../models/InvoiceSetting");
const InvoiceReminderLog = require("../models/InvoiceReminderLog");
const calc = require("../utils/invoiceCalc");
const rem = require("../utils/invoiceReminders");
const secrets = require("../utils/invoiceSecrets");
const mailerDefault = require("../utils/invoiceMailer");
const pdfUtil = require("../utils/invoicePdf");
const { handle, fail, isId, getSettings, BALANCE } = require("./invoiceController").shared;
const { internals } = require("./invoiceConnectController");

const DAY = 86400000;
const IST_MS = 5.5 * 3600 * 1000;
const startOfIstDay = (dayNumber) => new Date(dayNumber * DAY - IST_MS);
const frontUrl = () => { const b = String(process.env.FRONTEND_URL || "").replace(/\/+$/, ""); return /^https?:\/\//.test(b) ? b : ""; };
const clean = (e) => String(e?.message || e || "Could not send").replace(/\s+/g, " ").slice(0, 200);

const rulesOf = (s) => ({ ...rem.readRules({}, s?.reminders || {}).value });

// Claims "this reminder, for this invoice" so it can only go out once. A failed one may be tried again, up to 3 times.
const claim = async (org, inv, offset, base) => {
  const key = rem.keyOf(offset);
  try {
    return await InvoiceReminderLog.create({ org, invoice: inv._id, invoiceNumber: inv.number, customerName: inv.customerName, key, offset, attempts: 1, ...base });
  } catch (e) {
    if (e.code !== 11000) throw e;
    return InvoiceReminderLog.findOneAndUpdate({ invoice: inv._id, key, status: "failed", attempts: { $lt: 3 } }, { $set: { status: "pending" }, $inc: { attempts: 1 } }, { new: true });
  }
};

// Finds and (unless dryRun) sends the reminders that are due today for one account.
// opts: dryRun, now, ignoreHour (manual "send now"), mailer (for tests)
const runForOrg = async (org, opts = {}) => {
  const { dryRun = false, now = new Date(), ignoreHour = false, mailer = mailerDefault } = opts;
  const out = { sent: 0, failed: 0, skipped: 0, planned: [] };
  const s = await internals.loadSecrets(org);
  if (!s) return out;
  const rules = rulesOf(s);
  if (!dryRun && !rules.enabled) return out;
  if (!dryRun && !ignoreHour && rem.istHour(now) < rules.sendHour) return out;
  const offsets = rem.offsets(rules);
  if (!offsets.length) return out;

  const today = rem.istDay(now);
  const from = startOfIstDay(today - offsets[offsets.length - 1]);
  const to = startOfIstDay(today - offsets[0] + 1);
  const list = await Invoice.find({ org, status: "Sent", remindersPaused: { $ne: true }, dueDate: { $gte: from, $lt: to }, $expr: { $gt: [BALANCE, 0.004] } }).lean();
  const due = list.map((inv) => ({ inv, offset: rem.offsetOf(inv.dueDate, now) })).filter((x) => offsets.includes(x.offset));
  if (!due.length) return out;

  const enabled = { email: !!(s.integrations?.email?.enabled && s.integrations.email.host), whatsapp: !!(s.integrations?.whatsapp?.enabled && s.integrations.whatsapp.phoneNumberId) };
  const done = new Map((await InvoiceReminderLog.find({ invoice: { $in: due.map((x) => x.inv._id) } }).select("invoice key status").lean()).map((l) => [`${l.invoice}:${l.key}`, l.status]));
  const plain = dryRun ? null : await InvoiceSetting.findOne({ org }).select("-integrations").lean();
  const base = frontUrl();
  const business = s.businessName || "us";

  for (const { inv, offset } of due) {
    const pick = rem.pickChannel(inv, rules.channels, enabled);
    const balance = calc.payState(inv).balance;
    const prior = done.get(`${inv._id}:${rem.keyOf(offset)}`);
    if (dryRun) {
      out.planned.push({ invoiceId: inv._id, number: inv.number, customer: inv.customerName, offset, label: rem.labelOf(offset), balance, channel: pick.channel, to: pick.to, problem: pick.channel ? "" : pick.why, already: prior || "" });
      continue;
    }
    if (prior && prior !== "failed") continue;
    const log = await claim(org, inv, offset, { channel: pick.channel, to: pick.to });
    if (!log) continue;
    if (!pick.channel) {
      await InvoiceReminderLog.updateOne({ _id: log._id }, { $set: { status: "skipped", error: pick.why } });
      out.skipped++;
      continue;
    }
    try {
      let token = inv.shareToken;
      if (!token && base) { token = crypto.randomBytes(24).toString("base64url"); await Invoice.updateOne({ _id: inv._id, shareToken: { $exists: false } }, { $set: { shareToken: token } }); const fresh = await Invoice.findById(inv._id).select("shareToken").lean(); token = fresh?.shareToken || token; }
      const link = token && base ? `${base}/portal/i/${token}` : "";
      const msg = rem.compose({ inv, offset, balance, business, link, extraNote: rules.extraNote });
      if (pick.channel === "email") {
        const cfg = s.integrations.email;
        let attachments;
        if (rules.attachPdf) {
          try { attachments = [{ filename: pdfUtil.fileName("invoice", inv), content: await pdfUtil.buildPdf("invoice", inv, plain || {}), contentType: "application/pdf" }]; } catch (e) { console.error("[invoice reminder pdf]", e.message); }
        }
        await mailer.sendEmail({ cfg, pass: secrets.decrypt(cfg.passEnc), to: pick.to, subject: msg.subject, text: msg.text, html: msg.html, attachments });
      } else {
        const cfg = s.integrations.whatsapp;
        await mailer.sendWhatsapp({ cfg, token: secrets.decrypt(cfg.tokenEnc), to: pick.to, params: [inv.customerName, inv.number, msg.amt, link || business] });
      }
      await InvoiceReminderLog.updateOne({ _id: log._id }, { $set: { status: "sent", sentAt: new Date(), error: "" } });
      await Invoice.updateOne({ _id: inv._id }, { $push: { activity: { at: new Date(), byName: "System", action: `Auto reminder sent by ${pick.channel === "email" ? "Email" : "WhatsApp"}`, note: `${rem.labelOf(offset)} · ${pick.to}` } } });
      out.sent++;
    } catch (e) {
      await InvoiceReminderLog.updateOne({ _id: log._id }, { $set: { status: "failed", error: clean(e) } });
      out.failed++;
    }
  }
  return out;
};
exports.runForOrg = runForOrg;

// Every account that has reminders switched on (called by the scheduler)
exports.runAll = async (opts = {}) => {
  const orgs = await InvoiceSetting.find({ "reminders.enabled": true }).select("org").lean();
  const total = { accounts: orgs.length, sent: 0, failed: 0, skipped: 0 };
  for (const o of orgs) {
    try {
      const r = await runForOrg(o.org, opts);
      total.sent += r.sent; total.failed += r.failed; total.skipped += r.skipped;
    } catch (e) {
      console.error("[Invoice reminders] account failed:", e.message);
    }
  }
  return total;
};

// ───────────────────────── routes ─────────────────────────
exports.overview = handle(async (req, res) => {
  const s = await getSettings(req.org);
  const full = await internals.loadSecrets(req.org);
  const [log, preview] = await Promise.all([
    InvoiceReminderLog.find({ org: req.org }).sort({ createdAt: -1 }).limit(50).lean(),
    runForOrg(req.org, { dryRun: true }),
  ]);
  res.json({
    success: true,
    data: {
      settings: rulesOf(s),
      connections: { email: !!(full?.integrations?.email?.enabled && full.integrations.email.host), whatsapp: !!(full?.integrations?.whatsapp?.enabled && full.integrations.whatsapp.phoneNumberId) },
      appUrlSet: !!frontUrl(),
      today: preview.planned,
      log,
    },
  });
});

exports.save = handle(async (req, res) => {
  const s = await getSettings(req.org);
  const r = rem.readRules(req.body || {}, s.reminders || {});
  if (r.error) return fail(res, 400, r.error);
  s.reminders = r.value;
  await s.save();
  res.json({ success: true, data: rulesOf(s) });
});

exports.runNow = handle(async (req, res) => {
  const s = await getSettings(req.org);
  if (!rulesOf(s).enabled) return fail(res, 409, "Turn on automatic reminders first");
  const r = await runForOrg(req.org, { ignoreHour: true });
  res.json({ success: true, data: { sent: r.sent, failed: r.failed, skipped: r.skipped }, message: r.sent || r.failed || r.skipped ? `${r.sent} sent, ${r.failed} failed, ${r.skipped} skipped` : "Nothing is due today" });
});

exports.pauseInvoice = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const paused = !!req.body?.paused;
  const inv = await Invoice.findOneAndUpdate({ _id: req.params.id, org: req.org }, paused ? { $set: { remindersPaused: true } } : { $unset: { remindersPaused: 1 } }, { new: true }).select("remindersPaused");
  if (!inv) return fail(res, 404, "Invoice not found");
  res.json({ success: true, data: { remindersPaused: !!inv.remindersPaused } });
});
