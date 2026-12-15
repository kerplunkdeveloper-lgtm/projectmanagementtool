import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Chart } from "react-chartjs-2";
import { Chart as ChartJS, BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend } from "chart.js";
import { FiAlertTriangle, FiCheckCircle, FiClock, FiCreditCard, FiPackage, FiRepeat, FiTruck, FiUserX, FiTrendingUp } from "react-icons/fi";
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

const Card = ({ title, note, children, className = "" }) => (
  <section className={`${cardCls} p-3 h-full ${className}`}>
    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h3>
    {note && <p className="text-[10px] text-slate-500">{note}</p>}
    <div className="mt-2">{children}</div>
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

// This month against its budget, in one glance
const Budget = ({ month }) => {
  const still = useReducedMotion();
  const used = month.paid + month.committed;
  const pct = month.budget ? Math.round((used / month.budget) * 100) : 0;
  const state = !month.budget ? null : pct > 100
    ? { icon: FiAlertTriangle, text: "Over budget", cls: "text-rose-600", ring: "#d03b3b" }
    : pct > 80 ? { icon: FiAlertTriangle, text: "Close to the limit", cls: "text-amber-600", ring: "#d98a00" }
    : { icon: FiCheckCircle, text: "Within budget", cls: "text-emerald-600", ring: "#0c8a43" };
  const R = 42;
  const length = 2 * Math.PI * R;
  return (
    <Card title="This month's budget" note="Paid plus still to pay">
      {!state ? (
        <p className="text-[11px] text-slate-500">No monthly budget is set. Add one in Settings or Fund Planning to see this meter.<br /><b className="text-slate-800 dark:text-slate-100">{money(used)}</b> used so far.</p>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-32 w-32">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r={R} fill="none" strokeWidth="9" className="stroke-slate-100 dark:stroke-white/10" />
              <motion.circle cx="50" cy="50" r={R} fill="none" strokeWidth="9" strokeLinecap="round" stroke={state.ring} strokeDasharray={length}
                initial={still ? false : { strokeDashoffset: length }} animate={{ strokeDashoffset: length * (1 - Math.min(100, pct) / 100) }} transition={{ duration: 1 }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-extrabold text-slate-900 dark:text-white">{pct}%</span>
              <span className="text-[10px] text-slate-500">used</span>
            </div>
          </div>
          <p className={`flex items-center gap-1 text-xs font-bold ${state.cls}`}><state.icon size={13} />{state.text}</p>
          <p className="text-[11px] text-slate-500">{money(used)} of {money(month.budget)}</p>
        </div>
      )}
    </Card>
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
    <Card title="Money month by month" note="Last 3 months, this month and the next 2. Hover a bar for amounts.">
      {empty ? <Empty compact>No spending recorded in these months yet.</Empty> : <div className="h-56"><Chart type="bar" data={data} options={options} aria-label="Monthly spending chart" role="img" /></div>}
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

const Stat = ({ icon: Icon, label, value, help, alert }) => (
  <div className={`${cardCls} h-full px-3 py-2 flex items-center gap-2.5`}>
    <span className={`shrink-0 h-9 w-9 rounded-xl flex items-center justify-center ${alert ? "bg-rose-50 text-rose-600 dark:bg-rose-500/15" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15"}`}><Icon size={17} /></span>
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-base leading-tight font-extrabold text-slate-900 dark:text-white">{value}</p>
      <p className="truncate text-[10px] text-slate-500">{help}</p>
    </div>
  </div>
);

const List = ({ icon: Icon, title, rows, empty, onOpen }) => (
  <Card title={<span className="flex items-center gap-1.5"><Icon size={13} className="text-emerald-600" />{title}{rows.length > 0 && <span className="px-1.5 rounded-full bg-amber-500 text-white text-[10px]">{rows.length}</span>}</span>}>
    {!rows.length ? (
      <p className="flex items-center gap-1.5 text-[11px] text-slate-400"><FiCheckCircle className="text-emerald-500" />{empty}</p>
    ) : rows.map((r, i) => (
      <button key={i} type="button" disabled={!r.open} onClick={() => onOpen(r.open)} className="flex w-full justify-between gap-2 py-1 text-left text-[11px] border-t first:border-t-0 border-slate-100 dark:border-white/5 enabled:hover:text-emerald-600">
        <span className="truncate text-slate-700 dark:text-slate-200">{r.label}</span>
        <span className="shrink-0 font-semibold text-slate-500">{r.value}</span>
      </button>
    ))}
  </Card>
);

// One screen for management: money, what is waiting and what is at risk
const Dashboard = ({ version, onOpen, onOpenAsset }) => {
  const { data: result } = useCached("dashboard", () => resourceApi.dashboard(), {}, { version });
  const data = result?.data;
  if (!data) return result ? <Empty compact>Nothing to show.</Empty> : <div className="space-y-2"><CardsSkeleton /><ChartsSkeleton /></div>;
  const m = data.month;
  const attention = data.dueSoon.length + data.late.length + data.lowStock.length + data.leavers.length;
  const request = (id) => ({ request: id });
  const open = (o) => (o.asset ? onOpenAsset(o.asset) : onOpen(o.request));

  return (
    <div className="space-y-2">
      <Rise>
        <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-500/10 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
          <b>In short:</b> {money(m.paid)} paid this month, {money(m.committed)} still to pay.{" "}
          {data.pendingApprovals.count ? `${data.pendingApprovals.count} purchase(s) wait for your approval.` : "No purchase is waiting for approval."}{" "}
          {attention ? `${attention} item(s) below need attention.` : "Nothing else needs attention."}
        </div>
      </Rise>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <Rise i={1}><Stat icon={FiCreditCard} label="Paid this month" value={money(m.paid)} help="Money already given" /></Rise>
        <Rise i={2}><Stat icon={FiClock} label="Still to pay" value={money(m.committed)} help="Approved, not yet paid" /></Rise>
        <Rise i={3}><Stat icon={FiTrendingUp} label="Likely" value={money(m.likely)} alert={m.shortfall > 0} help={m.shortfall > 0 ? `${money(m.shortfall)} short of budget` : "Requests not yet approved"} /></Rise>
        <Rise i={4}><Stat icon={FiCheckCircle} label="Waiting for approval" value={data.pendingApprovals.count} alert={data.pendingApprovals.count > 0} help={`Worth ${money(data.pendingApprovals.amount)}`} /></Rise>
      </div>

      <div className="grid lg:grid-cols-[1fr_2.4fr] gap-2">
        <Rise i={5}><Budget month={m} /></Rise>
        <Rise i={6} className="min-w-0"><Trend trend={data.trend} /></Rise>
      </div>

      <div className="grid lg:grid-cols-2 gap-2">
        <Rise i={7}><Card title="Where requests are now" note="Number of requests at each step"><Bars empty="No requests yet." rows={data.pipeline.map((p) => ({ label: p.stage, value: p.count }))} /></Card></Rise>
        <Rise i={8}><Card title="Spending by department" note="This month: paid plus still to come"><Bars empty="No spending this month." format={(v) => money(v)} rows={data.departments.map((d) => ({ label: d.name, value: d.paid + d.requirement })).sort((a, b) => b.value - a.value)} /></Card></Rise>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2">
        <List icon={FiCreditCard} title="Payments due in 7 days" empty="Nothing due." onOpen={open} rows={data.dueSoon.map((r) => ({ label: r.label, value: `${money(r.amount)} \u00b7 ${fmtDate(r.date)}`, open: request(r.id) }))} />
        <List icon={FiTruck} title="Late deliveries" empty="No delays." onOpen={open} rows={data.late.map((r) => ({ label: `${r.label} ${r.note}`, value: fmtDate(r.date), open: request(r.id) }))} />
        <List icon={FiRepeat} title="Renewals in 30 days" empty="No renewals." onOpen={open} rows={data.renewals.map((r) => ({ label: r.name, value: `${money(r.amount)} \u00b7 ${fmtDate(r.date)}` }))} />
        <List icon={FiPackage} title="Low stock" empty="Stock is fine." onOpen={open} rows={data.lowStock.map((r) => ({ label: r.name, value: `${r.quantity} ${r.unit} (min ${r.minimum})` }))} />
        <List icon={FiUserX} title="Recover from people who left" empty="Nothing to recover." onOpen={open} rows={data.leavers.map((r) => ({ label: r.item, value: r.who, open: r.asset ? { asset: r.asset } : null }))} />
      </div>
    </div>
  );
};

export default Dashboard;
