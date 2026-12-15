import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiAlertTriangle, FiCheckCircle, FiClock, FiCreditCard, FiDownload, FiFileText, FiPieChart, FiTrendingUp, FiUserCheck } from "react-icons/fi";
import { Empty, Field, fmtDate, cardCls, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, apiError } from "./resourceApi";
import { useCached } from "./useCached";
import { CardsSkeleton, TableSkeleton } from "./Skeleton";

const rupees = (p) => (p === null || p === undefined ? "Not set" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(p / 100));
const monthLabel = (m) => new Date(`${m}-15`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
const addMonths = (n) => {
  const d = new Date();
  const x = new Date(d.getFullYear(), d.getMonth() + n, 15);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
};
const PERIODS = [["0:0", "Current month"], ["1:1", "Next month"], ["0:2", "Next 3 months"], ["0:5", "Next 6 months"], ["0:11", "Next 12 months"], ["custom", "Custom range"]];

// Text that Excel would run as a formula is kept as plain text
// Full class names so Tailwind keeps them. Same colours as the Dashboard for the same meaning.
const CARD_TONE = {
  indigo: ["from-indigo-50 border-indigo-200 dark:from-indigo-500/10 dark:border-indigo-500/25", "bg-indigo-500"],
  green: ["from-emerald-50 border-emerald-200 dark:from-emerald-500/10 dark:border-emerald-500/25", "bg-emerald-500"],
  amber: ["from-amber-50 border-amber-200 dark:from-amber-500/10 dark:border-amber-500/25", "bg-amber-500"],
  sky: ["from-sky-50 border-sky-200 dark:from-sky-500/10 dark:border-sky-500/25", "bg-sky-500"],
  blue: ["from-blue-50 border-blue-200 dark:from-blue-500/10 dark:border-blue-500/25", "bg-blue-500"],
  orange: ["from-orange-50 border-orange-200 dark:from-orange-500/10 dark:border-orange-500/25", "bg-orange-500"],
  teal: ["from-teal-50 border-teal-200 dark:from-teal-500/10 dark:border-teal-500/25", "bg-teal-500"],
  violet: ["from-violet-50 border-violet-200 dark:from-violet-500/10 dark:border-violet-500/25", "bg-violet-500"],
  rose: ["from-rose-50 border-rose-300 dark:from-rose-500/15 dark:border-rose-500/40", "bg-rose-500"],
};

const cell = (v) => {
  const s = /^[=+\-@]/.test(String(v ?? "")) ? `'${v}` : String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
};

const exportCsv = (data) => {
  const n = (p) => (p === null || p === undefined ? "" : (p / 100).toFixed(2));
  const head = ["Approved", "Committed unpaid", "Likely", "Total requirement", "Actual", "Paid", "Budget", "Shortfall"];
  const values = (r) => [r.approved, r.committed, r.likely, r.requirement, r.actual, r.paid, r.budget, r.shortfall].map(n);
  const rows = [
    ["Month", ...head], ...data.months.map((m) => [m.month, ...values(m)]), [],
    ["Department", ...head], ...data.departments.map((d) => [d.name, ...values(d)]), [],
    ["Uncosted requests"], ...data.uncosted.map((r) => [r.requestId, r.name, r.department, r.status]),
  ];
  const url = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "fund-planning.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const Title = ({ children, note }) => (
  <div>
    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{children}</h3>
    {note && <p className="text-[11px] text-slate-500">{note}</p>}
  </div>
);

// Stacked horizontal bars, committed then likely, with the month's budget as a marker
const Chart = ({ months }) => {
  const top = Math.max(1, ...months.map((m) => Math.max(m.requirement, m.budget || 0)));
  const pct = (v) => `${(v / top) * 100}%`;
  return (
    <section className={`${cardCls} p-3 space-y-2`}>
      <Title note="Blue: committed · Amber: awaiting approval · Line: budget · Red figure: over budget">Monthly fund requirement</Title>
      {months.map((m) => (
        <div key={m.month} className="flex items-center gap-2 text-xs">
          <span className="w-16 shrink-0 font-semibold text-slate-600 dark:text-slate-300">{monthLabel(m.month)}</span>
          <div className="relative flex-1 h-4 rounded bg-slate-100 dark:bg-white/10" title={`Committed ${rupees(m.committed)}, likely ${rupees(m.likely)}, budget ${rupees(m.budget)}`}>
            <div className="absolute inset-y-0 left-0 flex w-full">
              <div className="h-full bg-blue-500" style={{ width: pct(m.committed) }} />
              <div className="h-full bg-amber-400" style={{ width: pct(m.likely) }} />
            </div>
            {m.budget !== null && <span aria-hidden="true" className="absolute -inset-y-0.5 w-0.5 bg-slate-700 dark:bg-white" style={{ left: `calc(${pct(m.budget)} - 1px)` }} />}
          </div>
          <span className={`w-24 shrink-0 text-right font-bold tabular-nums ${m.shortfall > 0 ? "text-rose-600" : "text-slate-800 dark:text-slate-100"}`}>{rupees(m.requirement)}</span>
          <span className="hidden md:block w-56 shrink-0 text-[11px] text-slate-500" title="Available = budget minus what is already paid that month">
            {m.budget === null ? "No budget set" : <>Budget {rupees(m.budget)} · <b className={m.available - m.requirement < 0 ? "text-rose-600" : "text-emerald-600"}>{m.available - m.requirement < 0 ? `${rupees(m.requirement - m.available)} short` : `${rupees(m.available - m.requirement)} left`}</b></>}
          </span>
        </div>
      ))}
    </section>
  );
};

const STATE = {
  none: ["No budget set", "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300", "bg-slate-300"],
  ok: ["On track", "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300", "bg-emerald-500"],
  near: ["Near the limit", "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300", "bg-amber-500"],
  over: ["Over budget", "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300", "bg-rose-500"],
};

// One card per department or person: how much of the budget is used, and by what
const BudgetCards = ({ rows, canEdit, onSet, empty }) => {
  if (!rows.length) return <Empty compact>{empty}</Empty>;
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
      {rows.map((r) => {
        const pct = r.budget ? Math.round((r.counted / r.budget) * 100) : null;
        const state = pct === null ? "none" : pct > 100 ? "over" : pct >= 80 ? "near" : "ok";
        const scale = Math.max(r.budget || 0, r.counted, 1);
        const segs = [["paid", r.paid, "bg-blue-500", "Paid"], ["committed", r.committed, "bg-emerald-500", "Committed"], ["likely", r.likely, "bg-amber-400", "Likely"]];
        return (
          <article key={r.id || r.name} className={`rounded-2xl border p-3.5 space-y-3 bg-white dark:bg-[#161616] ${state === "over" ? "border-rose-300 dark:border-rose-500/40" : "border-slate-200/80 dark:border-white/10"}`}>
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{r.name}</h4>
                <p className="text-[11px] text-slate-500">{r.budget === null ? "Spending without a budget" : r.budgetMonths < r.months ? `Budget set for ${r.budgetMonths} of ${r.months} months` : "Budget for this period"}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATE[state][1]}`}>{STATE[state][0]}</span>
            </header>

            <div>
              <div className="flex items-end justify-between">
                <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">{r.budget === null ? rupees(r.counted) : rupees(r.budget)}</span>
                <span className="text-[11px] font-semibold text-slate-500">{pct === null ? "used so far" : `${pct}% used`}</span>
              </div>
              <div className="relative mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="img" aria-label={`Paid ${rupees(r.paid)}, committed ${rupees(r.committed)}, likely ${rupees(r.likely)}`}>
                {segs.map(([k, v, color]) => <div key={k} className={`h-full ${color}`} style={{ width: `${(v / scale) * 100}%` }} />)}
                {r.budget !== null && r.counted > r.budget && <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-slate-800 dark:bg-white" style={{ left: `${(r.budget / scale) * 100}%` }} />}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                {segs.map(([k, v, , label], i) => <span key={k} className="flex items-center gap-1"><i className={`inline-block h-2 w-2 rounded-full ${["bg-blue-500", "bg-emerald-500", "bg-amber-400"][i]}`} />{label} <b className="text-slate-700 dark:text-slate-200">{rupees(v)}</b></span>)}
              </div>
            </div>

            {r.budget === null ? (
              canEdit && onSet && r.name !== "No department" && <GhostBtn className={btnCls} type="button" onClick={() => onSet(r)}>Set a budget</GhostBtn>
            ) : (
              <p className={`rounded-xl px-3 py-1.5 text-xs font-bold ${r.remaining < 0 ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"}`}>
                {r.remaining < 0 ? `${rupees(-r.remaining)} over budget` : `${rupees(r.remaining)} left to spend`}
              </p>
            )}

            {r.people?.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {r.people.map((p) => <span key={p.name} className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">{p.name} \u00b7 {rupees(p.amount)}</span>)}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};

const MoneyTable = ({ first, rows }) => (
  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
    <table className="w-full">
      <thead><tr>{[first, "Approved", "Committed unpaid", "Likely", "Requirement", "Paid", "Budget", "Remaining / shortfall", "Used"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const left = r.remaining ?? null;
          const used = r.budget ? Math.round((r.counted / r.budget) * 100) : null;
          return (
            <tr key={r.label}>
              <td className={`${td} font-semibold`}>
                <span className="whitespace-nowrap">{r.label}</span>
                {r.people?.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 font-normal">
                    {r.people.map((p) => <span key={p.name} className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">{p.name} · {rupees(p.amount)}</span>)}
                  </div>
                )}
              </td>
              {[r.approved, r.committed, r.likely, r.requirement, r.paid].map((v, i) => <td key={i} className={`${td} tabular-nums`}>{rupees(v)}</td>)}
              <td className={`${td} tabular-nums`}>{rupees(r.budget)}</td>
              <td className={`${td} tabular-nums font-bold ${left < 0 ? "text-rose-600" : ""}`}>{left === null ? "—" : left < 0 ? `${rupees(-left)} short` : rupees(left)}</td>
              <td className={td}>
                {used === null ? "—" : (
                  <div className="flex items-center gap-1.5">
                    <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden"><div className={`h-full ${used > 100 ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, used)}%` }} /></div>
                    <span>{used}%</span>
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const Defer = ({ rows, canEdit, onOpen, onMoved }) => {
  const [ids, setIds] = useState([]);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const call = async (isPreview) => {
    setBusy(true);
    try {
      const r = await resourceApi.defer({ ids, paymentDate: date, reason, preview: isPreview });
      if (isPreview) setPreview(r);
      else {
        toast.success(`${r.moved} purchase(s) moved`);
        setIds([]); setPreview(null); setReason("");
        onMoved();
      }
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id) => { setPreview(null); setIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])); };

  return (
    <section className={`${cardCls} p-3 space-y-2`}>
      <Title note="Approved purchases not yet ordered or paid. Select some, choose a new date and check the effect first.">Move purchases to a later month</Title>
      {rows.length === 0 ? <Empty compact>No purchase can be moved right now.</Empty> : (
        <>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full">
              <thead><tr>{["", "Request", "Priority", "Amount", "Payment date", "Required by"].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td className={td}><input type="checkbox" aria-label={`Select ${r.requestId}`} checked={ids.includes(r._id)} onChange={() => toggle(r._id)} /></td>
                    <td className={td}><button type="button" className="font-semibold text-emerald-600" onClick={() => onOpen(r._id)}>{r.requestId}</button> {r.name}</td>
                    <td className={`${td} ${r.priority === "Urgent" ? "text-rose-600 font-bold" : ""}`}>{r.priority}</td>
                    <td className={`${td} tabular-nums`}>{rupees(r.amount)}</td>
                    <td className={td}>{fmtDate(r.paymentDate)}</td>
                    <td className={td}>{fmtDate(r.requiredBy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2 items-end">
            <Field label="New payment date"><input className={inputCls} type="date" value={date} onChange={(e) => { setDate(e.target.value); setPreview(null); }} /></Field>
            <Field label="Reason for deferral"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <GhostBtn className={btnCls} type="button" disabled={busy || !ids.length || !date} onClick={() => call(true)}>Preview effect</GhostBtn>
          </div>
        </>
      )}
      {preview && (
        <div className="rounded-lg bg-slate-50 dark:bg-white/[0.04] p-2 space-y-2 text-xs">
          <div className="flex flex-wrap gap-3">
            {preview.months.filter((m) => m.before !== m.after).map((m) => (
              <span key={m.month}><b>{monthLabel(m.month)}</b>: {rupees(m.before)} → <b className={m.budget !== null && m.after > m.budget ? "text-rose-600" : "text-emerald-600"}>{rupees(m.after)}</b></span>
            ))}
          </div>
          {preview.late.length > 0 && <p className="font-semibold text-rose-600">Delivery would be later than required for {preview.late.join(", ")}.</p>}
          {canEdit && <PrimaryBtn className={btnCls} type="button" disabled={busy || !reason.trim()} onClick={() => call(false)}>Confirm and notify</PrimaryBtn>}
        </div>
      )}
    </section>
  );
};

const Budgets = ({ data, onSaved, draft }) => {
  // "Set a budget" on a card remounts this editor with one more row for that department or person
  const [rows, setRows] = useState(() => (draft ? [...data.budgets, { department: draft.department, location: "", user: draft.user, period: "Monthly", amount: "", from: addMonths(0), to: "" }] : data.budgets));
  useEffect(() => {
    if (draft) document.getElementById("budget-editor")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [draft]);
  const [busy, setBusy] = useState(false);
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    setBusy(true);
    try {
      await resourceApi.saveBudgets(rows);
      toast.success("Budgets saved");
      onSaved();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const pick = (i, key, label, options) => (
    <select aria-label={label} className={inputCls} value={rows[i][key]} onChange={(e) => set(i, key, e.target.value)}>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  );
  // For a person's budget, department and office are filled in from their profile (read-only)
  const pickScope = (i, key, label, options) => {
    const person = rows[i].user ? data.people.find((p) => p._id === rows[i].user) : null;
    if (person) {
      const v = person[key] || "";
      return <div aria-label={label} className={`${inputCls} flex items-center bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200`} title="Taken from the person's profile">{v || <span className="text-slate-400">Not in profile</span>}</div>;
    }
    return (
      <select aria-label={label} className={inputCls} value={rows[i][key]} onChange={(e) => set(i, key, e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    );
  };
  return (
    <section id="budget-editor" className={`${cardCls} p-3 space-y-2`}>
      <Title note="Choose who a budget is for: the whole company (common), a department or office, or one person. Quarterly and annual amounts are spread evenly over the months. Leave 'until' blank to keep it running. A newer row replaces an older one from its start month.">Budgets: company, department, office and person</Title>
      <div className="hidden lg:grid grid-cols-[1.2fr_1.4fr_1.2fr_1fr_1fr_1fr_1fr_auto] gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        <span>Person</span><span>Department</span><span>Office</span><span>Period</span><span>Amount</span><span>From</span><span>Until</span><span />
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_1.2fr_1fr_1fr_1fr_1fr_auto] gap-2">
          {pick(i, "user", "Person", [["", "Everyone (common)"], ...data.people.map((p) => [p._id, p.name])])}
          {pickScope(i, "department", "Department", [["", "Whole company"], ...data.departmentNames.map((d) => [d, d])])}
          {pickScope(i, "location", "Location", [["", "All locations"], ...data.locationNames.map((d) => [d, d])])}
          {pick(i, "period", "Period", [["Monthly", "Monthly"], ["Quarterly", "Quarterly"], ["Annual", "Annual"]])}
          <input aria-label="Amount in rupees" className={inputCls} type="number" min="0" placeholder="Amount (₹)" value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} />
          <input aria-label="From month" title="From" className={inputCls} type="month" value={r.from} onChange={(e) => set(i, "from", e.target.value)} />
          <input aria-label="Until month" title="Until" className={inputCls} type="month" value={r.to} onChange={(e) => set(i, "to", e.target.value)} />
          <GhostBtn className={btnCls} type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</GhostBtn>
        </div>
      ))}
      <div className="flex gap-2">
        <GhostBtn className={btnCls} type="button" onClick={() => setRows([...rows, { department: "", location: "", user: "", period: "Monthly", amount: "", from: addMonths(0), to: "" }])}>+ Add budget</GhostBtn>
        <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={save}>Save budgets</PrimaryBtn>
      </div>
    </section>
  );
};

const FundPlanning = ({ version, onOpen, onChanged }) => {
  const [period, setPeriod] = useState("0:5");
  const [custom, setCustom] = useState({ from: addMonths(0), to: addMonths(5) });
  const [scope, setScope] = useState({ department: "", location: "" });
  const [draft, setDraft] = useState(null);
  const [start, end] = period.split(":").map(Number);
  const range = period === "custom" ? custom : { from: addMonths(start), to: addMonths(end) };
  const params = { ...range, ...scope };
  const { data: result, loading } = useCached("funds", () => resourceApi.funds(params), params, { version });
  const data = result?.data;

  const cards = data && [
    ["Approved purchase amount", data.totals.approved, "indigo", FiUserCheck, "Purchases approved by management"],
    ["Committed unpaid", data.totals.committed, "green", FiClock, "Approved, not yet paid"],
    ["Estimated pending approval", data.totals.likely, "amber", FiFileText, "Requests still waiting for approval"],
    ["Actual purchase expenses", data.totals.actual, "sky", FiCheckCircle, "As per invoices received"],
    ["Amount already paid", data.totals.paid, "blue", FiCreditCard, "Payments made so far"],
    ["Outstanding payments (all dates)", data.totals.outstanding, "orange", FiClock, "Still to pay, in any month"],
    ["Available budget", data.totals.available, "teal", FiPieChart, "Budget minus amount already paid"],
    ["Expected fund requirement", data.totals.requirement, "violet", FiTrendingUp, "Committed unpaid + pending approval"],
    ["Budget shortfall", data.totals.shortfall, data.totals.shortfall > 0 ? "rose" : "green", data.totals.shortfall > 0 ? FiAlertTriangle : FiCheckCircle, data.totals.shortfall > 0 ? "Money needed beyond the budget" : "Budget covers the requirement"],
  ];
  const select = (label, value, onChange, options) => (
    <select aria-label={label} className={`${inputCls} !w-auto`} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {select("Period", period, setPeriod, PERIODS)}
        {period === "custom" && ["from", "to"].map((k) => (
          <input key={k} aria-label={k} type="month" className={`${inputCls} !w-auto`} value={custom[k]} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, [k]: e.target.value }))} />
        ))}
        {data && select("Department", scope.department, (v) => setScope((s) => ({ ...s, department: v })), [["", "All departments"], ...data.departmentNames.map((d) => [d, d])])}
        {data && select("Location", scope.location, (v) => setScope((s) => ({ ...s, location: v })), [["", "All locations"], ...data.locationNames.map((d) => [d, d])])}
        {data && <GhostBtn className={`${btnCls} ml-auto`} type="button" onClick={() => exportCsv(data)}><FiDownload className="inline mr-1" />Export to Excel</GhostBtn>}
      </div>

      {!data ? <><CardsSkeleton /><TableSkeleton rows={6} /></> : (
        <div aria-busy={loading} className={`space-y-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {cards.map(([label, value, tone, Icon, help]) => (
              <div key={label} className={`relative overflow-hidden rounded-xl border bg-gradient-to-br to-white dark:to-[#161616] px-3.5 py-3 ${CARD_TONE[tone][0]}`}>
                <span className={`absolute left-0 top-0 h-full w-1 ${CARD_TONE[tone][1]}`} aria-hidden="true" />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{label}</div>
                    <div className={`mt-0.5 text-xl font-extrabold tabular-nums ${tone === "rose" ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>{rupees(value)}</div>
                  </div>
                  <span className={`shrink-0 h-8 w-8 rounded-lg text-white flex items-center justify-center ${CARD_TONE[tone][1]}`}><Icon size={15} /></span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{help}</p>
              </div>
            ))}
          </div>

          <Chart months={data.months} />
          <MoneyTable first="Month" rows={data.months.map((m) => ({ ...m, label: `${monthLabel(m.month)} · ${m.requests}` }))} />

          <section className="space-y-2">
            <Title note="Each department against its budget, for the selected period">Department-wise budget</Title>
            <BudgetCards rows={data.departments} canEdit={data.canEdit} empty="No spending or budget in this period." onSet={(r) => setDraft({ token: Date.now(), department: r.name, user: "" })} />
          </section>

          {[["Uncosted requirements", "No price yet, so they are not in the totals.", data.uncosted], ["Unscheduled requirements", "No payment date yet; placed by delivery or required-by date.", data.unscheduled]].map(([title, note, list]) => list.length > 0 && (
            <section key={title} className={`${cardCls} p-3 space-y-2`}>
              <Title note={note}>{title} · {list.length}</Title>
              <div className="flex flex-wrap gap-1.5">
                {list.map((r) => (
                  <button key={r._id} type="button" onClick={() => onOpen(r._id)} className="rounded-lg border border-slate-200 dark:border-white/10 px-2 py-1 text-xs text-left hover:bg-slate-50 dark:hover:bg-white/5">
                    <b className="text-emerald-600">{r.requestId}</b> {r.name}
                  </button>
                ))}
              </div>
            </section>
          ))}

          <Defer rows={data.movable} canEdit={data.canEdit} onOpen={onOpen} onMoved={onChanged} />
          {data.users.length > 0 && (
            <section className="space-y-2">
              <Title note="People who have a personal budget">Person-wise budget</Title>
              <BudgetCards rows={data.users} />
            </section>
          )}

          {data.canEdit && <Budgets key={JSON.stringify(data.budgets) + (draft?.token || "")} data={data} draft={draft} onSaved={onChanged} />}
        </div>
      )}
    </div>
  );
};

export default FundPlanning;
