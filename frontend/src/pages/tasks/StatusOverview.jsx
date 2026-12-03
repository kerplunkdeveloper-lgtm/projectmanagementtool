import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  format,
  isToday,
  isYesterday,
  isSameDay,
  subDays,
  addDays,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  isBefore,
  isAfter,
  differenceInCalendarDays,
} from "date-fns";
import {
  FiSearch,
  FiX,
  FiFilter,
  FiCalendar,
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiRefreshCw,
  FiLayers,
  FiEye,
  FiTrendingUp,
  FiUser,
  FiMenu,
} from "react-icons/fi";
import { LuListChecks, LuPalette, LuVideo, LuBuilding2, LuFolderKanban } from "react-icons/lu";
import { TbPencilHeart } from "react-icons/tb";

import { useGetTasksQuery } from "../../features/api/apiSlice";
import { getClients } from "../../features/clients/clientslice";
import { getUsers } from "../../features/users/userSlice";
import ClientBadge from "../../components/common/ClientBadge";
import SearchableDropdown from "../../components/common/SearchableDropdown";

// Helper for avatar URL extraction
const getUserAvatarUrl = (user) => {
  if (!user) return null;
  const url =
    user?.profile?.profileImage?.url ||
    (typeof user?.profile?.profileImage === "string" ? user.profile.profileImage : null) ||
    user?.profileImage?.url ||
    (typeof user?.profileImage === "string" ? user.profileImage : null) ||
    user?.avatar?.url ||
    (typeof user?.avatar === "string" ? user.avatar : null) ||
    user?.profilePic ||
    null;
  return url && typeof url === "string" && url.trim().length > 0 ? url : null;
};

// Format Date nicely
const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch (e) {
    return "—";
  }
};

// Calculate Total Productivity (accumulated worked time across task, statusHistory, subtasks, and live session)
const calculateTaskTotalProductivity = (task, currentNowMs = Date.now()) => {
  if (!task) return 0;

  let baseTime = Number(task.totalTrackedTime) || 0;
  let historyTime = 0;
  let hasOpenSession = false;
  let openSessionStart = null;

  if (Array.isArray(task.statusHistory) && task.statusHistory.length > 0) {
    task.statusHistory.forEach((h) => {
      const statusLower = (h.status || "").toLowerCase();
      const isProductive =
        statusLower.includes("progress") ||
        (h.status === "On Hold" && (h.reason === "Client Call" || h.reason === "Meeting"));

      if (!isProductive) return;

      if (h.duration && h.duration > 0) {
        historyTime += Number(h.duration);
      } else if (h.endTime && h.startTime) {
        const diff = new Date(h.endTime).getTime() - new Date(h.startTime).getTime();
        if (diff > 0) historyTime += diff;
      } else if (!h.endTime && h.startTime) {
        hasOpenSession = true;
        openSessionStart = new Date(h.startTime).getTime();
      }
    });
  }

  // Use the larger of baseTime or closed historyTime
  let totalMs = Math.max(baseTime, historyTime);

  // If there's an open in-progress session, add live elapsed time
  const statusLower = (task.status || "").toLowerCase();
  const isInProgress = statusLower.includes("progress") && !task.autoPaused;

  if (isInProgress) {
    let liveStart = openSessionStart;
    if (!liveStart && task.actualStartTime) {
      liveStart = new Date(task.actualStartTime).getTime();
    }
    if (liveStart && liveStart > 0 && liveStart < currentNowMs) {
      totalMs += Math.max(0, currentNowMs - liveStart);
    }
  }

  // Also accumulate subtasks' productivity if any
  if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
    task.subtasks.forEach((sub) => {
      let subBase = Number(sub.totalTrackedTime) || 0;
      let subHistory = 0;
      let subOpenStart = null;

      if (Array.isArray(sub.statusHistory)) {
        sub.statusHistory.forEach((sh) => {
          const sLower = (sh.status || "").toLowerCase();
          const isSubProd =
            sLower.includes("progress") ||
            (sh.status === "On Hold" && (sh.reason === "Client Call" || sh.reason === "Meeting"));
          if (!isSubProd) return;

          if (sh.duration && sh.duration > 0) subHistory += Number(sh.duration);
          else if (sh.endTime && sh.startTime) {
            const diff = new Date(sh.endTime).getTime() - new Date(sh.startTime).getTime();
            if (diff > 0) subHistory += diff;
          } else if (!sh.endTime && sh.startTime) {
            subOpenStart = new Date(sh.startTime).getTime();
          }
        });
      }

      let subTotal = Math.max(subBase, subHistory);
      const subStatusLower = (sub.status || "").toLowerCase();
      if (subStatusLower.includes("progress") && !sub.autoPaused) {
        const sLiveStart = subOpenStart || (sub.actualStartTime ? new Date(sub.actualStartTime).getTime() : 0);
        if (sLiveStart && sLiveStart > 0 && sLiveStart < currentNowMs) {
          subTotal += Math.max(0, currentNowMs - sLiveStart);
        }
      }
      totalMs += subTotal;
    });
  }

  return totalMs;
};

