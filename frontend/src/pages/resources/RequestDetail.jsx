import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Badge, Field, fmtDate, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { DetailSkeleton } from "./Skeleton";
import FinancePanel from "./FinancePanel";
import StockPanel from "./StockPanel";
import ProcurementPanel from "./ProcurementPanel";
import { resourceApi, apiError, money, STATUS_TONE } from "./resourceApi";

const ACTIONS = {
  start: "Start review",
  approve: "Approve requirement",
  reject: "Reject",
  info: "Request information",
  hold: "Place on hold",
  alternative: "Suggest alternative",
};

const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const Row = ({ label, children }) => (
  <div>
    <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">{children || "—"}</dd>
  </div>
);

const STEPS = ["Submitted", "Manager review", "Costing & approval", "Purchase", "Delivery", "Closed"];
// Index of the step the request is waiting at
const stepOf = (s) => {
  if (s === "Submitted") return 1;
  if (["Under Review", "Additional Information Required", "On Hold"].includes(s)) return 1;
  if (["Requirement Approved", "Costing Pending", "Awaiting Financial Approval", "Deferred"].includes(s)) return 2;
  if (["Purchase Approved", "Purchase Scheduled"].includes(s)) return 3;
  if (["Ordered", "Partially Delivered", "Delivered", "Acknowledged"].includes(s)) return 4;
  return STEPS.length;
};

