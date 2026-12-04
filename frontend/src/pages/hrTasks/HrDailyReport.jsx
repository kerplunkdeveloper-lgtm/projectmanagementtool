import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  FiRefreshCw,
  FiChevronDown,
  FiCheckCircle,
  FiAlertTriangle,
  FiClock,
  FiFileText,
  FiUser,
} from "react-icons/fi";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { getTodayStr, shiftDateStr, formatLongDate, formatShortTime } from "../socialmedia/dailySchedule/scheduleUtils";
import { isHrLeadership } from "./dailyTask/hrDailyConfig";

const API = "/hr-daily-schedule";

const Stat = ({ label, value, tone, loading }) => (
  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220] px-3.5 py-2.5">
    <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
    {loading ? (
      <div className="skel mt-1 mb-0.5 h-6 w-10 rounded-md" aria-hidden="true" />
    ) : (
      <p className={`text-xl font-black tabular-nums ${tone}`}>{value}</p>
    )}
  </div>
);

// First-load placeholder in the shape of the report rows
const ReportSkeleton = () => (
  <div aria-busy="true" aria-label="Loading report">
    {[0, 1, 2, 3, 4].map((i) => (
      <div
        key={i}
        className="flex items-center gap-3 px-4 py-3.5 border-b last:border-b-0 border-slate-100 dark:border-white/5"
        style={{ opacity: 1 - i * 0.14 }}
      >
        <div className="skel w-9 h-9 rounded-xl shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="skel h-3.5 w-1/3 rounded" />
          <div className="skel h-2.5 w-1/2 rounded" />
        </div>
        <div className="skel hidden sm:block h-6 w-20 rounded-full" />
        <div className="skel h-6 w-14 rounded-full" />
      </div>
    ))}
  </div>
);