// Format ms into clean readable "Xh YYm"
const formatProductivity = (ms = 0) => {
  if (!ms || isNaN(ms) || ms <= 0) return "0h 00m";
  const totalSecs = Math.floor(ms / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
};

// Calculate Overdue Details (isOverdue, days, text)
const getOverdueInfo = (dueDate, status) => {
  if (!dueDate) return { isOverdue: false, days: 0, text: "" };
  const s = (status || "").toLowerCase();
  if (s === "completed" || s === "rejected") return { isOverdue: false, days: 0, text: "" };
  const d = new Date(dueDate);
  if (isNaN(d.getTime())) return { isOverdue: false, days: 0, text: "" };
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  if (d < now) {
    const days = Math.max(1, differenceInCalendarDays(now, d));
    const text = days === 1 ? "1 day overdue" : `${days} days overdue`;
    return { isOverdue: true, days, text };
  }
  return { isOverdue: false, days: 0, text: "" };
};

// Check if task is overdue
const isTaskOverdue = (dueDate, status) => {
  return getOverdueInfo(dueDate, status).isOverdue;
};

// Classify a department / role / designation string into a team.
// Cinema is checked first so "Video Editor" never lands in Designer.
const classifyTeamText = (text) => {
  const v = (text || "").toLowerCase().trim();
  if (!v) return null;
  if (/cinema|cinematog|video|shoot|camera|\beditor\b|\bediting\b/.test(v)) return "cinema";
  if (/graphic|design|\bui\b|\bux\b/.test(v)) return "designer";
  return null;
};

// Resolve the CURRENT hold reason (latest "On Hold" entry only — never a stale older one)
const textOrNull = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

const getLatestHoldReason = (item) => {
  if (!item) return null;
  if (Array.isArray(item.statusHistory)) {
    for (let i = item.statusHistory.length - 1; i >= 0; i--) {
      const h = item.statusHistory[i];
      if ((h?.status || "").toLowerCase() !== "on hold") continue;
      // Only the most recent hold entry counts
      const reason = textOrNull(h.reason) || textOrNull(h.comment);
      if (!reason) return null;
      const relatedTitle =
        h.relatedTaskId && typeof h.relatedTaskId === "object" ? textOrNull(h.relatedTaskId.title) : null;
      return relatedTitle && reason === "Another Task" ? `Another Task: ${relatedTitle}` : reason;
    }
  }
  return null;
};

const getTaskHoldReason = (task) => {
  if (!task) return null;
  const isOnHold = (s) => {
    const v = (s || "").toLowerCase();
    return v.includes("hold") || v.includes("pause");
  };

  // 1. Task itself on hold → its latest hold entry, then direct fields
  if (isOnHold(task.status)) {
    const r = getLatestHoldReason(task) || textOrNull(task.holdReason) || textOrNull(task.reason);
    if (r) return r;
  }

  // 2. Subtasks that are currently on hold
  if (Array.isArray(task.subtasks)) {
    for (const sub of task.subtasks) {
      if (!isOnHold(sub?.status)) continue;
      const r = getLatestHoldReason(sub) || textOrNull(sub.holdReason) || textOrNull(sub.reason);
      if (r) return r;
    }
  }

  return null;
};

// Calculate Approval & Review Details
const getTaskApprovalInfo = (task, currentNowMs = Date.now()) => {
  if (!task) return { type: "none" };

  const s = (task.status || "").toLowerCase();

  // 1. In Review -> Awaiting Approval
  if (s.includes("review")) {
    let reviewStart =
      task.reviewStartedAt ||
      task.lastReviewStartedAt ||
      (Array.isArray(task.reviewCycles) && task.reviewCycles.length > 0
        ? task.reviewCycles[task.reviewCycles.length - 1]?.startedAt
        : null);

    if (!reviewStart && Array.isArray(task.statusHistory)) {
      for (let i = task.statusHistory.length - 1; i >= 0; i--) {
        const h = task.statusHistory[i];
        if ((h?.status || "").toLowerCase().includes("review")) {
          reviewStart = h.startTime;
          break;
        }
      }
    }

    let waitingMs = Number(task.approvalWaitingMs) || 0;
    if (reviewStart) {
      const startMs = new Date(reviewStart).getTime();
      if (!isNaN(startMs) && startMs > 0 && startMs < currentNowMs) {
        waitingMs += Math.max(0, currentNowMs - startMs);
      }
    }

    return {
      type: "in_review",
      label: "Awaiting Approval",
      durationMs: waitingMs,
      startedAt: reviewStart,
    };
  }

  // 2. Completed -> Approved
  if (s === "completed") {
    let completedDate = task.completedAt || task.actualEndTime || null;
    if (Array.isArray(task.statusHistory)) {
      for (let i = task.statusHistory.length - 1; i >= 0; i--) {
        const h = task.statusHistory[i];
        if ((h?.status || "").toLowerCase() === "completed") {
          if (!completedDate) completedDate = h.startTime || h.endTime;
          break;
        }
      }
    }

    return {
      type: "approved",
      label: "Approved",
      completedAt: completedDate,
      durationMs: Number(task.approvalWaitingMs) || 0,
    };
  }

  // 3. Correction
  if (s.includes("correction")) {
    let reason = null;
    if (Array.isArray(task.correctionHistory) && task.correctionHistory.length > 0) {
      reason = task.correctionHistory[task.correctionHistory.length - 1]?.reason;
    }
    if (!reason && Array.isArray(task.statusHistory)) {
      for (let i = task.statusHistory.length - 1; i >= 0; i--) {
        const h = task.statusHistory[i];
        if ((h?.status || "").toLowerCase().includes("correction")) {
          reason = h.reason || h.comment;
          break;
        }
      }
    }
    return {
      type: "correction",
      label: "Correction Sent",
      reason: reason || null,
    };
  }

  // 4. Rejected
  if (s.includes("reject")) {
    let reason = null;
    if (Array.isArray(task.rejectionHistory) && task.rejectionHistory.length > 0) {
      reason = task.rejectionHistory[task.rejectionHistory.length - 1]?.reason;
    }
    return {
      type: "rejected",
      label: "Rejected",
      reason: reason || null,
    };
  }

  // 5. If has previous approval waiting time
  if (task.approvalWaitingMs && Number(task.approvalWaitingMs) > 0) {
    return {
      type: "historical",
      label: "Reviewed",
      durationMs: Number(task.approvalWaitingMs),
    };
  }

  return { type: "none" };
};

// Status badge styling
const getStatusBadgeStyle = (status) => {
  const s = (status || "not started").toLowerCase();
  if (s === "completed") {
    return {
      label: "Completed",
      classes: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
      dotClass: "bg-emerald-500",
      rowClass: "bg-emerald-50/50 hover:bg-emerald-50 dark:bg-emerald-950/15 dark:hover:bg-emerald-950/30",
    };
  }
  if (s.includes("progress")) {
    return {
      label: "In Progress",
      classes: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
      dotClass: "bg-blue-500 animate-pulse",
      rowClass: "bg-blue-50/50 hover:bg-blue-50 dark:bg-blue-950/15 dark:hover:bg-blue-950/30",
    };
  }
  if (s.includes("review")) {
    return {
      label: "In Review",
      classes: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
      dotClass: "bg-purple-500",
      rowClass: "bg-purple-50/50 hover:bg-purple-50 dark:bg-purple-950/15 dark:hover:bg-purple-950/30",
    };
  }
  if (s.includes("correction")) {
    return {
      label: "Correction",
      classes: "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border-orange-200 dark:border-orange-800/60",
      dotClass: "bg-orange-500",
      rowClass: "bg-orange-50/50 hover:bg-orange-50 dark:bg-orange-950/15 dark:hover:bg-orange-950/30",
    };
  }
  if (s.includes("hold") || s.includes("pause")) {
    return {
      label: "On Hold",
      classes: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
      dotClass: "bg-amber-500",
      rowClass: "bg-amber-50/50 hover:bg-amber-50 dark:bg-amber-950/15 dark:hover:bg-amber-950/30",
    };
  }
  if (s.includes("reject")) {
    return {
      label: "Rejected",
      classes: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
      dotClass: "bg-rose-500",
      rowClass: "bg-rose-50/50 hover:bg-rose-50 dark:bg-rose-950/15 dark:hover:bg-rose-950/30",
    };
  }
  return {
    label: status || "Not Started",
    classes: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    dotClass: "bg-slate-400",
  };
};

// Priority badge styling
const getPriorityBadgeStyle = (priority) => {
  const p = (priority || "medium").toLowerCase();
  if (p.includes("top")) {
    return {
      label: "Top High",
      level: 4,
      classes: "bg-gradient-to-r from-red-500 to-rose-600 text-white border-red-600 shadow-sm shadow-red-500/30",
      barOn: "bg-white",
      barOff: "bg-white/35",
      icon: null,
    };
  }
  if (p === "high") {
    return {
      label: "High",
      level: 3,
      classes: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300 border-orange-300 dark:border-orange-800/70",
      barOn: "bg-orange-500",
      barOff: "bg-orange-200 dark:bg-orange-900/60",
      icon: null,
    };
  }
  if (p === "medium") {
    return {
      label: "Medium",
      level: 2,
      classes: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-200 dark:border-sky-800/70",
      barOn: "bg-sky-500",
      barOff: "bg-sky-200 dark:bg-sky-900/60",
      icon: null,
    };
  }
  return {
    label: "Low",
    level: 1,
    classes: "bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    barOn: "bg-slate-500 dark:bg-slate-400",
    barOff: "bg-slate-200 dark:bg-slate-700",
    icon: null,
  };
};

// Priority pill: label only
const PriorityBadge = ({ priority }) => {
  const b = getPriorityBadgeStyle(priority);
  return (
    <span
      className={`inline-flex items-center px-2 py-px rounded-full text-[7.5px] font-black uppercase tracking-wider border whitespace-nowrap ${b.classes}`}
      title={`Priority: ${b.label}`}
    >
      {b.label}
    </span>
  );
};

const StatusOverview = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const outletContext = useOutletContext() || {};
  const setSidebarOpen = outletContext?.setSidebarOpen;

  // Active Tab: 'designer' | 'cinematographer'
  const [activeTab, setActiveTab] = useState("designer");

  // Filters state - Default date filter is "Today"
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [clientFilter, setClientFilter] = useState("All");
  const [creatorFilter, setCreatorFilter] = useState("All");
  const [assigneeFilter, setAssigneeFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("Today");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => new Date());

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // ── Single API call ──────────────────────────────────────────────
  // The date filter is applied on the server (created-time range), so only
  // the tasks needed for the selected range are downloaded.
  const selectedDayKey = format(selectedCalendarDate, "yyyy-MM-dd");
  const queryArgs = useMemo(() => {
    const args = { status_overview: "true" };
    const now = new Date();
    const range = (from, to) => {
      args.created_from = startOfDay(from).toISOString();
      args.created_to = endOfDay(to).toISOString();
    };
    if (dateFilter === "Today") range(now, now);
    else if (dateFilter === "Yesterday") range(subDays(now, 1), subDays(now, 1));
    else if (dateFilter === "Date" || dateFilter.startsWith("20")) {
      const [y, m, d] = selectedDayKey.split("-").map(Number);
      const day = new Date(y, m - 1, d);
      range(day, day);
    } else if (dateFilter === "Last 7 Days") range(subDays(now, 6), now);
    else if (dateFilter === "This Month") range(startOfMonth(now), endOfMonth(now));
    else if (dateFilter === "Overdue") {
      args.overdue = "true";
      args.due_before = startOfDay(now).toISOString();
    }
    return args;
  }, [dateFilter, selectedDayKey]);

  const {
    currentData: fullTasksData,
    isFetching: tasksFetching,
    isError: tasksError,
    refetch: refetchTasks,
  } = useGetTasksQuery(queryArgs, { refetchOnMountOrArgChange: 30 });

  // "All Time" has no date range → the full list is big. Fetch the newest
  // 300 tasks in parallel so the table paints fast, then swap in the full list.
  const isUnboundedRange = !queryArgs.created_from && !queryArgs.overdue;
  const { currentData: quickTasksData } = useGetTasksQuery(
    { ...queryArgs, limit: 300 },
    { skip: !isUnboundedRange, refetchOnMountOrArgChange: 30 }
  );

  const tasksData = fullTasksData ?? (isUnboundedRange ? quickTasksData : undefined);
  const loadingMoreTasks = isUnboundedRange && !fullTasksData && !!quickTasksData;

  // Redux state
  const { clients = [] } = useSelector((state) => state.clients || {});
  const { projects = [] } = useSelector((state) => state.projects || {});
  const { users = [] } = useSelector((state) => state.users || {});
  const { user: currentUser } = useSelector((state) => state.auth || {});

  // Determine if current user is Social Media Head
  const isSocialMediaHead = useMemo(() => {
    if (!currentUser) return false;
    const dept = (currentUser.department || currentUser.profile?.department || "").toLowerCase().trim();
    const role = (currentUser.role || "").toLowerCase().trim();
    if (dept.includes("executive") || role.includes("executive")) return false;
    return (
      dept.includes("social media head") ||
      dept.includes("smm head") ||
      role === "socialmediahead" ||
      role === "socialmediamanager"
    );
  }, [currentUser]);

  // Determine if current user is Social Media Executive
  const isSocialMediaExecutive = useMemo(() => {
    if (!currentUser) return false;
    const dept = (currentUser.department || currentUser.profile?.department || "").toLowerCase().trim();
    const role = (currentUser.role || "").toLowerCase().trim();
    const desig = (currentUser.designation || "").toLowerCase().trim();
    if (dept.includes("head") || role.includes("head")) return false;
    return (
      dept.includes("social media executive") ||
      dept === "social media executive" ||
      (dept.includes("social") && dept.includes("executive")) ||
      (role.includes("social") && role.includes("executive")) ||
      desig.includes("social media executive") ||
      (dept.includes("smm") && dept.includes("executive"))
    );
  }, [currentUser]);

  const currentUserId = useMemo(() => {
    return String(currentUser?._id || currentUser?.id || "");
  }, [currentUser]);

  // Determine current base path for routing
  const basePath = useMemo(() => {
    const parts = (location.pathname || "").split("/").filter(Boolean);
    return parts[0] || "admin";
  }, [location.pathname]);

  // Maps for fast lookups
  const clientsMap = useMemo(() => {
    const m = new Map();
    (clients || []).forEach((c) => {
      if (c?._id) m.set(String(c._id), c);
      if (c?.id) m.set(String(c.id), c);
    });
    return m;
  }, [clients]);

  const projectsMap = useMemo(() => {
    const m = new Map();
    (projects || []).forEach((p) => {
      if (p?._id) m.set(String(p._id), p);
      if (p?.id) m.set(String(p.id), p);
    });
    return m;
  }, [projects]);

  const usersMap = useMemo(() => {
    const m = new Map();
    (users || []).forEach((u) => {
      if (u?._id) m.set(String(u._id), u);
      if (u?.id) m.set(String(u.id), u);
      if (u?.name) m.set(u.name.trim().toLowerCase(), u);
    });
    return m;
  }, [users]);

  // Set of inactive client identifiers (companyName lowercase, name lowercase, _id, id)
  const inactiveClientIdentSet = useMemo(() => {
    const set = new Set();
    (clients || []).forEach((c) => {
      if (!c) return;
      if ((c?.status || "Active").toLowerCase() === "inactive") {
        if (c?.companyName) set.add(c.companyName.trim().toLowerCase());
        if (c?.name) set.add(c.name.trim().toLowerCase());
        if (c?._id) set.add(String(c._id));
        if (c?.id) set.add(String(c.id));
      }
    });
    return set;
  }, [clients]);

  // Helper to check if a client is inactive
  const isClientInactive = useCallback(
    (c) => {
      if (!c) return false;
      if ((c.status || "").toLowerCase() === "inactive") return true;
      const cId = String(c._id || c.id || "");
      if (cId && inactiveClientIdentSet.has(cId)) return true;
      const cName = (c.companyName || c.name || "").trim().toLowerCase();
      if (cName && inactiveClientIdentSet.has(cName)) return true;
      return false;
    },
    [inactiveClientIdentSet]
  );

  // Set of relieved/inactive user identifiers (lowercase name, _id, id, email)
  const relievedUserIdentSet = useMemo(() => {
    const set = new Set();
    (users || []).forEach((u) => {
      if (!u) return;
      const empStatus = (u.employmentStatus || "").toLowerCase().trim();
      const accStatus = (u.accountStatus || "").toLowerCase().trim();
      const status = (u.status || "").toLowerCase().trim();
      if (empStatus === "relieved" || accStatus === "inactive" || status === "relieved") {
        if (u.name) set.add(u.name.trim().toLowerCase());
        if (u.email) set.add(u.email.trim().toLowerCase());
        if (u._id) set.add(String(u._id));
        if (u.id) set.add(String(u.id));
      }
    });
    return set;
  }, [users]);

  // Helper to check if a user is relieved / inactive
  const isUserRelieved = useCallback(
    (userRef) => {
      if (!userRef) return false;
      const uId = String(userRef._id || userRef.id || userRef || "");
      if (uId && relievedUserIdentSet.has(uId)) return true;
      const uName = (userRef.name || "").trim().toLowerCase();
      if (uName && relievedUserIdentSet.has(uName)) return true;
      const uEmail = (userRef.email || "").trim().toLowerCase();
      if (uEmail && relievedUserIdentSet.has(uEmail)) return true;
      const empStatus = (userRef.employmentStatus || "").toLowerCase().trim();
      const accStatus = (userRef.accountStatus || "").toLowerCase().trim();
      const status = (userRef.status || "").toLowerCase().trim();
      return empStatus === "relieved" || accStatus === "inactive" || status === "relieved";
    },
    [relievedUserIdentSet]
  );

  // Set of Chennai client IDs & names for Social Media Head filtering
  const { chennaiClientIdSet, chennaiClientNameSet } = useMemo(() => {
    const idSet = new Set();
    const nameSet = new Set();
    (clients || []).forEach((c) => {
      if (!c) return;
      if (isClientInactive(c)) return;
      const b = (c.branch || "").trim().toLowerCase();
      // For Social Media Head, clients from /api/clients are already Chennai branch; otherwise check branch === 'chennai'
      if (b === "chennai" || isSocialMediaHead) {
        if (c._id) idSet.add(String(c._id));
        if (c.id) idSet.add(String(c.id));
        const name = (c.companyName || c.name || "").trim().toLowerCase();
        if (name) nameSet.add(name);
      }
    });
    return { chennaiClientIdSet: idSet, chennaiClientNameSet: nameSet };
  }, [clients, isSocialMediaHead, isClientInactive]);

  // Robust helper to resolve client for ANY task
  const getTaskClient = useCallback(
    (t) => {
      if (!t) return null;
      let resolved = null;

      // 1. Direct populated client on task
      if (t.client && typeof t.client === "object" && (t.client.companyName || t.client.name)) {
        const cId = String(t.client._id || t.client.id || "");
        const fromMap = cId ? clientsMap.get(cId) : null;
        resolved = fromMap
          ? { ...fromMap, ...t.client, branch: t.client.branch || fromMap.branch }
          : t.client;
      }
      // 2. Client on populated project
      if (!resolved && t.project && typeof t.project === "object") {
        if (
          t.project.client &&
          typeof t.project.client === "object" &&
          (t.project.client.companyName || t.project.client.name)
        ) {
          const cId = String(t.project.client._id || t.project.client.id || "");
          const fromMap = cId ? clientsMap.get(cId) : null;
          resolved = fromMap
            ? { ...fromMap, ...t.project.client, branch: t.project.client.branch || fromMap.branch }
            : t.project.client;
        } else if (t.project.client) {
          const c = clientsMap.get(String(t.project.client?._id || t.project.client));
          if (c) resolved = c;
        }
      }
      // 3. Client ID string on task
      if (!resolved && t.client) {
        const cId = typeof t.client === "object" ? t.client._id || t.client.id : t.client;
        const c = clientsMap.get(String(cId));
        if (c) resolved = c;
      }
      // 4. Project ID lookup in projectsMap
      if (!resolved && t.project) {
        const pId = typeof t.project === "object" ? t.project._id || t.project.id : t.project;
        const p = projectsMap.get(String(pId));
        if (p?.client) {
          const c =
            typeof p.client === "object"
              ? p.client
              : clientsMap.get(String(p.client?._id || p.client));
          if (c) resolved = c;
        }
      }
      // 5. Check subtasks client
      if (!resolved && Array.isArray(t.subtasks)) {
        for (const sub of t.subtasks) {
          if (sub?.client) {
            const subCId = String(sub.client?._id || sub.client?.id || sub.client || "");
            const fromMap = subCId ? clientsMap.get(subCId) : null;
            const subC =
              typeof sub.client === "object" && (sub.client.companyName || sub.client.name)
                ? (fromMap ? { ...fromMap, ...sub.client, branch: sub.client.branch || fromMap.branch } : sub.client)
                : fromMap;
            if (subC) {
              resolved = subC;
              break;
            }
          }
        }
      }
      // 6. Project fallback (if no direct client entity exists, use project name)
      if (!resolved) {
        const pId = typeof t.project === "object" ? t.project?._id : t.project;
        const projObj = (typeof t.project === "object" ? t.project : null) || projectsMap.get(String(pId));
        if (projObj?.name) {
          resolved = { companyName: projObj.name, name: projObj.name, isProjectFallback: true };
        }
      }
      return resolved;
    },
    [clientsMap, projectsMap]
  );

  // Helper to check if task belongs to a Chennai branch client
  const isTaskFromChennaiClient = useCallback(
    (t) => {
      if (!t) return false;
      const client = getTaskClient(t);
      if (!client) return false;
      if (client.isProjectFallback) return false;

      // 1. Direct branch property on resolved client
      const b = (client.branch || "").trim().toLowerCase();
      if (b === "chennai") return true;
      if (b && b !== "chennai") return false;

      // 2. Client ID match in chennaiClientIdSet or clientsMap
      const cId = String(client._id || client.id || "");
      if (cId) {
        if (chennaiClientIdSet.has(cId)) return true;
        const mapped = clientsMap.get(cId);
        if (mapped) {
          const mb = (mapped.branch || "").trim().toLowerCase();
          if (mb === "chennai") return true;
          if (mb && mb !== "chennai") return false;
          if (isSocialMediaHead) return true;
        }
      }

      // 3. Client Name match
      const cName = (client.companyName || client.name || "").trim().toLowerCase();
      if (cName && chennaiClientNameSet.has(cName)) return true;

      // 4. Project's client check
      if (t.project) {
        const pId = typeof t.project === "object" ? t.project?._id : t.project;
        const proj = (typeof t.project === "object" ? t.project : null) || projectsMap.get(String(pId));
        if (proj?.client) {
          const projCId = String(proj.client?._id || proj.client?.id || proj.client);
          if (chennaiClientIdSet.has(projCId)) return true;
          const projCObj = typeof proj.client === "object" ? proj.client : clientsMap.get(projCId);
          if (projCObj) {
            const pb = (projCObj.branch || "").trim().toLowerCase();
            if (pb === "chennai") return true;
            if (pb && pb !== "chennai") return false;
            if (isSocialMediaHead) return true;
          }
        }
      }

      return false;
    },
    [getTaskClient, chennaiClientIdSet, chennaiClientNameSet, clientsMap, projectsMap, isSocialMediaHead]
  );

  // Helper to resolve creator object for any task
  const getTaskCreator = useCallback(
    (t) => {
      if (!t) return null;
      const creatorRaw = typeof t.createdBy === "object" ? t.createdBy : null;
      const cId = String(creatorRaw?._id || creatorRaw?.id || t.createdBy || "");
      let creatorFromMap = cId ? usersMap.get(cId) : null;
      if (!creatorFromMap) {
        const cName = (creatorRaw?.name || t.createdByName || "").trim().toLowerCase();
        if (cName) creatorFromMap = usersMap.get(cName);
      }
      return creatorFromMap
        ? { ...creatorRaw, ...creatorFromMap }
        : creatorRaw || creatorFromMap || (t.createdByName ? { name: t.createdByName } : null);
    },
    [usersMap]
  );

  // Helper to check if task was created by the logged-in user
  const isTaskCreatedByCurrentUser = useCallback(
    (t) => {
      if (!t || !currentUserId) return false;
      const creatorRaw = typeof t.createdBy === "object" ? t.createdBy?._id || t.createdBy?.id : t.createdBy;
      const creatorId = String(creatorRaw || "");
      if (creatorId && creatorId === currentUserId) return true;

      const creatorObj = getTaskCreator(t);
      const mappedCreatorId = String(creatorObj?._id || creatorObj?.id || "");
      if (mappedCreatorId && mappedCreatorId === currentUserId) return true;

      return false;
    },
    [currentUserId, getTaskCreator]
  );

  // Initial fetch — load clients/users only if not already in the store
  useEffect(() => {
    if (!clients || clients.length === 0) dispatch(getClients());
    if (!users || users.length === 0) dispatch(getUsers());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const handleRefresh = () => {
    refetchTasks();
    dispatch(getClients());
    dispatch(getUsers());
  };

  // Tasks for the selected date range (role scoping is also enforced by the backend)
  const allTasks = useMemo(() => {
    const list = Array.isArray(tasksData) ? tasksData : [];
    if (isSocialMediaExecutive) {
      return list.filter((t) => isTaskCreatedByCurrentUser(t));
    }
    if (isSocialMediaHead) {
      return list.filter((t) => isTaskFromChennaiClient(t));
    }
    return list;
  }, [
    tasksData,
    isSocialMediaExecutive,
    isTaskCreatedByCurrentUser,
    isSocialMediaHead,
    isTaskFromChennaiClient,
  ]);

  // Show skeleton while the data for the current filter has not arrived yet
  const tasksLoading = tasksFetching && !tasksData;

  // Helper to resolve assignee object for any task (checking top-level and subtasks)
  const getTaskAssignee = useCallback(
    (t) => {
      if (!t) return null;
      const assigneeRaw = typeof t.assignedTo === "object" ? t.assignedTo : null;
      const assigneeFromMap = usersMap.get(String(assigneeRaw?._id || t.assignedTo));
      let assigneeObj = assigneeFromMap
        ? { ...assigneeRaw, ...assigneeFromMap }
        : assigneeRaw || assigneeFromMap;

      // If task unassigned at top level, check subtasks
      if (!assigneeObj && Array.isArray(t.subtasks)) {
        for (const sub of t.subtasks) {
          if (sub?.assignedTo) {
            const subRaw = typeof sub.assignedTo === "object" ? sub.assignedTo : null;
            const subFromMap = usersMap.get(String(subRaw?._id || sub.assignedTo));
            assigneeObj = subFromMap
              ? { ...subRaw, ...subFromMap }
              : subRaw || subFromMap;
            if (assigneeObj) break;
          }
        }
      }
      return assigneeObj || null;
    },
    [usersMap]
  );

  // Resolve which team (designer / cinema) a user belongs to, using their
  // department first, then role, then designation.
  const getUserTeam = useCallback(
    (userRef) => {
      if (!userRef) return null;
      const raw = typeof userRef === "object" ? userRef : null;
      const uId = raw ? raw._id || raw.id : userRef;
      const fromMap = uId ? usersMap.get(String(uId)) : null;
      const user = fromMap ? { ...(raw || {}), ...fromMap } : raw;
      if (!user) return null;
      return (
        classifyTeamText(user.department || user.profile?.department) ||
        classifyTeamText(user.role) ||
        classifyTeamText(user.designation)
      );
    },
    [usersMap]
  );

  // Categorize task into Graphic Designer and Cinematographer collections
  const { allDesignerTasks, allCinematographerTasks } = useMemo(() => {
    const designers = [];
    const cinematographers = [];
    const seenDesignerIds = new Set();
    const seenCinemaIds = new Set();

    (allTasks || []).forEach((t) => {
      if (!t || !t._id) return;
      const tid = String(t._id);

      const ct = (t.contentType || "").toUpperCase().trim();
      const taskType = (t.type || "").toUpperCase().trim();
      const wtUpper = (t.workType || "").toUpperCase().trim();

      // Exclude MOM (Minutes of Meeting) content type tasks from Status Overview
      if (
        ct === "MOM" ||
        ct.includes("MOM") ||
        taskType === "MOM" ||
        taskType.includes("MOM") ||
        wtUpper === "MOM" ||
        wtUpper.includes("MOM")
      ) {
        return;
      }

      // Classification is strictly by ASSIGNEE department:
      //  - Graphic Designer assignee  -> "All Designer Tasks"
      //  - Cinematographer assignee   -> "All Cinematographer Tasks"
      // Subtask assignees are considered too. Only when no assignee can be
      // classified (e.g. unassigned) do we fall back to the task department.
      let isGD = false;
      let isCinema = false;

      const mainTeam = getUserTeam(t.assignedTo);
      if (mainTeam === "designer") isGD = true;
      if (mainTeam === "cinema") isCinema = true;

      if (Array.isArray(t.subtasks)) {
        for (const sub of t.subtasks) {
          const subTeam = getUserTeam(sub?.assignedTo);
          if (subTeam === "designer") isGD = true;
          if (subTeam === "cinema") isCinema = true;
        }
      }

      if (!isGD && !isCinema) {
        const deptTeam = classifyTeamText(t.department);
        if (deptTeam === "designer") isGD = true;
        if (deptTeam === "cinema") isCinema = true;
      }

      if (isGD && !seenDesignerIds.has(tid)) {
        seenDesignerIds.add(tid);
        designers.push(t);
      }
      if (isCinema && !seenCinemaIds.has(tid)) {
        seenCinemaIds.add(tid);
        cinematographers.push(t);
      }
    });

    return {
      allDesignerTasks: designers,
      allCinematographerTasks: cinematographers,
    };
  }, [allTasks, getUserTeam]);

  // Current tab active task pool
  const currentTabPool = useMemo(() => {
    return activeTab === "designer" ? allDesignerTasks : allCinematographerTasks;
  }, [activeTab, allDesignerTasks, allCinematographerTasks]);

  // Unique client options for filter (combining all available clients + tasks' clients, strictly excluding inactive clients)
  const clientFilterOptions = useMemo(() => {
    const map = new Map();

    // 1. All active clients registered in the system (filtered for Social Media Head / Executive)
    if (!isSocialMediaExecutive) {
      (clients || []).forEach((c) => {
        if (isClientInactive(c)) return;
        if (isSocialMediaHead) {
          const b = (c?.branch || "").trim().toLowerCase();
          if (b && b !== "chennai") return;
        }
        const name = c?.companyName || c?.name;
        if (name && name.trim()) {
          if (inactiveClientIdentSet.has(name.trim().toLowerCase())) return;
          map.set(name.trim().toLowerCase(), name.trim());
        }
      });
    }

    // 2. Any active clients referenced in current tasks pool
    currentTabPool.forEach((t) => {
      if (isSocialMediaExecutive && !isTaskCreatedByCurrentUser(t)) return;
      if (isSocialMediaHead && !isTaskFromChennaiClient(t)) return;
      const c = getTaskClient(t);
      if (isClientInactive(c)) return;
      const name = c?.companyName || c?.name;
      if (name && name.trim()) {
        if (inactiveClientIdentSet.has(name.trim().toLowerCase())) return;
        map.set(name.trim().toLowerCase(), name.trim());
      }
    });

    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [
    clients,
    currentTabPool,
    getTaskClient,
    isClientInactive,
    inactiveClientIdentSet,
    isSocialMediaHead,
    isSocialMediaExecutive,
    isTaskFromChennaiClient,
    isTaskCreatedByCurrentUser,
  ]);

  // Unique creator options for filter (from current task pool, strictly excluding relieved creators)
  const creatorFilterOptions = useMemo(() => {
    const map = new Map();
    currentTabPool.forEach((t) => {
      const creator = getTaskCreator(t);
      if (creator && isUserRelieved(creator)) return;
      const name = creator?.name?.trim();
      if (name) {
        if (relievedUserIdentSet.has(name.toLowerCase())) return;
        map.set(name.toLowerCase(), name);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [currentTabPool, getTaskCreator, isUserRelieved, relievedUserIdentSet]);

  // Auto-reset filters if active selection was an inactive client or relieved creator
  useEffect(() => {
    if (clientFilter !== "All" && inactiveClientIdentSet.has(clientFilter.trim().toLowerCase())) {
      setClientFilter("All");
    }
  }, [clientFilter, inactiveClientIdentSet]);

  useEffect(() => {
    if (creatorFilter !== "All" && relievedUserIdentSet.has(creatorFilter.trim().toLowerCase())) {
      setCreatorFilter("All");
    }
  }, [creatorFilter, relievedUserIdentSet]);

  // Unique assignee options for filter (from current task pool and subtasks)
  const assigneeFilterOptions = useMemo(() => {
    const map = new Map();
    currentTabPool.forEach((t) => {
      const assignee = getTaskAssignee(t);
      const name = assignee?.name?.trim();
      if (name) {
        map.set(name.toLowerCase(), name);
      }
      if (Array.isArray(t.subtasks)) {
        t.subtasks.forEach((sub) => {
          if (sub?.assignedTo) {
            const subRaw = typeof sub.assignedTo === "object" ? sub.assignedTo : null;
            const subFromMap = usersMap.get(String(subRaw?._id || sub.assignedTo));
            const subObj = subFromMap ? { ...subRaw, ...subFromMap } : subRaw || subFromMap;
            const subName = subObj?.name?.trim();
            if (subName) {
              map.set(subName.toLowerCase(), subName);
            }
          }
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [currentTabPool, getTaskAssignee, usersMap]);

  // Filter tasks based on search, status, priority, client, and date
  const filteredTasks = useMemo(() => {
    return currentTabPool.filter((t) => {
      // Exclude MOM (Minutes of Meeting) content type tasks
      const ctUpper = (t.contentType || "").toUpperCase().trim();
      const typeUpper = (t.type || "").toUpperCase().trim();
      const wtUpper = (t.workType || "").toUpperCase().trim();
      if (
        ctUpper === "MOM" ||
        ctUpper.includes("MOM") ||
        typeUpper === "MOM" ||
        typeUpper.includes("MOM") ||
        wtUpper === "MOM" ||
        wtUpper.includes("MOM")
      ) {
        return false;
      }

      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const title = (t.title || "").toLowerCase();
        const client = getTaskClient(t);
        const clientName = (client?.companyName || client?.name || "").toLowerCase();
        const createdByName = (getTaskCreator(t)?.name || "").toLowerCase();
        const assigneeName = (getTaskAssignee(t)?.name || "").toLowerCase();
        const subAssigneeMatch =
          Array.isArray(t.subtasks) &&
          t.subtasks.some((sub) => {
            if (!sub?.assignedTo) return false;
            const subRaw = typeof sub.assignedTo === "object" ? sub.assignedTo : null;
            const subObj = usersMap.get(String(subRaw?._id || sub.assignedTo)) || subRaw;
            return (subObj?.name || "").toLowerCase().includes(q);
          });

        const match =
          title.includes(q) ||
          clientName.includes(q) ||
          createdByName.includes(q) ||
          assigneeName.includes(q) ||
          subAssigneeMatch;
        if (!match) return false;
      }

      // 2. Status Filter
      if (statusFilter !== "All") {
        const s = (t.status || "Not Started").toLowerCase();
        const sf = statusFilter.toLowerCase();
        if (sf === "in review") {
          if (!s.includes("review")) return false;
        } else if (sf === "correction") {
          if (!s.includes("correction")) return false;
        } else if (sf === "rejected") {
          if (!s.includes("reject")) return false;
        } else if (sf === "in progress") {
          if (!s.includes("progress")) return false;
        } else if (sf === "on hold") {
          if (!s.includes("hold") && !s.includes("pause")) return false;
        } else if (sf === "completed") {
          if (s !== "completed") return false;
        } else if (sf === "not started") {
          if (s !== "not started" && s !== "pending") return false;
        } else if (s !== sf) {
          return false;
        }
      }

      // 3. Priority Filter
      if (priorityFilter !== "All") {
        const p = (t.priority || "Medium").toLowerCase();
        const pf = priorityFilter.toLowerCase();
        if (p !== pf) return false;
      }

      // 4. Client Filter
      if (clientFilter !== "All") {
        const client = getTaskClient(t);
        const clientName = client?.companyName || client?.name || "";
        if (clientName.toLowerCase() !== clientFilter.toLowerCase()) return false;
      }

      // 5. Creator Filter
      if (creatorFilter !== "All") {
        const creator = getTaskCreator(t);
        const name = creator?.name?.trim() || "";
        if (name.toLowerCase() !== creatorFilter.toLowerCase()) return false;
      }

      // 6. Assignee Filter
      if (assigneeFilter !== "All") {
        const assignee = getTaskAssignee(t);
        const mainName = assignee?.name?.trim() || "";
        const filterLower = assigneeFilter.toLowerCase();
        let matches = mainName.toLowerCase() === filterLower;

        if (!matches && Array.isArray(t.subtasks)) {
          matches = t.subtasks.some((sub) => {
            const subRaw = typeof sub.assignedTo === "object" ? sub.assignedTo : null;
            const subFromMap = usersMap.get(String(subRaw?._id || sub.assignedTo));
            const subObj = subFromMap ? { ...subRaw, ...subFromMap } : subRaw || subFromMap;
            return (subObj?.name?.trim() || "").toLowerCase() === filterLower;
          });
        }

        if (!matches) return false;
      }

      // 7. Date Filter (Calendar-wise & Presets)
      if (dateFilter !== "All Time") {
        // Date filters are based strictly on the task's CREATED time
        const createdRaw = t.createdAt ? new Date(t.createdAt) : null;
        const createdDate = createdRaw && !isNaN(createdRaw.getTime()) ? createdRaw : null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (dateFilter === "Today") {
          return !!createdDate && isSameDay(createdDate, today);
        } else if (dateFilter === "Yesterday") {
          return !!createdDate && isSameDay(createdDate, subDays(today, 1));
        } else if (dateFilter === "Date" || dateFilter.startsWith("20")) {
          return !!createdDate && isSameDay(createdDate, selectedCalendarDate);
        } else if (dateFilter === "Last 7 Days") {
          // Today + previous 6 days
          return (
            !!createdDate &&
            !isBefore(createdDate, startOfDay(subDays(today, 6))) &&
            !isAfter(createdDate, endOfDay(today))
          );
        } else if (dateFilter === "This Month") {
          return (
            !!createdDate &&
            createdDate.getMonth() === today.getMonth() &&
            createdDate.getFullYear() === today.getFullYear()
          );
        } else if (dateFilter === "Overdue") {
          if (!isTaskOverdue(t.dueDate, t.status)) return false;
        }
      }

      return true;
    });
  }, [
    currentTabPool,
    searchQuery,
    statusFilter,
    priorityFilter,
    clientFilter,
    creatorFilter,
    assigneeFilter,
    dateFilter,
    selectedCalendarDate,
    getTaskClient,
    getTaskCreator,
    getTaskAssignee,
    usersMap,
  ]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    searchQuery,
    statusFilter,
    priorityFilter,
    clientFilter,
    creatorFilter,
    assigneeFilter,
    dateFilter,
    selectedCalendarDate,
  ]);

  // Paginated tasks
  const paginatedTasks = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredTasks.slice(start, start + itemsPerPage);
  }, [filteredTasks, currentPage, itemsPerPage]);

  // Live ticker for Total Productivity of currently visible tasks
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const hasInProgress = paginatedTasks.some((t) => {
      const s = (t.status || "").toLowerCase();
      return (s.includes("progress") && !t.autoPaused) || s.includes("review");
    });

    if (!hasInProgress) return;

    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 4000);

    return () => clearInterval(interval);
  }, [paginatedTasks]);

  const totalPages = Math.ceil(filteredTasks.length / itemsPerPage) || 1;

  // Keep current page in range when the result set shrinks (e.g. after refresh)
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  // Navigate to task board
  const handleViewTaskInBoard = (task) => {
    const client = getTaskClient(task);
    const clientId = client?._id || client?.id || "";
    const projectId =
      typeof task.project === "object"
        ? task.project?._id || task.project?.id
        : task.project || "";

    const targetSubPath = activeTab === "designer" ? "designer-tasks" : "cinematographer-tasks";
    let url = `/${basePath}/${targetSubPath}`;
    const params = new URLSearchParams();
    if (clientId) params.set("clientId", clientId);
    if (projectId) params.set("projectId", projectId);
    const qs = params.toString();
    if (qs) url += `?${qs}`;

    navigate(url);
  };

  return (
    <div className="p-4  space-y-6 max-w-8xl mx-auto">
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#111827]">
        <div className="flex items-center gap-3">
          {setSidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-2xs cursor-pointer shrink-0"
              title="Open Sidebar"
            >
              <FiMenu size={18} />
            </button>
          )}
          <div className="w-12 h-12 rounded-md bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-500/20 shadow-2xs">
            <LuListChecks size={24} />
          </div>
          <div>
            <h1 className="text-lg   font-medium text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              Status Overview
            </h1>
            <p className="text-[11px]  text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              {isSocialMediaHead
                ? "Live status tracking of Designer & Cinematographer tasks (Chennai Branch)"
                : isSocialMediaExecutive
                ? "Live status tracking of your created Designer & Cinematographer tasks"
                : "Live status tracking of all Designer and Cinematographer tasks across all clients"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={tasksFetching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
            title="Refresh Tasks"
          >
            <FiRefreshCw size={13} className={tasksFetching ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* COMPACT TABS & CALENDAR NAVIGATOR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Compact Tabs */}
        <div className="inline-flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#131926] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs w-fit">
          {/* Tab 1: All Designer Tasks */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("designer");
              setCurrentPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
              activeTab === "designer"
                ? "bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-indigo-400 shadow-xs border border-indigo-100 dark:border-indigo-500/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/40"
            }`}
          >
            <div
              className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                activeTab === "designer"
                  ? "bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <TbPencilHeart size={13} />
            </div>
            <span>All Designer Tasks</span>
          </button>

          {/* Tab 2: All Cinematographer Tasks */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("cinematographer");
              setCurrentPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
              activeTab === "cinematographer"
                ? "bg-white dark:bg-[#1e293b] text-amber-600 dark:text-amber-400 shadow-xs border border-amber-100 dark:border-amber-500/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/40"
            }`}
          >
            <div
              className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                activeTab === "cinematographer"
                  ? "bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400"
                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <LuVideo size={13} />
            </div>
            <span>All Cinematographer Tasks</span>
          </button>
        </div>

        {/* CALENDAR-WISE DATE NAVIGATOR & PICKER */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Quick Preset Pills */}
          <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-[#131926] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs text-[10.5px] font-bold">
            <button
              type="button"
              onClick={() => {
                setSelectedCalendarDate(new Date());
                setDateFilter("Today");
              }}
              className={`px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                dateFilter === "Today"
                  ? "bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-indigo-400 shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCalendarDate(subDays(new Date(), 1));
                setDateFilter("Yesterday");
              }}
              className={`px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                dateFilter === "Yesterday"
                  ? "bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-indigo-400 shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => setDateFilter("All Time")}
              className={`px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                dateFilter === "All Time"
                  ? "bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-indigo-400 shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              All Time
            </button>
          </div>

          {/* Stepper with Interactive Calendar Picker */}
          <div className="flex items-center bg-white dark:bg-[#111827] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden h-8">
            <button
              type="button"
              onClick={() => {
                const prev = subDays(selectedCalendarDate, 1);
                setSelectedCalendarDate(prev);
                setDateFilter(isToday(prev) ? "Today" : isYesterday(prev) ? "Yesterday" : "Date");
              }}
              className="h-full px-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors border-r border-slate-200 dark:border-slate-800 cursor-pointer"
              title="Previous Day"
            >
              <FiChevronLeft size={13} />
            </button>

            <label className="relative flex items-center gap-1.5 px-2.5 h-full cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-[10.5px] font-bold text-slate-800 dark:text-slate-100 select-none">
              <FiCalendar className="text-indigo-500 dark:text-indigo-400 shrink-0" size={12} />
              <span className="min-w-[80px] text-center font-bold">
                {["All Time", "Last 7 Days", "This Month", "Overdue"].includes(dateFilter)
                  ? dateFilter
                  : isToday(selectedCalendarDate)
                  ? `Today (${format(selectedCalendarDate, "dd MMM")})`
                  : isYesterday(selectedCalendarDate)
                  ? `Yesterday (${format(selectedCalendarDate, "dd MMM")})`
                  : format(selectedCalendarDate, "dd MMM yyyy")}
              </span>
              <FiChevronDown className="text-slate-400 shrink-0" size={11} />
              <input
                type="date"
                value={format(selectedCalendarDate, "yyyy-MM-dd")}
                onChange={(e) => {
                  if (e.target.value) {
                    const [y, m, d] = e.target.value.split("-").map(Number);
                    const newD = new Date(y, m - 1, d);
                    setSelectedCalendarDate(newD);
                    setDateFilter(isToday(newD) ? "Today" : isYesterday(newD) ? "Yesterday" : "Date");
                  }
                }}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                const next = addDays(selectedCalendarDate, 1);
                setSelectedCalendarDate(next);
                setDateFilter(isToday(next) ? "Today" : isYesterday(next) ? "Yesterday" : "Date");
              }}
              className="h-full px-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors border-l border-slate-200 dark:border-slate-800 cursor-pointer"
              title="Next Day"
            >
              <FiChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="bg-white dark:bg-[#111827] space-y-2.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by task name, client, creator, or assignee..."
              className="w-full h-9 pl-9 pr-8 text-[11px] bg-slate-50 dark:bg-[#0f172a] text-slate-800 dark:text-slate-100 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-600 transition-all placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
              >
                <FiX size={13} />
              </button>
            )}
          </div>

          {/* Filters Row */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Client Filter (Searchable) */}
            <SearchableDropdown
              value={clientFilter}
              onChange={(val) => setClientFilter(val)}
              options={clientFilterOptions}
              allLabel={`All Clients (${clientFilterOptions.length})`}
              placeholder="Client"
              searchPlaceholder="Search client..."
              menuWidth="w-60"
              buttonClassName="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-2xs flex items-center justify-between gap-2 min-w-[130px]"
            />

            {/* Created By Filter (Searchable) */}
            <SearchableDropdown
              value={creatorFilter}
              onChange={(val) => setCreatorFilter(val)}
              options={creatorFilterOptions}
              allLabel={`All Creators (${creatorFilterOptions.length})`}
              placeholder="Created By"
              searchPlaceholder="Search creator..."
              menuWidth="w-56"
              buttonClassName="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-2xs flex items-center justify-between gap-2 min-w-[130px]"
            />

            {/* Assignee Filter (Searchable) */}
            <SearchableDropdown
              value={assigneeFilter}
              onChange={(val) => setAssigneeFilter(val)}
              options={assigneeFilterOptions}
              allLabel={`All Assignees (${assigneeFilterOptions.length})`}
              placeholder="Assignee"
              searchPlaceholder="Search assignee..."
              menuWidth="w-56"
              buttonClassName="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-2xs flex items-center justify-between gap-2 min-w-[130px]"
            />

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 cursor-pointer shadow-2xs"
            >
              <option value="All">All Statuses</option>
              <option value="In Progress">In Progress</option>
              <option value="In Review">In Review</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
              <option value="Not Started">Not Started / Pending</option>
              <option value="Correction">Correction</option>
              <option value="Rejected">Rejected</option>
            </select>

            {/* Priority Filter */}
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 cursor-pointer shadow-2xs"
            >
              <option value="All">All Priorities</option>
              <option value="Top High">🔥 Top High</option>
              <option value="High">⚡ High</option>
              <option value="Medium">🔷 Medium</option>
              <option value="Low">🟢 Low</option>
            </select>

            {/* Date Filter Dropdown */}
            <select
              value={
                ["Today", "Yesterday", "Last 7 Days", "This Month", "Overdue", "All Time"].includes(
                  dateFilter
                )
                  ? dateFilter
                  : "Date"
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === "Today") {
                  setSelectedCalendarDate(new Date());
                  setDateFilter("Today");
                } else if (val === "Yesterday") {
                  setSelectedCalendarDate(subDays(new Date(), 1));
                  setDateFilter("Yesterday");
                } else {
                  setDateFilter(val);
                }
              }}
              className="h-9 px-2.5 text-[10.5px] font-bold bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 cursor-pointer shadow-2xs"
            >
              <option value="Today">Today (Default)</option>
              <option value="Yesterday">Yesterday</option>
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="This Month">This Month</option>
              <option value="Overdue">⚠️ Overdue</option>
              <option value="All Time">All Time</option>
              {!["Today", "Yesterday", "Last 7 Days", "This Month", "Overdue", "All Time"].includes(
                dateFilter
              ) && (
                <option value="Date">
                  Custom ({format(selectedCalendarDate, "dd MMM yyyy")})
                </option>
              )}
            </select>

            {/* Clear All Filters button */}
            {(searchQuery ||
              statusFilter !== "All" ||
              priorityFilter !== "All" ||
              clientFilter !== "All" ||
              creatorFilter !== "All" ||
              assigneeFilter !== "All" ||
              dateFilter !== "Today" ||
              !isToday(selectedCalendarDate)) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("All");
                  setPriorityFilter("All");
                  setClientFilter("All");
                  setCreatorFilter("All");
                  setAssigneeFilter("All");
                  setDateFilter("Today");
                  setSelectedCalendarDate(new Date());
                }}
                className="h-9 px-2.5 text-[10.5px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 rounded-xl border border-rose-200 dark:border-rose-900/60 transition-colors cursor-pointer shadow-2xs"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TABLE CONTAINER */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-[#131926] text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 select-none">
                <th className="py-2 px-2.5 min-w-[240px]">Task Name</th>
                <th className="py-2 px-2.5 min-w-[100px]">Priority</th>
                <th className="py-2 px-2.5 min-w-[140px]">Client Name</th>
                <th className="py-2 px-2.5 min-w-[140px]">Created By</th>
                <th className="py-2 px-2.5 min-w-[140px]">Assignee</th>
                <th className="py-2 px-2.5 min-w-[175px]">Start Date & End Date</th>
                <th className="py-2 px-2.5 min-w-[140px]">Total Productivity</th>
                <th className="py-2 px-2.5 min-w-[110px]">Status</th>
                <th className="py-2 px-2.5 min-w-[140px]">Approval Info</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px] font-medium">
              {tasksLoading ? (
                Array.from({ length: itemsPerPage }).map((_, i) => (
                  <tr key={`skeleton-${i}`} className="animate-pulse">
                    {/* Task name */}
                    <td className="py-2 px-2.5">
                      <div className="h-2.5 w-40 rounded bg-slate-200 dark:bg-slate-700/70" />
                      <div className="mt-1.5 h-2 w-16 rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                    {/* Priority */}
                    <td className="py-2 px-2.5">
                      <div className="h-4 w-16 rounded-full bg-slate-200 dark:bg-slate-700/70" />
                    </td>
                    {/* Client */}
                    <td className="py-2 px-2.5">
                      <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700/70" />
                    </td>
                    {/* Created by / Assignee */}
                    {[0, 1].map((k) => (
                      <td key={k} className="py-2 px-2.5">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700/70 shrink-0" />
                          <div className="space-y-1">
                            <div className="h-2.5 w-16 rounded bg-slate-200 dark:bg-slate-700/70" />
                            <div className="h-2 w-12 rounded bg-slate-100 dark:bg-slate-800" />
                          </div>
                        </div>
                      </td>
                    ))}
                    {/* Dates */}
                    <td className="py-2 px-2.5">
                      <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-700/70" />
                      <div className="mt-1.5 h-2.5 w-20 rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                    {/* Productivity */}
                    <td className="py-2 px-2.5">
                      <div className="h-5 w-20 rounded-lg bg-slate-200 dark:bg-slate-700/70" />
                    </td>
                    {/* Status */}
                    <td className="py-2 px-2.5">
                      <div className="h-4 w-16 rounded-lg bg-slate-200 dark:bg-slate-700/70" />
                    </td>
                    {/* Approval */}
                    <td className="py-2 px-2.5">
                      <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-700/70" />
                    </td>
                  </tr>
                ))
              ) : tasksError && !tasksData ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FiAlertCircle size={22} className="text-rose-500" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Could not load tasks
                      </span>
                      <button
                        type="button"
                        onClick={handleRefresh}
                        className="mt-1 px-3 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                        <LuListChecks size={24} />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        No tasks found
                      </span>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        No {activeTab === "designer" ? "Designer" : "Cinematographer"} tasks match the selected filters or search query.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((t, idx) => {
                  const clientObj = getTaskClient(t);
                  const creatorObj = getTaskCreator(t);
                  const assigneeObj = getTaskAssignee(t);

                  const creatorDept =
                    creatorObj?.department ||
                    creatorObj?.profile?.department ||
                    creatorObj?.designation ||
                    creatorObj?.role ||
                    "";

                  const assigneeDept =
                    assigneeObj?.department ||
                    assigneeObj?.profile?.department ||
                    assigneeObj?.designation ||
                    t.department ||
                    (activeTab === "designer" ? "Graphic Designer" : "Cinematographer");

                  const creatorAvatar = getUserAvatarUrl(creatorObj);
                  const assigneeAvatar = getUserAvatarUrl(assigneeObj);

                  const statusBadge = getStatusBadgeStyle(t.status);
                  const overdueInfo = getOverdueInfo(t.dueDate, t.status);
                  const overdue = overdueInfo.isOverdue;

                  const totalProdMs = calculateTaskTotalProductivity(t, nowMs);
                  const isTaskActiveInProgress =
                    (t.status || "").toLowerCase().includes("progress") && !t.autoPaused;

                  const holdReason = getTaskHoldReason(t);
                  const statusLc = (t.status || "").toLowerCase();
                  const isHold = statusLc.includes("hold") || statusLc.includes("pause");
                  const approvalInfo = getTaskApprovalInfo(t, nowMs);

                  return (
                    <tr
                      key={t._id || idx}
                      className={`transition-colors ${
                        statusBadge.rowClass || "hover:bg-slate-50/80 dark:hover:bg-[#151c2e]/70"
                      }`}
                    >
                      {/* 1. Task Name & Priority */}
                      <td className="py-2 px-2.5">
                        <div className="flex items-start gap-1.5 max-w-[280px]">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="font-bold text-slate-900 dark:text-slate-100 text-[11.5px] hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer truncate max-w-[180px]"
                                title={t.title || "Untitled Task"}
                                onClick={() => handleViewTaskInBoard(t)}
                              >
                                {t.title || "Untitled Task"}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                              {t.contentType && !t.contentType.toUpperCase().includes("MOM") && (
                                <span className="inline-block px-1.5 py-0.2 rounded text-[9.5px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-black">
                                  {t.contentType}
                                </span>
                              )}
                              {t.workType && (
                                <span className="text-[9.5px] text-slate-400 dark:text-slate-500 font-medium truncate max-w-[120px]">
                                  {t.workType}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Priority */}
                      <td className="py-2 px-2.5">
                        <PriorityBadge priority={t.priority} />
                      </td>

                      {/* 3. Client Name */}
                      <td className="py-2 px-2.5">
                        {clientObj ? (
                          clientObj.isProjectFallback ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              <LuBuilding2 size={10} className="text-slate-500" />
                              <span className="truncate max-w-[120px]">{clientObj.companyName}</span>
                            </span>
                          ) : (
                            <ClientBadge client={clientObj} size="sm" />
                          )
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 text-[11px] italic">
                            — No Client —
                          </span>
                        )}
                      </td>

                      {/* 4. Created By */}
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-1.5 max-w-[150px]">
                          <div className="relative shrink-0 w-6 h-6">
                            {creatorAvatar ? (
                              <img
                                src={creatorAvatar}
                                alt={creatorObj?.name || "User"}
                                className="w-6 h-6 rounded-full object-cover border border-purple-200 dark:border-purple-800/80 shadow-2xs"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  const fallback = e.currentTarget.parentElement?.querySelector(".avatar-fallback");
                                  if (fallback) fallback.style.display = "flex";
                                }}
                              />
                            ) : null}
                            <div
                              className="avatar-fallback w-6 h-6 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-500 text-white font-extrabold text-[9px] items-center justify-center uppercase shadow-2xs"
                              style={{ display: creatorAvatar ? "none" : "flex" }}
                            >
                              {creatorObj?.name ? creatorObj.name.substring(0, 2) : "U"}
                            </div>
                          </div>
                          <div className="min-w-0 flex flex-col">
                            <span
                              className="font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate"
                              title={creatorObj?.name || "System"}
                            >
                              {creatorObj?.name || "—"}
                            </span>
                            {creatorDept && (
                              <span
                                className="inline-block text-[9.5px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-50/80 dark:bg-purple-950/40 px-1 py-0.2 rounded border border-purple-100 dark:border-purple-900/40 truncate max-w-[110px]"
                                title={creatorDept}
                              >
                                {creatorDept}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 5. Assignee */}
                      <td className="py-2 px-2.5">
                        {assigneeObj ? (
                          <div className="flex items-center gap-1.5 max-w-[150px]">
                            <div className="relative shrink-0 w-6 h-6">
                              {assigneeAvatar ? (
                                <img
                                  src={assigneeAvatar}
                                  alt={assigneeObj?.name || "Assignee"}
                                  className="w-6 h-6 rounded-full object-cover border border-indigo-200 dark:border-indigo-800/80 shadow-2xs"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                    const fallback = e.currentTarget.parentElement?.querySelector(".avatar-fallback");
                                    if (fallback) fallback.style.display = "flex";
                                  }}
                                />
                              ) : null}
                              <div
                                className="avatar-fallback w-6 h-6 rounded-full bg-gradient-to-tr from-indigo-600 to-sky-500 text-white font-extrabold text-[9px] items-center justify-center uppercase shadow-2xs"
                                style={{ display: assigneeAvatar ? "none" : "flex" }}
                              >
                                {assigneeObj?.name ? assigneeObj.name.substring(0, 2) : "U"}
                              </div>
                            </div>
                            <div className="min-w-0 flex flex-col">
                              <span
                                className="font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate"
                                title={assigneeObj?.name}
                              >
                                {assigneeObj?.name}
                              </span>
                              {assigneeDept && (
                                <span
                                  className={`inline-block text-[9.5px] font-semibold px-1 py-0.2 rounded border truncate max-w-[110px] ${
                                    activeTab === "designer"
                                      ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-100 dark:border-indigo-900/40"
                                      : "text-amber-600 dark:text-amber-400 bg-amber-50/80 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/40"
                                  }`}
                                  title={assigneeDept}
                                >
                                  {assigneeDept}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* 6. Start Date and End Date */}
                      <td className="py-2 px-2.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 w-7">
                              Start:
                            </span>
                            <span className="font-semibold text-[11px]">{formatDate(t.startDate)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 w-7">
                              End:
                            </span>
                            <span
                              className={`font-semibold text-[11px] ${
                                overdue
                                  ? "text-rose-600 dark:text-rose-400 font-bold"
                                  : "text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {formatDate(t.dueDate)}
                            </span>
                            {overdue && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80 shadow-2xs whitespace-nowrap"
                                title={`Task is ${overdueInfo.text}`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                                {overdueInfo.text}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 7. Total Productivity */}
                      <td className="py-2 px-2.5">
                        <div className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                          <div
                            className={`w-4.5 h-4.5 rounded flex items-center justify-center shrink-0 ${
                              totalProdMs > 0
                                ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            <FiClock
                              size={10}
                              className={isTaskActiveInProgress ? "animate-spin text-emerald-500" : ""}
                            />
                          </div>
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-slate-800 dark:text-slate-100 text-[11px] font-mono leading-tight">
                                {formatProductivity(totalProdMs)}
                              </span>
                              {isTaskActiveInProgress && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"
                                  title="Actively tracking"
                                />
                              )}
                            </div>
                            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium leading-none">
                              {isTaskActiveInProgress
                                ? "Live Working"
                                : totalProdMs > 0
                                ? "Total Tracked"
                                : "No Time"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 8. Status */}
                      <td className="py-2 px-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[11px] font-bold border shadow-2xs ${statusBadge.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
                          <span>{statusBadge.label}</span>
                        </span>
                        {isHold && (
                          <div
                            className="mt-1 max-w-40 text-[9.5px] leading-snug line-clamp-2 whitespace-normal break-words"
                            title={holdReason ? `Reason for hold: ${holdReason}` : "No reason given"}
                          >
                            <span className="font-bold text-slate-500 dark:text-slate-400">Reason: </span>
                            {holdReason ? (
                              <span className="font-semibold text-amber-700 dark:text-amber-300">{holdReason}</span>
                            ) : (
                              <span className="italic text-slate-400 dark:text-slate-500">Not given</span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 10. Approval Info */}
                      <td className="py-2 px-2.5">
                        {approvalInfo.type === "in_review" ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-200 dark:border-purple-800/80 shadow-2xs w-fit">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse shrink-0" />
                              <span>Awaiting Approval</span>
                            </span>
                            {approvalInfo.durationMs > 0 && (
                              <span className="text-[9.5px] font-semibold text-purple-600/80 dark:text-purple-400/80 font-mono">
                                Waiting: {formatProductivity(approvalInfo.durationMs)}
                              </span>
                            )}
                          </div>
                        ) : approvalInfo.type === "approved" ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 shadow-2xs w-fit">
                              <FiCheckCircle size={10} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Approved</span>
                            </span>
                            <span className="text-[9.5px] text-slate-400 dark:text-slate-500 font-medium">
                              {approvalInfo.completedAt ? formatDate(approvalInfo.completedAt) : "Completed"}
                              {approvalInfo.durationMs > 0 ? ` · took ${formatProductivity(approvalInfo.durationMs)}` : ""}
                            </span>
                          </div>
                        ) : approvalInfo.type === "correction" ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-orange-50 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300 border border-orange-200 dark:border-orange-800/80 shadow-2xs w-fit">
                              <FiAlertCircle size={10} className="text-orange-600 dark:text-orange-400 shrink-0" />
                              <span>Correction Sent</span>
                            </span>
                            {approvalInfo.reason && (
                              <span className="text-[9.5px] text-orange-600/80 dark:text-orange-400/80 truncate max-w-[125px]" title={approvalInfo.reason}>
                                "{approvalInfo.reason}"
                              </span>
                            )}
                          </div>
                        ) : approvalInfo.type === "rejected" ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80 shadow-2xs w-fit">
                            <FiX size={10} className="text-rose-600 dark:text-rose-400 shrink-0" />
                            <span>Rejected</span>
                          </span>
                        ) : approvalInfo.type === "historical" ? (
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            Took {formatProductivity(approvalInfo.durationMs)}
                          </span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600 font-bold text-center block">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION FOOTER */}
        {filteredTasks.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#131926]/50">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium flex-wrap">
              <span>
                Showing{" "}
                <strong className="text-slate-700 dark:text-slate-200">
                  {Math.min((currentPage - 1) * itemsPerPage + 1, filteredTasks.length)} -{" "}
                  {Math.min(currentPage * itemsPerPage, filteredTasks.length)}
                </strong>{" "}
                of <strong className="text-slate-700 dark:text-slate-200">{filteredTasks.length}</strong> tasks
              </span>
              {loadingMoreTasks && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400">
                  <FiRefreshCw size={10} className="animate-spin" />
                  Loading older tasks…
                </span>
              )}
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px]">Per page:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2 py-0.5 text-[11px] font-bold bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-hidden cursor-pointer shadow-2xs"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors shadow-2xs"
                title="Previous Page"
              >
                <FiChevronLeft size={14} />
              </button>

              {/* Numbered Page Buttons */}
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                  .reduce((acc, p, idx, arr) => {
                    if (idx > 0 && p - arr[idx - 1] > 1) {
                      acc.push("ellipsis-" + p);
                    }
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((item) => {
                    if (typeof item === "string") {
                      return (
                        <span key={item} className="px-1 text-[11px] text-slate-400">
                          …
                        </span>
                      );
                    }
                    const isCur = item === currentPage;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCurrentPage(item)}
                        className={`w-7 h-7 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                          isCur
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors shadow-2xs"
                title="Next Page"
              >
                <FiChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StatusOverview;
