import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiDownload } from "react-icons/fi";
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
        </div>
      ))}
    </section>
  );
};

const MoneyTable = ({ first, rows }) => (
  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
    <table className="w-full">
      <thead><tr>{[first, "Approved", "Committed unpaid", "Likely", "Requirement", "Paid", "Budget", "Remaining / shortfall", "Used"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const left = r.available === null ? null : r.available - r.requirement;
          const used = r.budget ? Math.round(((r.paid + r.requirement) / r.budget) * 100) : null;
          return (
            <tr key={r.label}>
              <td className={`${td} font-semibold whitespace-nowrap`}>{r.label}</td>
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

const Budgets = ({ data, onSaved }) => {
  const [rows, setRows] = useState(data.budgets);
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
  return (
    <section className={`${cardCls} p-3 space-y-2`}>
      <Title note="Quarterly and annual amounts are spread evenly over the months. Leave 'until' blank to keep the budget running. A newer row replaces an older one from its start month.">Department and location budgets</Title>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_1fr_1fr_1fr_auto] gap-2">
          {pick(i, "department", "Department", [["", "Whole company"], ...data.departmentNames.map((d) => [d, d])])}
          {pick(i, "location", "Location", [["", "All locations"], ...data.locationNames.map((d) => [d, d])])}
          {pick(i, "period", "Period", [["Monthly", "Monthly"], ["Quarterly", "Quarterly"], ["Annual", "Annual"]])}
          <input aria-label="Amount in rupees" className={inputCls} type="number" min="0" placeholder="Amount (₹)" value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} />
          <input aria-label="From month" title="From" className={inputCls} type="month" value={r.from} onChange={(e) => set(i, "from", e.target.value)} />
          <input aria-label="Until month" title="Until" className={inputCls} type="month" value={r.to} onChange={(e) => set(i, "to", e.target.value)} />
          <GhostBtn className={btnCls} type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</GhostBtn>
        </div>
      ))}
      <div className="flex gap-2">
        <GhostBtn className={btnCls} type="button" onClick={() => setRows([...rows, { department: "", location: "", period: "Monthly", amount: "", from: addMonths(0), to: "" }])}>+ Add budget</GhostBtn>
        <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={save}>Save budgets</PrimaryBtn>
      </div>
    </section>
  );
};

const FundPlanning = ({ version, onOpen, onChanged }) => {
  const [period, setPeriod] = useState("0:5");
  const [custom, setCustom] = useState({ from: addMonths(0), to: addMonths(5) });
  const [scope, setScope] = useState({ department: "", location: "" });
  const [start, end] = period.split(":").map(Number);
  const range = period === "custom" ? custom : { from: addMonths(start), to: addMonths(end) };
  const params = { ...range, ...scope };
  const { data: result, loading } = useCached("funds", () => resourceApi.funds(params), params, { version });
  const data = result?.data;

  const cards = data && [
    ["Approved purchase amount", data.totals.approved], ["Committed unpaid", data.totals.committed],
    ["Estimated pending approval", data.totals.likely], ["Actual purchase expenses", data.totals.actual],
    ["Amount already paid", data.totals.paid], ["Outstanding payments (all dates)", data.totals.outstanding],
    ["Available budget", data.totals.available], ["Expected fund requirement", data.totals.requirement],
    ["Budget shortfall", data.totals.shortfall, data.totals.shortfall > 0],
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
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
            {cards.map(([label, value, bad]) => (
              <div key={label} className={`rounded-xl border px-3 py-2 ${bad ? "border-rose-200 bg-rose-50 dark:bg-rose-500/10 dark:border-rose-500/30" : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616]"}`}>
                <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                <div className={`text-lg font-extrabold tabular-nums ${bad ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>{rupees(value)}</div>
              </div>
            ))}
          </div>

          <Chart months={data.months} />
          <MoneyTable first="Month" rows={data.months.map((m) => ({ ...m, label: `${monthLabel(m.month)} · ${m.requests}` }))} />

          <section className={`${cardCls} p-3 space-y-2`}>
            <Title note="For the selected period">Department-wise budget</Title>
            {data.departments.length ? <MoneyTable first="Department" rows={data.departments.map((d) => ({ ...d, label: d.name }))} /> : <Empty compact>No spending or budget in this period.</Empty>}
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
          {data.canEdit && <Budgets key={JSON.stringify(data.budgets)} data={data} onSaved={onChanged} />}
        </div>
      )}
    </div>
  );
};

export default FundPlanning;
