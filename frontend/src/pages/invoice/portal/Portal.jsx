import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPrinter, FiCheck, FiX, FiCreditCard, FiAlertCircle, FiDownload } from "react-icons/fi";
import { portalApi, apiError, money, downloadPortalPdf } from "../invoiceApi";
import DocSheet, { fromPublic, tpl, onColor, inkOn, PRINT_CSS } from "../DocSheet";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

// The customer's page: reached by a private link, no sign-in. It shows only what the business chose to share.
const Shell = ({ business, accent = "#059669", children }) => {
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex,nofollow";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900">
      <style>{PRINT_CSS}</style>
      <header className="bg-white border-b border-slate-200 print:hidden">
        <div className="max-w-[920px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0"><span className="h-8 w-8 rounded-lg shrink-0" style={{ background: accent }} aria-hidden="true" /><span className="font-bold truncate">{business || "Invoice"}</span></div>
          <span className="text-xs text-slate-500">Secure link</span>
        </div>
      </header>
      <main className="max-w-[920px] mx-auto px-3 sm:px-4 py-5 space-y-4">{children}</main>
      <p className="text-center text-[11px] text-slate-400 pb-6 print:hidden">This page is private to you. Do not share the link.</p>
    </div>
  );
};

const Gone = () => (
  <div className="min-h-dvh flex items-center justify-center bg-slate-100 p-6">
    <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-sm text-center">
      <FiAlertCircle className="mx-auto text-slate-400" size={30} />
      <h1 className="mt-3 text-lg font-bold">This link is not available</h1>
      <p className="text-sm text-slate-500 mt-1">It may have been turned off or replaced. Please ask the sender for a new link.</p>
    </div>
  </div>
);

const useFetch = (path, deps) => {
  const [st, setSt] = useState({ loading: true, data: null, gone: false });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    portalApi.get(path)
      .then((r) => live && setSt({ loading: false, data: r.data, gone: false }))
      .catch(() => live && setSt({ loading: false, data: null, gone: true }));
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, n, ...(deps || [])]);
  return { ...st, reload: () => setN((x) => x + 1) };
};

