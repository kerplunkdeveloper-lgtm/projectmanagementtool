import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Chart as ChartJS, ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { LuChartColumn } from "react-icons/lu";
import {
  FiAlertTriangle,
  FiPhoneCall,
  FiCheckCircle,
  FiClock,
  FiTarget,
  FiUserX,
  FiRefreshCw,
  FiTrendingUp,
  FiLayers,
  FiBriefcase,
  FiAward,
  FiPieChart,
} from "react-icons/fi";
import useQualitySync from "./components/useQualitySync";
import { getQualityReports } from "../../services/qualityService";
import { Avatar, ScoreRing, TONES, cardCls, toInputDate } from "./components/qualityUi";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const SERIES = {
  errors: { label: "Errors", color: TONES.red.hex },
  escalations: { label: "Escalations", color: TONES.amber.hex },
  qc: { label: "QC Reviews", color: TONES.green.hex },
};

const SEVERITY_ORDER = ["Critical", "High", "Medium", "Low"];
const SEVERITY_COLOR = { Critical: TONES.red.hex, High: TONES.orange.hex, Medium: TONES.amber.hex, Low: TONES.slate.hex };

// Chart options never change: create them once so chart.js is not re-configured on every render
const AXIS = { color: "#94a3b8", font: { size: 11 } };
const TREND_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 400 },
  plugins: {
    legend: { position: "top", align: "end", labels: { ...AXIS, boxWidth: 8, boxHeight: 8, usePointStyle: true } },
    tooltip: { mode: "index", intersect: false },
  },
  scales: {
    x: { grid: { display: false }, ticks: AXIS, border: { display: false } },
    y: { beginAtZero: true, ticks: { ...AXIS, precision: 0 }, grid: { color: "rgba(148,163,184,0.15)" }, border: { display: false } },
  },
};
const DONUT_OPTIONS = { responsive: true, maintainAspectRatio: false, cutout: "72%", animation: { duration: 400 }, plugins: { legend: { display: false } } };

const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

const PRESETS = [
  { key: "month", label: "This Month", range: () => [startOfMonth(new Date()), new Date()] },
  {
    key: "last",
    label: "Last Month",
    range: () => {
      const n = new Date();
      return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0)];
    },
  },
  {
    key: "quarter",
    label: "3 Months",
    range: () => {
      const n = new Date();
      return [new Date(n.getFullYear(), n.getMonth() - 2, 1), n];
    },
  },
  { key: "year", label: "This Year", range: () => [new Date(new Date().getFullYear(), 0, 1), new Date()] },
  { key: "all", label: "All Time", range: () => ["", ""] },
];

const inputCls =
  "q-input h-8 px-3 rounded-xl text-xs";

const fmt = (v, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);
const fmtHours = (h) => (h === null || h === undefined ? "—" : h < 24 ? `${h}h` : `${Math.round((h / 24) * 10) / 10}d`);
const monthLabel = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};

