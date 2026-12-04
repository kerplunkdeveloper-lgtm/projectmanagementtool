import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useOutletContext } from "react-router-dom";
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
  FiInbox,
  FiBell,
  FiUser,
  FiFilter,
  FiRefreshCw,
  FiLink,
  FiBriefcase,
  FiMenu,
  FiLayers,
} from "react-icons/fi";
import CustomSelect from "./components/CustomSelect";
import DateFilter from "./components/DateFilter";
import StatCard from "./components/StatCard";
import Pager from "./components/Pager";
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

// Views (the API's `tab` buckets) — shown as stat cards + a dropdown, like the Leads page.
const VIEWS = [
  { key: "all", label: "All Follow-ups", card: "Total", icon: FiInbox, iconClass: "text-slate-400", theme: "slate", hint: "All follow-ups" },
  { key: "today", label: "Today", card: "Today", icon: FiClock, iconClass: "text-blue-500", theme: "blue", hint: "Still due today" },
  { key: "overdue", label: "Overdue", card: "Overdue", icon: FiAlertTriangle, iconClass: "text-rose-500", theme: "rose", hint: "Needs attention" },
  { key: "upcoming", label: "Upcoming", card: "Upcoming", icon: FiCalendar, iconClass: "text-violet-500", theme: "violet", hint: "After today" },
  { key: "completed", label: "Completed", card: "Completed", icon: FiCheckCircle, iconClass: "text-emerald-500", theme: "emerald", hint: "Done" },
];

const GUIDE_STEPS = [
  { icon: FiPlus, title: "Add a follow-up", desc: "Click Add Follow-up, search and pick an existing lead, then set the type, date & time, assignee and purpose (all required)." },
  { icon: FiLink, title: "Linked to a lead", desc: "Picking a lead shows its phone, email, company and status with call / WhatsApp shortcuts. No duplicate leads are created." },
  { icon: FiClock, title: "Read the cards", desc: "Today = due later today, Overdue = past its time, Upcoming = after today. Click a card to filter by it, click again to show all." },
  { icon: FiAlertTriangle, title: "Spot overdue work", desc: "Overdue rows have a red edge and a “… overdue” label so nothing slips." },
  { icon: FiCheck, title: "Complete with an outcome", desc: "Tap the tick, choose Interested, Needs more time, No response, Not interested or Converted, add notes and an optional next follow-up date." },
  { icon: FiCalendar, title: "Reschedule fast", desc: "Use the calendar icon to move the time, or pick a quick chip like Tomorrow 10 AM." },
  { icon: FiEdit2, title: "Edit, reopen or delete", desc: "Edit changes any detail, the undo icon reopens a completed follow-up, the bin removes it." },
  { icon: FiFilter, title: "Search & filter", desc: "Search by lead, phone or company. Filter by view, type, team member, status and date range, then Clear to reset." },
];

const TYPE_SELECT = [
  { value: "All", label: "All Types" },
  ...TYPES.map((t) => ({ value: t.value, label: t.value, icon: t.icon, iconClass: t.cls.split(" ")[0] })),
];

const STATUS_SELECT = [
  { value: "All", label: "All Statuses" },
  ...Object.entries(STATUS_STYLE).map(([value, s]) => ({ value, label: value, icon: s.icon, iconClass: s.tint })),
];

const Dash = () => <span className="text-slate-300 dark:text-slate-600">—</span>;

/* ───────── presentational cells (module-level so they don't remount) ───────── */