const ReportRow = ({ r, showUser }) => {
  const [open, setOpen] = useState(false);
  const hasDetail = r.pendingSlots.length > 0 || r.lateSlots.length > 0 || r.submissionNote;
  const pending = r.totalSlotsCount - r.completedSlotsCount;

  return (
    <div className="border-b border-slate-100 dark:border-white/5 last:border-0">
      <button
        type="button"
        onClick={() => hasDetail && setOpen((o) => !o)}
        className={`w-full text-left grid grid-cols-2 md:grid-cols-[1.4fr_1fr_1.2fr_0.7fr_0.7fr_0.7fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 ${
          hasDetail ? "hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer" : "cursor-default"
        }`}
      >
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
            {showUser ? r.userName || "HR member" : formatLongDate(r.date)}
          </p>
          <p className="text-[10.5px] text-slate-500 truncate">{showUser ? formatLongDate(r.date) : "My day"}</p>
        </div>

        <div>
          {r.isSubmitted ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <FiCheckCircle size={12} /> Submitted
              {r.submittedAt && <span className="font-medium text-slate-400">· {formatShortTime(r.submittedAt)}</span>}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
              <FiClock size={12} /> Not submitted
            </span>
          )}
        </div>

        <div className="col-span-2 md:col-span-1">
          <div className="flex items-center justify-between text-[10.5px] mb-1">
            <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {r.completedSlotsCount}/{r.totalSlotsCount}
            </span>
            <span className="text-slate-400 tabular-nums">{r.completionPercentage}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full ${r.completionPercentage === 100 ? "bg-emerald-500" : "bg-indigo-500"}`}
              style={{ width: `${r.completionPercentage}%` }}
            />
          </div>
        </div>

        <span className="text-[11.5px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
          {r.onTimeSlotsCount} <span className="font-medium text-slate-400">on-time</span>
        </span>
        <span className="text-[11.5px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
          {r.delayedSlotsCount} <span className="font-medium text-slate-400">late</span>
        </span>
        <span className={`text-[11.5px] font-bold tabular-nums ${pending > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
          {pending} <span className="font-medium text-slate-400">pending</span>
        </span>
        <FiChevronDown
          size={14}
          className={`justify-self-end text-slate-400 transition-transform ${open ? "rotate-180" : ""} ${hasDetail ? "" : "opacity-0"}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 grid gap-3 md:grid-cols-2">
          {r.pendingSlots.length > 0 && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-2 flex items-center gap-1.5">
                <FiAlertTriangle size={12} /> Pending ({r.pendingSlots.length})
              </p>
              <ul className="space-y-2">
                {r.pendingSlots.map((p) => (
                  <li key={p.slotId} className="text-[12px]">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {p.title} <span className="font-normal text-slate-400">· {p.timeRange}</span>
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      {p.reason ? `Reason: ${p.reason}` : <em className="text-slate-400">No reason given</em>}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.lateSlots.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1.5">
                <FiClock size={12} /> Completed late ({r.lateSlots.length})
              </p>
              <ul className="space-y-1.5">
                {r.lateSlots.map((l) => (
                  <li key={l.slotId} className="text-[12px] text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">{l.title}</span>
                    <span className="text-slate-400"> · due {l.timeRange.split("–")[1]?.trim() || l.timeRange}, ticked {formatShortTime(l.completedAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.submissionNote && (
            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                <FiFileText size={12} /> Day note
              </p>
              <p className="text-[12px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{r.submissionNote}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// HR Daily Task report: submitted day reports with on-time / late / pending breakdown.
// Admin / Operation Manager see the whole HR team; an HR member sees their own days.
const HrDailyReport = () => {
  const user = useSelector((state) => state.auth?.user);
  const isLeadership = isHrLeadership(user);

  const today = getTodayStr();
  const [from, setFrom] = useState(() => shiftDateStr(today, -6));
  const [to, setTo] = useState(today);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [memberFilter, setMemberFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await axiosInstance.get(`${API}/report`, { params: { from, to } });
      setReports(res.data?.reports || []);
    } catch (err) {
      setError(true);
      toast.error(err?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const members = useMemo(() => {
    const map = new Map();
    reports.forEach((r) => map.set(String(r.user), r.userName || "HR member"));
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [reports]);

  const filtered = useMemo(
    () =>
      reports.filter((r) => {
        if (memberFilter !== "all" && String(r.user) !== memberFilter) return false;
        if (statusFilter === "submitted" && !r.isSubmitted) return false;
        if (statusFilter === "open" && r.isSubmitted) return false;
        if (statusFilter === "pending" && r.totalSlotsCount - r.completedSlotsCount === 0) return false;
        return true;
      }),
    [reports, memberFilter, statusFilter]
  );

  const totals = useMemo(
    () =>
      filtered.reduce(
        (t, r) => {
          t.days += 1;
          t.submitted += r.isSubmitted ? 1 : 0;
          t.onTime += r.onTimeSlotsCount;
          t.late += r.delayedSlotsCount;
          t.pending += r.totalSlotsCount - r.completedSlotsCount;
          return t;
        },
        { days: 0, submitted: 0, onTime: 0, late: 0, pending: 0 }
      ),
    [filtered]
  );

  const firstLoad = loading && reports.length === 0 && !error;

  const field =
    "px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131d31] text-[12px] font-medium text-slate-700 dark:text-slate-200";

  return (
    <div className="p-3 sm:p-5 max-w-5xl mx-auto space-y-3 sm:space-y-4">
      <header className="bg-white dark:bg-[#0c1220] rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-linear-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
            <FiFileText size={18} />
          </span>
          <div>
            <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              HR Daily Task Report
            </h2>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {isLeadership ? "Submitted day reports of the HR team" : "Your submitted day reports"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={field} aria-label="From date" />
          <span className="text-slate-400 text-xs">to</span>
          <input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} className={field} aria-label="To date" />
          {isLeadership && (
            <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className={field} aria-label="HR member">
              <option value="all">All HR members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          )}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={field} aria-label="Status">
            <option value="all">All days</option>
            <option value="submitted">Submitted</option>
            <option value="open">Not submitted</option>
            <option value="pending">Has pending tasks</option>
          </select>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh"
            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131d31] text-slate-500 hover:text-indigo-600 disabled:opacity-60"
          >
            <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <Stat label="Days" value={totals.days} tone="text-slate-900 dark:text-white" loading={firstLoad} />
        <Stat label="Submitted" value={totals.submitted} tone="text-indigo-600 dark:text-indigo-400" loading={firstLoad} />
        <Stat label="On-time ticks" value={totals.onTime} tone="text-emerald-600 dark:text-emerald-400" loading={firstLoad} />
        <Stat label="Late ticks" value={totals.late} tone="text-amber-600 dark:text-amber-400" loading={firstLoad} />
        <Stat label="Pending" value={totals.pending} tone="text-rose-600 dark:text-rose-400" loading={firstLoad} />
      </div>

      <section className="relative bg-white dark:bg-[#0c1220] rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
        {/* Reloading with rows on screen (date / refresh): keep them, show a slim progress bar */}
        {loading && reports.length > 0 && (
          <div className="absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-indigo-100 dark:bg-indigo-950/60" aria-hidden="true">
            <div className="loading-bar-indeterminate h-full w-1/3 rounded-full bg-indigo-500" />
          </div>
        )}
        {firstLoad ? (
          <ReportSkeleton />
        ) : error && reports.length === 0 ? (
          <div className="p-10 text-center">
            <FiAlertTriangle size={22} className="mx-auto text-rose-500 mb-2" />
            <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">Couldn't load the report</p>
            <button type="button" onClick={load} className="mt-3 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700">
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FiUser size={22} className="mx-auto text-slate-400 mb-2" />
            <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">No reports in this range</p>
            <p className="text-[11.5px] text-slate-400 mt-0.5">A day appears here once an HR member ticks a task or submits.</p>
          </div>
        ) : (
          filtered.map((r) => <ReportRow key={r._id} r={r} showUser={isLeadership} />)
        )}
      </section>
    </div>
  );
};

export default HrDailyReport;
