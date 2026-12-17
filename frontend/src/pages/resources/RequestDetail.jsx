import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiActivity, FiCalendar, FiCreditCard, FiPackage, FiTruck, FiUserCheck } from "react-icons/fi";
import { Drawer } from "../seo/seoDrawer";
import { Badge, Field, fmtDate, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { DetailSkeleton } from "./Skeleton";
import FinancePanel from "./FinancePanel";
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


// What each status means in plain words, and its colour family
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

  if (!doc) {
    return <Drawer open onClose={onClose} title="Request"><DetailSkeleton /></Drawer>;
  }

  const { review, respond, cancel } = doc.can;
  const canAct = review.length > 0 || respond || cancel;

  const late = doc.requiredBy && new Date(doc.requiredBy) < new Date() && !["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"].includes(doc.status);
  const qty = `${doc.quantity} ${doc.unit}${doc.approvedQuantity && doc.approvedQuantity !== doc.quantity ? ` (approved ${doc.approvedQuantity})` : ""}`;

  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={`${doc.requestId} · ${doc.name}`} subtitle={`${doc.requesterName} · ${doc.department || "No department"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge value={doc.status} tone={STATUS_TONE[doc.status]} />
        {doc.priority !== "Normal" && <Badge value={doc.priority} />}
        {late && <span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[11px] font-bold">Past required date</span>}
      </div>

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

      {/* 6. Admin: correct the estimate */}
      {!doc.can.quick && doc.can.procure?.estimate && (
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
      {!doc.can.quick && <FinancePanel doc={doc} busy={busy} run={run} />}
      {!doc.can.quick && <ProcurementPanel doc={doc} busy={busy} run={run} />}

      <Section icon={FiActivity} tone="slate" title="History">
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