const StatusPill = ({ f }) => {
  const st = computeStatus(f);
  const sty = STATUS_STYLE[st];
  const Icon = sty.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-px rounded-full border text-[10px] font-semibold whitespace-nowrap ${sty.cls}`}>
      <Icon className="w-2.5 h-2.5" />
      {st}
    </span>
  );
};

const OutcomeChip = ({ f }) => {
  if (f.status !== "Completed" || !f.outcome) return null;
  const o = OUTCOME_MAP[f.outcome];
  return (
    <span className={`inline-flex items-center gap-1 mt-1 px-1.5 py-px rounded-md border text-[9px] font-semibold whitespace-nowrap ${o?.cls || ""}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${o?.dot || "bg-slate-400"}`} />
      {f.outcome}
    </span>
  );
};

const TypeChip = ({ type }) => {
  const t = TYPE_MAP[type] || TYPE_MAP.Other;
  const Icon = t.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-px rounded-full text-[10px] font-semibold whitespace-nowrap ${t.cls}`}>
      <Icon className="w-2.5 h-2.5" />
      {type}
    </span>
  );
};

const ScheduleCell = ({ f }) => {
  const overdue = computeStatus(f) === "Overdue";
  return (
    <div className="whitespace-nowrap">
      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
        <FiCalendar className="w-3 h-3 text-indigo-500 shrink-0" />
        {fmtDate(f.scheduledAt)} <span className="text-slate-400 font-medium">· {fmtTime(f.scheduledAt)}</span>
      </span>
      {f.status === "Pending" ? (
        <div className={`text-[10px] pl-4.5 font-medium ${overdue ? "text-rose-500" : "text-slate-400"}`}>
          {relativeLabel(f.scheduledAt)}
        </div>
      ) : (
        f.completedAt && <div className="text-[10px] pl-4.5 text-slate-400">Done {fmtDate(f.completedAt)}</div>
      )}
    </div>
  );
};

const LeadCell = ({ f }) => {
  const lead = f.lead;
  if (!lead) return <span className="text-slate-400">Lead removed</span>;
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${avatarGradient(lead.name)} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
        {initials(lead.name)}
      </div>
      <div className="min-w-0">
        <div className="font-semibold text-slate-900 dark:text-white truncate">{lead.name || leadCompany(lead) || "—"}</div>
        <div className="text-[10px] text-slate-400 tabular-nums">{leadPhone(lead)}</div>
      </div>
    </div>
  );
};

const AssigneeCell = ({ f }) => {
  const name = f.assignedTo?.name;
  if (!name) return <Dash />;
  return (
    <div className="flex items-center gap-1.5">
      <div className={`w-5 h-5 rounded-full bg-gradient-to-br ${avatarGradient(name)} text-white text-[8px] font-bold flex items-center justify-center shrink-0`}>
        {initials(name)}
      </div>
      <span className="text-slate-700 dark:text-slate-300 truncate max-w-[110px]">{name}</span>
    </div>
  );
};

const CompanyCell = ({ lead }) =>
  leadCompany(lead) ? (
    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
      <FiBriefcase className="w-3 h-3 text-amber-500 shrink-0" />
      {leadCompany(lead)}
    </span>
  ) : (
    <Dash />
  );

const rowTone = (f) =>
  computeStatus(f) === "Overdue"
    ? "bg-rose-50/50 dark:bg-rose-500/[0.06] shadow-[inset_3px_0_0_0_#f43f5e]"
    : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]";

/* ───────── page ───────── */

