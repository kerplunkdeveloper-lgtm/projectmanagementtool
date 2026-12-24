import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPrinter, FiShare2, FiEdit2, FiCopy, FiSend, FiTrash2, FiCheck, FiXCircle, FiDownload } from "react-icons/fi";
import { LuFileText } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate } from "../seo/seoUi";
import { invoiceApi, apiError, useLoad, downloadPdf } from "./invoiceApi";
import ShareSend from "./ShareSend";
import { InvoicePage, StatusBadge, Modal } from "./InvoiceUi";
import PrintDoc, { PrintStyle } from "./PrintDoc";

const QuoteView = () => {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(() => invoiceApi.quote(id), [id]);
  const [decline, setDecline] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = data?.data;
  if (!q) return <InvoicePage title="Quote" icon={LuFileText}><Empty compact>{loading ? "Loading..." : "Quote not found."}</Empty></InvoicePage>;

  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast.success(ok); setDecline(null); reload(); return r; } catch (e) { toast.error(apiError(e)); return null; } finally { setBusy(false); }
  };
  const canConvert = ["Sent", "Accepted"].includes(q.status);

  const actions = (
    <>
      {["Draft", "Sent"].includes(q.status) && <Link to={`/invoiceuser/quotes/${q._id}/edit`}><GhostBtn type="button" className="inline-flex items-center gap-2"><FiEdit2 size={14} /> Edit</GhostBtn></Link>}
      {q.status === "Draft" && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.quoteAction(q._id, "send"), "Quote sent")} className="inline-flex items-center gap-2"><FiSend size={14} /> Mark as sent</PrimaryBtn>}
      {q.status === "Sent" && !q.expired && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.quoteAction(q._id, "accept"), "Quote accepted")} className="inline-flex items-center gap-2"><FiCheck size={14} /> Accepted</PrimaryBtn>}
      {q.status === "Sent" && <GhostBtn type="button" onClick={() => setDecline({ reason: "" })} className="inline-flex items-center gap-2"><FiXCircle size={14} /> Declined</GhostBtn>}
      {canConvert && <PrimaryBtn type="button" disabled={busy} onClick={async () => { const r = await run(() => invoiceApi.quoteAction(q._id, "convert"), "Draft invoice created"); if (r) nav(`/invoiceuser/invoices/${r.data.invoice._id}`); }}>Convert to invoice</PrimaryBtn>}
      {q.status !== "Draft" && <><GhostBtn type="button" onClick={() => downloadPdf("quotes", q._id, q.number || "document").catch(() => toast.error("Could not download the PDF"))} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download PDF</GhostBtn><GhostBtn type="button" onClick={() => { invoiceApi.quoteAction(q._id, "shared", { via: "Print" }).catch(() => {}); window.print(); }} className="inline-flex items-center gap-2"><FiPrinter size={14} /> Print / PDF</GhostBtn><GhostBtn type="button" onClick={() => setSharing(true)} className="inline-flex items-center gap-2"><FiShare2 size={14} /> Share / Send</GhostBtn></>}
      <GhostBtn type="button" disabled={busy} onClick={async () => { const r = await run(() => invoiceApi.quoteAction(q._id, "duplicate"), "Draft copy created"); if (r) nav(`/invoiceuser/quotes/${r.data._id}`); }} className="inline-flex items-center gap-2"><FiCopy size={14} /> Duplicate</GhostBtn>
    </>
  );

  return (
    <InvoicePage title={q.number || "Draft quote"} subtitle={`${q.customerName} · ${fmtDate(q.date)}`} icon={LuFileText} actions={actions}>
      <PrintStyle />
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge value={q.displayStatus} />
        {q.expired && <span className="text-sm text-amber-600">Expired on {fmtDate(q.expiryDate)}. Edit the expiry date to reopen it.</span>}
        {q.status === "Declined" && <span className="text-sm text-slate-500">Declined: {q.declineReason}</span>}
        {q.status === "Invoiced" && q.invoice && <Link className="text-sm font-semibold text-emerald-700" to={`/invoiceuser/invoices/${q.invoice}`}>View the invoice</Link>}
        {q.status === "Draft" && <button type="button" onClick={async () => { if (window.confirm("Delete this draft?")) await invoiceApi.deleteQuote(q._id).then(() => { toast.success("Draft deleted"); nav("/invoiceuser/quotes"); }).catch((e) => toast.error(apiError(e))); }} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"><FiTrash2 size={12} /> Delete draft</button>}
      </div>
      <PrintDoc doc={q} title="QUOTE" meta={[["Quote date", fmtDate(q.date)], ["Valid until", fmtDate(q.expiryDate)], ["Reference", q.referenceNumber], ["Salesperson", q.salesperson]]} badge={q.status === "Declined" ? "DECLINED" : q.expired ? "EXPIRED" : ""} />
      <Card title="Activity">
        <ul className="text-sm space-y-1.5">{[...(q.activity || [])].reverse().map((a, i) => <li key={i} className="text-slate-600 dark:text-slate-300"><b>{a.action}</b>{a.note && ` · ${a.note}`} <span className="text-xs text-slate-400">— {a.byName}, {new Date(a.at).toLocaleString("en-IN")}</span></li>)}</ul>
      </Card>
      {sharing && <ShareSend open kind="quote" doc={q} onClose={() => setSharing(false)} onChanged={reload} />}
      <Modal open={!!decline} onClose={() => setDecline(null)} title="Quote declined" footer={<><GhostBtn type="button" onClick={() => setDecline(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.quoteAction(q._id, "decline", decline), "Marked as declined")}>Confirm</PrimaryBtn></>}>
        <Field label="Reason the customer gave" required><input className={inputCls} value={decline?.reason || ""} onChange={(e) => setDecline({ reason: e.target.value })} /></Field>
      </Modal>
    </InvoicePage>
  );
};

export default QuoteView;
