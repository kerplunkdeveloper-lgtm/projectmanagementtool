import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Chart } from "react-chartjs-2";
import { Chart as ChartJS, BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend } from "chart.js";
import { FiBarChart2, FiAlertTriangle, FiCheckCircle, FiClock, FiCreditCard, FiPackage, FiRepeat, FiTruck, FiUserX, FiTrendingUp, FiChevronDown, FiUser, FiLayers, FiUsers, FiActivity, FiCalendar } from "react-icons/fi";
import { cardCls, fmtDate, Empty } from "../seo/seoUi";
import { useTheme } from "../../context/ThemeContext";
import { resourceApi, money } from "./resourceApi";
import { useCached } from "./useCached";
import { CardsSkeleton, ChartsSkeleton } from "./Skeleton";

ChartJS.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend);

// Colour-blind checked palette; dark mode has its own steps
const COLORS = {
  light: { paid: "#2a78d6", committed: "#1baf7a", likely: "#eda100", budget: "#52514e", text: "#64748b", grid: "rgba(100,116,139,0.15)", surface: "#ffffff" },
  dark: { paid: "#3987e5", committed: "#199e70", likely: "#c98500", budget: "#c3c2b7", text: "#94a3b8", grid: "rgba(148,163,184,0.15)", surface: "#161616" },
};
const SERIES = [["paid", "Paid"], ["committed", "Still to pay"], ["likely", "Likely (not approved)"]];
const monthLabel = (m) => new Date(`${m}-15`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
const short = (p) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(p / 100);

const Rise = ({ i = 0, className = "", children }) => {
  const still = useReducedMotion();
  return (
    <motion.div className={className} initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.35 }}>
      {children}
    </motion.div>
  );
};

const TONES = {
  blue: ["bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300", "from-blue-50 to-white dark:from-blue-500/10 dark:to-[#161616]", "bg-blue-500"],
  green: ["bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300", "from-emerald-50 to-white dark:from-emerald-500/10 dark:to-[#161616]", "bg-emerald-500"],
  amber: ["bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300", "from-amber-50 to-white dark:from-amber-500/10 dark:to-[#161616]", "bg-amber-500"],
  violet: ["bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300", "from-violet-50 to-white dark:from-violet-500/10 dark:to-[#161616]", "bg-violet-500"],
  rose: ["bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300", "from-rose-50 to-white dark:from-rose-500/10 dark:to-[#161616]", "bg-rose-500"],
  teal: ["bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300", "from-teal-50 to-white dark:from-teal-500/10 dark:to-[#161616]", "bg-teal-500"],
};

const Card = ({ icon: Icon, tone = "green", title, note, aside, children, className = "" }) => (
  <section className={`${cardCls} p-4 h-full flex flex-col ${className}`}>
    <header className="flex items-start justify-between gap-2 mb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && <span className={`shrink-0 h-8 w-8 rounded-xl flex items-center justify-center ${TONES[tone][0]}`}><Icon size={15} /></span>}
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold leading-tight text-slate-900 dark:text-white">{title}</h3>
          {note && <p className="text-[11px] text-slate-500 dark:text-slate-400">{note}</p>}
        </div>
      </div>
      {aside}
    </header>
    <div className="flex-1">{children}</div>
  </section>
);

