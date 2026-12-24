import React, { useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { LuLandmark, LuDownload, LuTriangleAlert, LuCircleCheck, LuCircleX } from "react-icons/lu";
import { inputCls, GhostBtn, Empty, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, apiError } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";
import { downloadJson, downloadGstWorkbook, downloadTableCsv } from "./gstExport";

// Indian financial year runs April to March
const now = new Date();
const fyNow = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
const prevMonth = () => { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const qNow = Math.floor(((now.getMonth() + 9) % 12) / 3) + 1;

const cellText = (c, v) => {
  if (v === "" || v === null || v === undefined) return "";
  return c.type === "money" ? money(v) : v;
};

const Tile = ({ label, value, sub }) => (
  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-4 py-3">
    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
    <p className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{value}</p>
    {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
  </div>
);

const GstReturns = () => {
  const [freq, setFreq] = useState("monthly");
  const [month, setMonth] = useState(prevMonth());
  const [fy, setFy] = useState(fyNow);
  const [q, setQ] = useState(qNow);
  const [open, setOpen] = useState("b2b");
  const [busy, setBusy] = useState(false);
  const ready = freq === "monthly" ? /^\d{4}-\d{2}$/.test(month) : fy && q;
  const params = freq === "monthly" ? { freq, month } : { freq, fy, q };
  const { data, loading } = useLoad(() => (ready ? invoiceApi.gstReturns(params) : Promise.resolve(null)), [freq, month, fy, q, ready]);
  const gst = data?.data || null;

  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } };
  const g1 = gst?.gstr1;
  const b = gst?.gstr3b?.sup_details;
  const blocked = g1 && !g1.ok;
  const shown = g1?.tables.find((t) => t.key === open);
  const taxTotal = (o) => (o ? Number(o.iamt || 0) + Number(o.camt || 0) + Number(o.samt || 0) : 0);

  return (
    <InvoicePage title="GST returns" subtitle="GSTR-1 and GSTR-3B figures from your issued invoices and credit notes, ready for the GST portal." icon={LuLandmark}
      actions={gst && (
        <>
          <GhostBtn type="button" disabled={busy || blocked} onClick={() => downloadJson(g1.json, `GSTR1_${gst.period.fp}.json`)}><LuDownload className="inline mr-1.5 -mt-0.5" />GSTR-1 JSON</GhostBtn>
          <GhostBtn type="button" disabled={busy || !gst.supplier.gstin} onClick={() => downloadJson(gst.gstr3b, `GSTR3B_${gst.period.fp}.json`)}><LuDownload className="inline mr-1.5 -mt-0.5" />GSTR-3B JSON</GhostBtn>
          <GhostBtn type="button" disabled={busy} onClick={() => run(() => downloadGstWorkbook(gst))}><LuDownload className="inline mr-1.5 -mt-0.5" />Excel</GhostBtn>
        </>
      )}>
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="text-xs text-slate-500">Filing
          <select className={`${selectCls} !w-36 block`} value={freq} onChange={(e) => setFreq(e.target.value)}>
            <option value="monthly">Monthly</option><option value="quarterly">Quarterly (QRMP)</option>
          </select>
        </label>
        {freq === "monthly" ? (
          <label className="text-xs text-slate-500">Month<input type="month" className={`${inputCls} !w-44 block`} value={month} onChange={(e) => setMonth(e.target.value)} /></label>
        ) : (
          <>
            <label className="text-xs text-slate-500">Financial year
              <select className={`${selectCls} !w-40 block`} value={fy} onChange={(e) => setFy(Number(e.target.value))}>
                {[fyNow, fyNow - 1, fyNow - 2, fyNow - 3].map((y) => <option key={y} value={y}>{y}-{String(y + 1).slice(2)}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-500">Quarter
              <select className={`${selectCls} !w-52 block`} value={q} onChange={(e) => setQ(Number(e.target.value))}>
                <option value={1}>Q1 (Apr to Jun)</option><option value={2}>Q2 (Jul to Sep)</option><option value={3}>Q3 (Oct to Dec)</option><option value={4}>Q4 (Jan to Mar)</option>
              </select>
            </label>
          </>
        )}
      </div>

      {!gst ? <Empty>{loading ? "Preparing your return..." : "Choose the period."}</Empty> : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <p className="text-xs text-slate-500">{gst.period.label} · Return period {gst.period.fp} · GSTIN {gst.supplier.gstin || "not set"}</p>

          <section aria-label="Checks" className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {g1.ok ? <LuCircleCheck className="text-emerald-600" /> : <LuCircleX className="text-rose-600" />}
              {g1.ok ? "No blocking problems found" : `${g1.errors.length} problem${g1.errors.length === 1 ? "" : "s"} to fix before filing`}
            </h2>
            {g1.errors.length > 0 && (
              <ul className="space-y-1 text-[13px]">
                {g1.errors.map((e, i) => <li key={i} className="flex gap-2 text-rose-700 dark:text-rose-300"><LuCircleX className="mt-0.5 shrink-0" size={14} /><span>{e.doc && <b>{e.doc}: </b>}{e.message}</span></li>)}
              </ul>
            )}
            {g1.warnings.length > 0 && (
              <ul className="space-y-1 text-[13px]">
                {g1.warnings.map((w, i) => <li key={i} className="flex gap-2 text-amber-700 dark:text-amber-300"><LuTriangleAlert className="mt-0.5 shrink-0" size={14} /><span>{w.doc && <b>{w.doc}: </b>}{w.message}</span></li>)}
              </ul>
            )}
            {!gst.supplier.gstin && <p className="text-[13px]">Add your GSTIN and state in <Link className="underline font-semibold" to="/invoiceuser/business-settings">Business settings</Link>.</p>}
          </section>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Invoices" value={g1.counts.invoices} sub={`${g1.counts.cancelled} cancelled`} />
            <Tile label="Credit notes" value={g1.counts.creditNotes} />
            <Tile label="Taxable outward (3.1a)" value={money(b.osup_det.txval)} sub={`Tax ${money(taxTotal(b.osup_det))}`} />
            <Tile label="Zero rated / nil" value={money(b.osup_zero.txval + b.osup_nil_exmp.txval)} sub="Exports, SEZ, 0% items" />
          </div>

          <section aria-label="GSTR-3B" className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">GSTR-3B: outward supplies (table 3.1)</h2>
            <div className={tableWrap}>
              <table className="w-full">
                <thead><tr><th className={th}>Nature of supply</th><th className={`${th} text-right`}>Taxable value</th><th className={`${th} text-right`}>IGST</th><th className={`${th} text-right`}>CGST</th><th className={`${th} text-right`}>SGST / UTGST</th></tr></thead>
                <tbody>
                  {[["(a) Taxable, other than zero rated, nil rated, exempt", b.osup_det], ["(b) Taxable, zero rated", b.osup_zero], ["(c) Nil rated, exempt", b.osup_nil_exmp]].map(([l, o]) => (
                    <tr key={l}><td className={td}>{l}</td>{["txval", "iamt", "camt", "samt"].map((k) => <td key={k} className={`${td} text-right tabular-nums`}>{money(o[k] || 0)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {gst.gstr3b.inter_sup.unreg_details.length > 0 && (
              <p className="text-xs text-slate-500">Table 3.2, inter-state sales to unregistered customers: {gst.gstr3b.inter_sup.unreg_details.map((u) => `State ${u.pos} ${money(u.txval)} (IGST ${money(u.iamt)})`).join(" · ")}</p>
            )}
            <p className="text-xs text-slate-500 leading-relaxed">Input tax credit (table 4) and reverse charge are not included. Take those from your purchase bills and the GSTR-2B statement.</p>
          </section>

          <section aria-label="GSTR-1 tables" className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">GSTR-1 tables</h2>
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {g1.tables.map((t) => (
                <button key={t.key} role="tab" aria-selected={open === t.key} type="button" onClick={() => setOpen(t.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${open === t.key ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"}`}>
                  {t.title.replace(/ \(.*\)$/, "")} <span className="tabular-nums text-slate-400">{t.rows.length}</span>
                </button>
              ))}
            </div>
            {shown && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{shown.title}</p>{shown.note && <p className="text-xs text-slate-500">{shown.note}</p>}</div>
                  {shown.rows.length > 0 && <GhostBtn type="button" onClick={() => downloadTableCsv(shown, gst.period.fp)}><LuDownload className="inline mr-1.5 -mt-0.5" />CSV</GhostBtn>}
                </div>
                {shown.rows.length === 0 ? <Empty compact>Nothing in this table for the period.</Empty> : (
                  <div className={tableWrap}>
                    <table className="w-full">
                      <thead><tr>{shown.columns.map((c) => <th key={c.key} className={`${th} ${c.type === "money" || c.type === "number" ? "text-right" : ""}`}>{c.label}</th>)}</tr></thead>
                      <tbody>
                        {shown.rows.map((r, i) => (
                          <tr key={i}>{shown.columns.map((c) => {
                            const right = c.type === "money" || c.type === "number";
                            return <td key={c.key} className={`${td} ${right ? "text-right tabular-nums" : ""} ${right && Number(r[c.key]) < 0 ? "text-rose-600" : ""}`}>{cellText(c, r[c.key])}</td>;
                          })}</tr>
                        ))}
                        {shown.totals && (
                          <tr className="font-bold bg-slate-50/80 dark:bg-white/[0.04]">{shown.columns.map((c, i) => <td key={c.key} className={`${td} ${c.type === "money" ? "text-right tabular-nums" : ""}`}>{i === 0 ? "Total" : shown.totals[c.key] === undefined ? "" : money(shown.totals[c.key])}</td>)}</tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
            These files are prepared from your data. Nothing is filed from here. Upload the GSTR-1 JSON in the GST offline tool or portal and fix anything it flags. Aggregate turnover (gt, cur_gt) is left as 0 for you to enter there.
          </p>
        </div>
      )}
    </InvoicePage>
  );
};

export default GstReturns;
