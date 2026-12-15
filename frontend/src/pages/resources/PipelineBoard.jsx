import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { FiArrowRight, FiCheck, FiCheckCircle, FiClock, FiLock, FiMove, FiX } from "react-icons/fi";
import { Badge, GhostBtn, PrimaryBtn } from "../seo/seoUi";
import { btnCls, inputCls } from "./resourceUi";
import { resourceApi, apiError, money, STATUS_TONE } from "./resourceApi";

const BAR = { Urgent: "bg-rose-500", High: "bg-orange-500", Normal: "bg-sky-400", Low: "bg-slate-300" };

const shortDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "–");

// Left to right, the way a request travels. Rejected and Cancelled sit with Done.
const COLUMNS = [
  { key: "review", title: "To review", hint: "Manager checks the need", dot: "bg-blue-500", soft: "bg-blue-50/70 dark:bg-blue-500/10", statuses: ["Submitted", "Under Review", "Additional Information Required", "On Hold"] },
  { key: "costing", title: "Costing", hint: "Find the price", dot: "bg-violet-500", soft: "bg-violet-50/70 dark:bg-violet-500/10", statuses: ["Requirement Approved", "Costing Pending", "Deferred"] },
  { key: "finance", title: "Finance approval", hint: "Approve the money", dot: "bg-amber-500", soft: "bg-amber-50/70 dark:bg-amber-500/10", statuses: ["Awaiting Financial Approval"] },
  { key: "purchase", title: "Ready to buy", hint: "Approved, order it", dot: "bg-orange-500", soft: "bg-orange-50/70 dark:bg-orange-500/10", statuses: ["Purchase Approved", "Purchase Scheduled"] },
  { key: "delivery", title: "Ordered", hint: "Waiting for delivery", dot: "bg-sky-500", soft: "bg-sky-50/70 dark:bg-sky-500/10", statuses: ["Ordered", "Partially Delivered"] },
  { key: "received", title: "Received", hint: "Arrived, employee confirms", dot: "bg-teal-500", soft: "bg-teal-50/70 dark:bg-teal-500/10", statuses: ["Delivered", "Acknowledged"] },
  { key: "done", title: "Done", hint: "Closed out", dot: "bg-emerald-500", soft: "bg-emerald-50/70 dark:bg-emerald-500/10", statuses: ["Closed", "Rejected", "Cancelled"] },
];
const colOf = (status) => COLUMNS.findIndex((c) => c.statuses.includes(status));

// What dropping a card on the next column means. act = done in the dialog; open = needs details, so the request opens.
const moveFor = (r, toIndex) => {
  const from = colOf(r.status);
  if (!r.next?.mine) return { kind: "block", reason: r.next ? `${r.next.label}. This step is not yours.` : "Nothing more to do on this request." };
  if (toIndex !== from + 1 && !(r.status === "Acknowledged" && toIndex === 6)) {
    return { kind: "block", reason: toIndex <= from ? "Requests only move forward. To send one back use Request information inside the request." : "Move it one step at a time. Each step needs its own approval or details." };
  }
  switch (r.status) {
    case "Submitted": case "Under Review": case "On Hold":
      return { kind: "act", title: "Approve the requirement", to: "Costing", button: "Approve and move", comment: "Comment (optional)",
        does: ["Requirement is approved", "Request moves to Costing", "Requester is told"], run: (remarks) => resourceApi.review(r._id, { action: "approve", remarks }) };
    case "Costing Pending": case "Requirement Approved":
      return { kind: "open", title: "Add a quotation first", to: "Finance approval", needs: ["Vendor and unit price", "Delivery date the vendor promised", "Then press Send for financial approval"] };
    case "Awaiting Financial Approval": case "Deferred":
      return r.status === "Deferred"
        ? { kind: "open", title: "Review the deferred purchase", to: "Ready to buy", needs: ["Check the budget for the new month", "Then approve the purchase"] }
        : { kind: "act", title: "Approve the purchase", to: "Ready to buy", button: "Approve and move", comment: "Comment (optional)",
          does: ["Money is approved at the quoted price", "Request moves to Ready to buy", "Budget warning is shown if it goes over"], run: (remarks) => resourceApi.decideSpend(r._id, { action: "approve", remarks }) };
    case "Purchase Approved": case "Purchase Scheduled":
      return { kind: "open", title: "Place the order", to: "Ordered", needs: ["Order date and vendor", "Confirmed amount (not above the approved cost)", "Expected delivery date"] };
    case "Ordered": case "Partially Delivered":
      return { kind: "open", title: "Record the delivery", to: "Received", needs: ["Delivery date and quantity received", "Condition of the items", "Serial numbers and warranty if any"] };
    case "Acknowledged":
      return { kind: "act", title: "Close the request", to: "Done", button: "Close request", does: ["Request is closed", "Requester is told"], run: () => resourceApi.step(r._id, "close", {}) };
    case "Delivered":
      return { kind: "open", title: "Confirm you received it", to: "Received", needs: ["Open the request", "Press Acknowledge receipt"] };
    default:
      return { kind: "open", title: r.next.label, to: COLUMNS[toIndex].title, needs: ["Open the request to continue"] };
  }
};

