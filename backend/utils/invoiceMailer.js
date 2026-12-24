// Sends invoice emails through the account's own SMTP details, and WhatsApp messages through the WhatsApp Cloud API.
const nodemailer = require("nodemailer");

const clean = (e) => String(e?.message || e || "Could not send").replace(/\s+/g, " ").slice(0, 200);

exports.sendEmail = async ({ cfg, pass, to, subject, text, html, transport, attachments }) => {
  const t = transport || nodemailer.createTransport({
    host: cfg.host, port: cfg.port, secure: !!cfg.secure, auth: cfg.user ? { user: cfg.user, pass } : undefined,
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  try {
    const info = await t.sendMail({ from: cfg.fromName ? `"${String(cfg.fromName).replace(/"/g, "")}" <${cfg.fromEmail}>` : cfg.fromEmail, to, subject, text, html, ...(attachments?.length ? { attachments } : {}) });
    return { id: info.messageId };
  } catch (e) {
    throw new Error(`Email was not sent: ${clean(e)}`);
  }
};

// Cloud API template message. {{1}} customer, {{2}} document number, {{3}} amount, {{4}} link
exports.sendWhatsapp = async ({ cfg, token, to, params, fetchFn = fetch }) => {
  const res = await fetchFn(`https://graph.facebook.com/v20.0/${cfg.phoneNumberId}/messages`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name: cfg.templateName, language: { code: cfg.language || "en" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: String(text).slice(0, 500) })) }] },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`WhatsApp was not sent: ${clean(json?.error?.message || res.status)}`);
  return { id: json?.messages?.[0]?.id };
};
