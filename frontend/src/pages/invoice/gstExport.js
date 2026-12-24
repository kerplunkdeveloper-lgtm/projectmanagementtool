import { downloadBlob } from "../influencers/influencerCsv";
import { toCsvBlob } from "./reportExport";

const MONEY_FMT = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00';
const safeText = (v) => { const s = String(v ?? ""); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
const SHEET = { b2b: "B2B", b2cl: "B2CL", b2cs: "B2CS", exp: "Exports", cdnr: "CDNR", cdnur: "CDNUR", nil: "Nil", hsn: "HSN", docs: "Docs" };

export const downloadJson = (obj, name) => downloadBlob(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }), name);

// One sheet per GSTR-1 table (plus a 3B sheet) so the accountant can check each section on its own
export const downloadGstWorkbook = async (gst) => {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = (cols) => cols.map((c) => ({ value: c.label, fontWeight: "bold", color: "#ffffff", backgroundColor: "#2f6350" }));
  const cell = (c, v, bold) => {
    if (v === "" || v === null || v === undefined) return { value: "" };
    if (c.type === "money") return { value: Number(v), type: Number, format: MONEY_FMT, fontWeight: bold ? "bold" : undefined };
    if (c.type === "number") return { value: Number(v), type: Number, format: "#,##0.##", fontWeight: bold ? "bold" : undefined };
    return { value: safeText(v), fontWeight: bold ? "bold" : undefined };
  };
  const sheets = gst.gstr1.tables.filter((t) => t.rows.length).map((t) => ({
    sheet: SHEET[t.key] || t.key,
    data: [head(t.columns), ...t.rows.map((r) => t.columns.map((c) => cell(c, r[c.key]))),
      ...(t.totals ? [t.columns.map((c, i) => (i === 0 ? { value: "Total", fontWeight: "bold" } : cell(c, t.totals[c.key], true)))] : [])],
    columns: t.columns.map((c) => ({ width: c.type === "money" ? 16 : c.type === "number" ? 12 : 20 })),
    stickyRowsCount: 1,
  }));
  const b = gst.gstr3b.sup_details;
  const three = [
    ["3.1(a) Outward taxable supplies (other than zero rated, nil rated, exempted)", b.osup_det],
    ["3.1(b) Outward taxable supplies (zero rated)", b.osup_zero],
    ["3.1(c) Other outward supplies (nil rated, exempted)", b.osup_nil_exmp],
  ].map(([label, o]) => [{ value: label }, ...["txval", "iamt", "camt", "samt"].map((k) => ({ value: Number(o[k] || 0), type: Number, format: MONEY_FMT }))]);
  sheets.unshift({
    sheet: "GSTR-3B",
    data: [["Nature of supply", "Taxable value", "IGST", "CGST", "SGST / UTGST"].map((v) => ({ value: v, fontWeight: "bold", color: "#ffffff", backgroundColor: "#2f6350" })), ...three],
    columns: [{ width: 70 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }],
    stickyRowsCount: 1,
  });
  const blob = await writeExcelFile(sheets).toBlob();
  downloadBlob(blob, `gst-returns_${gst.period.fp}.xlsx`);
};

export const downloadTableCsv = (table, fp) => downloadBlob(toCsvBlob({ columns: table.columns, rows: table.rows, totals: table.totals }), `gstr1-${table.key}_${fp}.csv`);
