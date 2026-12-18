export const CSV_COLUMNS = [
  { key: "influencerName", label: "Influencer Name", alias: ["influencername", "name", "influencer", "artistname", "artist", "modelname"] },
  { key: "accountName", label: "Account name", alias: ["accountname", "account", "handle"] },
  { key: "contactNumber", label: "Contact Number", alias: ["contactnumber", "contact", "phone", "phonenumber", "mobile", "mobilenumber", "whatsapp"] },
  { key: "portfolioLink", label: "Portfolio Link", alias: ["portfoliolink", "portfolio", "portfoliourl"] },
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
// Modal Artist export: exactly the columns of that tab, in table order
const MODEL_ORDER = ["onboardingDate", "influencerName", "portfolioLink", "contactNumber", "charges", "location", "smInContact", "clientUsed", "remarks"];
const colsFor = (withDates, model) => {
  const all = [...CSV_COLUMNS, ...DATE_COLUMNS];
  if (model) {
    return MODEL_ORDER.map((k) => {
      const c = all.find((x) => x.key === k);
      return k === "influencerName" ? { ...c, label: "Artist Name" } : k === "charges" ? { ...c, label: "Charges (₹)" } : c;
    }).filter((c) => withDates || c.key !== "onboardingDate");
  }
  return [...CSV_COLUMNS.filter((c) => c.key !== "portfolioLink"), ...(withDates ? DATE_COLUMNS : [])];
};
const dateText = (c, r) => {
  const d = c.key === "onboardingDate" ? r.onboardingDate || r.createdAt : r.updatedAt;
  if (!d) return "";
  const x = new Date(d); // local date, so it matches what the table shows
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const cellVal = (c, r, model) =>
  c.key === "onboardingDate" || c.key === "updatedAt" ? dateText(c, r)
  : model && c.key === "charges" ? (r.chargeAmount ?? "")
  : Array.isArray(r[c.key]) ? r[c.key].join(", ") : r[c.key];

const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export const toCsv = (rows, withDates = false, model = false) => {
  const cols = colsFor(withDates, model);
  const head = ["S No", ...cols.map((c) => c.label)].map(esc).join(",");
  const lines = rows.map((r, i) =>
    [i + 1, ...cols.map((c) => (c.key === "links" ? (r.links || []).join(" ; ") : cellVal(c, r, model)))].map(esc).join(",")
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

export const templateCsv = (model = false) =>
  toCsv([
    {
      influencerName: "Priya Sharma", accountName: "@priya.sharma", contactNumber: "9876543210", links: ["https://instagram.com/priya.sharma"],
      followers: "125k", charges: "15k - 20k", smInContact: "Eshwar", clientUsed: "Ayna", remarks: "Replies fast", location: "Chennai", portfolioLink: "https://instagram.com/priya.sharma", chargeAmount: 25000,
    },
  ], false, model);

// .xlsx -> first sheet (lazy-loaded so the library only ships when used)
export const rowsFromXlsx = async (file) => {
  const { readSheet } = await import("read-excel-file/browser");
  const data = await readSheet(file);
  return rowsFromTable(data.filter((r) => r.some((c) => c !== null && String(c).trim() !== "")));
};

// .xlsx export (lazy-loaded)
export const toXlsxBlob = async (rows, withDates = false, model = false) => {
  const cols = colsFor(withDates, model);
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
        if (model && c.key === "charges") {
          // Indian digit grouping (1,00,000) in Excel
          return r.chargeAmount == null || r.chargeAmount === ""
            ? text("")
            : { value: Number(r.chargeAmount), type: Number, format: '[>=10000000]"₹"##\\,##\\,##\\,##0;[>=100000]"₹"##\\,##\\,##0;"₹"##,##0', alignVertical: "top" };
        }
        return text(cellVal(c, r, model));
      }),
    ]),
  ];
  const W = { influencerName: 24, accountName: 22, contactNumber: 16, portfolioLink: 34, links: 38, category: 30, followers: 12, charges: 16, smInContact: 18, clientUsed: 18, remarks: 30, location: 16, onboardingDate: 16, updatedAt: 16 };
  const widths = [6, ...cols.map((c) => W[c.key] || 16)];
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
  portfolioLink: "https://instagram.com/priya.sharma", category: "Food Influencers", followers: 125000, charges: "15k - 20k", smInContact: "Eshwar", clientUsed: "Ayna", remarks: "Replies fast", location: "Chennai",
};