export const PortalInvoice = () => {
  const { token, id } = useParams();
  const base = id ? `/c/${token}/i/${id}` : `/i/${token}`;
  const { loading, data: v, gone, reload } = useFetch(base);
  const [paying, setPaying] = useState(false);
  if (loading) return <div className="min-h-dvh flex items-center justify-center text-slate-500">Loading...</div>;
  if (gone || !v) return <Gone />;
  const T = tpl(v.template);
  const pay = async () => {
    setPaying(true);
    try { const r = await portalApi.post(`${base}/pay`); if (r.data?.url) window.location.href = r.data.url; } catch (e) { toast.error(apiError(e)); setPaying(false); }
  };
  return (
    <Shell business={v.business?.name} accent={T.accent}>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-500">Invoice {v.number}</p>
          <p className="text-2xl font-extrabold tabular-nums">{money(v.balance)} <span className="text-sm font-semibold text-slate-500">{v.balance > 0.004 ? `due ${fmt(v.dueDate)}` : "paid"}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {id && <Link to={`/portal/c/${token}`} className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold">All invoices</Link>}
          <button type="button" onClick={() => downloadPortalPdf(`${base}/pdf`, v.number).catch(() => toast.error("Could not download the PDF"))} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"><FiDownload size={14} /> Download PDF</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"><FiPrinter size={14} /> Print</button>
          {v.canPay && v.balance >= 1 && <button type="button" disabled={paying} onClick={pay} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-60" style={{ background: T.accent, color: onColor(T.accent) }}><FiCreditCard size={14} /> {paying ? "Opening..." : `Pay ${money(v.balance)}`}</button>}
          <button type="button" onClick={reload} className="px-3 py-2 rounded-xl text-sm text-slate-500 underline">Refresh</button>
        </div>
      </div>
      {v.payments?.length > 0 && <div className="bg-white rounded-xl border border-slate-200 p-3 text-sm print:hidden"><p className="font-semibold mb-1" style={{ color: inkOn(T.accent) }}>Payments received</p>{v.payments.map((p, i) => <div key={i} className="flex justify-between"><span>{fmt(p.date)} · {p.mode} · {p.receiptNumber}</span><b className="tabular-nums">{money(p.amount)}</b></div>)}</div>}
      <DocSheet d={fromPublic(v)} />
    </Shell>
  );
};

export const PortalQuote = () => {
  const { token } = useParams();
  const { loading, data: v, gone, reload } = useFetch(`/q/${token}`);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return <div className="min-h-dvh flex items-center justify-center text-slate-500">Loading...</div>;
  if (gone || !v) return <Gone />;
  const T = tpl(v.template);
  const answer = async (what) => {
    setBusy(true);
    try { await portalApi.post(`/q/${token}/${what}`, what === "decline" ? { reason } : {}); toast.success(what === "accept" ? "Thank you. The quote is accepted." : "Your reply was sent."); setDeclining(false); reload(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Shell business={v.business?.name} accent={T.accent}>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div><p className="text-xs uppercase tracking-wider text-slate-500">Quote {v.number}</p><p className="text-2xl font-extrabold tabular-nums">{money(v.totals?.total)} <span className="text-sm font-semibold text-slate-500">{v.status}</span></p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadPortalPdf(`/q/${token}/pdf`, v.number).catch(() => toast.error("Could not download the PDF"))} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"><FiDownload size={14} /> Download PDF</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"><FiPrinter size={14} /> Print</button>
          {v.canRespond && <>
            <button type="button" disabled={busy} onClick={() => answer("accept")} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-60" style={{ background: T.accent, color: onColor(T.accent) }}><FiCheck size={14} /> Accept quote</button>
            <button type="button" disabled={busy} onClick={() => setDeclining((d) => !d)} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"><FiX size={14} /> Decline</button>
          </>}
        </div>
      </div>
      {declining && (
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 print:hidden">
          <label className="text-sm font-semibold" htmlFor="decline-reason">Reason (optional)</label>
          <textarea id="decline-reason" rows={2} maxLength={300} className="w-full rounded-lg border border-slate-300 p-2 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" disabled={busy} onClick={() => answer("decline")} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold">Send reply</button>
        </div>
      )}
      <DocSheet d={fromPublic(v)} />
    </Shell>
  );
};

export const PortalCustomer = () => {
  const { token } = useParams();
  const { loading, data: v, gone } = useFetch(`/c/${token}`);
  if (loading) return <div className="min-h-dvh flex items-center justify-center text-slate-500">Loading...</div>;
  if (gone || !v) return <Gone />;
  return (
    <Shell business={v.business?.name}>
      <div><p className="text-xs uppercase tracking-wider text-slate-500">Account of</p><h1 className="text-2xl font-extrabold">{v.customerName}</h1><p className="text-sm text-slate-500">Outstanding: <b className="text-slate-900 tabular-nums">{money(v.outstanding)}</b></p></div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500 bg-slate-50"><th className="px-4 py-2.5">Invoice</th><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Due</th><th className="px-4 py-2.5 text-right">Total</th><th className="px-4 py-2.5 text-right">Balance</th><th className="px-4 py-2.5">Status</th></tr></thead>
          <tbody>{v.invoices.length === 0 ? <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No invoices yet.</td></tr> : v.invoices.map((i) => (
            <tr key={i._id} className="border-t border-slate-100"><td className="px-4 py-2.5"><Link className="font-semibold text-blue-700 underline" to={`/portal/c/${token}/i/${i._id}`}>{i.number}</Link></td><td className="px-4 py-2.5">{fmt(i.date)}</td><td className="px-4 py-2.5">{fmt(i.dueDate)}</td><td className="px-4 py-2.5 text-right tabular-nums">{money(i.total)}</td><td className="px-4 py-2.5 text-right tabular-nums font-semibold">{money(i.balance)}</td><td className="px-4 py-2.5">{i.status}</td></tr>
          ))}</tbody></table>
      </div>
    </Shell>
  );
};
