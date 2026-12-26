// Validates and tidies the customer form before it is saved
const { findState, checkGstin } = require("./indiaStates");

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const text = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const fields = (source, keys) => Object.fromEntries(keys.map((k) => [k, text(source?.[k])]));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADDRESS = ["attention", "country", "street1", "street2", "city", "state", "pincode", "phone"];
const CONTACT = ["salutation", "firstName", "lastName", "email", "workPhone", "mobile"];
// Rows where the person typed nothing are dropped
const rows = (list, keys, significant = keys) => (Array.isArray(list) ? list : []).slice(0, 20).map((r) => fields(r, keys)).filter((r) => significant.some((k) => r[k]));

exports.cleanCustomer = (body) => {
  const d = fields(body, ["name", "salutation", "firstName", "lastName", "company", "email", "workCode", "workPhone", "mobileCode", "mobile", "language", "pan", "gstin", "website", "department", "designation", "x", "skype", "facebook"]);
  if (!d.name) throw bad("Display name is required");
  if (d.email && !EMAIL.test(d.email)) throw bad("Enter a valid email address");
  for (const k of ["workPhone", "mobile"]) if (d[k] && !/^[\d\s-]{5,15}$/.test(d[k])) throw bad("Enter a valid phone number");
  d.pan = d.pan.toUpperCase();
  if (d.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(d.pan)) throw bad("PAN must look like ABCDE1234F");
  const g = checkGstin(d.gstin);
  if (!g.ok) throw bad(g.message);
  d.gstin = g.gstin;

  d.customerType = body.customerType === "Individual" ? "Individual" : "Business";
  d.paymentTerms = [0, 15, 30, 45, 60].includes(Number(body.paymentTerms)) ? Number(body.paymentTerms) : 0;
  d.portal = body.portal === true;
  d.remarks = text(body.remarks, 2000);
  d.billing = fields(body.billing, ADDRESS);
  d.shipping = fields(body.shipping, ADDRESS);
  d.contacts = rows(body.contacts, CONTACT, ["firstName", "lastName", "email", "workPhone", "mobile"]);
  if (d.contacts.some((c) => c.email && !EMAIL.test(c.email))) throw bad("A contact person has an invalid email address");
  d.customFields = rows(body.customFields, ["label", "value"]);

  const b = d.billing;
  d.phone = d.workPhone ? `${d.workCode} ${d.workPhone}`.trim() : d.mobile ? `${d.mobileCode} ${d.mobile}`.trim() : "";
  d.address = [b.street1, b.street2, [b.city, b.pincode].filter(Boolean).join(" - "), b.country === "India" ? "" : b.country].filter(Boolean).join(", ");
  d.state = findState(b.state)?.name || g.state?.name || "";
  return d;
};