const Kpi = ({ icon: Icon, label, value, hint, tone }) => (
  <div className={`${cardCls} relative overflow-hidden px-3.5 py-2.5`}>
    <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl opacity-20" style={{ background: tone.hex }} />
    <div className="relative flex items-start justify-between gap-2">
      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <span
        className="w-6 h-6 shrink-0 rounded-lg flex items-center justify-center text-white"
        style={{ background: `linear-gradient(135deg, ${tone.hex}, ${tone.hex}bb)`, boxShadow: `0 6px 12px -8px ${tone.hex}` }}
      >
        <Icon className="w-3 h-3" />
      </span>
    </div>
    <p className="relative mt-1 text-base font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">{value}</p>
    {hint && <p className="relative text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{hint}</p>}
  </div>
);

const Panel = ({ icon: Icon, title, subtitle, children, className = "", tone = TONES.violet }) => (
  <section className={`${cardCls} q-panel p-3 ${className}`} style={{ "--q-tone": tone.hex }}>
    <header className="flex items-center gap-2 mb-2">
      {Icon && (
        <span className="q-panel-icon w-6 h-6 rounded-lg flex items-center justify-center">
          <Icon className="w-3 h-3" />
        </span>
      )}
      <div>
        <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">{title}</h3>
        {subtitle && <p className="text-[10px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
    </header>
    {children}
  </section>
);

const Empty = ({ text = "No data for this period" }) => <p className="text-[11px] text-slate-400 py-5 text-center">{text}</p>;

const BarList = ({ rows, color }) => {
  if (!rows.length) return <Empty />;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={r.label} className="flex items-center gap-2.5">
          <span className="w-4 text-[10px] font-bold text-slate-400 tabular-nums">{i + 1}</span>
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-slate-700 dark:text-slate-200 font-medium truncate pr-2">{r.label}</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">{r.count}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/5 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(r.count / max) * 100}%`, background: color }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
};

const QualityReports = () => {
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(() => toInputDate(startOfMonth(new Date())));
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (p) => {
    const [f, t] = p.range();
    setPreset(p.key);
    setFrom(f ? toInputDate(f) : "");
    setTo(t ? toInputDate(t) : "");
  };

  const abortRef = useRef(null);
  const fetchReports = useCallback(
    async ({ silent = false } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!silent) setLoading(true);
      try {
        const res = await getQualityReports({ from, to }, controller.signal);
        if (res?.success) setData(res.data);
      } catch (err) {
        if (err?.code === "ERR_CANCELED") return;
        if (!silent) toast.error(err.response?.data?.message || "Failed to load reports");
      } finally {
        if (!silent && abortRef.current === controller) setLoading(false);
      }
    },
    [from, to]
  );

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const silentRefresh = useCallback(() => fetchReports({ silent: true }), [fetchReports]);
  useQualitySync(null, silentRefresh, 800);

  // Merge QC performance and error counts per team member
  const teamRows = useMemo(() => {
    if (!data) return [];
    const map = new Map();
    data.qc.byEmployee.forEach((r) => map.set(r.label, { name: r.label, ...r, errors: 0 }));
    data.errors.byEmployee.forEach((r) => {
      const row = map.get(r.label) || { name: r.label, reviews: 0, avgScore: null, passRate: null };
      map.set(r.label, { ...row, errors: r.count });
    });
    return [...map.values()].sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1) || a.errors - b.errors);
  }, [data]);

  const trendData = useMemo(() => {
    const months = data?.monthly || [];
    return {
      labels: months.map((m) => monthLabel(m.month)),
      datasets: Object.entries(SERIES).map(([key, s]) => ({
        label: s.label,
        data: months.map((m) => m[key]),
        backgroundColor: s.color,
        borderRadius: 6,
        maxBarThickness: 20,
      })),
    };
  }, [data]);

  const severity = useMemo(() => {
    const rows = data?.errors.bySeverity || [];
    const ordered = SEVERITY_ORDER.map((s) => ({ label: s, count: rows.find((r) => r.label === s)?.count || 0 }));
    return {
      rows: ordered,
      chart: {
        labels: ordered.map((r) => r.label),
        datasets: [
          {
            data: ordered.map((r) => r.count),
            backgroundColor: ordered.map((r) => SEVERITY_COLOR[r.label]),
            borderWidth: 0,
            spacing: 2,
          },
        ],
      },
    };
  }, [data]);

  const e = data?.errors;
  const esc = data?.escalations;
  const qc = data?.qc;
  const activePreset = PRESETS.find((p) => p.key === preset);

  return (
    <div className="quality-ui p-3.5 sm:p-4 max-w-[1440px] mx-auto space-y-3" style={{ "--q-accent": TONES.violet.hex }}>
      {/* Hero header */}
      <section className={`${cardCls} relative overflow-hidden px-3.5 py-2.5`}>
        <div className="pointer-events-none absolute -top-24 -right-16 w-72 h-56 rounded-full blur-3xl opacity-20" style={{ background: TONES.violet.hex }} />
        <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 shrink-0 rounded-xl flex items-center justify-center text-white"
              style={{ background: `linear-gradient(135deg, ${TONES.violet.hex}, ${TONES.blue.hex})`, boxShadow: `0 8px 16px -10px ${TONES.violet.hex}` }}
            >
              <LuChartColumn className="w-4 h-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Quality</p>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">Quality Reports</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activePreset ? activePreset.label : "Custom range"} · errors, escalations and QC performance at a glance.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 overflow-x-auto">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`px-2.5 h-7 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition ${
                    preset === p.key ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="date"
              className={inputCls}
              value={from}
              onChange={(ev) => {
                setPreset("custom");
                setFrom(ev.target.value);
              }}
            />
            <input
              type="date"
              className={inputCls}
              value={to}
              onChange={(ev) => {
                setPreset("custom");
                setTo(ev.target.value);
              }}
            />
            <button
              type="button"
              onClick={() => fetchReports()}
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              title="Refresh"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </section>

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className={`${cardCls} h-16 animate-pulse`} />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
            <Kpi icon={FiAlertTriangle} label="Errors Logged" value={fmt(e.total)} hint={`${e.open} still open`} tone={TONES.red} />
            <Kpi
              icon={FiUserX}
              label="Caught by Client"
              value={e.total ? `${Math.round((e.clientCaught / e.total) * 100)}%` : "—"}
              hint={`${e.clientCaught} of ${e.total} errors`}
              tone={TONES.orange}
            />
            <Kpi icon={FiPhoneCall} label="Escalations" value={fmt(esc.total)} hint={`${esc.open} open`} tone={TONES.amber} />
            <Kpi icon={FiClock} label="Avg Resolution" value={fmtHours(esc.avgResolutionHours)} hint="Escalation turnaround" tone={TONES.blue} />
            <Kpi icon={FiCheckCircle} label="QC Pass Rate" value={fmt(qc.passRate, "%")} hint={`${qc.total} reviews`} tone={TONES.green} />
            <Kpi icon={FiTarget} label="Avg QC Score" value={fmt(qc.avgScore, "%")} hint="Across all deliverables" tone={TONES.violet} />
          </div>

          {/* Trend + severity */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
            <Panel icon={FiTrendingUp} title="Monthly Trend" tone={TONES.violet} subtitle="Errors, escalations and QC reviews per month" className="xl:col-span-2">
              {data.monthly.length === 0 ? (
                <Empty text="No records in this period yet." />
              ) : (
                <div className="h-44">
                  <Bar data={trendData} options={TREND_OPTIONS} />
                </div>
              )}
            </Panel>
            <Panel icon={FiPieChart} title="Error Severity" tone={TONES.red} subtitle="How serious were the mistakes">
              {e.total === 0 ? (
                <Empty />
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative w-28 h-28">
                    <Doughnut data={severity.chart} options={DONUT_OPTIONS} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">{e.total}</span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">errors</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 w-full">
                    {severity.rows.map((r) => (
                      <div key={r.label} className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-white/5">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          <span className="w-2 h-2 rounded-full" style={{ background: SEVERITY_COLOR[r.label] }} />
                          {r.label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">{r.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
            <Panel icon={FiLayers} title="Errors by Category" tone={TONES.red} subtitle="Where mistakes happen most">
              <BarList rows={e.byCategory} color={SERIES.errors.color} />
            </Panel>
            <Panel icon={FiBriefcase} title="Escalations by Client" tone={TONES.amber} subtitle="Top clients raising issues">
              <BarList rows={esc.byClient} color={SERIES.escalations.color} />
            </Panel>
            <Panel icon={FiAlertTriangle} title="Escalation Reasons" tone={TONES.orange} subtitle="Why clients escalate">
              <BarList rows={esc.byCategory} color={TONES.orange.hex} />
            </Panel>
          </div>

          {/* Team scorecard cards */}
          <Panel icon={FiAward} title="Team Quality Scorecard" tone={TONES.green} subtitle="Ranked by average QC score for the selected period">
            {teamRows.length === 0 ? (
              <Empty text="No team data for this period." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
                {teamRows.map((r, i) => (
                  <div
                    key={r.name}
                    className="relative rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-2.5 hover:-translate-y-0.5 transition-transform"
                  >
                    {i < 3 && r.avgScore !== null && (
                      <span
                        className="absolute top-2 right-2 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full text-white"
                        style={{ background: [TONES.amber.hex, TONES.slate.hex, TONES.orange.hex][i] }}
                      >
                        #{i + 1}
                      </span>
                    )}
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.name} size="w-6 h-6 text-[10px]" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{r.name}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">{r.reviews || 0} QC reviews</p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      {r.avgScore !== null ? (
                        <ScoreRing value={r.avgScore} size={34} />
                      ) : (
                        <span className="w-9 h-9 rounded-full border-4 border-slate-100 dark:border-white/10 flex items-center justify-center text-xs text-slate-400">—</span>
                      )}
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] flex-1">
                        <span className="text-slate-500 dark:text-slate-400">Pass rate</span>
                        <span className="text-right font-bold text-slate-900 dark:text-white tabular-nums">{fmt(r.passRate, "%")}</span>
                        <span className="text-slate-500 dark:text-slate-400">Errors</span>
                        <span className={`text-right font-bold tabular-nums ${r.errors ? TONES.red.text : "text-slate-400"}`}>{r.errors}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
};

export default QualityReports;
