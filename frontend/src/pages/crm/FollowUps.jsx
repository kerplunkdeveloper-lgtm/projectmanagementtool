import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import {
  FiPlus,
  FiSearch,
  FiX,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCalendar,
  FiEdit2,
  FiTrash2,
  FiRotateCcw,
  FiAlertTriangle,
  FiChevronLeft,
  FiChevronRight,
  FiInbox,
  FiBell,
  FiUser,
  FiFilter,
  FiRefreshCw,
  FiLink,
} from "react-icons/fi";
import CustomSelect from "./components/CustomSelect";
import PageGuide from "./components/PageGuide";
import {
  FollowUpDrawer,
  CompleteModal,
  RescheduleModal,
  DeleteModal,
} from "./components/FollowUpDialogs";
import { useSocketContext } from "../../context/SocketContext";
import { getUsers } from "../../features/users/userSlice";
import { getFollowUps, reopenFollowUp } from "../../services/followUpService";
import {
  TYPES,
  TYPE_MAP,
  OUTCOME_MAP,
  STATUS_STYLE,
  inputCls,
  avatarGradient,
  initials,
  fmtDate,
  fmtTime,
  startOfDay,
  endOfDay,
  startOfWeek,
  relativeLabel,
  computeStatus,
  leadCompany,
  leadPhone,
  errMsg,
  Btn,
  IconBtn,
} from "./followUpShared";

const TABS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "overdue", label: "Overdue" },
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
];

const GUIDE_STEPS = [
  { icon: FiPlus, title: "Add a follow-up", desc: "Click Add Follow-up, search and pick an existing lead, then set the type, date & time, assignee and purpose (all required)." },
  { icon: FiLink, title: "Linked to a lead", desc: "Picking a lead shows its phone, email, company and status with call / WhatsApp shortcuts. No duplicate leads are created." },
  { icon: FiClock, title: "Read the cards & tabs", desc: "Today = due later today, Overdue = past its time, Upcoming = after today. Click a card or tab to jump to it." },
  { icon: FiAlertTriangle, title: "Spot overdue work", desc: "Overdue rows have a red edge and a “… overdue” label so nothing slips." },
  { icon: FiCheck, title: "Complete with an outcome", desc: "Tap the tick, choose Interested, Needs more time, No response, Not interested or Converted, add notes and an optional next follow-up date." },
  { icon: FiCalendar, title: "Reschedule fast", desc: "Use the calendar icon to move the time, or pick a quick chip like Tomorrow 10 AM." },
  { icon: FiEdit2, title: "Edit, reopen or delete", desc: "Edit changes any detail, the undo icon reopens a completed follow-up, the bin removes it." },
  { icon: FiFilter, title: "Search & filter", desc: "Search by lead, phone or company. Filter by type, team member, status and date range, then Clear to reset." },
];

const FILTER_STATUS = [
  { value: "All", label: "All Statuses" },
  { value: "Scheduled", label: "Scheduled", dot: STATUS_STYLE.Scheduled.dot },
  { value: "Overdue", label: "Overdue", dot: STATUS_STYLE.Overdue.dot },
  { value: "Completed", label: "Completed", dot: STATUS_STYLE.Completed.dot },
];

/* ───────── presentational cells (module-level so they don't remount) ───────── */

const StatusPill = ({ f }) => {
  const st = computeStatus(f);
  const sty = STATUS_STYLE[st];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${sty.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${sty.dot}`} />
      {st}
    </span>
  );
};

const OutcomeChip = ({ f }) => {
  if (f.status !== "Completed" || !f.outcome) return null;
  const o = OUTCOME_MAP[f.outcome];
  return (
    <span className={`inline-flex items-center gap-1.5 mt-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${o?.cls || ""}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${o?.dot || "bg-slate-400"}`} />
      {f.outcome}
    </span>
  );
};

const TypeChip = ({ type }) => {
  const t = TYPE_MAP[type] || TYPE_MAP.Other;
  const Icon = t.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold ${t.cls}`}>
      <Icon className="w-3 h-3" />
      {type}
    </span>
  );
};

const ScheduleCell = ({ f }) => {
  const overdue = computeStatus(f) === "Overdue";
  return (
    <div>
      <div className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
        {fmtDate(f.scheduledAt)} <span className="text-slate-400 font-medium">· {fmtTime(f.scheduledAt)}</span>
      </div>
      {f.status === "Pending" ? (
        <div className={`text-[11px] mt-0.5 font-medium ${overdue ? "text-rose-500" : "text-slate-400"}`}>
          {relativeLabel(f.scheduledAt)}
        </div>
      ) : (
        f.completedAt && <div className="text-[11px] mt-0.5 text-slate-400">Done {fmtDate(f.completedAt)}</div>
      )}
    </div>
  );
};

