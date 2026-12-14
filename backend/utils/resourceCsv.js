// CSV reading and writing for Resource Management export / import. Excel opens and saves these files.

// Text that Excel would run as a formula is stored as plain text
const cell = (v) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// The leading mark makes Excel read the file as UTF-8
const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");

// Quoted fields may contain commas, quotes and line breaks. Blank lines are dropped.
const parseCsv = (text) => {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      rows.push([...row, field]); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) rows.push([...row, field]);
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
};

// Accepts 2027-01-31, and 31-01-2027 or 31/01/2027 (what Excel writes in India). Returns "" when invalid.
const toIsoDate = (value) => {
  const s = String(value || "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let parts = m ? [m[1], m[2], m[3]] : null;
  if (!parts) {
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) parts = [m[3], m[2], m[1]];
  }
  if (!parts) return "";
  const [y, mo, d] = parts.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : "";
};

// Import columns: [heading in the file, request field]
const IMPORT_COLUMNS = [
  ["Category", "category"], ["Resource Name", "name"], ["Quantity", "quantity"], ["Unit", "unit"],
  ["Required By", "requiredBy"], ["Priority", "priority"], ["Request Type", "requestType"],
  ["Justification", "justification"], ["Specifications", "specifications"],
  ["Estimated Unit Price", "estimatedUnitPrice"], ["Reference Link", "referenceLink"], ["Remarks", "remarks"],
];

module.exports = { toCsv, parseCsv, toIsoDate, IMPORT_COLUMNS };
