import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import {
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiLock,
  FiUnlock,
  FiMenu,
  FiRefreshCw,
  FiSend,
  FiClock,
  FiChevronDown,
  FiUsers,
} from "react-icons/fi";
import BranchTabs from "../../components/common/BranchTabs";
import { useBranchTab } from "../../hooks/useBranchFilter";
import ContentCalendarSubmitModal from "./ContentCalendarSubmitModal";
import TeamPerformanceDrawer from "./ContentCalendarTeamPerformance";
import { getYearReport, BUCKET_LABELS, normalizeTotals } from "../../services/contentCalendarSubmissionService";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const BUCKETS = ["posts", "reels", "stories"];

const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
    : "—";

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Report is due on the last day of its month. Returns how late / how long is left.
// Overdue tracking starts from this month; earlier months are never flagged.
const TRACKING_START = { year: 2026, month: 11 };
const getDueInfo = (y, m, now = new Date()) => {
  if (y * 12 + m < TRACKING_START.year * 12 + TRACKING_START.month) return { kind: "before", days: 0 };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(y, m, 0); // last day of month m
  const diff = Math.round((today - dueDay) / 86400000);
  if (diff > 0) return { kind: "overdue", days: diff };
  if (today.getFullYear() === y && today.getMonth() + 1 === m) return { kind: "current", days: -diff };
  return { kind: "upcoming", days: -diff };
};
const dayWord = (n) => `${n} day${n === 1 ? "" : "s"}`;
const overdueTone = (days) =>
  days > 30 ? "text-rose-600 dark:text-rose-400" : days > 7 ? "text-orange-600 dark:text-orange-400" : "text-amber-600 dark:text-amber-400";

const StatusPill = ({ status }) => {
  if (status === "Closed")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
        <FiLock size={10} /> Closed
      </span>
    );
  if (status === "Reopened")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
        <FiUnlock size={10} /> Reopened
      </span>
    );
  if (status === "Draft")
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400">
        <FiClock size={10} /> Draft
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-500">
      <FiClock size={10} /> Not submitted
    </span>
  );
};

