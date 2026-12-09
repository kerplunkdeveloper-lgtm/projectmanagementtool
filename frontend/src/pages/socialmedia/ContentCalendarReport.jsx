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
} from "react-icons/fi";
import BranchTabs from "../../components/common/BranchTabs";
import { useBranchTab } from "../../hooks/useBranchFilter";
import ContentCalendarSubmitModal from "./ContentCalendarSubmitModal";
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
        <div className="flex items-center gap-2 flex-wrap">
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

      {/* Year summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: "Months closed", value: `${yearTotals.closed}/12` },
          { label: "Delivered / Committed", value: `${yearTotals.delivered}/${yearTotals.committed}`, sub: `${pct(yearTotals.delivered, yearTotals.committed)}%` },
          { label: "Pending", value: yearTotals.pending, tone: "text-rose-500" },
          { label: "Compensated", value: yearTotals.compensated, tone: "text-emerald-500" },
          { label: "Net pending", value: yearTotals.netPending, tone: "text-amber-500" },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] p-3 shadow-2xs">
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
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedMonth(m)}
              className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                active
                  ? "border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30"
                  : "border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] hover:border-indigo-300"
              } ${isFutureMonth(m) && !s ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-extrabold">{name.slice(0, 3)}</span>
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
                <div className="mt-2 text-[10px] text-slate-400 font-semibold">{loading ? "…" : "No data"}</div>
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
            <p className="py-8 text-center text-sm text-slate-500">
              {isFutureMonth(selectedMonth) ? "This month hasn't started yet." : "This month hasn't been submitted yet."}
            </p>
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
