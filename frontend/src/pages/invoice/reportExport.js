import { downloadBlob } from "../influencers/influencerCsv";

// Report tables come from the server as { columns: [{key,label,type}], rows, totals }.
// Money and number cells stay numbers in the file, so Excel can add them up.
const MONEY_FMT = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00';

const fileName = (report, ext) => `${report.name}_${report.from || "start"}_to_${report.to || "today"}.${ext}`;

// A text cell that starts with = + - @ could run as a formula when the file is opened in a spreadsheet
const safeText = (v) => {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const dataRows = (report) => {
  const rows = report.rows.map((r) => report.columns.map((c) => r[c.key]));
  const totals = report.totals ? [report.columns.map((c, i) => (i === 0 ? "Total" : report.totals[c.key] ?? ""))] : [];
  return { rows, totals };
};

export const toCsvBlob = (report) => {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const cell = (c, v) => {
    if (v === "" || v === null || v === undefined) return "";
    if (c.type === "money" || c.type === "number") return String(v);
    return esc(safeText(v));
  };
  const { rows, totals } = dataRows(report);
  const lines = [
    report.columns.map((c) => esc(c.label)).join(","),
    ...[...rows, ...totals].map((r) => r.map((v, i) => (r === totals[0] && i === 0 ? esc(v) : cell(report.columns[i], v))).join(",")),
  ];
  return new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
};

export const toXlsxBlob = async (report) => {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = report.columns.map((c) => ({ value: c.label, fontWeight: "bold", color: "#ffffff", backgroundColor: "#2f6350", alignVertical: "center" }));
  const body = (c, v, bold) => {
    if (v === "" || v === null || v === undefined) return { value: "", fontWeight: bold ? "bold" : undefined };
    if (c.type === "money") return { value: Number(v), type: Number, format: MONEY_FMT, fontWeight: bold ? "bold" : undefined };
    if (c.type === "number") return { value: Number(v), type: Number, format: "#,##0.##", fontWeight: bold ? "bold" : undefined };
    return { value: safeText(v), fontWeight: bold ? "bold" : undefined };
  };
  const { rows, totals } = dataRows(report);
  const data = [head, ...rows.map((r) => r.map((v, i) => body(report.columns[i], v))), ...totals.map((r) => r.map((v, i) => (i === 0 ? { value: String(v), fontWeight: "bold" } : body(report.columns[i], v, true))))];
  const widths = report.columns.map((c) => (c.type === "money" ? 16 : c.type === "number" ? 12 : c.type === "date" ? 13 : Math.max(14, Math.min(34, c.label.length + 8))));
  return writeExcelFile(data, { sheet: report.title.slice(0, 30), columns: widths.map((width) => ({ width })), stickyRowsCount: 1 }).toBlob();
};

export const downloadCsv = (report) => downloadBlob(toCsvBlob(report), fileName(report, "csv"));
export const downloadXlsx = async (report) => downloadBlob(await toXlsxBlob(report), fileName(report, "xlsx"));
