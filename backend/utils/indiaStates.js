// GST state / union territory codes (the first two digits of a GSTIN).
// `ut: true` marks union territories without a legislature, where the second half of an intra-state GST is UTGST.
const STATES = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh", true],
  ["05", "Uttarakhand"], ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"],
  ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"],
  ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"],
  ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"],
  ["26", "Dadra and Nagar Haveli and Daman and Diu", true], ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"],
  ["31", "Lakshadweep", true], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"],
  ["35", "Andaman and Nicobar Islands", true], ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh", true],
  ["97", "Other Territory", true],
].map(([code, name, ut]) => ({ code, name, ut: !!ut }));

const byName = new Map(STATES.map((s) => [s.name.toLowerCase(), s]));
const byCode = new Map(STATES.map((s) => [s.code, s]));

exports.STATES = STATES;
exports.findState = (v) => byName.get(String(v || "").trim().toLowerCase()) || byCode.get(String(v || "").trim()) || null;

// Format check only (15 characters, valid state code). The check digit is not verified.
const GSTIN_RE = /^(\d{2})[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
exports.checkGstin = (value) => {
  const g = String(value || "").trim().toUpperCase();
  if (!g) return { ok: true, gstin: "", state: null };
  const m = GSTIN_RE.exec(g);
  if (!m) return { ok: false, message: "GSTIN must be 15 characters, e.g. 33ABCDE1234F1Z5" };
  const state = byCode.get(m[1]);
  if (!state) return { ok: false, message: `GSTIN starts with an unknown state code ${m[1]}` };
  return { ok: true, gstin: g, state };
};