const ContentCalendarReport = () => {
  const outletContext = useOutletContext();
  const setSidebarOpen = outletContext?.setSidebarOpen;
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [branchTab, setBranchTab] = useBranchTab();
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitMonth, setSubmitMonth] = useState(null);
  const [overdueOpen, setOverdueOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);

  const requestIdRef = useRef(0);
  const load = useCallback(async () => {
    // Ignore responses from an older year/branch when the user switches quickly
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await getYearReport({ year, branch: branchTab });
      if (requestId === requestIdRef.current) setReport(data);
    } catch (e) {
      if (requestId !== requestIdRef.current) return;
      setError(e?.response?.data?.message || e.message || "Failed to load report");
      setReport(null);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [year, branchTab]);

  useEffect(() => {
    load();
  }, [load]);

  const byMonth = useMemo(() => {
    const m = new Map();
    (report?.submissions || []).forEach((s) => m.set(s.month, s));
    return m;
  }, [report]);

  // Default selection: latest submitted month, else current month (for this year) or January
  useEffect(() => {
    if (!report) return;
    setSelectedMonth((prev) => {
      if (prev) return prev;
      const months = (report.submissions || []).map((s) => s.month);
      if (months.length) return Math.max(...months);
      return year === now.getFullYear() ? now.getMonth() + 1 : 1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report]);

  const selected = selectedMonth ? byMonth.get(selectedMonth) : null;

  const reasonBreakdown = useMemo(() => {
    if (!selected) return [];
    const m = new Map();
    selected.clients.forEach((c) =>
      BUCKETS.forEach((b) => {
        const x = c[b];
        if (x.pending > 0 && x.reason) m.set(x.reason, (m.get(x.reason) || 0) + x.pending);
      })
    );
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [selected]);

  const yearTotals = useMemo(() => {
    const t = { committed: 0, delivered: 0, pending: 0, compensated: 0, netPending: 0, extra: 0, closed: 0 };
    (report?.submissions || []).forEach((s) => {
      const o = normalizeTotals(s.totals)?.overall || {};
      Object.keys(t).forEach((k) => {
        if (k !== "closed") t[k] += o[k] || 0;
      });
      if (s.status === "Closed") t.closed += 1;
    });
    return t;
  }, [report]);

  // Months in this year that are part of tracking (2026 → Nov, Dec = 2)
  const trackedMonths = useMemo(
    () => Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => getDueInfo(year, m).kind !== "before").length,
    [year]
  );

  // Past months (this year) that were never submitted, oldest first
  const overdueMonths = useMemo(() => {
    if (!report) return [];
    const list = [];
    for (let m = 1; m <= 12; m++) {
      const s = byMonth.get(m);
      if (s && s.status !== "Draft") continue;
      const info = getDueInfo(year, m);
      if (info.kind === "overdue") list.push({ month: m, days: info.days, draft: !!s });
    }
    return list;
  }, [report, byMonth, year]);

  const exportCsv = (onlySelected) => {
    const subs = onlySelected ? (selected ? [selected] : []) : report?.submissions || [];
    if (!subs.length) return;
    const header = [
      "Month", "Branch", "Status", "Client",
      ...BUCKETS.flatMap((b) => [
        `${BUCKET_LABELS[b]} Committed`, `${BUCKET_LABELS[b]} Delivered`, `${BUCKET_LABELS[b]} Pending`,
        `${BUCKET_LABELS[b]} Extra`, `${BUCKET_LABELS[b]} Pending Reason`, `${BUCKET_LABELS[b]} Compensated`, `${BUCKET_LABELS[b]} Note`,
      ]),
      "Remarks", "Submitted By", "Submitted At",
    ];
    const lines = [header.map(csvCell).join(",")];
    subs.forEach((s) =>
      s.clients.forEach((c) => {
        lines.push(
          [
            `${MONTH_NAMES[s.month - 1]} ${s.year}`, s.branch, s.status, c.clientName,
            ...BUCKETS.flatMap((b) => [c[b].committed, c[b].delivered, c[b].pending, c[b].extra, c[b].reason, c[b].compensated, c[b].note]),
            c.remarks, s.submittedByName, formatDateTime(s.submittedAt),
          ].map(csvCell).join(",")
        );
      })
    );
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = onlySelected
      ? `Content_Calendar_Report_${MONTH_NAMES[selectedMonth - 1]}_${year}_${branchTab}.csv`
      : `Content_Calendar_Report_${year}_${branchTab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isFutureMonth = (m) => year > now.getFullYear() || (year === now.getFullYear() && m > now.getMonth() + 1);

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#090d16] text-slate-900 dark:text-slate-100 p-3 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {setSidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer"
            >
              <FiMenu size={18} />
            </button>
          )}
          <div>
            <span className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">Content Calendar</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Monthly Report</h1>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap max-md:w-full max-md:[&>button]:flex-1 max-md:[&>button]:justify-center max-md:[&>button]:py-2.5 max-md:[&>button]:min-h-[42px]">
          <div className="flex items-center bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-[#1e2a40] rounded-xl p-0.5 shadow-xs">
            <button type="button" onClick={() => { setYear((y) => y - 1); setSelectedMonth(null); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#182338] cursor-pointer">
              <FiChevronLeft size={16} />
            </button>
            <span className="px-3 text-xs font-bold">{year}</span>
            <button type="button" onClick={() => { setYear((y) => y + 1); setSelectedMonth(null); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#182338] cursor-pointer">
              <FiChevronRight size={16} />
            </button>
          </div>
          <BranchTabs value={branchTab} onChange={(b) => { setBranchTab(b); setSelectedMonth(null); }} />
          <button type="button" onClick={load} className="p-2 rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] cursor-pointer" title="Refresh">
            <FiRefreshCw size={14} className={loading ? "animate-spin text-indigo-500" : ""} />
          </button>
          <button
            type="button"
            onClick={() => setTeamOpen(true)}
            disabled={!report?.submissions?.length}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-40"
          >
            <FiUsers size={13} /> Team performance
          </button>
          <button
            type="button"
            onClick={() => exportCsv(false)}
            disabled={!report?.submissions?.length}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-40"
          >
            <FiDownload size={13} /> Export {year}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 text-xs font-semibold">{error}</div>
      )}

      {/* Overdue warning (collapsible) */}
      {!loading && overdueMonths.length > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-gradient-to-r from-rose-50 via-orange-50 to-white dark:from-rose-950/40 dark:via-orange-950/20 dark:to-[#0c1220] shadow-2xs overflow-hidden">
          <button
            type="button"
            onClick={() => setOverdueOpen((v) => !v)}
            aria-expanded={overdueOpen}
            className="w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer"
          >
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold text-rose-700 dark:text-rose-300">
                {overdueMonths.length} monthly report{overdueMonths.length > 1 ? "s" : ""} not submitted
              </span>
              <span className="block text-xs text-slate-600 dark:text-slate-400">
                Oldest: {MONTH_NAMES[overdueMonths[0].month - 1]} · <b className={overdueTone(overdueMonths[0].days)}>{dayWord(overdueMonths[0].days)} overdue</b> · still counting
              </span>
            </span>
            <span className="hidden sm:inline text-[11px] font-bold text-rose-600 dark:text-rose-300">{overdueOpen ? "Hide" : "View all"}</span>
            <FiChevronDown size={18} className={`text-rose-500 transition-transform ${overdueOpen ? "rotate-180" : ""}`} />
          </button>

          {overdueOpen && (
            <div className="border-t border-rose-200/70 dark:border-rose-900/50 bg-white/70 dark:bg-[#0c1220]/70 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1e2a40]">
              {[...overdueMonths].reverse().map((o) => {
                const dueDate = new Date(year, o.month, 0).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
                return (
                  <button
                    key={o.month}
                    type="button"
                    onClick={() => { setSelectedMonth(o.month); setOverdueOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer hover:bg-rose-50/70 dark:hover:bg-rose-950/20 transition-colors"
                  >
                    <span className="text-lg">😢</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold">{MONTH_NAMES[o.month - 1]} {year}</span>
                      <span className="block text-[11px] text-slate-500">Due {dueDate}{o.draft ? " · draft only" : " · not submitted"}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold bg-slate-100 dark:bg-[#182338] ${overdueTone(o.days)}`}>
                      {dayWord(o.days)} overdue
                    </span>
                    <FiChevronRight size={14} className="shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Year summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: "Months closed", value: `${yearTotals.closed}/${Math.max(trackedMonths, yearTotals.closed)}`, tone: "text-indigo-600 dark:text-indigo-300", card: "border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/40 dark:to-[#0c1220]" },
          { label: "Delivered / Committed", value: `${yearTotals.delivered}/${yearTotals.committed}`, sub: `${pct(yearTotals.delivered, yearTotals.committed)}%`, tone: "text-sky-600 dark:text-sky-300", card: "border-sky-200 dark:border-sky-900/60 bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/40 dark:to-[#0c1220]" },
          { label: "Pending", value: yearTotals.pending, tone: "text-rose-500", card: "border-rose-200 dark:border-rose-900/60 bg-gradient-to-br from-rose-50 to-white dark:from-rose-950/40 dark:to-[#0c1220]" },
          { label: "Compensated", value: yearTotals.compensated, tone: "text-emerald-500", card: "border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-[#0c1220]" },
          { label: "Net pending", value: yearTotals.netPending, tone: "text-amber-500", card: "border-amber-200 dark:border-amber-900/60 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/40 dark:to-[#0c1220]" },
        ].map((c) => (
          <div key={c.label} className={`rounded-2xl border p-3 shadow-2xs ${c.card}`}>
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{c.label}</div>
            <div className={`text-xl font-extrabold ${c.tone || ""}`}>
              {c.value} {c.sub && <span className="text-xs text-slate-400 font-bold">{c.sub}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Month strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {MONTH_NAMES.map((name, i) => {
          const m = i + 1;
          const s = byMonth.get(m);
          const o = s ? normalizeTotals(s.totals)?.overall : null;
          const active = selectedMonth === m;
          const due = getDueInfo(year, m);
          // Months before tracking started (and never submitted) are not shown
          if (due.kind === "before" && !s) return null;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedMonth(m)}
              className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                active
                  ? "border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30"
                  : s?.status === "Closed"
                  ? "border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-[#0c1220] hover:border-emerald-400"
                  : s?.status === "Reopened"
                  ? "border-amber-200 dark:border-amber-900/60 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/40 dark:to-[#0c1220] hover:border-amber-400"
                  : s
                  ? "border-sky-200 dark:border-sky-900/60 bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/40 dark:to-[#0c1220] hover:border-sky-400"
                  : due.kind === "overdue"
                  ? "border-rose-300 dark:border-rose-800/70 bg-gradient-to-br from-rose-50 to-white dark:from-rose-950/40 dark:to-[#0c1220] hover:border-rose-500"
                  : "border-violet-200 dark:border-violet-900/50 bg-gradient-to-br from-violet-50/70 to-white dark:from-violet-950/30 dark:to-[#0c1220] hover:border-violet-400"
              } ${isFutureMonth(m) && !s ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-extrabold flex items-center gap-1.5">
                  {name.slice(0, 3)}
                  <span className="text-lg leading-none" title={s && s.status !== "Draft" ? "Submitted" : "Not submitted"}>
                    {s && s.status !== "Draft" ? "😊" : isFutureMonth(m) ? "⏳" : "😢"}
                  </span>
                </span>
                <StatusPill status={s?.status} />
              </div>
              {o ? (
                <>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-[#182338] overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct(o.delivered, o.committed)}%` }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[10px] font-bold">
                    <span className="text-slate-500">{o.delivered}/{o.committed}</span>
                    <span className={o.netPending > 0 ? "text-rose-500" : "text-emerald-500"}>{o.netPending} net pending</span>
                  </div>
                </>
              ) : (
                <div className="mt-2 text-[11px] font-bold">
                  {loading ? (
                    <span className="text-slate-400">…</span>
                  ) : due.kind === "overdue" ? (
                    <span className={`inline-flex items-center gap-1 ${overdueTone(due.days)}`}>
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-500" />
                      </span>
                      {dayWord(due.days)} overdue
                    </span>
                  ) : due.kind === "current" ? (
                    <span className="text-violet-600 dark:text-violet-300">
                      In progress · {due.days === 0 ? "due today" : `${dayWord(due.days)} left`}
                    </span>
                  ) : due.kind === "before" ? (
                    <span className="text-slate-400">No data</span>
                  ) : (
                    <span className="text-slate-400">Upcoming</span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected month detail */}
      {selectedMonth && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] p-4 space-y-4 shadow-2xs">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                {MONTH_NAMES[selectedMonth - 1]} {year} · {branchTab} <StatusPill status={selected?.status} />
              </h2>
              {selected && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Submitted by <b>{selected.submittedByName || "—"}</b> on {formatDateTime(selected.submittedAt)}
                  {selected.status === "Reopened" && (
                    <> · Reopened by <b>{selected.reopenedByName || "—"}</b> on {formatDateTime(selected.reopenedAt)}{selected.reopenReason ? ` — ${selected.reopenReason}` : ""}</>
                  )}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {selected && (
                <button type="button" onClick={() => exportCsv(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] cursor-pointer">
                  <FiDownload size={13} /> Export month
                </button>
              )}
              {!isFutureMonth(selectedMonth) && (
                <button
                  type="button"
                  onClick={() => setSubmitMonth(selectedMonth)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  {selected?.status === "Closed" ? <><FiLock size={13} /> View / Reopen</> : <><FiSend size={13} /> {selected ? "Resubmit" : "Submit month"}</>}
                </button>
              )}
            </div>
          </div>

          {!selected ? (
            (() => {
              const due = getDueInfo(year, selectedMonth);
              if (due.kind === "overdue")
                return (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-6 text-center">
                    <div className="text-3xl">😢</div>
                    <p className="mt-2 text-sm font-extrabold text-rose-700 dark:text-rose-300">
                      {MONTH_NAMES[selectedMonth - 1]} report not submitted
                    </p>
                    <p className={`mt-1 text-xs font-bold ${overdueTone(due.days)}`}>
                      {dayWord(due.days)} overdue · was due on {new Date(year, selectedMonth, 0).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · still counting
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Submit it now so delivered vs committed and pending reasons are recorded.</p>
                  </div>
                );
              if (due.kind === "current")
                return (
                  <p className="py-8 text-center text-sm text-slate-500">
                    This month is in progress · {due.days === 0 ? "report is due today" : `report due in ${dayWord(due.days)}`}.
                  </p>
                );
              if (due.kind === "before")
                return <p className="py-8 text-center text-sm text-slate-500">No report for this month. Tracking started from {MONTH_NAMES[TRACKING_START.month - 1]} {TRACKING_START.year}.</p>;
              return <p className="py-8 text-center text-sm text-slate-500">This month hasn't started yet.</p>;
            })()
          ) : (
            <>
              {/* Per type totals */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                {[...BUCKETS, "overall"].map((b) => {
                  const t = normalizeTotals(selected.totals)?.[b] || {};
                  return (
                    <div key={b} className="rounded-xl border border-slate-200 dark:border-[#1e2a40] p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{b === "overall" ? "Total" : BUCKET_LABELS[b]}</div>
                      <div className="text-lg font-extrabold">
                        {t.delivered}/{t.committed} <span className="text-xs text-slate-400">{pct(t.delivered, t.committed)}%</span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 text-[10px] font-bold">
                        <span className="text-rose-500">Pending: {t.pending}</span>
                        <span className="text-emerald-500">Compensated: {t.compensated}</span>
                        <span className="text-amber-500">Net pending: {t.netPending}</span>
                        <span className="text-sky-500">Extra: {t.extra}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {reasonBreakdown.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Pending reasons</div>
                  <div className="flex flex-wrap gap-2">
                    {reasonBreakdown.map(([reason, count]) => (
                      <span key={reason} className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-[#182338]">
                        {reason}: <span className="text-rose-500">{count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Client table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1e2a40]">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0b111d] text-slate-500 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="text-left px-3 py-2">Client</th>
                      {BUCKETS.map((b) => (
                        <th key={b} className="px-3 py-2 text-center">{BUCKET_LABELS[b]}</th>
                      ))}
                      <th className="text-left px-3 py-2 min-w-[260px]">Pending details</th>
                      <th className="text-left px-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.clients.map((c) => {
                      const pendings = BUCKETS.filter((b) => c[b].pending > 0);
                      return (
                        <tr key={c.client || c.clientName} className="border-t border-slate-100 dark:border-[#1e2a40] align-top">
                          <td className="px-3 py-2 font-bold whitespace-nowrap">
                            <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: c.color || "#6366f1" }} />
                            {c.clientName}
                          </td>
                          {BUCKETS.map((b) => (
                            <td key={b} className="px-3 py-2 text-center whitespace-nowrap">
                              <span className={c[b].pending > 0 ? "text-rose-500 font-bold" : "text-emerald-600 dark:text-emerald-400 font-bold"}>
                                {c[b].delivered}/{c[b].committed}
                              </span>
                              {c[b].extra > 0 && <span className="ml-1 text-sky-500 font-bold">+{c[b].extra}</span>}
                            </td>
                          ))}
                          <td className="px-3 py-2">
                            {pendings.length === 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">All delivered</span>
                            ) : (
                              <ul className="space-y-1">
                                {pendings.map((b) => (
                                  <li key={b}>
                                    <b className="text-rose-500">{c[b].pending} {BUCKET_LABELS[b]}</b> — {c[b].reason || "—"}
                                    {c[b].compensated > 0 && <span className="text-emerald-600 font-bold"> ({c[b].compensated} compensated)</span>}
                                    {c[b].note && <span className="text-slate-500"> · {c[b].note}</span>}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-500">{c.remarks || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selected.overallRemarks && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <b className="uppercase tracking-widest text-[10px] text-slate-500">Overall remarks: </b>
                  {selected.overallRemarks}
                </p>
              )}
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {teamOpen && (
          <TeamPerformanceDrawer
            report={report}
            year={year}
            branch={branchTab}
            trackingFrom={Math.min(12, Math.max(1, ...[1].concat(year === TRACKING_START.year ? [TRACKING_START.month] : [])))}
            onClose={() => setTeamOpen(false)}
          />
        )}
        {submitMonth && (
          <ContentCalendarSubmitModal
            year={year}
            month={submitMonth}
            branch={branchTab}
            onClose={() => setSubmitMonth(null)}
            onChanged={load}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default ContentCalendarReport;
