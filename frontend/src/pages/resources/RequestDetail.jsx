import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiActivity, FiCalendar, FiCheck, FiCheckSquare, FiClock, FiCreditCard, FiEdit3, FiFileText, FiFlag, FiList, FiPackage, FiShoppingCart, FiTruck, FiUserCheck, FiUsers } from "react-icons/fi";
import { Drawer } from "../seo/seoDrawer";
import { Field, fmtDate, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { DetailSkeleton } from "./Skeleton";
import FinancePanel from "./FinancePanel";
import StockPanel from "./StockPanel";
import ProcurementPanel from "./ProcurementPanel";
import { resourceApi, apiError, money } from "./resourceApi";

const ACTIONS = {
  start: "Start review",
  approve: "Approve requirement",
  reject: "Reject",
  info: "Request information",
  hold: "Place on hold",
  alternative: "Suggest alternative",
};

// Each decision has its own colour: green to approve, red to reject, blue to ask, amber to pause
const ACTION_UI = {
  start: "bg-sky-500 text-white hover:bg-sky-600 shadow",
  approve: "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow hover:shadow-lg",
  reject: "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  info: "bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  hold: "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  alternative: "bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
};

const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const Row = ({ label, children }) => (
  <div>
    <dt className="text-[10px] font-bold uppercase tracking-wide text-teal-600 dark:text-teal-400">{label}</dt>
    <dd className="text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">{children || "—"}</dd>
  </div>
);

// What each status means in plain words, and its colour family
const STATUS_HELP = {
  Submitted: ["blue", "Waiting for the manager to start the review."],
  "Under Review": ["blue", "The manager is checking whether this is really needed."],
  "Additional Information Required": ["amber", "A reviewer asked a question. The requester must reply before it moves on."],
  "On Hold": ["amber", "Paused for a reason (see Activity below). It continues when the manager resumes the review."],
  "Requirement Approved": ["violet", "The need is approved. Next, the price has to be found."],
  "Costing Pending": ["violet", "Approved. Admin must collect vendor prices and a delivery date."],
  "Awaiting Financial Approval": ["amber", "The price is ready. A finance approver must approve the money."],
  Deferred: ["sky", "Approved, but moved to a later month to fit the budget."],
  "Purchase Approved": ["orange", "Money is approved. Admin can now schedule or place the order."],
  "Purchase Scheduled": ["orange", "Dates are fixed. Admin places the order next."],
  Ordered: ["sky", "The order is placed with the vendor. Waiting for the delivery."],
  "Partially Delivered": ["sky", "Some items have arrived. The rest are still to come."],
  Delivered: ["teal", "Everything arrived. The requester must confirm it is fine."],
  Acknowledged: ["teal", "The requester confirmed receipt. Admin can close the request."],
  Closed: ["emerald", "All done. Delivery, payment and paperwork are complete."],
  Rejected: ["rose", "This request was not approved. The reason is shown below."],
  Cancelled: ["slate", "This request was cancelled before purchasing started."],
};
const TONES = {
  blue: ["from-blue-500 to-indigo-600", "bg-blue-500", "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/25"],
  violet: ["from-violet-500 to-purple-600", "bg-violet-500", "bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/25"],
  amber: ["from-amber-500 to-orange-500", "bg-amber-500", "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25"],
  orange: ["from-orange-500 to-red-500", "bg-orange-500", "bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/25"],
  sky: ["from-sky-500 to-blue-600", "bg-sky-500", "bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/25"],
  teal: ["from-teal-500 to-emerald-600", "bg-teal-500", "bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/25"],
  emerald: ["from-emerald-500 to-green-600", "bg-emerald-500", "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25"],
  rose: ["from-rose-500 to-pink-600", "bg-rose-500", "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25"],
  indigo: ["from-indigo-500 to-blue-600", "bg-indigo-500", "bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/25"],
  slate: ["from-slate-500 to-slate-700", "bg-slate-500", "bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10"],
};

const HEAD = {"blue": "from-blue-50 to-white dark:from-blue-500/15 dark:to-transparent border-l-blue-500", "violet": "from-violet-50 to-white dark:from-violet-500/15 dark:to-transparent border-l-violet-500", "amber": "from-amber-50 to-white dark:from-amber-500/15 dark:to-transparent border-l-amber-500", "orange": "from-orange-50 to-white dark:from-orange-500/15 dark:to-transparent border-l-orange-500", "sky": "from-sky-50 to-white dark:from-sky-500/15 dark:to-transparent border-l-sky-500", "teal": "from-teal-50 to-white dark:from-teal-500/15 dark:to-transparent border-l-teal-500", "emerald": "from-emerald-50 to-white dark:from-emerald-500/15 dark:to-transparent border-l-emerald-500", "rose": "from-rose-50 to-white dark:from-rose-500/15 dark:to-transparent border-l-rose-500", "slate": "from-slate-100 to-white dark:from-white/10 dark:to-transparent border-l-slate-500", "indigo": "from-indigo-50 to-white dark:from-indigo-500/15 dark:to-transparent border-l-indigo-500"};

// The journey, with who acts at each step
const STEPS = [
  [FiEdit3, "Submitted", "Employee"],
  [FiUserCheck, "Manager review", "Manager"],
  [FiCreditCard, "Costing & approval", "Admin + Finance"],
  [FiShoppingCart, "Purchase", "Admin"],
  [FiTruck, "Delivery", "Admin + Employee"],
  [FiFlag, "Closed", "Admin"],
];
// Index of the step the request is waiting at
const stepOf = (s) => {
  if (s === "Submitted") return 1;
  if (["Under Review", "Additional Information Required", "On Hold"].includes(s)) return 1;
  if (["Requirement Approved", "Costing Pending", "Awaiting Financial Approval", "Deferred"].includes(s)) return 2;
  if (["Purchase Approved", "Purchase Scheduled"].includes(s)) return 3;
  if (["Ordered", "Partially Delivered", "Delivered", "Acknowledged"].includes(s)) return 4;
  return STEPS.length;
};

// The smaller statuses inside each stage, so you can see exactly how far within the stage it is
const PATH = [
  ["Submitted"],
  ["Submitted", "Under Review", "Requirement Approved"],
  ["Costing Pending", "Awaiting Financial Approval", "Purchase Approved"],
  ["Purchase Approved", "Purchase Scheduled", "Ordered"],
  ["Ordered", "Partially Delivered", "Delivered", "Acknowledged"],
  ["Acknowledged", "Closed"],
];
const percentOf = (status) => {
  const order = ["Submitted", "Under Review", "Requirement Approved", "Costing Pending", "Awaiting Financial Approval", "Purchase Approved", "Purchase Scheduled", "Ordered", "Partially Delivered", "Delivered", "Acknowledged", "Closed"];
  const i = order.indexOf(status === "Additional Information Required" || status === "On Hold" ? "Under Review" : status === "Deferred" ? "Awaiting Financial Approval" : status);
  return i < 0 ? 0 : Math.round((i / (order.length - 1)) * 100);
};

const Progress = ({ status }) => {
  if (status === "Rejected" || status === "Cancelled") return null;
  const current = stepOf(status);
  return (
    <ol className="flex items-start" aria-label="Request progress">
      {STEPS.map(([Icon, label, who], i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={label} aria-current={now ? "step" : undefined} className="flex flex-1 items-start min-w-0">
            <div className="flex w-full flex-col items-center gap-1 text-center">
              <span className={`relative h-8 w-8 rounded-full flex items-center justify-center text-white shadow ${done ? "bg-emerald-500" : now ? "bg-amber-500 ring-4 ring-amber-200 dark:ring-amber-500/25" : "bg-slate-200 dark:bg-white/10 !text-slate-400"}`}>
                {now && <span aria-hidden="true" className="absolute h-8 w-8 rounded-full bg-amber-400/60 animate-ping" />}
                {done ? <FiCheck size={14} /> : <Icon size={13} />}
              </span>
              <span className={`text-[10px] leading-tight font-bold ${done || now ? "text-slate-800 dark:text-slate-100" : "text-slate-400"}`}>{label}</span>
              <span className="text-[9px] leading-tight text-slate-400">{who}</span>
            </div>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`mt-4 h-0.5 w-3 shrink-0 ${done ? "bg-emerald-400" : "bg-slate-200 dark:bg-white/10"}`} />}
          </li>
        );
      })}
    </ol>
  );
};