const Progress = ({ status }) => {
  if (status === "Rejected" || status === "Cancelled") return null;
  const current = stepOf(status);
  return (
    <ol className="grid grid-cols-6 gap-1.5 mb-5" aria-label="Request progress">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined}>
          <div className={`h-1.5 rounded-full ${i < current ? "bg-emerald-500" : i === current ? "bg-amber-400" : "bg-slate-200 dark:bg-white/10"}`} />
          <div className={`mt-1 text-[11px] leading-tight ${i <= current ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>{label}</div>
        </li>
      ))}
    </ol>
  );
};

const Title = ({ children }) => <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-4 mb-1.5">{children}</h3>;

const RequestDetail = ({ id, onClose, onChanged, onEdit, onDelete }) => {
  const [doc, setDoc] = useState(null);
  const [text, setText] = useState("");
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    resourceApi.get(id)
      .then((r) => live && setDoc(r.data))
      .catch((e) => { if (live) { toast.error(apiError(e)); onClose(); } });
    return () => { live = false; };
  }, [id, onClose]);

  const run = async (call, done, after) => {
    setBusy(true);
    try {
      await call();
      setDoc((await resourceApi.get(id)).data);
      after?.();
      setText("");
      setQuantity("");
      toast.success(done);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const openFile = async (attachmentId) => {
    // Opened before the request so the browser does not block it as a popup
    const win = window.open("", "_blank");
    try {
      const r = await resourceApi.attachment(id, attachmentId);
      if (win) { win.opener = null; win.location = r.url; }
    } catch (e) {
      win?.close();
      toast.error(apiError(e));
    }
  };

  if (!doc) {
    return <Drawer open onClose={onClose} title="Request"><DetailSkeleton /></Drawer>;
  }

  const { review, respond, cancel } = doc.can;
  const canAct = review.length > 0 || respond || cancel;

  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={`${doc.requestId} · ${doc.name}`} subtitle={`${doc.requesterName} · ${doc.department || "No department"}`}>
      <div className="flex flex-wrap gap-2 mb-4">
        <Badge value={doc.status} tone={STATUS_TONE[doc.status]} />
        <Badge value={doc.priority} />
      </div>

      <Progress status={doc.status} />

      {doc.next && (
        <div className={`mb-4 rounded-xl border px-3 py-2 text-xs ${doc.next.mine ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200" : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300"}`}>
          <b>{doc.next.mine ? "Your turn: " : "Next: "}{doc.next.label}.</b>{" "}
          {doc.next.mine ? "Use the box below. The status changes by itself when you finish." : "Nothing for you to do now."}
        </div>
      )}

      {doc.rejectionReason && <p className="mb-4 text-sm rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3">Rejected: {doc.rejectionReason}</p>}
      {doc.alternativeSuggestion && <p className="mb-4 text-sm rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 p-3">Suggested alternative: {doc.alternativeSuggestion}</p>}

      {(doc.can.edit || doc.can.delete) && (
        <div className="flex gap-2 mb-3">
          {doc.can.edit && <GhostBtn className={btnCls} type="button" onClick={() => onEdit(doc)}>Edit request</GhostBtn>}
          {doc.can.delete && <GhostBtn className={`${btnCls} !text-rose-600`} type="button" onClick={() => onDelete(doc)}>Delete</GhostBtn>}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2.5">
        <Row label="Category">{doc.category}</Row>
        <Row label="Request type">{doc.requestType}</Row>
        <Row label="Quantity">{`${doc.quantity} ${doc.unit}${doc.approvedQuantity && doc.approvedQuantity !== doc.quantity ? ` (approved ${doc.approvedQuantity})` : ""}`}</Row>
        <Row label="Required by">{fmtDate(doc.requiredBy)}</Row>
        <Row label="Estimated unit price">{money(doc.estimatedUnitPrice)}</Row>
        <Row label="Estimated total">{money(doc.estimatedTotal)}</Row>
        <Row label="Office location">{doc.location}</Row>
        <Row label="Reporting manager">{doc.reportingManagerName}</Row>
        <Row label="Designation">{doc.designation}</Row>
        <Row label="Submitted">{fmtDate(doc.createdAt)}</Row>
        <Row label="Expected delivery">{fmtDate(doc.expectedDeliveryDate)}</Row>
        <Row label="Procurement">{doc.procurementStatus}</Row>
        <div className="col-span-2"><Row label="Justification">{doc.justification}</Row></div>
        <div className="col-span-2"><Row label="Technical specifications">{doc.specifications}</Row></div>
        <div className="col-span-2"><Row label="Remarks">{doc.remarks}</Row></div>
        {doc.referenceLink && (
          <div className="col-span-2">
            <Row label="Reference link"><a className="text-emerald-600 underline" href={doc.referenceLink} target="_blank" rel="noopener noreferrer">{doc.referenceLink}</a></Row>
          </div>
        )}
      </dl>

      {doc.attachments.length > 0 && (
        <>
          <Title>Invoice and other files</Title>
          {doc.attachments.map((a) => (
            <button key={a._id} type="button" onClick={() => openFile(a._id)} className="block text-sm text-emerald-600 underline">{a.name}</button>
          ))}
        </>
      )}

      {canAct && (
        <div className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
          {review.includes("approve") && (
            <Field label="Approved quantity" hint="Leave blank to approve the requested quantity. A change needs a reason.">
              <input className={inputCls} type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </Field>
          )}
          <Field label={respond ? "Your reply" : "Comment or reason"}>
            <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {review.map((a) => {
              const Btn = a === "approve" ? PrimaryBtn : GhostBtn;
              return (
                <Btn className={btnCls} key={a} type="button" disabled={busy} onClick={() => run(() => resourceApi.review(id, { action: a, remarks: text, quantity }), "Saved")}>
                  {ACTIONS[a]}
                </Btn>
              );
            })}
            {respond && <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={() => run(() => resourceApi.respond(id, text), "Reply sent")}>Send reply</PrimaryBtn>}
            {cancel && <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => run(() => resourceApi.cancel(id, text), "Request cancelled")}>Cancel request</GhostBtn>}
          </div>
        </div>
      )}

      <StockPanel doc={doc} busy={busy} run={run} />
      <FinancePanel doc={doc} busy={busy} run={run} />
      <ProcurementPanel doc={doc} busy={busy} run={run} />

      <Title>Approvals</Title>
      {doc.approvals.length === 0 && <p className="text-sm text-slate-400">No decision yet.</p>}
      <ul className="space-y-2">
        {doc.approvals.map((a, i) => (
          <li key={i} className="text-xs text-slate-700 dark:text-slate-200">
            <b>{a.stage}: {a.decision}</b> by {a.byName} · {when(a.at)}
            {a.remarks && <div className="text-slate-500">{a.remarks}</div>}
          </li>
        ))}
      </ul>

      <Title>Activity</Title>
      <ul className="space-y-2">
        {doc.history.map((h, i) => (
          <li key={i} className="text-xs text-slate-700 dark:text-slate-200">
            <b>{h.action}</b> by {h.byName} · {when(h.at)}
            <div className="text-xs text-slate-400">{h.from ? `${h.from} → ${h.to}` : h.to}</div>
            {h.remarks && <div className="text-slate-500">{h.remarks}</div>}
          </li>
        ))}
      </ul>
    </Drawer>
  );
};

export default RequestDetail;
