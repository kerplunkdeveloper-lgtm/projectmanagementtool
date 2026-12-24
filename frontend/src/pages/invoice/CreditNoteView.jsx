import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPrinter, FiEdit2, FiSend, FiTrash2, FiDownload } from "react-icons/fi";
import { LuReceiptText } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate } from "../seo/seoUi";
import { invoiceApi, apiError, money, dayStr, useLoad, downloadPdf } from "./invoiceApi";
import { InvoicePage, StatusBadge, Modal, selectCls } from "./InvoiceUi";
import PrintDoc, { PrintStyle } from "./PrintDoc";

const CreditNoteView = () => {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(() => invoiceApi.creditNote(id), [id]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const cn = data?.data;
  const { data: invRes } = useLoad(() => (cn && cn.status === "Open" ? invoiceApi.invoices({ customer: cn.customer, status: "Unpaid", limit: 200 }) : Promise.resolve(null)), [cn?.customer, cn?.status, cn?.applied]);
  const [dlg, setDlg] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  if (!cn) return <InvoicePage title="Credit note" icon={LuReceiptText}><Empty compact>{loading ? "Loading..." : "Credit note not found."}</Empty></InvoicePage>;

  const unpaid = invRes?.data || [];
  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast.success(ok); setDlg(null); reload(); return r; } catch (e) { toast.error(apiError(e)); return null; } finally { setBusy(false); }
  };
  const open = (kind) => {
    setDlg(kind);
    if (kind === "apply") {
      const first = unpaid.find((i) => String(i._id) === String(cn.invoice)) || unpaid[0];
      setForm({ invoice: first?._id || "", amount: first ? Math.min(cn.balance, first.pay.balance) : cn.balance });
    } else if (kind === "refund") setForm({ amount: cn.balance, date: dayStr(), mode: "Bank Transfer", reference: "" });
    else setForm({ reason: "" });
  };
  const chosen = unpaid.find((i) => i._id === form.invoice);

  const actions = (
    <>
      {cn.status === "Draft" && <Link to={`/invoiceuser/credit-notes/${cn._id}/edit`}><GhostBtn type="button" className="inline-flex items-center gap-2"><FiEdit2 size={14} /> Edit</GhostBtn></Link>}
      {cn.status === "Draft" && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.creditAction(cn._id, "issue"), "Credit note issued")} className="inline-flex items-center gap-2"><FiSend size={14} /> Issue credit note</PrimaryBtn>}
      {cn.status === "Open" && <PrimaryBtn type="button" onClick={() => open("apply")}>Apply to invoice</PrimaryBtn>}
      {cn.status === "Open" && <GhostBtn type="button" onClick={() => open("refund")}>Refund</GhostBtn>}
      {cn.status !== "Draft" && <GhostBtn type="button" onClick={() => downloadPdf("credit-notes", cn._id, cn.number || "document").catch(() => toast.error("Could not download the PDF"))} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download PDF</GhostBtn>}
      {cn.status !== "Draft" && <GhostBtn type="button" onClick={() => { invoiceApi.creditAction(cn._id, "shared", { via: "Print" }).catch(() => {}); window.print(); }} className="inline-flex items-center gap-2"><FiPrinter size={14} /> Print / PDF</GhostBtn>}
    </>
  );

  return (
    <InvoicePage title={cn.number || "Draft credit note"} subtitle={`${cn.customerName} · ${fmtDate(cn.date)}`} icon={LuReceiptText} actions={actions}>
      <PrintStyle />
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge value={cn.status} />
        {cn.status === "Open" && <span className="text-sm text-slate-500">Credit left <b className="text-slate-900 dark:text-white tabular-nums">{money(cn.balance)}</b></span>}
        {cn.status === "Open" && !cn.applied && !cn.refunded && <button type="button" onClick={() => open("void")} className="text-xs font-semibold text-rose-600 underline">Void credit note</button>}
        {cn.status === "Draft" && <button type="button" onClick={async () => { if (window.confirm("Delete this draft?")) await invoiceApi.deleteCreditNote(cn._id).then(() => { toast.success("Draft deleted"); nav("/invoiceuser/credit-notes"); }).catch((e) => toast.error(apiError(e))); }} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"><FiTrash2 size={12} /> Delete draft</button>}
        {cn.status === "Void" && <span className="text-sm text-rose-600">Voided: {cn.voidReason}</span>}
        {cn.invoice && <Link className="text-sm font-semibold text-emerald-700" to={`/invoiceuser/invoices/${cn.invoice}`}>Against {cn.invoiceNumber}</Link>}
      </div>
      <PrintDoc doc={cn} title="CREDIT NOTE" amountLabel="Credit total" meta={[["Credit note date", fmtDate(cn.date)], ["Against invoice", cn.invoiceNumber], ["Reason", cn.reason]]} badge={cn.status === "Void" ? "VOID" : ""}
        footerRows={cn.status === "Draft" ? [] : [["Applied to invoices", money(cn.applied)], ["Refunded", money(cn.refunded)], ["Credit left", money(cn.balance)]]} />

      {(cn.allocations?.length > 0 || cn.refunds?.length > 0) && (
        <Card title="How this credit was used" padded={false}>
          <table className="w-full text-sm"><tbody>
            {cn.allocations.map((a, i) => <tr key={`a${i}`} className="border-t border-slate-100 dark:border-white/5"><td className="px-5 py-2.5">{fmtDate(a.at)}</td><td className="px-3">Applied to <Link className="font-semibold text-emerald-700" to={`/invoiceuser/invoices/${a.invoice}`}>{a.invoiceNumber}</Link></td><td className="px-5 text-right tabular-nums font-semibold">{money(a.amount)}</td></tr>)}
            {cn.refunds.map((r, i) => <tr key={`r${i}`} className="border-t border-slate-100 dark:border-white/5"><td className="px-5 py-2.5">{fmtDate(r.date)}</td><td className="px-3">Refunded by {r.mode}{r.reference && ` · ${r.reference}`}</td><td className="px-5 text-right tabular-nums font-semibold">{money(r.amount)}</td></tr>)}
          </tbody></table>
        </Card>
      )}
      <Card title="Activity">
        <ul className="text-sm space-y-1.5">{[...(cn.activity || [])].reverse().map((a, i) => <li key={i} className="text-slate-600 dark:text-slate-300"><b>{a.action}</b>{a.note && ` · ${a.note}`} <span className="text-xs text-slate-400">— {a.byName}, {new Date(a.at).toLocaleString("en-IN")}</span></li>)}</ul>
      </Card>

      <Modal open={dlg === "apply"} onClose={() => setDlg(null)} title="Apply credit to an invoice" footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy || !form.invoice} onClick={() => run(() => invoiceApi.creditAction(cn._id, "apply", form), "Credit applied")}>Apply</PrimaryBtn></>}>
        {unpaid.length === 0 ? <p className="text-sm text-slate-500">This customer has no unpaid invoice to apply the credit to. You can refund it instead.</p> : (
          <>
            <Field label="Invoice" required><select className={selectCls} value={form.invoice || ""} onChange={(e) => { const i = unpaid.find((x) => x._id === e.target.value); setForm({ invoice: e.target.value, amount: i ? Math.min(cn.balance, i.pay.balance) : form.amount }); }}>{unpaid.map((i) => <option key={i._id} value={i._id}>{i.number} · balance {money(i.pay.balance)}</option>)}</select></Field>
            <Field label="Amount to apply (₹)" required hint={`Credit left ${money(cn.balance)}${chosen ? `, invoice balance ${money(chosen.pay.balance)}` : ""}`}><input type="number" min="0" step="0.01" className={inputCls} value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          </>
        )}
      </Modal>
      <Modal open={dlg === "refund"} onClose={() => setDlg(null)} title="Refund to customer" footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.creditAction(cn._id, "refund", form), "Refund recorded")}>Record refund</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">Records money you paid back. Credit left {money(cn.balance)}.</p>
        <Field label="Amount (₹)" required><input type="number" min="0" step="0.01" className={inputCls} value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Refund date" required><input type="date" className={inputCls} min={String(cn.date).slice(0, 10)} max={dayStr()} value={form.date || ""} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Mode"><select className={selectCls} value={form.mode || "Bank Transfer"} onChange={(e) => setForm({ ...form, mode: e.target.value })}>{(meta?.data?.modes || ["Bank Transfer"]).map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Reference"><input className={inputCls} value={form.reference || ""} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
      </Modal>
      <Modal open={dlg === "void"} onClose={() => setDlg(null)} title="Void credit note" footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.creditAction(cn._id, "void", form), "Credit note voided")}>Confirm</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">Only an unused credit note can be voided. This is kept in the activity log.</p>
        <Field label="Reason" required><input className={inputCls} value={form.reason || ""} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
      </Modal>
    </InvoicePage>
  );
};

export default CreditNoteView;
