export const CSV_COLUMNS = [
  { key: "influencerName", label: "Influencer Name", alias: ["influencername", "name", "influencer"] },
  { key: "accountName", label: "Account name", alias: ["accountname", "account", "handle"] },
  { key: "contactNumber", label: "Contact Number", alias: ["contactnumber", "contact", "phone", "phonenumber", "mobile", "mobilenumber", "whatsapp"] },
  { key: "links", label: "Social Links", alias: ["sociallinks", "links", "link", "socialmedialinks"] },
  { key: "category", label: "Category", alias: ["category", "niche", "type"] },
  { key: "followers", label: "Followers", alias: ["followers", "follower", "reach"] },
  { key: "charges", label: "Charges", alias: ["charges", "charge", "rate", "price"] },
  { key: "smInContact", label: "SM in contact", alias: ["smincontact", "sm", "smcontact"] },
  { key: "clientUsed", label: "Client used", alias: ["clientused", "client"] },
  { key: "remarks", label: "Remarks", alias: ["remarks", "remark", "notes"] },
  { key: "location", label: "Location", alias: ["location", "city"] },
];

const DATE_COLUMNS = [
  { key: "onboardingDate", label: "Onboarding Date" },
  { key: "updatedAt", label: "Last Updated" },
];
const colsFor = (withDates) => (withDates ? [...CSV_COLUMNS, ...DATE_COLUMNS] : CSV_COLUMNS);
const dateText = (c, r) => {
  const d = c.key === "onboardingDate" ? r.onboardingDate || r.createdAt : r.updatedAt;
  if (!d) return "";
  const x = new Date(d); // local date, so it matches what the table shows
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const cellVal = (c, r) => (c.key === "onboardingDate" || c.key === "updatedAt" ? dateText(c, r) : r[c.key]);

const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export const toCsv = (rows, withDates = false) => {
  const cols = colsFor(withDates);
  const head = ["S No", ...cols.map((c) => c.label)].map(esc).join(",");
  const lines = rows.map((r, i) =>
    [i + 1, ...cols.map((c) => (c.key === "links" ? (r.links || []).join(" ; ") : cellVal(c, r)))].map(esc).join(",")
  );
  return "\uFEFF" + [head, ...lines].join("\r\n");
};

export const downloadCsv = (text, filename) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

// RFC-4180 style parser (quotes, escaped quotes, commas/newlines inside quotes)
export const parseCsv = (text) => {
  const out = [];
  let row = [], cell = "", q = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) out.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) out.push(row);
  return out;
};

// -> { rows: [{influencerName,...}], unknownHeaders: [] }
export const rowsFromCsv = (text) => rowsFromTable(parseCsv(text));

export const rowsFromTable = (rawTable) => {
  const table = rawTable.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))));
  if (table.length < 2) return { rows: [], unknownHeaders: [] };
  const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
  const map = table[0].map((h) => CSV_COLUMNS.find((c) => c.alias.includes(norm(h)))?.key || null);
  const unknownHeaders = table[0].filter((h, i) => !map[i] && norm(h) !== "sno" && norm(h) !== "slno" && h.trim());
  const rows = table.slice(1).map((cells) => {
    const o = {};
    map.forEach((k, i) => { if (k) o[k] = (cells[i] ?? "").trim(); });
    return o;
  });
  return { rows, unknownHeaders };
};

export const templateCsv = () =>
  toCsv([
    {
      influencerName: "Priya Sharma", accountName: "@priya.sharma", contactNumber: "9876543210", links: ["https://instagram.com/priya.sharma"],
      followers: "125k", charges: "15k - 20k", smInContact: "Eshwar", clientUsed: "Ayna", remarks: "Replies fast", location: "Chennai",
    },
  ]);

// .xlsx -> first sheet (lazy-loaded so the library only ships when used)
export const rowsFromXlsx = async (file) => {
  const { readSheet } = await import("read-excel-file/browser");
  const data = await readSheet(file);
  return rowsFromTable(data.filter((r) => r.some((c) => c !== null && String(c).trim() !== "")));
};

// .xlsx export (lazy-loaded)
export const toXlsxBlob = async (rows, withDates = false) => {
  const cols = colsFor(withDates);
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = ["S No", ...cols.map((c) => c.label)].map((value) => ({
    value, fontWeight: "bold", color: "#ffffff", backgroundColor: "#2f6350", alignVertical: "center",
  }));
  const text = (v) => ({ value: String(v ?? ""), wrap: true, alignVertical: "top" });
  const data = [
    head,
    ...rows.map((r, i) => [
      { value: i + 1, type: Number, alignVertical: "top" },
      ...cols.map((c) => {
        if (c.key === "links") return text((r.links || []).join("\n"));
        if (c.key === "followers") return { value: Number(r.followers) || 0, type: Number, format: "#,##0", alignVertical: "top" };
        return text(cellVal(c, r));
      }),
    ]),
  ];
  const widths = [6, 24, 22, 16, 38, 30, 12, 16, 18, 18, 30, 16, 16, 16];
  return writeExcelFile(data, {
    sheet: "Influencers",
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
  }).toBlob();
};

export const downloadBlob = (blob, filename) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

export const templateRow = {
  influencerName: "Priya Sharma", accountName: "@priya.sharma", contactNumber: "9876543210", links: ["https://instagram.com/priya.sharma"],
  category: "Food Influencers", followers: 125000, charges: "15k - 20k", smInContact: "Eshwar", clientUsed: "Ayna", remarks: "Replies fast", location: "Chennai",
};
