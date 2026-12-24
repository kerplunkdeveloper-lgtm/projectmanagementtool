// Razorpay payment links and webhook checks. Network calls use fetch with a timeout; the keys come from the account's saved settings.
const crypto = require("crypto");

const API = "https://api.razorpay.com/v1";

// Razorpay signs the raw request body with the webhook secret (HMAC SHA256, hex)
exports.verifySignature = (rawBody, signature, secret) => {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

exports.createPaymentLink = async ({ keyId, keySecret, amount, invoice, customer, callbackUrl, fetchFn = fetch }) => {
  const paise = Math.round(amount * 100);
  if (!(paise >= 100)) throw new Error("The amount is too small for an online payment");
  const body = {
    amount: paise, currency: "INR", accept_partial: false,
    reference_id: `${invoice.id}-${Date.now().toString(36)}`.slice(0, 40),
    description: `Invoice ${invoice.number}`.slice(0, 250),
    customer: { name: customer.name || undefined, email: customer.email || undefined, contact: customer.phone || undefined },
    notify: { sms: false, email: false }, reminder_enable: false,
    notes: { invoice: String(invoice.id), number: invoice.number },
    ...(callbackUrl ? { callback_url: callbackUrl, callback_method: "get" } : {}),
  };
  const res = await fetchFn(`${API}/payment_links`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.short_url) throw new Error(json?.error?.description || `Razorpay did not create the payment link (${res.status})`);
  return { id: json.id, url: json.short_url };
};
