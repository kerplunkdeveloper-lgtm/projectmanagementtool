import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPrinter, FiShare2, FiEdit2, FiCopy, FiSend, FiTrash2, FiDownload } from "react-icons/fi";
import { LuReceiptIndianRupee } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate } from "../seo/seoUi";
import { invoiceApi, apiError, money, dayStr, useLoad, downloadPdf, useAccess } from "./invoiceApi";
import DocSheet, { fromDoc, PrintStyle } from "./DocSheet";
import ShareSend from "./ShareSend";
import { EinvoiceCard, EwayCard } from "./GstDocs";
import { InvoicePage, StatusBadge, Modal, selectCls } from "./InvoiceUi";

const InvoiceView = () => {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(() => invoiceApi.invoice(id), [id]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const { can } = useAccess();
  const [dlg, setDlg] = useState(null); // "pay" | "void" | "writeoff" | "share" | "advance"
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const inv = data?.data;
  const { data: advRes, reload: reloadAdv } = useLoad(() => (inv?.customer && inv.status === "Sent" ? invoiceApi.customerAdvances(inv.customer) : Promise.resolve({ data: [] })), [inv?.customer, inv?.status]);
  const advances = advRes?.data || [];

  if (!inv) return <InvoicePage title="Invoice" icon={LuReceiptIndianRupee}><Empty compact>{loading ? "Loading..." : "Invoice not found."}</Empty></InvoicePage>;
  const pay = inv.pay;
  const t = inv.totals;
  const sup = inv.supplier || {};
  const isDraft = inv.status === "Draft";
  const isSent = inv.status === "Sent";
  const hasMoney = (inv.amountPaid || 0) > 0 || (inv.creditApplied || 0) > 0 || (inv.writeOff?.amount || 0) > 0;

  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast.success(ok); setDlg(null); reload(); reloadAdv(); return r; } catch (e) { toast.error(apiError(e)); return null; } finally { setBusy(false); }
  };
  const open = (kind) => { setDlg(kind); setForm(kind === "advance" ? { adv: "", amount: "" } : kind === "pay" ? { amount: pay.balance, date: dayStr(), mode: "UPI", reference: "", notes: "" } : { reason: "" }); };

  const print = () => { invoiceApi.shared(inv._id, "Print").catch(() => {}); window.print(); };
  const actions = (
    <>
      {isDraft && <Link to={`/invoiceuser/invoices/${inv._id}/edit`}><GhostBtn type="button" className="inline-flex items-center gap-2"><FiEdit2 size={14} /> Edit</GhostBtn></Link>}
      {isDraft && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.issue(inv._id), "Invoice issued")} className="inline-flex items-center gap-2"><FiSend size={14} /> Issue invoice</PrimaryBtn>}
      {isSent && !hasMoney && <Link to={`/invoiceuser/invoices/${inv._id}/edit`}><GhostBtn type="button" className="inline-flex items-center gap-2"><FiEdit2 size={14} /> Edit</GhostBtn></Link>}
      {isSent && pay.balance > 0.004 && <PrimaryBtn type="button" onClick={() => open("pay")}>Record payment</PrimaryBtn>}
      {isSent && pay.balance > 0.004 && advances.length > 0 && <GhostBtn type="button" onClick={() => open("advance")}>Use advance ({money(advances.reduce((t2, a) => t2 + a.balance, 0), 0)})</GhostBtn>}
      {isSent && <Link to={`/invoiceuser/credit-notes/new?invoice=${inv._id}`}><GhostBtn type="button">Raise credit note</GhostBtn></Link>}
      {!isDraft && <><GhostBtn type="button" onClick={() => downloadPdf("invoices", inv._id, inv.number || "document").catch(() => toast.error("Could not download the PDF"))} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download PDF</GhostBtn><GhostBtn type="button" onClick={print} className="inline-flex items-center gap-2"><FiPrinter size={14} /> Print / PDF</GhostBtn><GhostBtn type="button" onClick={() => setDlg("share")} className="inline-flex items-center gap-2"><FiShare2 size={14} /> Share / Send</GhostBtn></>}
      <GhostBtn type="button" disabled={busy} onClick={async () => { const r = await run(() => invoiceApi.duplicate(inv._id), "Draft copy created"); if (r) nav(`/invoiceuser/invoices/${r.data._id}`); }} className="inline-flex items-center gap-2"><FiCopy size={14} /> Duplicate</GhostBtn>
    </>
  );

  return (
    <InvoicePage title={inv.number || "Draft invoice"} subtitle={`${inv.customerName} · ${fmtDate(inv.date)}`} icon={LuReceiptIndianRupee} actions={actions}>
      <PrintStyle />
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge value={pay.displayStatus} />
        {isSent && <span className="text-sm text-slate-500">Balance due <b className="text-slate-900 dark:text-white tabular-nums">{money(pay.balance)}</b>{pay.overdue && <span className="text-rose-600"> · {pay.daysOverdue} day(s) overdue</span>}</span>}
        {isSent && pay.balance > 0.004 && <button type="button" onClick={() => open("writeoff")} className="text-xs font-semibold text-slate-500 underline">Write off balance</button>}
        {isSent && pay.balance > 0.004 && can("sales", "rw") && (
          <button type="button" disabled={busy} onClick={() => run(() => invoiceApi.pauseReminders(inv._id, !inv.remindersPaused), inv.remindersPaused ? "Automatic reminders resumed" : "Automatic reminders paused")} className="text-xs font-semibold text-slate-500 underline">{inv.remindersPaused ? "Resume auto reminders" : "Pause auto reminders"}</button>
        )}
        {isSent && inv.remindersPaused && <span className="text-xs text-amber-700">Auto reminders paused</span>}
        {isSent && !hasMoney && <button type="button" onClick={() => open("void")} className="text-xs font-semibold text-rose-600 underline">Void invoice</button>}
        {isDraft && <button type="button" onClick={async () => { if (window.confirm("Delete this draft?")) { await invoiceApi.deleteInvoice(inv._id).then(() => { toast.success("Draft deleted"); nav("/invoiceuser/invoices"); }).catch((e) => toast.error(apiError(e))); } }} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"><FiTrash2 size={12} /> Delete draft</button>}
      </div>
      {inv.status !== "Void" && (
        <p className="text-[13px] rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-2" role="note"><b>Next step:</b> {isDraft ? "check the details, then press Issue invoice. The invoice number is given when you issue."
          : !(inv.activity || []).some((x) => /^(Sent by|Shared|Reminder sent)/i.test(x.action)) ? "press Share / Send to give it to the customer (link, email or WhatsApp)."
          : pay.balance > 0.004 ? "record the payment when it arrives (Record payment), or use an advance. Customers can also pay from the link if Razorpay is on."
          : "this invoice is fully paid. Nothing left to do."}</p>
      )}
      {inv.status === "Void" && <p className="text-sm text-rose-600">Voided on {fmtDate(inv.voidedAt)}: {inv.voidReason}</p>}
      {inv.sourceQuote && <Link className="text-sm font-semibold text-emerald-700" to={`/invoiceuser/quotes/${inv.sourceQuote}`}>Created from a quote</Link>}
      {inv.recurring && <Link className="text-sm font-semibold text-emerald-700 ml-3" to="/invoiceuser/recurring">Created by a recurring profile</Link>}
      {isDraft && !sup.businessName && <p className="text-sm text-amber-600">Add your business name in Business Settings before issuing.</p>}

      <DocSheet d={fromDoc(inv, {
        title: sup.gstin ? "TAX INVOICE" : "INVOICE", tplTitle: true, badge: inv.status === "Void" ? "VOID" : "", template: meta?.data?.settings?.template,
        meta: [["Invoice date", fmtDate(inv.date)], ["Due date", fmtDate(inv.dueDate)], ["PO number", inv.orderNumber], ["Salesperson", inv.salesperson]],
        words: t.payable,
        footerRows: isSent ? [...(pay.paid > 0 ? [["Paid", `- ${money(pay.paid)}`, "soft"]] : []), ...(pay.credits > 0 ? [["Credits applied", `- ${money(pay.credits)}`, "soft"]] : []), ["Balance due", money(pay.balance)]] : [],
        irn: inv.eInvoice?.irn && !inv.eInvoice.cancelledAt ? inv.eInvoice : null, eway: inv.eWayBill?.number && !inv.eWayBill.cancelledAt ? inv.eWayBill : null,
      })} />

      {isSent && (
        <div className="grid lg:grid-cols-2 gap-4 max-w-[900px] mx-auto w-full">
          <EinvoiceCard inv={inv} onChanged={reload} />
          <EwayCard inv={inv} onChanged={reload} />
        </div>
      )}

      {isSent && inv.payments?.length > 0 && (
        <Card title="Payments received" padded={false}>
          <table className="w-full text-sm"><tbody>{inv.payments.map((p) => (
            <tr key={p._id} className="border-t border-slate-100 dark:border-white/5"><td className="px-5 py-2.5">{fmtDate(p.date)}</td><td className="px-3">{p.receiptNumber}</td><td className="px-3">{p.mode}{p.reference && ` · ${p.reference}`}</td><td className="px-3 text-right tabular-nums font-semibold">{money(p.amount)}</td>
              <td className="px-3 text-right"><button type="button" aria-label="Delete payment" onClick={async () => { if (window.confirm("Delete this payment?")) run(() => invoiceApi.deletePayment(p._id), "Payment deleted"); }} className="p-1.5 text-rose-500"><FiTrash2 size={13} /></button></td></tr>
          ))}</tbody></table>
        </Card>
      )}
      <Card title="Activity">
        <ul className="text-sm space-y-1.5">{[...(inv.activity || [])].reverse().map((a, i) => <li key={i} className="text-slate-600 dark:text-slate-300"><b>{a.action}</b>{a.note && ` · ${a.note}`} <span className="text-xs text-slate-400">— {a.byName}, {new Date(a.at).toLocaleString("en-IN")}</span></li>)}</ul>
      </Card>

      {dlg === "share" && <ShareSend open kind="invoice" doc={inv} onClose={() => setDlg(null)} onChanged={reload} />}
      <Modal open={dlg === "pay"} onClose={() => setDlg(null)} title="Record payment" footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.recordPayment(inv._id, form), "Payment recorded")}>Save payment</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">Balance due {money(pay.balance)}. A receipt number is created automatically.</p>
        <Field label="Amount received (₹)" required><input type="number" min="0" step="0.01" className={inputCls} value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Payment date" required><input type="date" className={inputCls} min={String(inv.date).slice(0, 10)} max={dayStr()} value={form.date || ""} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Mode"><select className={selectCls} value={form.mode || "UPI"} onChange={(e) => setForm({ ...form, mode: e.target.value })}>{(meta?.data?.modes || ["UPI"]).map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Reference (UTR / cheque no.)"><input className={inputCls} value={form.reference || ""} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
        <Field label="Notes"><input className={inputCls} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
      </Modal>
      <Modal open={dlg === "advance"} onClose={() => setDlg(null)} title="Use an advance"
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy || !form.adv || !form.amount} onClick={() => run(() => invoiceApi.retainerAction(form.adv, "apply", { invoice: inv._id, amount: form.amount }), "Advance applied")}>Apply</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">Advances received from this customer. The amount is taken off this invoice's balance ({money(pay.balance)}).</p>
        <Field label="Advance"><select className={selectCls} value={form.adv || ""} onChange={(e) => { const a = advances.find((x) => x._id === e.target.value); setForm({ ...form, adv: e.target.value, amount: a ? Math.min(a.balance, pay.balance) : "" }); }}><option value="">Select an advance</option>{advances.map((a) => <option key={a._id} value={a._id}>{a.number} · {money(a.balance)} left</option>)}</select></Field>
        <Field label="Amount to apply (₹)"><input type="number" min="0.01" step="0.01" className={inputCls} value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
      </Modal>
      <Modal open={dlg === "void" || dlg === "writeoff"} onClose={() => setDlg(null)} title={dlg === "void" ? "Void invoice" : "Write off balance"}
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => (dlg === "void" ? invoiceApi.voidInvoice(inv._id, form.reason) : invoiceApi.writeOff(inv._id, form.reason)), dlg === "void" ? "Invoice voided" : "Balance written off")}>Confirm</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">{dlg === "void" ? "The invoice stays in the records, but it no longer counts as money owed." : `${money(pay.balance)} will be treated as a loss and the invoice will show as written off.`} This is kept in the activity log.</p>
        <Field label="Reason" required><input className={inputCls} value={form.reason || ""} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
      </Modal>
    </InvoicePage>
  );
};

export default InvoiceView;