const LeadCell = ({ f }) => {
  const lead = f.lead;
  if (!lead) return <span className="text-slate-400">Lead removed</span>;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${avatarGradient(lead.name)} text-white text-[11px] font-bold flex items-center justify-center shrink-0`}>
        {initials(lead.name)}
      </div>
      <div className="min-w-0">
        <div className="font-semibold text-slate-900 dark:text-white truncate">{lead.name}</div>
        <div className="text-[11px] text-slate-400 tabular-nums">{leadPhone(lead)}</div>
      </div>
    </div>
  );
};

const AssigneeCell = ({ f }) => {
  const name = f.assignedTo?.name;
  if (!name) return <span className="text-slate-300 dark:text-slate-600">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className={`w-6 h-6 rounded-full bg-gradient-to-br ${avatarGradient(name)} text-white text-[9px] font-bold flex items-center justify-center`}>
        {initials(name)}
      </div>
      <span className="text-slate-700 dark:text-slate-300 truncate max-w-[110px]">{name}</span>
    </div>
  );
};

const rowTone = (f) =>
  computeStatus(f) === "Overdue"
    ? "bg-rose-50/50 dark:bg-rose-500/[0.06] shadow-[inset_3px_0_0_0_#f43f5e]"
    : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]";

/* ───────── page ───────── */

const FollowUps = () => {
  const dispatch = useDispatch();
  const { socket } = useSocketContext() || {};
  const { users = [] } = useSelector((s) => s.users || {});
  const authUser = useSelector((s) => s.auth?.user);
  const myId = authUser?._id || authUser?.id || "";

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ all: 0, today: 0, overdue: 0, upcoming: 0, completed: 0, completedWeek: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [tab, setTab] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [assigneeFilter, setAssigneeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;

  const [drawer, setDrawer] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    if (!users || users.length === 0) dispatch(getUsers());
  }, [dispatch, users?.length]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const userOptions = useMemo(
    () =>
      [...(users || [])]
        .filter((u) => u?._id && u?.name)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((u) => ({ value: u._id, label: u.name, sub: u.department || undefined })),
    [users]
  );

  const fetchData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await getFollowUps({
          tab,
          search,
          type: typeFilter === "All" ? "" : typeFilter,
          assignedTo: assigneeFilter === "All" ? "" : assigneeFilter,
          status: statusFilter === "All" ? "" : statusFilter,
          from: fromDate ? startOfDay(new Date(`${fromDate}T00:00`)).toISOString() : "",
          to: toDate ? endOfDay(new Date(`${toDate}T00:00`)).toISOString() : "",
          dayEnd: endOfDay().toISOString(),
          weekStart: startOfWeek().toISOString(),
          page,
          limit,
        });
        setItems(res.data || []);
        setTotal(res.total || 0);
        if (res.counts) setCounts(res.counts);
        setError("");
      } catch (err) {
        const m = errMsg(err, "Failed to load follow-ups");
        setError(m);
        if (!silent) toast.error(m);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab, search, typeFilter, assigneeFilter, statusFilter, fromDate, toDate, page]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchData({ silent: true });
    socket.on("followup_updated", refresh);
    socket.on("lead_updated", refresh);
    return () => {
      socket.off("followup_updated", refresh);
      socket.off("lead_updated", refresh);
    };
  }, [socket, fetchData]);

  const hasFilters =
    search || typeFilter !== "All" || assigneeFilter !== "All" || statusFilter !== "All" || fromDate || toDate;

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setTypeFilter("All");
    setAssigneeFilter("All");
    setStatusFilter("All");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const goTab = (key) => {
    setTab(key);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIdx = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIdx = Math.min(page * limit, total);
  const afterChange = () => fetchData({ silent: true });

  const handleReopen = async (f) => {
    try {
      await reopenFollowUp(f._id);
      toast.success("Follow-up reopened");
      afterChange();
    } catch (err) {
      toast.error(errMsg(err, "Failed to reopen follow-up"));
    }
  };

  const summary = [
    { key: "today", label: "Today", value: counts.today, hint: "Still due today", icon: FiClock, tint: "from-blue-500/15", iconCls: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
    { key: "overdue", label: "Overdue", value: counts.overdue, hint: "Needs attention", icon: FiAlertTriangle, tint: "from-rose-500/15", iconCls: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
    { key: "upcoming", label: "Upcoming", value: counts.upcoming, hint: "After today", icon: FiCalendar, tint: "from-violet-500/15", iconCls: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
    { key: "completed", label: "Completed this week", value: counts.completedWeek, hint: "Since Monday", icon: FiCheckCircle, tint: "from-emerald-500/15", iconCls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  ];

  const renderActions = (f) => (
    <div className="inline-flex items-center gap-0.5">
      {f.status === "Pending" ? (
        <>
          <IconBtn title="Mark complete" tone="emerald" onClick={() => setCompleting(f)}>
            <FiCheck className="w-4 h-4" />
          </IconBtn>
          <IconBtn title="Reschedule" tone="blue" onClick={() => setRescheduling(f)}>
            <FiCalendar className="w-4 h-4" />
          </IconBtn>
        </>
      ) : (
        <IconBtn title="Reopen" tone="amber" onClick={() => handleReopen(f)}>
          <FiRotateCcw className="w-4 h-4" />
        </IconBtn>
      )}
      <IconBtn title="Edit" tone="emerald" onClick={() => setDrawer({ mode: "edit", item: f })}>
        <FiEdit2 className="w-4 h-4" />
      </IconBtn>
      <IconBtn title="Delete" tone="rose" onClick={() => setDeleting(f)}>
        <FiTrash2 className="w-4 h-4" />
      </IconBtn>
    </div>
  );

  return (
    <div className="p-3 sm:p-4 max-w-[1440px] mx-auto space-y-4">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#171717] dark:via-[#171717] dark:to-emerald-500/[0.07] px-4 sm:px-5 py-3.5">
        <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <FiBell className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">Follow-ups</h1>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track every conversation and stay on top of your next action.
              </p>
            </div>
          </div>
          <Btn onClick={() => setDrawer({ mode: "add" })} className="shadow-lg shadow-emerald-600/25">
            <FiPlus className="w-4 h-4" /> Add Follow-up
          </Btn>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {summary.map((c) => {
          const Icon = c.icon;
          const active = tab === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => goTab(c.key)}
              className={`relative overflow-hidden text-left rounded-xl border bg-white dark:bg-[#161616] p-3 hover:shadow-md hover:-translate-y-px transition-all cursor-pointer ${
                active ? "border-emerald-400 ring-2 ring-emerald-500/20" : "border-slate-200/80 dark:border-white/10"
              }`}
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.tint} to-transparent`} />
              <div className="relative flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.label}</p>
                  <p className={`mt-0.5 text-xl sm:text-2xl font-bold tabular-nums ${c.key === "overdue" && c.value > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>
                    {c.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">{c.hint}</p>
                </div>
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${c.iconCls}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main card */}
      <div className="bg-white dark:bg-[#161616] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="p-3 sm:p-4 space-y-3 border-b border-slate-100 dark:border-white/10">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {TABS.map((t) => {
              const active = tab === t.key;
              const n = t.key === "all" ? counts.all : counts[t.key] || 0;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => goTab(t.key)}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  {t.key === "overdue" && n > 0 && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                  {t.label}
                  <span className={`px-1.5 min-w-[20px] text-center rounded-full text-[11px] font-bold ${active ? "bg-white/20 dark:bg-slate-900/10" : "bg-white text-slate-500 dark:bg-white/10 dark:text-slate-300"}`}>
                    {n}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search lead, phone or company…"
                className={`${inputCls} !pl-9`}
              />
            </div>
            <div className="w-36">
              <CustomSelect
                compact
                icon={FiFilter}
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
                options={[{ value: "All", label: "All Types" }, ...TYPES.map((t) => ({ value: t.value, label: t.value }))]}
              />
            </div>
            <div className="w-44">
              <CustomSelect
                compact
                searchable
                icon={FiUser}
                value={assigneeFilter}
                onChange={(v) => {
                  setAssigneeFilter(v);
                  setPage(1);
                }}
                options={[{ value: "All", label: "All Members" }, ...userOptions]}
              />
            </div>
            <div className="w-36">
              <CustomSelect
                compact
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={FILTER_STATUS}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                aria-label="From date"
                className={`${inputCls} !w-auto`}
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                aria-label="To date"
                className={`${inputCls} !w-auto`}
              />
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <FiX className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        {error && !loading ? (
          <div className="py-14 text-center">
            <div className="mx-auto w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-3">
              <FiAlertTriangle className="w-5 h-5 text-rose-500" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Couldn't load follow-ups</p>
            <p className="text-xs text-slate-500 mt-1">{error}</p>
            <Btn variant="ghost" className="mt-4" onClick={() => fetchData()}>
              <FiRefreshCw className="w-3.5 h-3.5" /> Try again
            </Btn>
          </div>
        ) : loading && items.length === 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-40 bg-slate-200 dark:bg-white/10 rounded" />
                  <div className="h-3 w-24 bg-slate-100 dark:bg-white/5 rounded" />
                </div>
                <div className="hidden md:block h-4 w-28 bg-slate-200 dark:bg-white/10 rounded" />
                <div className="h-6 w-20 bg-slate-200 dark:bg-white/10 rounded-full" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center">
            <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-3">
              <FiInbox className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {hasFilters || tab !== "all" ? "No follow-ups match" : "No follow-ups yet"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {hasFilters || tab !== "all"
                ? "Try a different tab or clear your filters."
                : "Schedule your first follow-up for an existing lead."}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {(hasFilters || tab !== "all") && (
                <Btn
                  variant="ghost"
                  onClick={() => {
                    clearFilters();
                    setTab("all");
                  }}
                >
                  Reset
                </Btn>
              )}
              <Btn onClick={() => setDrawer({ mode: "add" })}>
                <FiPlus className="w-4 h-4" /> Add Follow-up
              </Btn>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-4 pr-3">Lead</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Purpose</th>
                    <th className="py-2.5 px-3">Scheduled</th>
                    <th className="py-2.5 px-3">Assigned to</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-xs">
                  {items.map((f) => (
                    <tr key={f._id} className={`transition-colors ${rowTone(f)}`}>
                      <td className="py-2.5 pl-4 pr-3 max-w-[220px]"><LeadCell f={f} /></td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {leadCompany(f.lead) ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 font-medium whitespace-nowrap">
                            {leadCompany(f.lead)}
                          </span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3"><TypeChip type={f.type} /></td>
                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="truncate text-slate-700 dark:text-slate-200" title={f.purpose}>{f.purpose}</div>
                        {f.status === "Completed" && f.outcomeNotes ? (
                          <div className="truncate text-[11px] text-slate-400" title={f.outcomeNotes}>{f.outcomeNotes}</div>
                        ) : (
                          f.notes && <div className="truncate text-[11px] text-slate-400" title={f.notes}>{f.notes}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3"><ScheduleCell f={f} /></td>
                      <td className="py-2.5 px-3"><AssigneeCell f={f} /></td>
                      <td className="py-2.5 px-3">
                        <StatusPill f={f} />
                        <div><OutcomeChip f={f} /></div>
                      </td>
                      <td className="py-2.5 pr-4 pl-3 text-right whitespace-nowrap">{renderActions(f)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-white/5">
              {items.map((f) => (
                <div key={f._id} className={`p-3.5 space-y-2.5 text-xs ${rowTone(f)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <LeadCell f={f} />
                    <StatusPill f={f} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <TypeChip type={f.type} />
                    {leadCompany(f.lead) && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {leadCompany(f.lead)}
                      </span>
                    )}
                    <OutcomeChip f={f} />
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{f.purpose}</p>
                  <div className="flex items-center justify-between">
                    <ScheduleCell f={f} />
                    <AssigneeCell f={f} />
                  </div>
                  <div className="flex justify-end -mb-1">{renderActions(f)}</div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Showing <b className="text-slate-700 dark:text-slate-200">{startIdx}–{endIdx}</b> of{" "}
                <b className="text-slate-700 dark:text-slate-200">{total}</b> follow-ups
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer">
                    <FiChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    {page} / {totalPages}
                  </span>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer">
                    <FiChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <PageGuide
        title="Follow-ups Guide"
        subtitle="What you can do on this page"
        steps={GUIDE_STEPS}
        footer="Changes sync live across your team."
      />

      {drawer && (
        <FollowUpDrawer
          mode={drawer.mode}
          item={drawer.item}
          userOptions={userOptions}
          defaultAssignee={myId}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            setDrawer(null);
            afterChange();
          }}
        />
      )}
      {completing && (
        <CompleteModal
          item={completing}
          onClose={() => setCompleting(null)}
          onDone={() => {
            setCompleting(null);
            afterChange();
          }}
        />
      )}
      {rescheduling && (
        <RescheduleModal
          item={rescheduling}
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            afterChange();
          }}
        />
      )}
      {deleting && (
        <DeleteModal
          item={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setDeleting(null);
            afterChange();
          }}
        />
      )}
    </div>
  );
};

export default FollowUps;