// A titled block that says what it is for, so nobody has to guess
const Section = ({ icon: Icon, tone = "slate", title, purpose, children }) => (
  <section className="mt-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] overflow-hidden shadow-sm">
    <header className={`flex items-start gap-2.5 px-3.5 py-2.5 border-b border-slate-100 dark:border-white/10 border-l-4 bg-gradient-to-r ${HEAD[tone]}`}>
      <span className={`mt-0.5 h-8 w-8 shrink-0 rounded-xl text-white shadow flex items-center justify-center ${TONES[tone][1]}`}><Icon size={15} /></span>
      <div className="min-w-0">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">{title}</h3>
        {purpose && <p className="text-[11px] text-slate-500 dark:text-slate-400">{purpose}</p>}
      </div>
    </header>
    <div className="p-3.5">{children}</div>
  </section>
);

const FACT = {
  blue: "border-blue-200 bg-blue-50 dark:bg-blue-500/10 dark:border-blue-500/25 text-blue-600",
  emerald: "border-emerald-200 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/25 text-emerald-600",
  violet: "border-violet-200 bg-violet-50 dark:bg-violet-500/10 dark:border-violet-500/25 text-violet-600",
  sky: "border-sky-200 bg-sky-50 dark:bg-sky-500/10 dark:border-sky-500/25 text-sky-600",
};
const Fact = ({ icon: Icon, label, value, note, warn, color = "blue" }) => (
  <div className={`rounded-xl border p-2.5 ${warn ? "border-rose-200 bg-rose-50 dark:bg-rose-500/10 dark:border-rose-500/25 text-rose-600" : FACT[color]}`}>
    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide"><Icon size={11} />{label}</p>
    <p className={`text-sm font-extrabold tabular-nums ${warn ? "text-rose-700 dark:text-rose-300" : "text-slate-900 dark:text-white"}`}>{value}</p>
    {note && <p className="text-[10px] text-slate-500">{note}</p>}
  </div>
);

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

  const [tone, meaning] = STATUS_HELP[doc.status] || ["slate", ""];
  const closedOut = ["Rejected", "Cancelled", "Closed"].includes(doc.status);
  const late = doc.requiredBy && new Date(doc.requiredBy) < new Date() && !["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"].includes(doc.status);
  const qty = `${doc.quantity} ${doc.unit}${doc.approvedQuantity && doc.approvedQuantity !== doc.quantity ? ` (approved ${doc.approvedQuantity})` : ""}`;

  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={`${doc.requestId} · ${doc.name}`} subtitle={`${doc.requesterName} · ${doc.department || "No department"}`}>
      {/* 1. Where is it now? */}
      <div className={`rounded-2xl bg-gradient-to-br ${TONES[tone][0]} p-4 text-white`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-extrabold">{doc.status}</span>
          {doc.priority !== "Normal" && <span className="rounded-full bg-white text-slate-800 px-2.5 py-1 text-[11px] font-bold">{doc.priority} priority</span>}
          {late && <span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold">Past required date</span>}
        </div>
        <p className="mt-2 text-sm font-semibold leading-snug">{meaning}</p>
        {!["Rejected", "Cancelled"].includes(doc.status) && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-[10px] font-bold opacity-90"><span>Journey completed</span><span>{percentOf(doc.status)}%</span></div>
            <div className="mt-1 h-2 rounded-full bg-white/25 overflow-hidden"><div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${Math.max(4, percentOf(doc.status))}%` }} /></div>
          </div>
        )}
        {PATH[Math.min(stepOf(doc.status), 5)] && !closedOut && (
          <ol className="mt-3 flex flex-wrap items-center gap-1" aria-label="Where it is inside this stage">
            {PATH[Math.min(stepOf(doc.status), 5)].map((st, i, all) => (
              <li key={st} className="flex items-center gap-1">
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st === doc.status ? "bg-white text-slate-800 shadow" : "bg-white/20"}`}>{st}</span>
                {i < all.length - 1 && <span className="opacity-60 text-xs">&rsaquo;</span>}
              </li>
            ))}
          </ol>
        )}
        <p className="text-[10px] opacity-80 mt-2">This is the current status. It changes only when someone finishes a step; nobody picks it by hand.</p>
      </div>

      {/* 2. The journey */}
      <Section icon={FiList} tone="indigo" title="Progress" purpose="The six stages every request goes through. Green is finished, orange is where it is now.">
        {closedOut && doc.status !== "Closed" ? <p className="text-xs text-slate-500">This request ended here, so there are no more stages.</p> : <Progress status={doc.status} />}
      </Section>

      {/* 3. What happens next, and who has to do it */}
      {doc.next && (
        <div className={`mt-4 flex items-start gap-3 rounded-2xl border p-3.5 ${doc.next.mine ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/30" : TONES.slate[2]}`}>
          <span className={`h-9 w-9 shrink-0 rounded-xl text-white flex items-center justify-center ${doc.next.mine ? "bg-emerald-500" : "bg-slate-400"}`}>{doc.next.mine ? <FiCheckSquare size={16} /> : <FiClock size={16} />}</span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{doc.next.mine ? "Your turn" : "Next step"}</p>
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">{doc.next.label}</p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">{doc.next.mine ? "Use the action box further down. When you finish, the status updates and the next person is told." : "Nothing for you to do now. You will be notified when it moves."}</p>
          </div>
        </div>
      )}

      {doc.rejectionReason && <p className="mt-4 text-sm rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3"><b>Why it was rejected:</b> {doc.rejectionReason}</p>}
      {doc.alternativeSuggestion && <p className="mt-4 text-sm rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 p-3"><b>Suggested alternative:</b> {doc.alternativeSuggestion}</p>}

      {/* 4. Key facts */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Fact icon={FiPackage} color="blue" label="Quantity" value={qty} />
        <Fact icon={FiCalendar} color="emerald" label="Needed by" value={fmtDate(doc.requiredBy)} warn={late} note={late ? "Already late" : undefined} />
        <Fact icon={FiCreditCard} color="violet" label="Estimated cost" value={money(doc.estimatedTotal)} note={doc.estimatedUnitPrice != null ? `${money(doc.estimatedUnitPrice)} each` : "Not set yet"} />
        <Fact icon={FiTruck} color="sky" label="Delivery due" value={fmtDate(doc.expectedDeliveryDate)} note={doc.procurementStatus} />
      </div>

      {(doc.can.edit || doc.can.delete) && (
        <div className="mt-3 flex gap-2">
          {doc.can.edit && <GhostBtn className={btnCls} type="button" onClick={() => onEdit(doc)}>Edit request</GhostBtn>}
          {doc.can.delete && <GhostBtn className={`${btnCls} !text-rose-600`} type="button" onClick={() => onDelete(doc)}>Delete</GhostBtn>}
        </div>
      )}

      {/* 5. What was asked */}
      <Section icon={FiFileText} tone="blue" title="What was requested" purpose="Everything the employee wrote when raising the request.">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Row label="Category">{doc.category}</Row>
          <Row label="Request type">{doc.requestType}</Row>
          <Row label="Office location">{doc.location}</Row>
          <Row label="Reporting manager">{doc.reportingManagerName}</Row>
          <Row label="Designation">{doc.designation}</Row>
          <Row label="Submitted on">{fmtDate(doc.createdAt)}</Row>
          <div className="col-span-2"><Row label="Why it is needed">{doc.justification}</Row></div>
          <div className="col-span-2"><Row label="Technical specifications">{doc.specifications}</Row></div>
          <div className="col-span-2"><Row label="Remarks">{doc.remarks}</Row></div>
          {doc.referenceLink && (
            <div className="col-span-2">
              <Row label="Reference link"><a className="text-emerald-600 underline" href={doc.referenceLink} target="_blank" rel="noopener noreferrer">{doc.referenceLink}</a></Row>
            </div>
          )}
        </dl>
        {doc.attachments.length > 0 && (
          <div className="mt-3 border-t border-slate-100 dark:border-white/10 pt-2">
            <p className="text-[11px] font-semibold text-slate-500 mb-1">Files attached (invoice, photos, quotations)</p>
            {doc.attachments.map((a) => (
              <button key={a._id} type="button" onClick={() => openFile(a._id)} className="block text-xs text-emerald-600 underline">{a.name}</button>
            ))}
          </div>
        )}
      </Section>

      {/* 6. Admin: correct the estimate */}
      {doc.can.procure?.estimate && (
        <Section icon={FiCreditCard} tone="amber" title="Correct the estimated cost" purpose="Admin only. You can change it until the purchase is approved; after that the approved cost is fixed.">
          <form className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("unitPrice"); if (v) run(() => resourceApi.step(doc._id, "estimate", { unitPrice: v }), "Estimated cost updated"); }}>
            <Field label="Estimated price per item (₹)" hint={`Total = price × ${doc.approvedQuantity || doc.quantity}`}><input name="unitPrice" type="number" min="0" step="0.01" required className={inputCls} defaultValue={doc.estimatedUnitPrice == null ? "" : doc.estimatedUnitPrice / 100} key={doc.estimatedUnitPrice} /></Field>
            <PrimaryBtn className={btnCls} type="submit">Update cost</PrimaryBtn>
          </form>
        </Section>
      )}

      {/* 7. Your action */}
      {canAct && (
        <Section icon={FiUserCheck} tone="emerald" title="Your decision" purpose="Write a comment if you need to, then press one button. The status updates by itself and the requester is notified.">
          <div className="space-y-2">
            {review.includes("approve") && (
              <Field label="Approved quantity" hint="Leave blank to approve the requested quantity. A change needs a reason.">
                <input className={inputCls} type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </Field>
            )}
            <Field label={respond ? "Your reply" : "Comment or reason"} hint={respond ? "Answer the question that was asked." : "Needed when you reject, hold or ask for information."}>
              <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              {review.map((a) => (
                <button key={a} type="button" disabled={busy} onClick={() => run(() => resourceApi.review(id, { action: a, remarks: text, quantity }), "Saved")}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${ACTION_UI[a]}`}>
                  {ACTIONS[a]}
                </button>
              ))}
              {respond && <PrimaryBtn className={`${btnCls} !bg-gradient-to-r !from-emerald-500 !to-teal-600`} type="button" disabled={busy} onClick={() => run(() => resourceApi.respond(id, text), "Reply sent")}>Send reply</PrimaryBtn>}
              {cancel && <button type="button" disabled={busy} onClick={() => run(() => resourceApi.cancel(id, text), "Request cancelled")} className="rounded-lg px-3 py-1.5 text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300">Cancel request</button>}
            </div>
          </div>
        </Section>
      )}

      {/* 8. Price, purchase, delivery, payment */}
      <StockPanel doc={doc} busy={busy} run={run} />
      <FinancePanel doc={doc} busy={busy} run={run} />
      <ProcurementPanel doc={doc} busy={busy} run={run} />

      {/* 9. Who decided, and what happened */}
      <Section icon={FiUsers} tone="violet" title="Decisions" purpose="Each approval or rejection, who made it and why. These records cannot be edited.">
        {doc.approvals.length === 0 && <p className="text-xs text-slate-400">No decision yet.</p>}
        <ul className="space-y-2">
          {doc.approvals.map((a, i) => (
            <li key={i} className="rounded-xl bg-slate-50 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
              <b>{a.stage}: {a.decision}</b> <span className="text-slate-500">by {a.byName} · {when(a.at)}</span>
              {a.remarks && <div className="text-slate-500">&ldquo;{a.remarks}&rdquo;</div>}
            </li>
          ))}
        </ul>
      </Section>

      <Section icon={FiActivity} tone="slate" title="Activity" purpose="Everything that happened on this request, in order, with the status before and after.">
        <ol className="relative ml-2 border-l-2 border-slate-200 dark:border-white/10 space-y-3">
          {doc.history.map((h, i) => (
            <li key={i} className="relative pl-4 text-xs text-slate-700 dark:text-slate-200">
              <span aria-hidden="true" className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-emerald-500" />
              <b>{h.action}</b> <span className="text-slate-500">by {h.byName} · {when(h.at)}</span>
              <div className="text-[11px] text-slate-400">{h.from ? `${h.from} → ${h.to}` : h.to}</div>
              {h.remarks && <div className="text-slate-500">{h.remarks}</div>}
            </li>
          ))}
        </ol>
      </Section>
    </Drawer>
  );
};

export default RequestDetail;