// Horizontal bars that grow in; one colour because they all measure the same thing
const Bars = ({ rows, empty, format = (v) => v }) => {
  const still = useReducedMotion();
  const top = Math.max(0, ...rows.map((r) => r.value));
  if (!top) return <p className="text-[11px] text-slate-400">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}`} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-2 text-[11px]">
          <span className="truncate text-slate-600 dark:text-slate-300">{r.label}</span>
          <span className="h-2.5">
            <motion.span
              className="block h-full rounded-r bg-[#2a78d6] dark:bg-[#3987e5]"
              initial={still ? false : { width: 0 }} animate={{ width: `${(r.value / top) * 100}%` }} transition={{ delay: i * 0.08, duration: 0.6 }}
            />
          </span>
          <b className="tabular-nums text-slate-800 dark:text-slate-100">{format(r.value)}</b>
        </li>
      ))}
    </ul>
  );
};

// This month against its budget, drawn on the coloured hero
const BudgetRing = ({ month }) => {
  const still = useReducedMotion();
  const used = month.paid + month.committed;
  const pct = month.budget ? Math.round((used / month.budget) * 100) : 0;
  const state = !month.budget ? null : pct > 100
    ? { icon: FiAlertTriangle, text: "Over budget", ring: "#fca5a5" }
    : pct > 80 ? { icon: FiAlertTriangle, text: "Close to the limit", ring: "#fcd34d" }
    : { icon: FiCheckCircle, text: "Within budget", ring: "#86efac" };
  const R = 42;
  const length = 2 * Math.PI * R;
  if (!state) {
    return (
      <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-3 text-xs max-w-[15rem]">
        <p className="font-bold">No monthly budget set</p>
        <p className="opacity-90">Set one in Settings to see how much is used.</p>
        <p className="mt-1 font-extrabold">{money(used)} <span className="font-normal opacity-90">used so far</span></p>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="9" stroke="rgba(255,255,255,0.25)" />
          <motion.circle cx="50" cy="50" r={R} fill="none" strokeWidth="9" strokeLinecap="round" stroke={state.ring} strokeDasharray={length}
            initial={still ? false : { strokeDashoffset: length }} animate={{ strokeDashoffset: length * (1 - Math.min(100, pct) / 100) }} transition={{ duration: 1.1 }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold leading-none">{pct}%</span>
          <span className="text-[10px] opacity-90">of budget</span>
        </div>
      </div>
      <div className="text-xs">
        <p className="flex items-center gap-1 font-bold"><state.icon size={13} />{state.text}</p>
        <p className="opacity-90">{money(used)} of {money(month.budget)}</p>
      </div>
    </div>
  );
};

const Trend = ({ trend }) => {
  const { theme } = useTheme();
  const still = useReducedMotion();
  const c = COLORS[theme === "dark" || document.documentElement.classList.contains("dark") ? "dark" : "light"];
  const data = {
    labels: trend.map((m) => monthLabel(m.month)),
    datasets: [
      ...(trend.some((m) => m.budget != null) ? [{ type: "line", label: "Budget", data: trend.map((m) => (m.budget == null ? null : m.budget / 100)), borderColor: c.budget, backgroundColor: c.budget, borderDash: [5, 4], borderWidth: 2, pointRadius: 3 }] : []),
      ...SERIES.map(([key, label]) => ({ type: "bar", label, data: trend.map((m) => m[key] / 100), backgroundColor: c[key], borderColor: c.surface, borderWidth: { top: 2 }, borderRadius: 4, maxBarThickness: 34, stack: "money" })),
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: still ? false : { duration: 900 },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { position: "bottom", labels: { color: c.text, boxWidth: 10, boxHeight: 10, font: { size: 10 } } },
      tooltip: { callbacks: { label: (i) => `${i.dataset.label}: ${money(Math.round(i.raw * 100))}` } },
    },
    scales: {
      x: { stacked: true, grid: { display: false }, ticks: { color: c.text, font: { size: 10 } } },
      // The budget line is not stacked on the bars
      y: { stacked: true, beginAtZero: true, grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, callback: (v) => `\u20b9${short(v * 100)}` } },
    },
  };
  const empty = trend.every((m) => !m.paid && !m.committed && !m.likely);
  return (
    <Card icon={FiBarChart2} tone="blue" title="Money month by month" note="The months of your dates (or 3 before and 2 after a short range). Hover a bar for amounts.">
      {empty ? <Empty compact>No spending recorded in these months yet.</Empty> : <div className="h-64"><Chart type="bar" data={data} options={options} aria-label="Monthly spending chart" role="img" /></div>}
      {!empty && (
        <details className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
          <summary className="cursor-pointer text-emerald-600 font-semibold">Show as table</summary>
          <table className="w-full mt-1 tabular-nums">
            <thead><tr>{["Month", ...SERIES.map((s) => s[1]), "Budget"].map((h) => <th key={h} className="text-left font-semibold">{h}</th>)}</tr></thead>
            <tbody>{trend.map((m) => <tr key={m.month}><td>{monthLabel(m.month)}</td>{SERIES.map(([k]) => <td key={k}>{money(m[k])}</td>)}<td>{m.budget == null ? "Not set" : money(m.budget)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
    </Card>
  );
};

const Stat = ({ icon: Icon, tone, label, value, help, alert }) => (
  <div className={`${cardCls} relative h-full overflow-hidden bg-gradient-to-br ${TONES[tone][1]} p-4`}>
    <span className={`absolute left-0 top-0 h-full w-1 ${alert ? "bg-rose-500" : TONES[tone][2]}`} aria-hidden="true" />
    <div className="flex items-start justify-between gap-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <span className={`h-8 w-8 rounded-xl flex items-center justify-center ${TONES[alert ? "rose" : tone][0]}`}><Icon size={15} /></span>
    </div>
    <p className="mt-1.5 text-2xl leading-none font-extrabold tabular-nums text-slate-900 dark:text-white">{value}</p>
    <p className={`mt-1.5 text-[11px] ${alert ? "font-semibold text-rose-600" : "text-slate-500 dark:text-slate-400"}`}>{help}</p>
  </div>
);

const List = ({ icon, tone, title, rows, empty, onOpen }) => (
  <Card icon={icon} tone={tone} title={title}
    aside={<span className={`min-w-6 rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${rows.length ? "bg-amber-500 text-white" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"}`}>{rows.length}</span>}>
    {!rows.length ? (
      <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300"><FiCheckCircle />{empty}</p>
    ) : (
      <ul className="space-y-1">
        {rows.map((r, i) => (
          <li key={i}>
            <button type="button" disabled={!r.open} onClick={() => onOpen(r.open)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[11px] bg-slate-50 dark:bg-white/[0.04] enabled:hover:bg-emerald-50 dark:enabled:hover:bg-emerald-500/10">
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">{r.label}</span>
              <span className="shrink-0 font-semibold text-slate-500">{r.value}</span>
            </button>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

const iso = (d) => d.toLocaleDateString("en-CA");
const RANGES = {
  month: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), iso(new Date(n.getFullYear(), n.getMonth() + 1, 0))]; },
  last: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]; },
  three: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 2, 1)), iso(new Date(n.getFullYear(), n.getMonth() + 1, 0))]; },
  today: () => [iso(new Date()), iso(new Date())],
  year: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), 0, 1)), iso(new Date(n.getFullYear(), 11, 31))]; },
};
const CHIPS = [["today", "Today"], ["month", "This month"], ["last", "Last month"], ["three", "Last 3 months"], ["year", "This year"]];
const stamp = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