const Dialog = ({ r, move, busy, onClose, onGo, onOpen }) => {
  const [remarks, setRemarks] = useState("");
  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Move request" className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#161616] shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-4 text-white">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 p-1.5 rounded-lg hover:bg-white/20"><FiX size={16} /></button>
          <p className="text-[10px] font-semibold uppercase tracking-widest opacity-90">Move request</p>
          <p className="text-base font-extrabold leading-snug pr-6">{r.name}</p>
          <p className="text-[11px] opacity-90">{r.requestId} &middot; {r.requesterName}</p>
          <div className="mt-3 flex items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-white/20 px-3 py-1">{r.status}</span><FiArrowRight /><span className="rounded-full bg-white text-emerald-700 px-3 py-1">{move.to}</span>
          </div>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">{move.title}</p>
          <ul className="space-y-1.5">
            {(move.does || move.needs).map((t) => (
              <li key={t} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"><FiCheckCircle className="mt-0.5 shrink-0 text-emerald-500" />{t}</li>
            ))}
          </ul>
          {move.kind === "act" && move.comment && <textarea className={`${inputCls} min-h-16`} placeholder={move.comment} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          {move.kind === "open" && <p className="rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] px-3 py-2">This step needs details, so the request will open with the right form.</p>}
          <div className="flex justify-end gap-2 pt-1">
            <GhostBtn className={btnCls} type="button" onClick={onClose}>Cancel</GhostBtn>
            {move.kind === "act"
              ? <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={() => onGo(remarks)}>{busy ? "Moving..." : move.button}</PrimaryBtn>
              : <PrimaryBtn className={btnCls} type="button" onClick={() => { onClose(); onOpen(r._id); }}>Open request</PrimaryBtn>}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

const DAY = 86400000;

// Premium overview: every stage as one bar, split by status, with money and age. Reads the same filtered rows as the board.
const Overview = ({ rows }) => {
  const still = useReducedMotion();
  const [now] = useState(() => Date.now());
  const total = rows.length;
  const most = Math.max(1, ...COLUMNS.map((c) => rows.filter((r) => c.statuses.includes(r.status)).length));
  const value = rows.reduce((a, r) => a + (r.estimatedTotal || 0), 0);
  const open = rows.filter((r) => !["Closed", "Rejected", "Cancelled"].includes(r.status));
  const age = open.length ? Math.round(open.reduce((a, r) => a + (now - new Date(r.createdAt)) / DAY, 0) / open.length) : 0;
  const late = open.filter((r) => r.requiredBy && new Date(r.requiredBy) < new Date() && !["Delivered", "Acknowledged"].includes(r.status)).length;
  const done = rows.filter((r) => ["Delivered", "Acknowledged", "Closed"].includes(r.status)).length;
  const kpis = [
    ["Requests", total, "in this view", "from-indigo-500 to-violet-600"],
    ["Value", value ? money(value) : "–", "estimated", "from-emerald-500 to-teal-600"],
    ["Average age", `${age}d`, "of open requests", "from-sky-500 to-blue-600"],
    ["Late", late, "past required date", late ? "from-rose-500 to-pink-600" : "from-slate-400 to-slate-500"],
    ["Completed", total ? `${Math.round((done / total) * 100)}%` : "0%", `${done} received or closed`, "from-amber-500 to-orange-600"],
  ];
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] p-3.5 space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {kpis.map(([t, v, n, g]) => (
          <div key={t} className={`rounded-xl bg-gradient-to-br ${g} p-2.5 text-white`}>
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-90">{t}</p>
            <p className="text-lg font-extrabold leading-tight tabular-nums">{v}</p>
            <p className="text-[10px] opacity-85">{n}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1.5" role="img" aria-label="Requests in each pipeline stage">
        {COLUMNS.map((c, ci) => {
          const list = rows.filter((r) => c.statuses.includes(r.status));
          const money_ = list.reduce((a, r) => a + (r.estimatedTotal || 0), 0);
          return (
            <div key={c.key} className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-right text-[11px] font-bold text-slate-700 dark:text-slate-200">{c.title}</span>
              <div className="relative flex-1 h-7 rounded-lg bg-slate-100 dark:bg-white/5 overflow-hidden">
                <motion.div initial={still ? false : { width: 0 }} animate={{ width: `${(list.length / most) * 100}%` }} transition={{ duration: 0.7, delay: ci * 0.06, ease: "easeOut" }} className="h-full flex gap-px">
                  {c.statuses.map((st, si) => {
                    const n = list.filter((r) => r.status === st).length;
                    return n ? <div key={st} title={`${st}: ${n}`} className={`h-full ${c.dot}`} style={{ width: `${(n / list.length) * 100}%`, opacity: 1 - si * 0.22 }} /> : null;
                  })}
                </motion.div>
                <span className="absolute inset-y-0 left-2 flex items-center text-[11px] font-extrabold text-slate-800 dark:text-white mix-blend-normal drop-shadow-sm">{list.length || ""}</span>
              </div>
              <span className="w-24 shrink-0 text-[10px] text-slate-500 tabular-nums">{money_ ? money(money_) : ""}</span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 pl-[7.5rem] text-[10px] text-slate-500">
        {COLUMNS.flatMap((c) => c.statuses.map((st, si) => ({ st, c, si }))).filter(({ st }) => rows.some((r) => r.status === st)).map(({ st, c, si }) => (
          <span key={st} className="flex items-center gap-1"><i className={`inline-block h-2 w-2 rounded-full ${c.dot}`} style={{ opacity: 1 - si * 0.22 }} />{st} <b className="text-slate-700 dark:text-slate-200">{rows.filter((r) => r.status === st).length}</b></span>
        ))}
      </div>
    </section>
  );
};

const PipelineBoard = ({ rows: all, label, onOpen, onChanged }) => {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(-1);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const [person, setPerson] = useState("");
  const [status, setStatus] = useState("");
  const people = useMemo(() => [...new Set(all.map((r) => r.requesterName).filter(Boolean))].sort(), [all]);
  const statuses = useMemo(() => COLUMNS.flatMap((c) => c.statuses).filter((st) => all.some((r) => r.status === st)), [all]);
  const rows = useMemo(() => all.filter((r) => (!person || r.requesterName === person) && (!status || r.status === status)), [all, person, status]);

  const attempt = (r, toIndex) => {
    const m = moveFor(r, toIndex);
    if (m.kind === "block") { toast.error(m.reason, { duration: 4500 }); return; }
    setPending({ r, move: m });
  };
  const go = async (remarks) => {
    setBusy(true);
    try {
      await pending.move.run(remarks);
      toast.success(`${pending.r.requestId} moved to ${pending.move.to}`);
      setPending(null);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const target = drag ? rows.find((r) => r._id === drag) : null;
  const allowed = (i) => target && moveFor(target, i).kind !== "block";
  const mineCount = rows.filter((r) => r.next?.mine).length;
  const visible = mineOnly ? rows.filter((r) => r.next?.mine) : rows;
  const jump = (key) => document.getElementById(`col-${key}`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select aria-label="Filter by person" className={`${inputCls} !w-auto`} value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">All people</option>
          {people.map((n) => <option key={n}>{n}</option>)}
        </select>
        <select aria-label="Filter by status" className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((st) => <option key={st}>{st}</option>)}
        </select>
        {(person || status) && <GhostBtn className={btnCls} type="button" onClick={() => { setPerson(""); setStatus(""); }}>Clear filters</GhostBtn>}
        <span className="text-[11px] text-slate-500">{rows.length} of {all.length} requests</span>
      </div>
      <div className="mb-3"><Overview rows={rows} /></div>

      {/* Where everything is, at a glance. Click a stage to jump to it. */}
      <ol className="mb-3 flex items-start overflow-x-auto pb-1" aria-label="Pipeline stages">
        {COLUMNS.map((c, i) => {
          const list = rows.filter((r) => c.statuses.includes(r.status));
          const mine = list.filter((r) => r.next?.mine).length;
          return (
            <li key={c.key} className="flex items-start flex-1 min-w-[88px]">
              <button type="button" onClick={() => jump(c.key)} className="group flex flex-col items-center gap-1 w-full">
                <span className={`relative h-9 w-9 rounded-full text-white text-sm font-extrabold flex items-center justify-center shadow ${c.dot} group-hover:scale-110 transition`}>
                  {list.length}
                  {mine > 0 && <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 px-1 rounded-full bg-white text-emerald-600 text-[9px] font-bold leading-4 ring-2 ring-emerald-500" title={`${mine} waiting for you`}>{mine}</span>}
                </span>
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 text-center leading-tight">{c.title}</span>
              </button>
              {i < COLUMNS.length - 1 && <span aria-hidden="true" className="mt-[18px] h-0.5 flex-1 min-w-3 bg-slate-200 dark:bg-white/10" />}
            </li>
          );
        })}
      </ol>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><FiMove size={12} />Drag a card to the next column, or press its green button.</p>
        <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly((v) => !v)}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${mineOnly ? "bg-emerald-600 text-white border-emerald-600" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}>
          <FiCheck size={12} />Only my turn <span className={`rounded-full px-1.5 ${mineOnly ? "bg-white/25" : "bg-emerald-100 text-emerald-700"}`}>{mineCount}</span>
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-2">
        {COLUMNS.map((c, i) => {
          const cards = visible.filter((r) => c.statuses.includes(r.status));
          const hot = over === i && drag;
          return (
            <div key={c.key} id={`col-${c.key}`} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(i); } }} onDragLeave={() => setOver((o) => (o === i ? -1 : o))}
              onDrop={(e) => { e.preventDefault(); setOver(-1); if (target) attempt(target, i); setDrag(null); }}
              className={`w-64 shrink-0 rounded-2xl p-2 space-y-2 border-2 transition ${c.soft} ${hot ? (allowed(i) ? "border-emerald-500 scale-[1.01]" : "border-rose-400 border-dashed") : "border-transparent"}`}>
              <div className="px-1">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100"><span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />{c.title}<span className="ml-auto rounded-full bg-white/80 dark:bg-white/10 px-2 text-[10px] font-bold text-slate-500">{cards.length}</span></h3>
                <p className="text-[10px] text-slate-500">{c.hint}</p>
              </div>
              {cards.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 py-6 text-center text-[11px] text-slate-400">{drag ? "Drop here" : "Nothing here"}</p>}
              {cards.map((r) => {
                const mine = !!r.next?.mine;
                const quick = mine ? moveFor(r, Math.min(colOf(r.status) + 1, COLUMNS.length - 1)) : null;
                const late = r.requiredBy && new Date(r.requiredBy) < new Date() && !["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"].includes(r.status);
                return (
                  <div key={r._id} draggable={mine} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag(r._id); }} onDragEnd={() => { setDrag(null); setOver(-1); }}
                    className={`relative overflow-hidden rounded-xl border bg-white dark:bg-[#161616] shadow-sm hover:shadow-md transition ${mine ? "cursor-grab active:cursor-grabbing border-emerald-300 dark:border-emerald-500/40" : "border-slate-200 dark:border-white/10"} ${drag === r._id ? "opacity-40" : ""}`}>
                    <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${BAR[r.priority] || BAR.Normal}`} />
                    <button type="button" onClick={() => onOpen(r._id)} className="block w-full text-left px-3 pt-2.5">
                      <span className="block text-xs font-bold text-slate-900 dark:text-white leading-snug">{r.name}</span>
                      <span className="block text-[10px] text-slate-500">{r.requestId} &middot; {r.requesterName}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Badge value={label(r)} tone={STATUS_TONE[r.status]} />
                        {r.priority !== "Normal" && <Badge value={r.priority} />}
                        <span className={`flex items-center gap-0.5 text-[10px] font-semibold ${late ? "text-rose-600" : "text-slate-500"}`}><FiClock size={10} />{late ? "Late " : "Need by "}{shortDate(r.requiredBy)}</span>
                        {r.estimatedTotal != null && <span className="ml-auto text-[11px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">{money(r.estimatedTotal)}</span>}
                      </span>
                    </button>
                    <div className="mt-2 px-2 pb-2">
                      {mine ? (
                        <button type="button" onClick={() => attempt(r, Math.min(colOf(r.status) + 1, COLUMNS.length - 1))}
                          className="group w-full flex items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1.5 text-left text-white shadow hover:shadow-lg transition">
                          <span className="min-w-0">
                            <span className="block text-[9px] font-semibold uppercase tracking-wider opacity-80">Your next step</span>
                            <span className="block truncate text-[11px] font-bold">{quick?.title || r.next.label}</span>
                          </span>
                          <FiArrowRight className="shrink-0 group-hover:translate-x-0.5 transition" />
                        </button>
                      ) : r.next ? (
                        <p className="flex items-center gap-1.5 rounded-lg bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-500"><FiLock size={10} className="shrink-0" />{r.next.label}</p>
                      ) : (
                        <p className="flex items-center gap-1.5 px-1 text-[10px] font-semibold text-slate-400"><FiCheckCircle size={11} />No further steps</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {pending && <Dialog r={pending.r} move={pending.move} busy={busy} onClose={() => setPending(null)} onGo={go} onOpen={onOpen} />}
    </>
  );
};

export default PipelineBoard;
