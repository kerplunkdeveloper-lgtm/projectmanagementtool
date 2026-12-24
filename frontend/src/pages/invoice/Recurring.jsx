import React, { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus } from "react-icons/fi";
import { LuRepeat } from "react-icons/lu";
import { Segmented, Drawer, PrimaryBtn, GhostBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad } from "./invoiceApi";
import { InvoicePage, StatusBadge } from "./InvoiceUi";

const FILTERS = [["all", "All"], ["Active", "Active"], ["Paused", "Paused"], ["Ended", "Ended"]];
const every = (r) => `${r.interval > 1 ? `Every ${r.interval} ` : ""}${{ Weekly: r.interval > 1 ? "weeks" : "Weekly", Monthly: r.interval > 1 ? "months" : "Monthly", Quarterly: r.interval > 1 ? "quarters" : "Quarterly", Yearly: r.interval > 1 ? "years" : "Yearly" }[r.frequency]}`;
const day = (s) => (s ? fmtDate(`${s}T00:00:00`) : "—");

const Recurring = () => {
  const [status, setStatus] = useState("all");
  const { data, loading, reload } = useLoad(() => invoiceApi.recurringList({ status }), [status]);
  const [openId, setOpenId] = useState(null);
  const { data: detail, reload: reloadDetail } = useLoad(() => (openId ? invoiceApi.recurring(openId) : Promise.resolve(null)), [openId]);
  const [busy, setBusy] = useState(false);
  const rows = data?.data || [];
  const p = detail?.data;

  const act = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); reload(); reloadDetail(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };

  return (
    <InvoicePage title="Recurring invoices" subtitle="Bill the same customer automatically on a schedule" icon={LuRepeat} actions={<Link to="/invoiceuser/recurring/new"><PrimaryBtn type="button" className="inline-flex items-center gap-2"><FiPlus size={15} /> New profile</PrimaryBtn></Link>}>
      <Segmented label="Status" options={FILTERS} value={status} onChange={setStatus} />
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No recurring profiles yet. Create one for a monthly retainer or a yearly renewal."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Profile</th><th className={th}>Customer</th><th className={th}>Repeats</th><th className={th}>Next invoice</th><th className={th}>Created so far</th><th className={th}>Status</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r._id}>
              <td className={td}><button type="button" onClick={() => setOpenId(r._id)} className="font-semibold text-emerald-700 dark:text-emerald-300 text-left">{r.name}</button>{r.lastError && <div className="text-xs text-rose-600 max-w-xs">{r.lastError}</div>}</td>
              <td className={td}>{r.customerName}</td><td className={td}>{every(r)}</td>
              <td className={td}>{r.status === "Active" ? day(r.nextRunDate) : "—"}</td><td className={td}>{r.runCount}</td>
              <td className={td}><StatusBadge value={r.status} /></td>
            </tr>
          ))}
        </tbody></table></div>
      )}

      <Drawer open={!!openId} onClose={() => setOpenId(null)} title={p?.name || "Recurring profile"} subtitle={p ? `${p.customerName} · ${every(p)}` : ""} width="max-w-xl"
        footer={p && (
          <>
            {p.status !== "Ended" && <Link to={`/invoiceuser/recurring/${p._id}/edit`}><GhostBtn type="button">Edit</GhostBtn></Link>}
            {p.status === "Active" && <GhostBtn type="button" disabled={busy} onClick={() => act(() => invoiceApi.recurringAction(p._id, "pause"), "Paused")}>Pause</GhostBtn>}
            {p.status === "Active" && <PrimaryBtn type="button" disabled={busy} onClick={() => { if (window.confirm("Create the next invoice now?")) act(() => invoiceApi.recurringAction(p._id, "run"), "Invoice created"); }}>Create next invoice now</PrimaryBtn>}
            {p.status === "Paused" && <GhostBtn type="button" disabled={busy} onClick={() => act(() => invoiceApi.recurringAction(p._id, "resume", { skipMissed: false }), "Resumed. Missed runs will be created.")}>Resume and create missed</GhostBtn>}
            {p.status === "Paused" && <PrimaryBtn type="button" disabled={busy} onClick={() => act(() => invoiceApi.recurringAction(p._id, "resume", { skipMissed: true }), "Resumed")}>Resume (skip missed)</PrimaryBtn>}
          </>
        )}>
        {p && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3"><StatusBadge value={p.status} />{p.status === "Active" && <span className="text-slate-500">Next invoice on <b>{day(p.nextRunDate)}</b></span>}</div>
            {p.lastError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 px-3 py-2">{p.lastError}</div>}
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs text-slate-500">Starts</dt><dd className="font-semibold">{day(p.startDate)}</dd></div>
              <div><dt className="text-xs text-slate-500">Ends</dt><dd className="font-semibold">{p.endDate ? day(p.endDate) : "Never"}</dd></div>
              <div><dt className="text-xs text-slate-500">Each invoice</dt><dd className="font-semibold">{p.autoIssue ? "Issued automatically" : "Created as a draft"}</dd></div>
              <div><dt className="text-xs text-slate-500">Payment terms</dt><dd className="font-semibold">{p.paymentTermsDays} days</dd></div>
            </dl>
            <div>
              <h3 className="font-bold mb-1">Items billed each time</h3>
              <ul className="space-y-1">{p.template.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.name} × {l.quantity}</span><span className="tabular-nums">{money(l.quantity * l.rate)}</span></li>)}</ul>
              <p className="text-xs text-slate-400 mt-1">Tax and total are worked out on each run date.</p>
            </div>
            <div>
              <h3 className="font-bold mb-1">Invoices created</h3>
              {p.runs.length === 0 ? <p className="text-slate-500">None yet.</p> : <ul className="space-y-1">{p.runs.map((r) => <li key={r.run} className="flex justify-between"><span>{day(r.date)}</span><Link className="font-semibold text-emerald-700" to={`/invoiceuser/invoices/${r.invoice}`}>{r.number || "Draft"}</Link></li>)}</ul>}
            </div>
            <button type="button" onClick={() => { if (window.confirm("Delete this profile? Invoices already created stay.")) act(async () => { await invoiceApi.deleteRecurring(p._id); setOpenId(null); }, "Profile deleted"); }} className="text-xs font-semibold text-rose-600 underline">Delete profile</button>
          </div>
        )}
      </Drawer>
    </InvoicePage>
  );
};

export default Recurring;
