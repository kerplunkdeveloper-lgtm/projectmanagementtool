// Invoice SaaS module (slice 7): automatic payment reminders. Pure rules and wording here; the database work is in
// controllers/invoiceReminderController.js. Days are counted on the Indian calendar (UTC+5:30), whatever the server clock.
const IST_MS = 5.5 * 3600 * 1000;
const DAY = 86400000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEFAULTS = { enabled: false, beforeDays: [3], onDue: true, afterDays: [3, 7, 14], channels: ["email", "whatsapp"], attachPdf: true, sendHour: 10, extraNote: "" };

const istDay = (d) => Math.floor((new Date(d).getTime() + IST_MS) / DAY);
const istHour = (d) => new Date(new Date(d).getTime() + IST_MS).getUTCHours();
exports.istDay = istDay;
exports.istHour = istHour;

// Reads the settings a user sent. Returns { value } or { error }.
exports.readRules = (b = {}, cur = {}) => {
  const out = { ...DEFAULTS, ...(typeof cur.toObject === "function" ? cur.toObject() : cur) };
  const days = (v, max, limit, label) => {
    if (!Array.isArray(v)) return { error: `${label} must be a list of days` };
    const n = [...new Set(v.map((x) => Number(x)))];
    if (n.some((x) => !Number.isInteger(x) || x < 1 || x > max)) return { error: `${label}: use whole days from 1 to ${max}` };
    if (n.length > limit) return { error: `${label}: at most ${limit} reminders` };
    return { value: n.sort((a, c) => a - c) };
  };
  if (b.beforeDays !== undefined) { const r = days(b.beforeDays, 30, 3, "Before due date"); if (r.error) return r; out.beforeDays = r.value; }
  if (b.afterDays !== undefined) { const r = days(b.afterDays, 90, 5, "After due date"); if (r.error) return r; out.afterDays = r.value; }
  if (b.enabled !== undefined) out.enabled = !!b.enabled;
  if (b.onDue !== undefined) out.onDue = !!b.onDue;
  if (b.attachPdf !== undefined) out.attachPdf = !!b.attachPdf;
  if (b.channels !== undefined) {
    if (!Array.isArray(b.channels) || b.channels.some((c) => !["email", "whatsapp"].includes(c))) return { error: "Choose email and/or WhatsApp" };
    out.channels = [...new Set(b.channels)];
    if (out.enabled && !out.channels.length) return { error: "Choose at least one way to send reminders" };
  }
  if (b.sendHour !== undefined) {
    const h = Number(b.sendHour);
    if (!Number.isInteger(h) || h < 0 || h > 23) return { error: "Send time must be an hour from 0 to 23" };
    out.sendHour = h;
  }
  if (b.extraNote !== undefined) out.extraNote = String(b.extraNote || "").trim().slice(0, 300);
  if (out.enabled && !out.beforeDays.length && !out.onDue && !out.afterDays.length) return { error: "Turn on at least one reminder day" };
  return { value: out };
};

// The day offsets (relative to the due date) on which a reminder goes out: -3 = three days before, 0 = due date, 7 = a week late
exports.offsets = (r) => [...(r.beforeDays || []).map((d) => -d), ...(r.onDue ? [0] : []), ...(r.afterDays || [])].sort((a, b) => a - b);
exports.offsetOf = (dueDate, now = new Date()) => istDay(now) - istDay(dueDate);
exports.keyOf = (offset) => `o${offset}`;
exports.labelOf = (offset) => (offset < 0 ? `${-offset} day${offset === -1 ? "" : "s"} before due date` : offset === 0 ? "On the due date" : `${offset} day${offset === 1 ? "" : "s"} after due date`);

const normalisePhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : "";
};
exports.normalisePhone = normalisePhone;

// Picks how to reach the customer. channels = the account's preferred order; enabled = which connections are set up.
exports.pickChannel = (inv, channels, enabled) => {
  const email = inv.customerInfo?.email;
  const phone = normalisePhone(inv.customerInfo?.whatsapp || inv.customerInfo?.phone);
  for (const c of channels) {
    if (c === "email" && enabled.email && EMAIL_RE.test(email || "")) return { channel: "email", to: email };
    if (c === "whatsapp" && enabled.whatsapp && phone) return { channel: "whatsapp", to: phone };
  }
  const why = !channels.length ? "No sending method chosen"
    : channels.every((c) => !enabled[c]) ? "Email/WhatsApp is not set up in Connections"
      : "Customer has no usable email or WhatsApp number";
  return { channel: "", to: "", why };
};

const money = (n) => `Rs ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dmy = (d) => { const x = new Date(d); return `${String(x.getDate()).padStart(2, "0")}-${String(x.getMonth() + 1).padStart(2, "0")}-${x.getFullYear()}`; };

exports.compose = ({ inv, offset, balance, business, link, extraNote }) => {
  const amt = money(balance);
  const when = offset < 0 ? `is due on ${dmy(inv.dueDate)} (in ${-offset} day${offset === -1 ? "" : "s"})` : offset === 0 ? "is due today" : `was due on ${dmy(inv.dueDate)} and is now ${offset} day${offset === 1 ? "" : "s"} overdue`;
  const subject = offset < 0 ? `Upcoming payment: invoice ${inv.number} (${amt})` : offset === 0 ? `Payment due today: invoice ${inv.number} (${amt})` : `Overdue: invoice ${inv.number} (${amt})`;
  const note = extraNote ? `\n\n${extraNote}` : "";
  const text = `Hi ${inv.customerName},\n\nThis is a reminder that invoice ${inv.number} for ${amt} ${when}.${link ? `\n\nView and pay here:\n${link}` : ""}${note}\n\nIf you have already paid, please ignore this message.\n\nThank you,\n${business}`;
  const html = `<p>Hi ${esc(inv.customerName)},</p><p>This is a reminder that invoice <b>${esc(inv.number)}</b> for <b>${esc(amt)}</b> ${esc(when)}.</p>${link ? `<p><a href="${esc(link)}">View and pay</a></p>` : ""}${extraNote ? `<p>${esc(extraNote).replace(/\n/g, "<br>")}</p>` : ""}<p>If you have already paid, please ignore this message.</p><p>Thank you,<br>${esc(business)}</p>`;
  return { subject, text, html, amt };
};
