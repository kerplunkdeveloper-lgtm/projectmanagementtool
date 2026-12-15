import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiChevronDown,
  FiClock,
  FiExternalLink,
  FiFileText,
  FiRefreshCw,
  FiUser,
} from "react-icons/fi";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { formatShortTime } from "../socialmedia/dailySchedule/scheduleUtils";
import { isHrLeadership } from "./dailyTask/hrDailyConfig";
import { PERIOD_API, PERIOD_TYPES, formatDay, getTodayStr, periodLabel } from "./periodTask/hrPeriodConfig";

const Stat = ({ label, value, tone }) => (
  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220] px-3.5 py-2.5">
    <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
    <p className={`text-xl font-black tabular-nums ${tone}`}>{value}</p>
  </div>
);

const ReportRow = ({ r, showUser }) => {
  const [open, setOpen] = useState(false);
  const pending = r.totalCount - r.completedCount;

  return (
    <div className="border-b border-slate-100 dark:border-white/5 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full text-left grid grid-cols-2 md:grid-cols-[1.4fr_1fr_1.2fr_0.7fr_0.7fr_0.7fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
      >
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">{periodLabel(r.periodType, r.periodKey)}</p>
          <p className="text-[10.5px] text-slate-500 truncate">{showUser ? r.userName || "HR member" : "My checklist"}</p>
        </div>

        <div>
          {r.isSubmitted ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <FiCheckCircle size={12} /> Submitted
              {r.submittedAt && <span className="font-medium text-slate-400">· {new Date(r.submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} {formatShortTime(r.submittedAt)}</span>}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
              <FiClock size={12} /> Not submitted
            </span>
          )}
        </div>

        <div className="col-span-2 md:col-span-1">
          <div className="flex items-center justify-between text-[10.5px] mb-1">
            <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{r.completedCount}/{r.totalCount}</span>
            <span className="text-slate-400 tabular-nums">{r.completionPercentage}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div className={`h-full rounded-full ${r.completionPercentage === 100 ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${r.completionPercentage}%` }} />
          </div>
        </div>

        <span className="text-[11.5px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{r.onTimeCount} <span className="font-medium text-slate-400">on-time</span></span>
        <span className="text-[11.5px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">{r.lateCount} <span className="font-medium text-slate-400">late</span></span>
        <span className={`text-[11.5px] font-bold tabular-nums ${pending > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>{pending} <span className="font-medium text-slate-400">pending</span></span>
        <FiChevronDown size={14} className={`justify-self-end text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 grid gap-3 md:grid-cols-2">
          {r.pendingItems.length > 0 && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-2 flex items-center gap-1.5">
                <FiAlertTriangle size={12} /> Pending ({r.pendingItems.length})
              </p>
              <ul className="space-y-2">
                {r.pendingItems.map((p) => (
                  <li key={p.itemId} className="text-[12px]">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {p.responsibility} <span className="font-normal text-slate-400">· planned {formatDay(p.plannedDate)}{p.overdue ? " · overdue" : ""}</span>
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{p.reason ? `Reason: ${p.reason}` : <em className="text-slate-400">No reason given</em>}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.lateItems.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1.5">
                <FiClock size={12} /> Completed late ({r.lateItems.length})
              </p>
              <ul className="space-y-1.5">
                {r.lateItems.map((l) => (
                  <li key={l.itemId} className="text-[12px] text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">{l.responsibility}</span>
                    <span className="text-slate-400"> · planned {formatDay(l.plannedDate)}, done {formatDay(l.completedDate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.completedItems.length > 0 && (
            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                <FiCheckCircle size={12} /> Completed with evidence ({r.completedItems.length})
              </p>
              <ul className="space-y-2">
                {r.completedItems.map((c) => (
                  <li key={c.itemId} className="text-[12px] text-slate-700 dark:text-slate-200">
                    <p className="font-semibold">
                      {c.responsibility} <span className="font-normal text-slate-400">· {formatDay(c.completedDate)}</span>
                    </p>
                    {c.evidence && <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{c.evidence}</p>}
                    {c.evidenceLink && (
                      <a href={c.evidenceLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline break-all">
                        <FiExternalLink size={11} /> {c.evidenceLink}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.submissionNote && (
            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                <FiFileText size={12} /> Note
              </p>
              <p className="text-[12px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{r.submissionNote}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Monthly & Quarterly report: submitted periods with on-time / late / pending breakdown and the evidence.
// Admin / Operation Manager see the whole HR team; an HR member sees their own.
const HrPeriodReport = () => {
  const user = useSelector((state) => state.auth?.user);
  const isLeadership = isHrLeadership(user);
  const thisYear = Number(getTodayStr().slice(0, 4));

  const [type, setType] = useState("monthly");
  const [year, setYear] = useState(thisYear);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [memberFilter, setMemberFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await axiosInstance.get(`${PERIOD_API}/report`, { params: { periodType: type, year } });
      setReports(res.data?.reports || []);
    } catch (err) {
      setError(true);
      toast.error(err?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [type, year]);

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
        if (statusFilter === "pending" && r.totalCount - r.completedCount === 0) return false;
        return true;
      }),
    [reports, memberFilter, statusFilter]
  );

  const totals = useMemo(
    () =>
      filtered.reduce(
        (t, r) => {
          t.periods += 1;
          t.submitted += r.isSubmitted ? 1 : 0;
          t.onTime += r.onTimeCount;
          t.late += r.lateCount;
          t.pending += r.totalCount - r.completedCount;
          return t;
        },
        { periods: 0, submitted: 0, onTime: 0, late: 0, pending: 0 }
      ),
    [filtered]
  );

  const field = "dws-field " +
    "px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131d31] text-[12px] font-medium text-slate-700 dark:text-slate-200";
  const firstLoad = loading && reports.length === 0 && !error;

  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="bg-white dark:bg-[#0c1220] rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">Monthly &amp; Quarterly Report</h2>
          <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
            {isLeadership ? "Submitted checklists of the HR team" : "Your submitted checklists"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={type} onChange={(e) => setType(e.target.value)} className={field} aria-label="Period type">
            {PERIOD_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={field} aria-label="Year">
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          {isLeadership && (
            <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className={field} aria-label="HR member">
              <option value="all">All HR members</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          )}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={field} aria-label="Status">
            <option value="all">All</option>
            <option value="submitted">Submitted</option>
            <option value="open">Not submitted</option>
            <option value="pending">Has pending items</option>
          </select>
          <button type="button" onClick={load} disabled={loading} aria-label="Refresh" className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131d31] text-slate-500 hover:text-indigo-600 disabled:opacity-60">
            <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <Stat label={type === "monthly" ? "Months" : "Quarters"} value={totals.periods} tone="text-slate-900 dark:text-white" />
        <Stat label="Submitted" value={totals.submitted} tone="text-indigo-600 dark:text-indigo-400" />
        <Stat label="On-time" value={totals.onTime} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat label="Late" value={totals.late} tone="text-amber-600 dark:text-amber-400" />
        <Stat label="Pending" value={totals.pending} tone="text-rose-600 dark:text-rose-400" />
      </div>

      <section className="relative bg-white dark:bg-[#0c1220] rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
        {firstLoad ? (
          <div className="p-3 space-y-2" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="skel h-14 rounded-xl" style={{ opacity: 1 - i * 0.2 }} />)}
          </div>
        ) : error && reports.length === 0 ? (
          <div className="p-10 text-center">
            <FiAlertTriangle size={22} className="mx-auto text-rose-500 mb-2" />
            <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">Couldn't load the report</p>
            <button type="button" onClick={load} className="mt-3 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FiUser size={22} className="mx-auto text-slate-400 mb-2" />
            <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">No reports for {year}</p>
            <p className="text-[11.5px] text-slate-400 mt-0.5">A period appears here once an HR member ticks an item or submits it.</p>
          </div>
        ) : (
          filtered.map((r) => <ReportRow key={r._id} r={r} showUser={isLeadership} />)
        )}
      </section>
    </div>
  );
};

export default HrPeriodReport;
