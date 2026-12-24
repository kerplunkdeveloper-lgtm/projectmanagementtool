// Encrypts the passwords and API secrets the invoice user saves (SMTP, WhatsApp, Razorpay), so the database never holds them in plain text.
// AES-256-GCM; the key comes from INVOICE_SECRET_KEY, or from JWT_SECRET when that is not set.
const crypto = require("crypto");

const keyOf = () => {
  const base = process.env.INVOICE_SECRET_KEY || process.env.JWT_SECRET;
  if (!base) throw new Error("Server secret key is not set. Add INVOICE_SECRET_KEY to the server environment.");
  return crypto.createHash("sha256").update(`invoice-integrations:${base}`).digest();
};

exports.encrypt = (plain) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", keyOf(), iv);
  const enc = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return `v1.${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${enc.toString("base64")}`;
};

exports.decrypt = (token) => {
  if (!token) return "";
  const [v, iv, tag, enc] = String(token).split(".");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("Saved secret is damaged. Enter it again.");
  const d = crypto.createDecipheriv("aes-256-gcm", keyOf(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  try {
    return Buffer.concat([d.update(Buffer.from(enc, "base64")), d.final()]).toString("utf8");
  } catch {
    throw new Error("Saved secret cannot be read (the server key changed). Enter it again.");
  }
};

// Hosts that point inside the server's own network are refused for outgoing connections
exports.isPrivateHost = (host) => {
  const h = String(host || "").trim().toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "0.0.0.0" || h === "::1" || h.startsWith("[")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  return false;
};