// Departments by spend; open one to see who asked, for what, and when
const Spending = ({ version, onOpen, range }) => {
  const still = useReducedMotion();
  const [open, setOpen] = useState("");
  const { data: result, loading } = useCached("spending", () => resourceApi.spending({ from: range.from, to: range.to }), { from: range.from, to: range.to }, { version });
  const rows = result?.data || [];
  const top = Math.max(1, ...rows.map((r) => r.amount));
  const total = rows.reduce((a, r) => a + r.amount, 0);

  return (
    <Card icon={FiUsers} tone="violet" title="Spending by department" note={`${money(total)} across ${rows.reduce((a, r) => a + r.items.length, 0)} request(s), raised in the dates chosen above`}>
      {!result ? <p className="text-[11px] text-slate-400">Loading…</p> : !rows.length ? <Empty compact>No requests were raised in these dates.</Empty> : (
        <ul aria-busy={loading} className={`space-y-1.5 ${loading ? "opacity-60" : ""}`}>
          {rows.map((r, i) => {
            const isOpen = open === r.name;
            const people = new Set(r.items.map((x) => x.person)).size;
            return (
              <li key={r.name} className="rounded-xl border border-slate-200/80 dark:border-white/10">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : r.name)} className="w-full px-2.5 py-2 text-left">
                  <span className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">{r.name} <span className="font-normal text-slate-500">· {people} {people === 1 ? "person" : "people"}, {r.items.length} request(s)</span></span>
                    <span className="flex items-center gap-1.5 font-extrabold tabular-nums text-slate-900 dark:text-white">{money(r.amount)}<FiChevronDown className={`transition ${isOpen ? "rotate-180" : ""}`} /></span>
                  </span>
                  <span className="mt-1.5 block h-2 rounded bg-slate-100 dark:bg-white/10">
                    <motion.span className="block h-full rounded bg-[#2a78d6] dark:bg-[#3987e5]" initial={still ? false : { width: 0 }} animate={{ width: `${(r.amount / top) * 100}%` }} transition={{ delay: i * 0.06, duration: 0.6 }} />
                  </span>
                  <span className="mt-1 block text-[10px] text-slate-500">Paid {money(r.paid)}{r.unpriced ? ` · ${r.unpriced} request(s) without a price` : ""}</span>
                </button>
                {isOpen && (
                  <div className="overflow-x-auto border-t border-slate-100 dark:border-white/10">
                    <table className="w-full text-[11px]">
                      <thead><tr className="text-left text-slate-500">{["Person", "Item", "Requested on", "Received", "Status", "Amount"].map((h) => <th key={h} className="px-2.5 py-1 font-semibold">{h}</th>)}</tr></thead>
                      <tbody>
                        {r.items.map((x) => (
                          <tr key={x.id} className="cursor-pointer border-t border-slate-100 dark:border-white/5 hover:bg-emerald-50/40 dark:hover:bg-white/[0.04]" onClick={() => onOpen(x.id)}>
                            <td className="px-2.5 py-1.5 whitespace-nowrap"><span className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100"><FiUser size={11} />{x.person}</span></td>
                            <td className="px-2.5 py-1.5">{x.name}<div className="text-[10px] text-emerald-600 font-semibold">{x.requestId}</div></td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">{stamp(x.at)}</td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">{x.received ? stamp(x.received) : "\u2014"}</td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">{x.status}</td>
                            <td className="px-2.5 py-1.5 text-right tabular-nums font-bold">{x.amount === null ? "No price" : money(x.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};

const prettyDay = (s) => new Date(`${s}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const rangeText = (r) => (r.from === r.to ? prettyDay(r.from) : `${prettyDay(r.from)} \u2013 ${prettyDay(r.to)}`);

// One date range for the whole dashboard
const RangeBar = ({ range, setRange }) => {
  const pick = (key) => { const [from, to] = RANGES[key](); setRange({ key, from, to }); };
  const custom = (k) => (e) => e.target.value && setRange({ ...range, key: "custom", [k]: e.target.value });
  return (
    <div className={`${cardCls} flex flex-wrap items-center gap-2 px-3 py-2`}>
      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"><FiCalendar size={14} className="text-emerald-600" />Showing</span>
      <div className="flex flex-wrap gap-1.5">
        {CHIPS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={range.key === key} onClick={() => pick(key)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition ${range.key === key ? "bg-emerald-600 text-white border-emerald-600 shadow-sm" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"}`}>{label}</button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-500">
        <input aria-label="From date" type="date" value={range.from} max={range.to} onChange={custom("from")} className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1" />
        to
        <input aria-label="To date" type="date" value={range.to} min={range.from} onChange={custom("to")} className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1" />
      </div>
    </div>
  );
};

// One screen for management: money, what is waiting and what is at risk
const Dashboard = ({ version, onOpen, onOpenAsset }) => {
  const [range, setRange] = useState(() => { const [from, to] = RANGES.month(); return { key: "month", from, to }; });
  const { data: result, loading } = useCached("dashboard", () => resourceApi.dashboard({ from: range.from, to: range.to }), { from: range.from, to: range.to }, { version });
  const data = result?.data;
  if (!data) return result ? <Empty compact>Nothing to show.</Empty> : <div className="space-y-4"><CardsSkeleton /><ChartsSkeleton /></div>;
  const m = data.month;
  const attention = data.dueCount + data.late.length + data.lowStock.length + data.leavers.length;
  const request = (id) => ({ request: id });
  const open = (o) => (o.asset ? onOpenAsset(o.asset) : onOpen(o.request));

  const label = rangeText(range);

  return (
    <div aria-busy={loading} className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
      <RangeBar range={range} setRange={setRange} />
      <Rise>
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-5 text-white shadow-lg">
          <FiActivity size={190} className="absolute -right-6 -bottom-10 opacity-10" aria-hidden="true" />
          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div className="max-w-xl space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-widest opacity-80">{label}</p>
              <h2 className="text-xl font-extrabold leading-tight">{money(m.paid)} paid, {money(m.committed)} still to pay</h2>
              <p className="text-xs leading-relaxed opacity-95">
                {data.pendingApprovals.count ? `${data.pendingApprovals.count} purchase(s) wait for your approval.` : "No purchase is waiting for approval."}{" "}
                {attention ? `${attention} item(s) below need attention.` : "Nothing else needs attention."}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold">{data.raisedCount} request(s) raised</span>
                <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold">{data.pendingApprovals.count} waiting for approval</span>
                <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold">{attention} need attention</span>
              </div>
            </div>
            <BudgetRing month={m} />
          </div>
        </section>
      </Rise>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Rise i={1}><Stat tone="blue" icon={FiCreditCard} label="Paid" help="Payments made in these dates" value={money(m.paid)} /></Rise>
        <Rise i={2}><Stat tone="green" icon={FiClock} label="Still to pay" value={money(m.committed)} help="Approved, falls due in these dates" /></Rise>
        <Rise i={3}><Stat tone="amber" icon={FiTrendingUp} label="Likely" value={money(m.likely)} alert={m.shortfall > 0} help={m.shortfall > 0 ? `${money(m.shortfall)} short of budget` : "Not yet approved, expected in these dates"} /></Rise>
        <Rise i={4}><Stat tone="violet" icon={FiCheckCircle} label="Waiting for approval" value={data.pendingApprovals.count} alert={data.pendingApprovals.count > 0} help={`Raised in these dates \u00b7 worth ${money(data.pendingApprovals.amount)}`} /></Rise>
      </div>

      <div className="grid xl:grid-cols-[2fr_1fr] gap-3 items-stretch">
        <Rise i={5} className="min-w-0"><Trend trend={data.trend} /></Rise>
        <Rise i={6}><Card icon={FiLayers} tone="teal" title="Where requests are now" note="Requests raised in these dates, by step"><Bars empty="No requests yet." rows={data.pipeline.map((p) => ({ label: p.stage, value: p.count }))} /></Card></Rise>
      </div>

      <Rise i={7} className="min-w-0"><Spending version={version} onOpen={onOpen} range={range} /></Rise>

      <div>
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">Needs your attention <span className="normal-case font-normal tracking-normal">&middot; payments and renewals follow the dates, the rest show today</span></h3>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
          <List icon={FiCreditCard} tone="blue" title="Payments due in these dates" empty="Nothing falls due in these dates." onOpen={open} rows={data.dueSoon.map((r) => ({ label: r.label, value: `${money(r.amount)} \u00b7 ${fmtDate(r.date)}`, open: request(r.id) }))} />
          <List icon={FiTruck} tone="rose" title="Late deliveries (right now)" empty="No delays." onOpen={open} rows={data.late.map((r) => ({ label: `${r.label} ${r.note}`, value: fmtDate(r.date), open: request(r.id) }))} />
          <List icon={FiRepeat} tone="violet" title="Renewals in these dates" empty="No renewals in these dates." onOpen={open} rows={data.renewals.map((r) => ({ label: r.name, value: `${money(r.amount)} \u00b7 ${fmtDate(r.date)}` }))} />
        </div>
        <div className="mt-3 grid md:grid-cols-2 gap-3 items-stretch">
          <List icon={FiPackage} tone="amber" title="Low stock (right now)" empty="Stock is fine." onOpen={open} rows={data.lowStock.map((r) => ({ label: r.name, value: `${r.quantity} ${r.unit} (min ${r.minimum})` }))} />
          <List icon={FiUserX} tone="teal" title="Recover from people who left (right now)" empty="Nothing to recover." onOpen={open} rows={data.leavers.map((r) => ({ label: r.item, value: r.who, open: r.asset ? { asset: r.asset } : null }))} />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
