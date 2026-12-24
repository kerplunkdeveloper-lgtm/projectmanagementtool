import React, { useState } from "react";
import toast from "react-hot-toast";
import { LuChartColumn, LuDownload, LuPrinter } from "react-icons/lu";
import { inputCls, GhostBtn, Empty, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, dayStr, apiError } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";
import { downloadCsv, downloadXlsx } from "./reportExport";

const REPORTS = [
  { group: "Sales", items: [["sales-by-customer", "Sales by customer"], ["sales-by-item", "Sales by item"], ["sales-register", "Sales register"]] },
  { group: "Receivables", items: [["receivables-aging", "Receivables aging"], ["payments-received", "Payments received"]] },
  { group: "Tax", items: [["gst-summary", "GST summary"], ["hsn-summary", "HSN / SAC summary"], ["tds", "TDS receivable"]] },
  { group: "Projects", items: [["project-hours", "Project hours"], ["timesheet", "Timesheet"]] },
  { group: "Expenses", items: [["expenses", "Expenses"]] },
];
const NO_DATES = new Set(["receivables-aging"]);

// Indian financial year runs 1 April to 31 March
const presets = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const fyStart = m >= 3 ? y : y - 1;
  const d = (yy, mm, dd) => dayStr(new Date(yy, mm, dd));
  const qStartMonth = Math.floor(m / 3) * 3;
  return [
    ["This month", d(y, m, 1), d(y, m + 1, 0)],
    ["Last month", d(y, m - 1, 1), d(y, m, 0)],
    ["This quarter", d(y, qStartMonth, 1), d(y, qStartMonth + 3, 0)],
    [`FY ${fyStart}-${String(fyStart + 1).slice(2)}`, d(fyStart, 3, 1), d(fyStart + 1, 2, 31)],
    [`FY ${fyStart - 1}-${String(fyStart).slice(2)}`, d(fyStart - 1, 3, 1), d(fyStart, 2, 31)],
  ];
};

const showDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8)}-${s.slice(5, 7)}-${s.slice(0, 4)}` : s);
const cellText = (c, v) => {
  if (v === "" || v === null || v === undefined) return "";
  if (c.type === "money") return money(v);
  if (c.type === "date") return showDate(v);
  return v;
};

const Reports = () => {
  const ps = presets();
  const [name, setName] = useState("sales-by-customer");
  const [from, setFrom] = useState(ps[3][1]);
  const [to, setTo] = useState(ps[3][2]);
  const [groupBy, setGroupBy] = useState("category");
  const [busy, setBusy] = useState(false);
  const dated = !NO_DATES.has(name);
  const bad = dated && from && to && from > to;
  const { data, loading } = useLoad(() => (bad ? Promise.resolve(null) : invoiceApi.report(name, { ...(dated ? { from, to } : {}), ...(name === "expenses" ? { groupBy } : {}) })), [name, from, to, groupBy, bad]);
  const report = data?.data && data.data.name === name ? data.data : null;

  const exportAs = async (fn) => {
    if (!report) return;
    setBusy(true);
    try { await fn(report); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };

  return (
    <InvoicePage title="Reports" subtitle="Sales, receivables, tax and expenses. Download as Excel or CSV, or print." icon={LuChartColumn}
      actions={report && (
        <>
          <GhostBtn type="button" disabled={busy} onClick={() => exportAs(downloadXlsx)}><LuDownload className="inline mr-1.5 -mt-0.5" />Excel</GhostBtn>
          <GhostBtn type="button" disabled={busy} onClick={() => exportAs(async (r) => downloadCsv(r))}><LuDownload className="inline mr-1.5 -mt-0.5" />CSV</GhostBtn>
          <GhostBtn type="button" onClick={() => window.print()}><LuPrinter className="inline mr-1.5 -mt-0.5" />Print / PDF</GhostBtn>
        </>
      )}>
      <style>{`@media print { body * { visibility: hidden !important; } #report-print, #report-print * { visibility: visible !important; } #report-print { position: absolute; left: 0; top: 0; width: 100%; border: 0 !important; box-shadow: none !important; } }`}</style>
      <div className="grid lg:grid-cols-[220px_1fr] gap-4">
        <nav aria-label="Reports" className="space-y-3">
          {REPORTS.map((g) => (
            <div key={g.group}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 px-2">{g.group}</p>
              {g.items.map(([k, label]) => (
                <button key={k} type="button" onClick={() => setName(k)} aria-current={name === k ? "page" : undefined}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${name === k ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"}`}>{label}</button>
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-end gap-2.5">
            {dated && (
              <>
                <select aria-label="Period" className={`${selectCls} !w-44`} value="" onChange={(e) => { const p = ps[Number(e.target.value)]; if (p) { setFrom(p[1]); setTo(p[2]); } }}>
                  <option value="">Choose period…</option>
                  {ps.map((p, i) => <option key={p[0]} value={i}>{p[0]}</option>)}
                </select>
                <label className="text-xs text-slate-500">From<input type="date" className={`${inputCls} !w-40 block`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="text-xs text-slate-500">To<input type="date" className={`${inputCls} !w-40 block`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
              </>
            )}
            {name === "expenses" && (
              <label className="text-xs text-slate-500">Group by
                <select className={`${selectCls} !w-40 block`} value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                  <option value="category">Category</option><option value="customer">Customer</option><option value="month">Month</option><option value="detail">No grouping (list)</option>
                </select>
              </label>
            )}
          </div>
          {bad && <p role="alert" className="text-sm text-rose-600">The start date is after the end date.</p>}

          {!report ? <Empty>{loading ? "Loading..." : "Choose a report."}</Empty> : (
            <div id="report-print" className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] p-4 space-y-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{report.title}</h2>
                <p className="text-xs text-slate-500">{dated ? `${showDate(report.from) || "Start"} to ${showDate(report.to) || "today"}` : `As of ${showDate(dayStr())}`} · {report.rows.length} row{report.rows.length === 1 ? "" : "s"}</p>
              </div>
              {report.summary?.length > 0 && (
                <div className="flex flex-wrap gap-2">{report.summary.map((s) => <span key={s.label} className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs"><span className="text-slate-500">{s.label}: </span><b className="tabular-nums">{money(s.value)}</b></span>)}</div>
              )}
              {report.rows.length === 0 ? <Empty compact>Nothing to show for this period.</Empty> : (
                <div className={tableWrap}><table className="w-full"><thead><tr>{report.columns.map((c) => <th key={c.key} className={`${th} ${c.type === "money" || c.type === "number" ? "text-right" : ""}`}>{c.label}</th>)}</tr></thead>
                  <tbody>
                    {report.rows.map((r, i) => (
                      <tr key={i} className={r.label && /^(Net|Total)/.test(r.label) ? "font-bold" : ""}>
                        {report.columns.map((c) => {
                          const v = r[c.key];
                          const right = c.type === "money" || c.type === "number";
                          return <td key={c.key} className={`${td} ${right ? "text-right tabular-nums" : ""} ${right && Number(v) < 0 ? "text-rose-600" : ""}`}>{cellText(c, v)}</td>;
                        })}
                      </tr>
                    ))}
                    {report.totals && (
                      <tr className="font-bold bg-slate-50/80 dark:bg-white/[0.04]">
                        {report.columns.map((c, i) => <td key={c.key} className={`${td} ${c.type === "money" || c.type === "number" ? "text-right tabular-nums" : ""}`}>{i === 0 ? "Total" : report.totals[c.key] === undefined ? "" : c.type === "money" ? money(report.totals[c.key]) : report.totals[c.key]}</td>)}
                      </tr>
                    )}
                  </tbody></table></div>
              )}
              {report.note && <p className="text-xs text-slate-500 leading-relaxed">{report.note}</p>}
            </div>
          )}
        </div>
      </div>
    </InvoicePage>
  );
};

export default Reports;