const FollowUps = () => {
  const dispatch = useDispatch();
  const { socket } = useSocketContext() || {};
  const { setSidebarOpen } = useOutletContext() || {};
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
    setTab("all");
    setPage(1);
  };

  const goTab = (key) => {
    setTab(key);
    setPage(1);
  };

  const setFilter = (setter) => (v) => {
    setter(v);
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

  const viewCount = (key) => (key === "all" ? counts.all : counts[key]) || 0;

  const statCards = VIEWS.map((v) => ({
    ...v,
    label: v.card,
    value: viewCount(v.key),
    hint: v.key === "completed" ? `${counts.completedWeek || 0} this week` : v.hint,
  }));

  const renderActions = (f) => (
    <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
      {f.status === "Pending" ? (
        <>
          <IconBtn title="Mark complete" tone="emerald" onClick={() => setCompleting(f)}>
            <FiCheck className="w-3.5 h-3.5" />
          </IconBtn>
          <IconBtn title="Reschedule" tone="blue" onClick={() => setRescheduling(f)}>
            <FiCalendar className="w-3.5 h-3.5" />
          </IconBtn>
        </>
      ) : (
        <IconBtn title="Reopen" tone="amber" onClick={() => handleReopen(f)}>
          <FiRotateCcw className="w-3.5 h-3.5" />
        </IconBtn>
      )}
      <IconBtn title="Edit" tone="emerald" onClick={() => setDrawer({ mode: "edit", item: f })}>
        <FiEdit2 className="w-3.5 h-3.5" />
      </IconBtn>
      <IconBtn title="Delete" tone="rose" onClick={() => setDeleting(f)}>
        <FiTrash2 className="w-3.5 h-3.5" />
      </IconBtn>
    </div>
  );

  const COLUMNS = ["Lead", "Company", "Type", "Purpose", "Scheduled", "Assigned to", "Status"];

  return (
    <div className="p-2 sm:p-3 max-w-[1440px] mx-auto space-y-3">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#171717] dark:via-[#171717] dark:to-emerald-500/[0.07] px-3 sm:px-4 py-2.5">
        <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-3">
            {/* Navbar is hidden on this page, so mobile needs its own sidebar toggle */}
            {setSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden -mr-2 p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                title="Open Sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30">
              <FiBell className="w-3.5 h-3.5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white tracking-tight">Follow-ups</h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Track every conversation and stay on top of your next action.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawer({ mode: "add" })}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-semibold shadow-md shadow-emerald-600/25 hover:shadow-emerald-600/40 hover:-translate-y-px transition-all cursor-pointer"
          >
            <FiPlus className="w-3.5 h-3.5" />
            Add Follow-up
          </button>
        </div>
      </div>

      {/* Stat cards — click to filter, click again to show all */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {statCards.map((card) => {
          const isActive = tab !== "all" && tab === card.key;
          return (
            <StatCard
              key={card.key}
              label={card.label}
              value={card.value}
              hint={card.hint}
              icon={card.icon}
              theme={card.theme}
              active={isActive}
              dimmed={tab !== "all" && !isActive && card.key !== "all"}
              onClick={() => goTab(isActive ? "all" : card.key)}
              title={isActive ? "Show all follow-ups" : `Show ${card.label.toLowerCase()}`}
            />
          );
        })}
      </div>

      {/* Main card */}
      <div className="bg-white dark:bg-[#161616] rounded-xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
        {/* Toolbar — one row on wide screens; wraps on smaller ones */}
        <div className="p-2.5 sm:p-3 flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-white/10">
          <div className="relative w-full sm:w-44 shrink-0">
            <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search lead, phone, company…"
              className={`lead-field ${inputCls} !pl-7 !h-6 !text-[10px] !py-0 !rounded-full`}
            />
          </div>

          <div className="shrink-0">
            <DateFilter
              from={fromDate}
              to={toDate}
              onChange={(patch) => {
                if ("from" in patch) setFromDate(patch.from);
                if ("to" in patch) setToDate(patch.to);
                setPage(1);
              }}
            />
          </div>

          <div className="flex-1 min-w-36">
            <CustomSelect
              compact
              dense
              value={tab}
              onChange={goTab}
              options={VIEWS.map((v) => ({
                value: v.key,
                label: v.label,
                icon: v.icon,
                iconClass: v.iconClass,
                count: viewCount(v.key),
              }))}
            />
          </div>

          <div className="flex-1 min-w-28">
            <CustomSelect compact dense icon={FiLayers} value={typeFilter} onChange={setFilter(setTypeFilter)} options={TYPE_SELECT} />
          </div>

          <div className="flex-1 min-w-32">
            <CustomSelect
              compact
              dense
              searchable
              icon={FiUser}
              value={assigneeFilter}
              onChange={setFilter(setAssigneeFilter)}
              options={[{ value: "All", label: "All Members" }, ...userOptions]}
            />
          </div>

          <div className="flex-1 min-w-28">
            <CustomSelect compact dense icon={FiFilter} value={statusFilter} onChange={setFilter(setStatusFilter)} options={STATUS_SELECT} />
          </div>

          {(hasFilters || tab !== "all") && (
            <button
              type="button"
              onClick={clearFilters}
              title="Clear all filters"
              className="shrink-0 inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              <FiX className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>

        {/* Body */}
        {error && !loading ? (
          <div className="py-12 text-center">
            <div className="mx-auto w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-3">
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
              <div key={i} className="flex items-center gap-3 px-3 py-3 animate-pulse">
                <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-40 bg-slate-200 dark:bg-white/10 rounded" />
                  <div className="h-2.5 w-24 bg-slate-100 dark:bg-white/5 rounded" />
                </div>
                <div className="hidden md:block h-3.5 w-28 bg-slate-200 dark:bg-white/10 rounded" />
                <div className="h-5 w-20 bg-slate-200 dark:bg-white/10 rounded-full" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-3">
              <FiInbox className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {hasFilters || tab !== "all" ? "No follow-ups match" : "No follow-ups yet"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {hasFilters || tab !== "all"
                ? "Try a different view or clear your filters."
                : "Schedule your first follow-up for an existing lead."}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {(hasFilters || tab !== "all") && (
                <Btn variant="ghost" onClick={clearFilters}>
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
              <table className="lead-table w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {COLUMNS.map((h, i) => (
                      <th key={h} className={`py-2 whitespace-nowrap ${i === 0 ? "pl-3 pr-2.5" : "px-2.5"}`}>
                        {h}
                      </th>
                    ))}
                    <th className="py-2 pr-3 pl-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-[11px]">
                  {items.map((f) => (
                    <tr key={f._id} className={`group transition-colors ${rowTone(f)}`}>
                      <td className="py-1.5 pl-3 pr-2.5 max-w-[220px]"><LeadCell f={f} /></td>
                      <td className="py-1.5 px-2.5"><CompanyCell lead={f.lead} /></td>
                      <td className="py-1.5 px-2.5"><TypeChip type={f.type} /></td>
                      <td className="py-1.5 px-2.5 max-w-[240px]">
                        <div className="truncate text-slate-700 dark:text-slate-200" title={f.purpose}>{f.purpose}</div>
                        {f.status === "Completed" && f.outcomeNotes ? (
                          <div className="truncate text-[10px] text-slate-400" title={f.outcomeNotes}>{f.outcomeNotes}</div>
                        ) : (
                          f.notes && <div className="truncate text-[10px] text-slate-400" title={f.notes}>{f.notes}</div>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5"><ScheduleCell f={f} /></td>
                      <td className="py-1.5 px-2.5"><AssigneeCell f={f} /></td>
                      <td className="py-1.5 px-2.5">
                        <StatusPill f={f} />
                        <div><OutcomeChip f={f} /></div>
                      </td>
                      <td className="py-1.5 pr-3 pl-2.5 text-right whitespace-nowrap">{renderActions(f)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-white/5">
              {items.map((f) => (
                <div key={f._id} className={`group p-3 space-y-2 text-[11px] ${rowTone(f)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <LeadCell f={f} />
                    <StatusPill f={f} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TypeChip type={f.type} />
                    <CompanyCell lead={f.lead} />
                    <OutcomeChip f={f} />
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{f.purpose}</p>
                  <div className="flex items-center justify-between gap-2">
                    <ScheduleCell f={f} />
                    <AssigneeCell f={f} />
                  </div>
                  <div className="flex justify-end -mb-1">{renderActions(f)}</div>
                </div>
              ))}
            </div>

            <Pager
              page={page}
              totalPages={totalPages}
              total={total}
              start={startIdx}
              end={endIdx}
              noun="follow-ups"
              onPage={setPage}
            />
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
