import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import WelcomeUser from "../admin/partnerhub/components/WelcomeUser";
import DashboardCards from "./cards/DashboardCards";
import ShootCalendarOverview from "./cards/ShootCalendarOverview";
import ContentCalendarOverview from "./cards/ContentCalendarOverview";
import PendingCommitmentChart from "./cards/PendingCommitmentChart";
import GraphicDesignerDashboardSkeleton from "./cards/GraphicDesignerDashboardSkeleton";
const GraphicDesignerDashboard = React.lazy(
  () => import("./cards/GraphicDesignerDashboard"),
);
const WebDeveloperDashboard = React.lazy(
  () => import("./cards/WebDeveloperDashboard"),
);
const MobileDeveloperDashboard = React.lazy(
  () => import("./cards/MobileDeveloperDashboard"),
);
const SocialMediaManagerDashboard = React.lazy(
  () => import("./cards/SocialMediaManagerDashboard"),
);
const SEOSpecialistDashboard = React.lazy(
  () => import("./cards/SEOSpecialistDashboard"),
);
const PerformanceMarketerDashboard = React.lazy(
  () => import("./cards/PerformanceMarketerDashboard"),
);
import {
  getProjects,
  createProject,
} from "../../features/projects/projectSlice";
import { getClients } from "../../features/clients/clientslice";
import { getUsers } from "../../features/users/userSlice";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { Doughnut } from "react-chartjs-2";
import {
  useGetTasksQuery,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useGetGoalsQuery,
  useCreateGoalMutation,
  useUpdateGoalMutation,
  useDeleteGoalMutation,
} from "../../features/api/apiSlice";
import toast from "react-hot-toast";
import supermanImg from "../../assets/superman.png";

ChartJS.register(ArcElement, Tooltip, Legend);

import {
  FiCalendar,
  FiClock,
  FiInstagram,
  FiVideo,
  FiLayers,
  FiTarget,
  FiFileText,
  FiUser,
  FiChevronRight,
  FiAlertCircle,
  FiPlus,
  FiList,
  FiBriefcase,
  FiX,
  FiChevronDown,
  FiSearch,
  FiCheck,
  FiCheckCircle,
  FiSliders,
  FiLock,
  FiFolder,
  FiTrash2,
  FiFilter,
  FiRotateCcw,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import ProjectIcon from "../../components/common/ProjectIcon";
import ClientBadge from "../../components/common/ClientBadge";
import { useTheme } from "../../context/ThemeContext";
import { isMobileDeveloper, isCinematographerUser } from "../../utils/userDepartment";

const ACCENT_COLOR_MAP = {
  default: "bg-blue-600 dark:bg-blue-500",
  emerald: "bg-emerald-600 dark:bg-emerald-500",
  violet: "bg-violet-600 dark:bg-violet-500",
  amber: "bg-amber-600 dark:bg-amber-500",
  rose: "bg-rose-600 dark:bg-rose-500",
  cyan: "bg-cyan-600 dark:bg-cyan-500",
  lime: "bg-lime-600 dark:bg-lime-500",
  "neon-green": "bg-[#00b018] dark:bg-[#00f721]",
  fuchsia: "bg-fuchsia-600 dark:bg-fuchsia-500",
  teal: "bg-teal-600 dark:bg-teal-500",
  red: "bg-red-600 dark:bg-red-500",
  indigo: "bg-indigo-600 dark:bg-indigo-500",
  gold: "bg-amber-700 dark:bg-amber-650",
};

const getDaysRemaining = (dueDateStr) => {
  if (!dueDateStr) return null;
  const dueDate = new Date(dueDateStr);
  dueDate.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffTime = dueDate.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

const matchesDateFilter = (t, dateStr) => {
  if (!dateStr) return true;
  const filterDate = new Date(dateStr);
  const fY = filterDate.getFullYear();
  const fM = filterDate.getMonth();
  const fD = filterDate.getDate();

  if (t.dueDate) {
    const d = new Date(t.dueDate);
    if (d.getFullYear() === fY && d.getMonth() === fM && d.getDate() === fD) {
      return true;
    }
  }

  if (t.startDate) {
    const s = new Date(t.startDate);
    if (s.getFullYear() === fY && s.getMonth() === fM && s.getDate() === fD) {
      return true;
    }
  }

  return false;
};

const isSameDateHelper = (d1, d2) => {
  if (!d1 || !d2) return false;
  try {
    const s1 =
      typeof d1 === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d1.trim())
        ? d1.trim()
        : new Date(d1).toISOString().split("T")[0];
    const s2 =
      typeof d2 === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d2.trim())
        ? d2.trim()
        : new Date(d2).toISOString().split("T")[0];
    return s1 === s2 && s1 !== "1970-01-01";
  } catch (e) {
    return false;
  }
};

const GraphicDesignerDeadlines = React.memo(({ user }) => {
  const navigate = useNavigate();
  const usersState = useSelector((state) => state.users);
  const users = usersState?.users || [];
  const { data: tasks = [], isLoading } = useGetTasksQuery(
    { active_only: true },
    { refetchOnMountOrArgChange: true },
  );

  const [filterTab, setFilterTab] = useState("all"); // "all" | "top_high" | "today" | "upcoming" | "overdue" | "completed"
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedPriority, setSelectedPriority] = useState("all");
  const [selectedClient, setSelectedClient] = useState("all");
  const [selectedDate, setSelectedDate] = useState(""); // default empty so all upcoming/active tasks are visible without date blockage
  const [searchQuery, setSearchQuery] = useState("");

  // Filter tasks assigned to this user
  const currentUserId = (user?._id || user?.id)?.toString();
  const myTasks = React.useMemo(() => {
    if (!currentUserId) return [];
    return tasks.filter((t) => {
      const assignedId = (
        typeof t.assignedTo === "object" ? t.assignedTo?._id : t.assignedTo
      )?.toString();
      const hasSubtask = t.subtasks?.some(
        (s) =>
          (typeof s.assignedTo === "object"
            ? s.assignedTo?._id
            : s.assignedTo
          )?.toString() === currentUserId,
      );
      return (assignedId && assignedId === currentUserId) || hasSubtask;
    });
  }, [tasks, currentUserId]);

  const uniqueClients = React.useMemo(() => {
    const clientsMap = new Map();
    myTasks.forEach((t) => {
      if (t.client) {
        const clientVal = t.client;
        const clientId =
          typeof clientVal === "object"
            ? clientVal._id || clientVal.id
            : clientVal;
        const clientName =
          typeof clientVal === "object"
            ? clientVal.companyName || clientVal.name
            : clientVal;
        if (clientId && clientName) {
          clientsMap.set(clientId, clientName);
        }
      }
    });
    return Array.from(clientsMap.entries()).map(([id, name]) => ({ id, name }));
  }, [myTasks]);

  const uniqueStatuses = React.useMemo(() => {
    const defaultStatuses = [
      "Not Started",
      "Pending",
      "In Progress",
      "In Review",
      "Correction",
      "On Hold",
      "Completed",
    ];
    const statusSet = new Set(defaultStatuses);
    myTasks.forEach((t) => {
      if (t.status && typeof t.status === "string") {
        statusSet.add(t.status.trim());
      }
    });
    return Array.from(statusSet);
  }, [myTasks]);

  const taskStats = React.useMemo(() => {
    let overdueCount = 0;
    let todayCount = 0;
    let upcomingCount = 0;
    let topHighCount = 0;
    let completedCount = 0;
    let allCount = 0;

    myTasks.forEach((t) => {
      // Client Filter
      if (selectedClient !== "all") {
        const clientVal = t.client;
        const clientId =
          typeof clientVal === "object"
            ? clientVal._id || clientVal.id
            : clientVal;
        if (clientId !== selectedClient) return;
      }

      // Date Filter
      if (selectedDate && !matchesDateFilter(t, selectedDate)) return;

      const dueDays = getDaysRemaining(t.dueDate);
      const startDays = getDaysRemaining(t.startDate);
      const isCompleted = t.status === "Completed";
      const isTopHigh =
        isSameDateHelper(t.startDate, t.dueDate) ||
        t.priority === "Top High";

      allCount++;
      if (isCompleted) {
        completedCount++;
      } else {
        if (isTopHigh) topHighCount++;
        if (dueDays !== null && dueDays < 0) overdueCount++;
        if (dueDays === 0 || startDays === 0) todayCount++;
        if (dueDays !== null && dueDays > 0) upcomingCount++;
      }
    });

    return {
      allCount,
      topHighCount,
      todayCount,
      upcomingCount,
      overdueCount,
      completedCount,
    };
  }, [myTasks, selectedClient, selectedDate]);

  const filteredTasks = React.useMemo(() => {
    return myTasks
      .filter((t) => {
        const dueDays = getDaysRemaining(t.dueDate);
        const startDays = getDaysRemaining(t.startDate);
        const isCompleted = t.status === "Completed";
        const isTopHigh =
          isSameDateHelper(t.startDate, t.dueDate) ||
          t.priority === "Top High";

        // 1. Quick Tab Filter
        if (filterTab === "top_high") {
          if (!isTopHigh || isCompleted) return false;
        } else if (filterTab === "today") {
          if (isCompleted || (dueDays !== 0 && startDays !== 0)) return false;
        } else if (filterTab === "upcoming") {
          if (isCompleted || (dueDays === null || dueDays <= 0)) return false;
        } else if (filterTab === "overdue") {
          if (isCompleted || dueDays === null || dueDays >= 0) return false;
        } else if (filterTab === "completed") {
          if (!isCompleted) return false;
        }

        // 2. Status Filter ("All status wise")
        if (selectedStatus !== "all") {
          const sLower = (t.status || "").toLowerCase().trim();
          const targetLower = selectedStatus.toLowerCase().trim();
          if (targetLower === "in review") {
            if (
              sLower !== "in review" &&
              sLower !== "in-review" &&
              sLower !== "in_review"
            )
              return false;
          } else if (targetLower === "in progress") {
            if (
              sLower !== "in progress" &&
              sLower !== "in-progress" &&
              sLower !== "in_progress"
            )
              return false;
          } else if (targetLower === "not started") {
            if (
              sLower !== "not started" &&
              sLower !== "not-started" &&
              sLower !== "not_started"
            )
              return false;
          } else if (targetLower === "pending") {
            if (sLower !== "pending") return false;
          } else if (sLower !== targetLower) {
            return false;
          }
        }

        // 3. Priority Filter ("easy find top high priority")
        if (selectedPriority !== "all") {
          if (selectedPriority === "Top High") {
            if (!isTopHigh) return false;
          } else {
            if (t.priority !== selectedPriority) return false;
          }
        }

        // 4. Client Filter
        if (selectedClient !== "all") {
          const clientVal = t.client;
          const clientId =
            typeof clientVal === "object"
              ? clientVal._id || clientVal.id
              : clientVal;
          if (clientId !== selectedClient) return false;
        }

        // 5. Date Filter (only applied if user explicitly picked a date)
        if (selectedDate && !matchesDateFilter(t, selectedDate)) return false;

        // 6. Search Query Filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const titleMatch = (t.title || "").toLowerCase().includes(q);
          const clientName =
            typeof t.client === "object"
              ? t.client?.companyName || t.client?.name || ""
              : t.client || "";
          const clientMatch = clientName.toLowerCase().includes(q);
          const typeMatch = (t.contentType || "").toLowerCase().includes(q);
          if (!titleMatch && !clientMatch && !typeMatch) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // 1. Show "Not Started" and "Pending" tasks FIRST
        const getStatusRank = (st) => {
          const s = (st || "").toLowerCase().trim();
          if (
            s === "not started" ||
            s === "not-started" ||
            s === "not_started" ||
            s === "pending"
          ) {
            return 1;
          }
          if (s === "in progress" || s === "inprogress") return 2;
          if (s === "in review" || s === "inreview") return 3;
          if (s === "correction") return 4;
          if (s === "on hold" || s === "onhold") return 5;
          if (s === "completed") return 9;
          return 6;
        };

        const statusRankA = getStatusRank(a.status);
        const statusRankB = getStatusRank(b.status);
        if (statusRankA !== statusRankB) {
          return statusRankA - statusRankB;
        }

        // 2. Priority Rank (Top High -> High -> Medium -> Low)
        const isSameA = isSameDateHelper(a.startDate, a.dueDate);
        const isSameB = isSameDateHelper(b.startDate, b.dueDate);
        const pA = isSameA ? "Top High" : a.priority || "Medium";
        const pB = isSameB ? "Top High" : b.priority || "Medium";
        const priorityRank = { "Top High": 1, High: 2, Medium: 3, Low: 4 };
        const rankA = priorityRank[pA] || 3;
        const rankB = priorityRank[pB] || 3;
        if (rankA !== rankB) return rankA - rankB;

        // 3. Due Date Rank (earliest/overdue first)
        const dateA = a.dueDate || a.startDate;
        const dateB = b.dueDate || b.startDate;
        if (!dateA) return 1;
        if (!dateB) return -1;
        return new Date(dateA) - new Date(dateB);
      });
  }, [
    myTasks,
    filterTab,
    selectedStatus,
    selectedPriority,
    selectedClient,
    selectedDate,
    searchQuery,
  ]);

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, "0");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const formatShortDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      const parts = String(dateStr).split("-");
      if (parts.length === 3) {
        const [y, m, d] = parts;
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const mIdx = parseInt(m, 10) - 1;
        return `${parseInt(d, 10)} ${months[mIdx] || m}`;
      }
      const d = new Date(dateStr);
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${d.getDate()} ${months[d.getMonth()]}`;
    } catch {
      return dateStr;
    }
  };

  const isFilterActive =
    filterTab !== "all" ||
    selectedStatus !== "all" ||
    selectedPriority !== "all" ||
    selectedClient !== "all" ||
    selectedDate !== "" ||
    searchQuery.trim() !== "";

  const handleResetFilters = () => {
    setFilterTab("all");
    setSelectedStatus("all");
    setSelectedPriority("all");
    setSelectedClient("all");
    setSelectedDate("");
    setSearchQuery("");
  };

  const completionPct =
    taskStats.allCount > 0
      ? Math.round((taskStats.completedCount / taskStats.allCount) * 100)
      : 0;

  if (isLoading) {
    return (
      <div className="sidebar-bg rounded-2xl border border-slate-200/80 dark:border-white/10 p-5 shadow-xs animate-pulse space-y-4 min-h-[380px] w-full">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-700" />
            <div className="space-y-1.5">
              <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-32" />
              <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-24" />
            </div>
          </div>
          <div className="h-7 bg-slate-200 dark:bg-slate-700 rounded-lg w-28" />
        </div>
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-7 bg-slate-200 dark:bg-slate-700 rounded-lg w-20" />
          ))}
        </div>
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-slate-200/80 dark:bg-slate-800/80 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="sidebar-bg rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs p-4 sm:p-5 flex flex-col justify-between min-h-[380px] relative w-full">
      {/* ─── Top Header ─── */}
      <div>
        <div className="flex items-center justify-between pb-3.5 mb-3 border-b border-slate-200/80 dark:border-white/10 flex-wrap gap-2.5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 ring-1 ring-emerald-500/20">
              <FiLayers size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  View Task Board
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                  {myTasks.length} Assigned
                </span>
                {taskStats.topHighCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/25">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
                    </span>
                    {taskStats.topHighCount} Top High
                  </span>
                )}
              </div>
              {taskStats.allCount > 0 && (
                <div className="flex items-center gap-2 mt-1">
                  <div className="w-24 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {taskStats.completedCount}/{taskStats.allCount} done ({completionPct}%)
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-all cursor-pointer"
                title="Reset all filters"
              >
                <FiRotateCcw size={11} />
                <span>Reset</span>
              </button>
            )}
            <button
              onClick={() => navigate(`/${user?.role}/tasks`)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-500/20 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
            >
              <span>Open Full Board</span>
              <FiChevronRight size={13} />
            </button>
          </div>
        </div>

        {/* ─── Quick Segmented Tabs ─── */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-2.5">
          {[
            {
              id: "all",
              label: "All",
              count: taskStats.allCount,
              activeCls: "bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-500 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08]",
              badgeIdle: "bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300",
            },
            {
              id: "top_high",
              label: "Top High",
              urgentDot: taskStats.topHighCount > 0,
              count: taskStats.topHighCount,
              activeCls: "bg-rose-600 border-rose-600 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-rose-200/80 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-100/70 dark:hover:bg-rose-500/20",
              badgeIdle: "bg-rose-200/70 dark:bg-rose-500/25 text-rose-800 dark:text-rose-200",
            },
            {
              id: "today",
              label: "Today",
              count: taskStats.todayCount,
              activeCls: "bg-amber-600 border-amber-600 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08]",
              badgeIdle: "bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300",
            },
            {
              id: "upcoming",
              label: "Upcoming",
              count: taskStats.upcomingCount,
              activeCls: "bg-indigo-600 border-indigo-600 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08]",
              badgeIdle: "bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300",
            },
            {
              id: "overdue",
              label: "Overdue",
              urgentDot: taskStats.overdueCount > 0,
              count: taskStats.overdueCount,
              activeCls: "bg-rose-600 border-rose-600 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-rose-200/70 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 bg-rose-50/60 dark:bg-rose-500/10 hover:bg-rose-100/60 dark:hover:bg-rose-500/20",
              badgeIdle: "bg-rose-200/70 dark:bg-rose-500/25 text-rose-800 dark:text-rose-200",
            },
            {
              id: "completed",
              label: "Completed",
              count: taskStats.completedCount,
              activeCls: "bg-emerald-600 border-emerald-600 text-white shadow-xs",
              badgeActive: "bg-white/20 text-white",
              idleCls: "border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08]",
              badgeIdle: "bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300",
            },
          ].map((tab) => {
            const isActive = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all shrink-0 cursor-pointer border ${
                  isActive ? tab.activeCls : tab.idleCls
                }`}
              >
                {tab.urgentDot && !isActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                )}
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold min-w-[18px] text-center ${
                    isActive ? tab.badgeActive : tab.badgeIdle
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ─── Search + Detailed Filters Toolbar ─── */}
        <div className="flex items-center gap-1.5 flex-wrap pb-2.5 text-xs">
          {/* Quick Search */}
          <div className="relative flex-1 min-w-[150px]">
            <FiSearch
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search task, client, type..."
              className="w-full h-8 pl-8 pr-7 rounded-lg text-xs font-medium bg-slate-50/80 dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200/80 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500/50 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <FiX size={12} />
              </button>
            )}
          </div>

          {/* Status Dropdown */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className={`h-8 pl-2.5 pr-6 rounded-lg text-xs font-medium border cursor-pointer transition-all appearance-none shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
              selectedStatus !== "all"
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500/40 font-semibold"
                : "bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/[0.08]"
            }`}
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2394a3b8' stroke-width='2.5'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
              backgroundRepeat: "no-repeat",
              backgroundPosition: "right 0.45rem center",
              backgroundSize: "0.65rem 0.65rem",
            }}
          >
            <option value="all">All Status</option>
            {uniqueStatuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* Priority Dropdown */}
          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className={`h-8 pl-2.5 pr-6 rounded-lg text-xs font-medium border cursor-pointer transition-all appearance-none shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
              selectedPriority !== "all"
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500/40 font-semibold"
                : "bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/[0.08]"
            }`}
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2394a3b8' stroke-width='2.5'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
              backgroundRepeat: "no-repeat",
              backgroundPosition: "right 0.45rem center",
              backgroundSize: "0.65rem 0.65rem",
            }}
          >
            <option value="all">All Priority</option>
            <option value="Top High">Top High</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          {/* Client Filter Dropdown */}
          {uniqueClients.length > 0 && (
            <select
              value={selectedClient}
              onChange={(e) => setSelectedClient(e.target.value)}
              className={`h-8 pl-2.5 pr-6 rounded-lg text-xs font-medium border cursor-pointer transition-all appearance-none max-w-[130px] truncate shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
                selectedClient !== "all"
                  ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500/40 font-semibold"
                  : "bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/[0.08]"
              }`}
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2394a3b8' stroke-width='2.5'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
                backgroundRepeat: "no-repeat",
                backgroundPosition: "right 0.45rem center",
                backgroundSize: "0.65rem 0.65rem",
              }}
            >
              <option value="all">All Clients</option>
              {uniqueClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Compact Date Filter Pill */}
          <div className="relative inline-flex items-center shrink-0">
            <div
              className={`h-8 px-2.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all cursor-pointer ${
                selectedDate
                  ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500/40 font-semibold"
                  : "bg-slate-50/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/[0.08]"
              }`}
            >
              <FiCalendar
                size={12}
                className={selectedDate ? "text-blue-600 dark:text-blue-400" : "text-slate-400"}
              />
              <span className="whitespace-nowrap">
                {selectedDate ? formatShortDate(selectedDate) : "Date"}
              </span>
              {selectedDate ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedDate("");
                  }}
                  className="text-slate-400 hover:text-rose-500 transition-colors ml-0.5 cursor-pointer z-10"
                  title="Clear date"
                >
                  <FiX size={12} />
                </button>
              ) : (
                <FiChevronDown size={11} className="text-slate-400 pointer-events-none" />
              )}
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              title="Filter by date"
            />
          </div>
        </div>
      </div>

      {/* ─── Task List ─── */}
      <div className="space-y-2.5 overflow-y-auto max-h-[370px] pr-1 scrollbar-thin flex-1 mt-0.5">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => {
            const daysLeft = getDaysRemaining(task.dueDate);
            const isOverdue =
              task.status !== "Completed" && daysLeft !== null && daysLeft < 0;
            const isToday =
              task.status !== "Completed" &&
              daysLeft !== null &&
              daysLeft === 0;
            const isCompleted = task.status === "Completed";
            const statusLower = (task.status || "").toLowerCase().trim();
            const isInReview =
              statusLower === "in-review" ||
              statusLower === "in review" ||
              statusLower === "in_review";

            const createdByUserId =
              typeof task.createdBy === "object"
                ? task.createdBy?._id || task.createdBy?.id
                : task.createdBy;
            const creatorUserObj = users?.find(
              (u) => u._id === createdByUserId,
            );
            const taskCreatorName =
              task.createdBy?.name || creatorUserObj?.name || "Admin";

            const isTopHigh =
              isSameDateHelper(task.startDate, task.dueDate) ||
              task.priority === "Top High";

            const clientLabel =
              task.client?.companyName ||
              (typeof task.client === "object" ? task.client?.name : task.client);

            const totalSubtasks = Array.isArray(task.subtasks) ? task.subtasks.length : 0;
            const completedSubtasks = totalSubtasks
              ? task.subtasks.filter(
                  (s) => s.completed || (s.status || "").toLowerCase() === "completed",
                ).length
              : 0;

            // Left semantic accent bar & subtle card surface
            const cardAccentClass = isCompleted
              ? "border-l-emerald-500 bg-emerald-50/30 dark:bg-emerald-500/[0.05] opacity-80 hover:opacity-100"
              : isTopHigh
                ? "border-l-rose-500 bg-rose-50/40 dark:bg-rose-500/[0.07]"
                : isInReview
                  ? "border-l-orange-500 bg-orange-50/30 dark:bg-orange-500/[0.05]"
                  : task.priority === "High"
                    ? "border-l-pink-500 bg-white dark:bg-white/[0.03]"
                    : task.priority === "Medium"
                      ? "border-l-amber-500 bg-white dark:bg-white/[0.03]"
                      : "border-l-slate-400 dark:border-l-slate-600 bg-white dark:bg-white/[0.03]";

            // Status pill styling
            const getStatusPillClass = () => {
              if (isCompleted)
                return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";
              if (isInReview)
                return "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/25";
              if (statusLower === "in progress" || statusLower === "in-progress")
                return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25";
              if (statusLower === "correction")
                return "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/25";
              if (statusLower === "on hold" || statusLower === "on-hold")
                return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25";
              if (statusLower === "rejected")
                return "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/25";
              return "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20";
            };

            return (
              <div
                key={task._id}
                onClick={() => navigate(`/${user?.role}/tasks`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/${user?.role}/tasks`);
                  }
                }}
                className={`group relative rounded-xl border border-slate-200/80 dark:border-white/10 border-l-4 p-3 sm:p-3.5 transition-all duration-200 hover:shadow-md hover:border-slate-300 dark:hover:border-white/20 hover:-translate-y-[1px] cursor-pointer ${cardAccentClass}`}
              >
                {/* Row 1: Title (left) & Deadline (right) */}
                <div className="flex items-start justify-between gap-3">
                  <h4
                    className={`text-[13px] sm:text-sm font-semibold leading-snug min-w-0 flex-1 ${
                      isCompleted
                        ? "line-through text-slate-400 dark:text-slate-500"
                        : "text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors"
                    }`}
                  >
                    {task.title}
                  </h4>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {task.dueDate ? (
                      <div className="flex flex-col items-end gap-0.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wide border ${
                            isCompleted
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                              : isOverdue
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                : isToday
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                  : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20"
                          }`}
                        >
                          {isOverdue && <FiAlertCircle size={10} />}
                          {isToday && <FiClock size={10} />}
                          {isCompleted
                            ? "Done"
                            : isOverdue
                              ? `Overdue ${Math.abs(daysLeft)}d`
                              : isToday
                                ? "Due Today"
                                : daysLeft === 1
                                  ? "Tomorrow"
                                  : `${daysLeft}d left`}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                          {formatDate(task.dueDate)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] font-medium italic text-slate-400 dark:text-slate-500">
                        No deadline
                      </span>
                    )}
                    <FiChevronRight
                      size={14}
                      className="text-slate-300 dark:text-slate-600 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all hidden sm:block"
                    />
                  </div>
                </div>

                {/* Row 2: Metadata Pills */}
                <div className="flex items-center justify-between gap-2 flex-wrap mt-2.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Status Badge */}
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${getStatusPillClass()}`}
                    >
                      {task.status}
                    </span>

                    {/* Priority Badge */}
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                        isTopHigh
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                          : task.priority === "High"
                            ? "bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/25"
                            : task.priority === "Medium"
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              : "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20"
                      }`}
                    >
                      {isTopHigh && (
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                      )}
                      {isTopHigh ? "Top High" : task.priority || "Medium"}
                    </span>

                    {/* Client Badge */}
                    {clientLabel && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 truncate max-w-[140px]">
                        {clientLabel}
                      </span>
                    )}

                    {/* Content Type Badge */}
                    {task.contentType && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                        {task.contentType}
                      </span>
                    )}

                    {/* Subtasks Progress */}
                    {totalSubtasks > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                        <FiCheckCircle size={10} />
                        {completedSubtasks}/{totalSubtasks}
                      </span>
                    )}
                  </div>

                  {/* Creator */}
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                    <FiUser size={10} className="text-slate-400 dark:text-slate-500" />
                    <span>{taskCreatorName}</span>
                  </span>
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-10 px-4 bg-slate-50/60 dark:bg-white/[0.02] rounded-xl border border-dashed border-slate-200 dark:border-white/10">
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto mb-2.5 text-slate-400 dark:text-slate-500">
              <FiCheckCircle size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
              No tasks found
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[240px] mx-auto">
              {isFilterActive
                ? "No tasks match your current search or filter criteria."
                : "You don't have any assigned tasks right now."}
            </p>
            {isFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-300/80 dark:hover:bg-white/15 transition-all cursor-pointer"
              >
                <FiRotateCcw size={11} />
                Reset All Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

const Dashboardmain = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { theme, accentColor } = useTheme();
  const activeAccentBgClass =
    ACCENT_COLOR_MAP[accentColor] || ACCENT_COLOR_MAP.default;
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const {
    data: tasks = [],
    isLoading: tasksLoading,
    isFetching: tasksFetching,
  } = useGetTasksQuery(
    { active_only: true },
    {
      refetchOnMountOrArgChange: true,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    },
  );
  const [updateTask] = useUpdateTaskMutation();
  const [deleteTask] = useDeleteTaskMutation();
  const { projects = [], loading: projectsLoading } = useSelector(
    (state) => state.projects,
  );
  const { clients = [] } = useSelector((state) => state.clients);
  const { users = [] } = useSelector((state) => state.users);

  // Shoot Calendar permission check
  const userRole = (user?.role?.name || user?.role || "")
    .toString()
    .toLowerCase()
    .trim();
  const isSuperOrAdmin =
    userRole === "admin" ||
    userRole === "operationmanager" ||
    userRole === "operation manager";
  const shootPerms =
    user?.permissions?.manage_shoots ||
    user?.permissions?.shoot_calendar ||
    {};
  const isLegacyTrue =
    user?.permissions?.manage_shoots === true ||
    user?.permissions?.shoot_calendar === true;
  const canReadShootCalendar =
    isSuperOrAdmin || isLegacyTrue || !!shootPerms.read || isCinematographerUser(user);

  // Goals logic
  const {
    data: goals = [],
    isLoading: goalsLoading,
    isFetching: goalsFetching,
    refetch: refetchGoals,
  } = useGetGoalsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [createGoal] = useCreateGoalMutation();
  const [updateGoal] = useUpdateGoalMutation();
  const [deleteGoal] = useDeleteGoalMutation();

  const [isCreatingGoal, setIsCreatingGoal] = useState(false);
  const [newGoalName, setNewGoalName] = useState("");
  const [newGoalStartDate, setNewGoalStartDate] = useState("");
  const [newGoalEndDate, setNewGoalEndDate] = useState("");
  const [goalTab, setGoalTab] = useState("Pending");
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [editingGoalName, setEditingGoalName] = useState("");
  const [editingGoalStartDate, setEditingGoalStartDate] = useState("");
  const [editingGoalEndDate, setEditingGoalEndDate] = useState("");
  const [editingGoalDatesId, setEditingGoalDatesId] = useState(null);
  const [activeCalendarGoalId, setActiveCalendarGoalId] = useState(null);
  const [calendarTarget, setCalendarTarget] = useState("start");
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [newCreatedGoalId, setNewCreatedGoalId] = useState(null);
  const [calendarPosition, setCalendarPosition] = useState({ top: 0, left: 0 });
  const [goalPage, setGoalPage] = useState(1);
  const [showCelebration, setShowCelebration] = useState(false);
  const [goalSortBy, setGoalSortBy] = useState(() => {
    return localStorage.getItem("my_goals_sort_by") || "newest";
  });
  const [showGoalSortMenu, setShowGoalSortMenu] = useState(false);

  const getGoalCreatedTime = (g) => {
    if (g?.createdAt) {
      const t = new Date(g.createdAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (g?._id && typeof g._id === "string" && g._id.length === 24) {
      const t = parseInt(g._id.substring(0, 8), 16) * 1000;
      if (!isNaN(t) && t > 0) return t;
    }
    return 0;
  };

  const goalStats = React.useMemo(() => {
    let pending = [];
    let completed = [];

    const sortedGoals = [...goals].sort((a, b) => {
      return getGoalCreatedTime(b) - getGoalCreatedTime(a);
    });

    sortedGoals.forEach((g) => {
      if (g.completed) completed.push(g);
      else pending.push(g);
    });

    return { pending, completed };
  }, [goals]);

  const activeTabGoals = React.useMemo(() => {
    let list = [];
    if (goalTab === "Pending") list = goalStats.pending;
    else list = goalStats.completed;

    return [...list].sort((a, b) => {

      if (goalSortBy === "dueDate") {
        const dateA = a.endDate
          ? new Date(a.endDate).getTime()
          : a.startDate
          ? new Date(a.startDate).getTime()
          : Infinity;
        const dateB = b.endDate
          ? new Date(b.endDate).getTime()
          : b.startDate
          ? new Date(b.startDate).getTime()
          : Infinity;
        if (dateA !== dateB) return dateA - dateB;
      } else if (goalSortBy === "oldest") {
        const diff = getGoalCreatedTime(a) - getGoalCreatedTime(b);
        if (diff !== 0) return diff;
      } else if (goalSortBy === "alphabetical") {
        const nameA = (a.taskName || "").trim().toLowerCase();
        const nameB = (b.taskName || "").trim().toLowerCase();
        const comp = nameA.localeCompare(nameB);
        if (comp !== 0) return comp;
      }

      // Default: Newest posted first
      if (goalTab === "Completed" && goalSortBy === "newest") {
        const compA = a.completedAt
          ? new Date(a.completedAt).getTime()
          : getGoalCreatedTime(a);
        const compB = b.completedAt
          ? new Date(b.completedAt).getTime()
          : getGoalCreatedTime(b);
        return compB - compA;
      }

      return getGoalCreatedTime(b) - getGoalCreatedTime(a);
    });
  }, [goalTab, goalStats, goalSortBy]);

  const GOALS_PER_PAGE = 5;
  const totalGoalPages = Math.ceil(activeTabGoals.length / GOALS_PER_PAGE) || 1;

  const paginatedGoals = React.useMemo(() => {
    return activeTabGoals.slice(
      (goalPage - 1) * GOALS_PER_PAGE,
      goalPage * GOALS_PER_PAGE,
    );
  }, [activeTabGoals, goalPage]);

  useEffect(() => {
    setGoalPage(1);
  }, [goalTab]);

  useEffect(() => {
    // Preload celebration image to eliminate initial GPU texture decode lag
    const img = new Image();
    img.src = supermanImg;
  }, []);

  const getClientObjectForProject = React.useCallback((proj) => {
    if (!proj || !proj.client) return null;
    if (typeof proj.client === "object" && proj.client.companyName) {
      return proj.client;
    }
    const clientId =
      typeof proj.client === "object" ? proj.client._id : proj.client;
    const matched = clients?.find((c) => String(c._id) === String(clientId));
    if (matched) return matched;
    if (typeof proj.client === "string") return { companyName: proj.client };
    if (proj.client?.companyName || proj.client?.name)
      return { companyName: proj.client.companyName || proj.client.name };
    return null;
  }, [clients]);

  const [projectPage, setProjectPage] = useState(1);

  const userProjects = React.useMemo(() => {
    if (!projects || !Array.isArray(projects)) return [];
    const currentUserId = (user?._id || user?.id)?.toString();
    if (!currentUserId) return [];

    return projects.filter((p) => {
      // Exclude inactive client projects
      const clientObj = getClientObjectForProject(p);
      if (clientObj && (clientObj.status || "").toLowerCase() === "inactive") {
        return false;
      }

      // Strictly only show projects created by this specific user / admin
      const creatorId = (
        typeof p.createdBy === "object"
          ? p.createdBy?._id || p.createdBy?.id
          : p.createdBy
      )?.toString();
      return creatorId && creatorId === currentUserId;
    });
  }, [projects, user, getClientObjectForProject]);

  const PROJECTS_PER_PAGE = 5;
  const totalProjectPages =
    Math.ceil((userProjects?.length || 0) / PROJECTS_PER_PAGE) || 1;

  const paginatedUserProjects = React.useMemo(() => {
    return (userProjects || []).slice(
      (projectPage - 1) * PROJECTS_PER_PAGE,
      projectPage * PROJECTS_PER_PAGE,
    );
  }, [userProjects, projectPage]);

  const formatGoalDates = (startStr, endStr) => {
    if (!startStr && !endStr) return null;
    const start = startStr ? new Date(startStr) : null;
    const end = endStr ? new Date(endStr) : null;

    const optMonth = { month: "short" };

    if (start && end) {
      if (start.getMonth() === end.getMonth()) {
        const month = start.toLocaleDateString("en-US", optMonth);
        const startDay = start.getDate();
        const endDay = end.getDate();
        return `${month} ${startDay} – ${endDay}`;
      } else {
        const startFormatted = start.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        const endFormatted = end.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        return `${startFormatted} – ${endFormatted}`;
      }
    } else if (start) {
      return start.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    } else if (end) {
      return end.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }
    return null;
  };

  const handleCreateGoal = async (
    e,
    customName = null,
    customStartDate = null,
    customEndDate = null,
  ) => {
    if (e) e.preventDefault();
    const taskNameVal = customName !== null ? customName : newGoalName;
    const startVal =
      customStartDate !== null ? customStartDate : newGoalStartDate;
    const endVal = customEndDate !== null ? customEndDate : newGoalEndDate;

    try {
      const res = await createGoal({
        taskName: taskNameVal,
        startDate: startVal || undefined,
        endDate: endVal || undefined,
      }).unwrap();

      if (res?.data?._id) {
        setNewCreatedGoalId(res.data._id);
        setGoalPage(1);
      }

      if (customName === null) {
        setNewGoalName("");
        setNewGoalStartDate("");
        setNewGoalEndDate("");
      }
    } catch (err) {
      toast.error("Failed to create goal");
    }
  };

  const handleExistingGoalEnter = async (goal, newName) => {
    const val = newName.trim();
    if (val && val !== goal.taskName) {
      try {
        await updateGoal({
          id: goal._id,
          goalData: { taskName: val },
        }).unwrap();
      } catch (err) {
        toast.error("Failed to update goal name");
      }
    }
    // Automatically create a new blank goal and focus it
    await handleCreateGoal(null, "");
  };

  // Custom calendar popover rendering function matching reference image
  const renderCalendarPopover = (
    goalId,
    currentStart,
    currentEnd,
    onSaveDates,
  ) => {
    const today = new Date();
    const currentYear = calendarMonth.getFullYear();
    const currentMonthNum = calendarMonth.getMonth();

    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    const firstDayIndex = new Date(currentYear, currentMonthNum, 1).getDay();
    const totalDays = new Date(currentYear, currentMonthNum + 1, 0).getDate();
    const prevTotalDays = new Date(currentYear, currentMonthNum, 0).getDate();

    const daysArray = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      daysArray.push({ day: prevTotalDays - i, isCurrentMonth: false });
    }
    for (let i = 1; i <= totalDays; i++) {
      daysArray.push({ day: i, isCurrentMonth: true });
    }
    const remainingCells = 42 - daysArray.length;
    for (let i = 1; i <= remainingCells; i++) {
      daysArray.push({ day: i, isCurrentMonth: false });
    }

    const handlePrevMonth = (e) => {
      e.stopPropagation();
      setCalendarMonth(new Date(currentYear, currentMonthNum - 1, 1));
    };

    const handleNextMonth = (e) => {
      e.stopPropagation();
      setCalendarMonth(new Date(currentYear, currentMonthNum + 1, 1));
    };

    const handleSelectDay = (e, dayObj) => {
      e.stopPropagation();
      if (!dayObj.isCurrentMonth) return;

      const selectedDate = new Date(
        currentYear,
        currentMonthNum,
        dayObj.day,
        12,
        0,
        0,
        0,
      );

      let newStart = currentStart ? new Date(currentStart) : null;
      let newEnd = currentEnd ? new Date(currentEnd) : null;

      if (calendarTarget === "start") {
        newStart = selectedDate;
        if (newEnd && selectedDate > newEnd) {
          newEnd = null;
        }
        setCalendarTarget("due");
      } else {
        newEnd = selectedDate;
        if (newStart && selectedDate < newStart) {
          newStart = selectedDate;
          newEnd = null;
          setCalendarTarget("due");
        } else {
          setCalendarTarget("start");
        }
      }

      onSaveDates(newStart, newEnd);
    };

    const handleClear = (e) => {
      e.stopPropagation();
      onSaveDates(null, null);
    };

    const formattedStart = currentStart
      ? new Date(currentStart).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "";
    const formattedEnd = currentEnd
      ? new Date(currentEnd).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "";

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          top: "80px",
          right: "16px",
          zIndex: 50,
          backgroundColor: isDark ? "#1a1a1a" : "#ffffff",
        }}
        className="border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 w-72 text-slate-800 dark:text-slate-200"
      >
        {/* Top date input buttons */}
        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => setCalendarTarget("start")}
            className={`flex-1 py-1.5 px-2 text-center rounded-lg text-xs font-semibold border transition-all ${
              calendarTarget === "start"
                ? "border-blue-500 bg-blue-500/5 text-blue-600 dark:text-blue-400"
                : "border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400"
            }`}
          >
            {formattedStart ? `+ ${formattedStart}` : "+ Start date"}
          </button>
          <button
            type="button"
            onClick={() => setCalendarTarget("due")}
            className={`flex-1 py-1.5 px-2 text-center rounded-lg text-xs font-semibold border transition-all ${
              calendarTarget === "due"
                ? "border-blue-500 bg-blue-500/5 text-blue-600 dark:text-blue-400 font-bold border-2"
                : "border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400"
            }`}
          >
            {formattedEnd ? formattedEnd : "Due date"}
          </button>
        </div>

        {/* Month selector header */}
        <div className="flex items-center justify-between mb-4 px-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 p-1 text-sm font-bold"
          >
            &lt;
          </button>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {monthNames[currentMonthNum]} {currentYear}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 p-1 text-sm font-bold"
          >
            &gt;
          </button>
        </div>

        {/* Days of week header */}
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black text-slate-400 dark:text-slate-500 mb-2">
          <span>S</span>
          <span>M</span>
          <span>T</span>
          <span>W</span>
          <span>T</span>
          <span>F</span>
          <span>S</span>
        </div>

        {/* Days grid */}
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {daysArray.map((dayObj, index) => {
            const isTodayDay =
              dayObj.isCurrentMonth &&
              today.getDate() === dayObj.day &&
              today.getMonth() === currentMonthNum &&
              today.getFullYear() === currentYear;

            const isStartDaySelected =
              currentStart &&
              dayObj.isCurrentMonth &&
              new Date(currentStart).getDate() === dayObj.day &&
              new Date(currentStart).getMonth() === currentMonthNum &&
              new Date(currentStart).getFullYear() === currentYear;

            const isEndDaySelected =
              currentEnd &&
              dayObj.isCurrentMonth &&
              new Date(currentEnd).getDate() === dayObj.day &&
              new Date(currentEnd).getMonth() === currentMonthNum &&
              new Date(currentEnd).getFullYear() === currentYear;

            const inRange =
              currentStart &&
              currentEnd &&
              dayObj.isCurrentMonth &&
              new Date(currentYear, currentMonthNum, dayObj.day) >
                new Date(currentStart) &&
              new Date(currentYear, currentMonthNum, dayObj.day) <
                new Date(currentEnd);

            return (
              <button
                key={index}
                type="button"
                onClick={(e) => handleSelectDay(e, dayObj)}
                className={`py-1 w-full rounded-full transition-all focus:outline-none cursor-pointer flex items-center justify-center font-bold ${
                  !dayObj.isCurrentMonth
                    ? "text-slate-300 dark:text-slate-700"
                    : isStartDaySelected || isEndDaySelected
                      ? "bg-blue-600 text-white"
                      : inRange
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                        : isTodayDay
                          ? "border-2 border-blue-500 text-blue-600 rounded-full w-6 h-6 flex items-center justify-center mx-auto"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                }`}
              >
                {dayObj.day}
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 dark:border-white/5">
          <div className="flex items-center gap-3 text-slate-400">
            <button type="button" className="hover:text-slate-600">
              <FiClock size={14} />
            </button>
            <button type="button" className="hover:text-slate-600">
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-bold text-slate-500 dark:text-slate-300 hover:text-red-500 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>
    );
  };

  const handleToggleGoalComplete = async (goal) => {
    const nextCompletedState = !goal.completed;

    if (nextCompletedState) {
      setShowCelebration(true);
      setTimeout(() => {
        setShowCelebration(false);
      }, 2500);
    }

    toast.success(
      nextCompletedState ? "Goal completed!" : "Goal marked as pending",
    );

    try {
      await updateGoal({
        id: goal._id,
        goalData: { completed: nextCompletedState },
      }).unwrap();
    } catch (err) {
      toast.error("Failed to update goal");
    }
  };

  const handleDeleteGoalClick = async (goalId) => {
    if (window.confirm("Are you sure you want to delete this goal?")) {
      try {
        await deleteGoal(goalId).unwrap();
        toast.success("Goal deleted");
      } catch (err) {
        toast.error("Failed to delete goal");
      }
    }
  };

  const handleStartEditGoal = (goal) => {
    setEditingGoalId(goal._id);
    setEditingGoalName(goal.taskName);
    setEditingGoalStartDate(
      goal.startDate
        ? new Date(goal.startDate).toISOString().split("T")[0]
        : "",
    );
    setEditingGoalEndDate(
      goal.endDate ? new Date(goal.endDate).toISOString().split("T")[0] : "",
    );
  };

  const handleSaveEditGoal = async (goalId) => {
    if (!editingGoalName.trim()) return;
    try {
      await updateGoal({
        id: goalId,
        goalData: {
          taskName: editingGoalName,
          startDate: editingGoalStartDate || null,
          endDate: editingGoalEndDate || null,
        },
      }).unwrap();
      toast.success("Goal updated");
      setEditingGoalId(null);
    } catch (err) {
      toast.error("Failed to update goal");
    }
  };

  const [taskTab, setTaskTab] = useState("Upcoming");

  const myTasks = React.useMemo(() => {
    const currentUserId = (user?._id || user?.id)?.toString();
    if (!currentUserId) return [];
    return tasks.filter((t) => {
      const assignedId = (
        typeof t.assignedTo === "object" ? t.assignedTo?._id : t.assignedTo
      )?.toString();
      const hasSubtask = t.subtasks?.some(
        (s) =>
          (typeof s.assignedTo === "object"
            ? s.assignedTo?._id
            : s.assignedTo
          )?.toString() === currentUserId,
      );
      return (assignedId && assignedId === currentUserId) || hasSubtask;
    });
  }, [tasks, user]);

  const taskStats = React.useMemo(() => {
    let upcoming = [];
    let overdue = [];
    let completed = [];

    myTasks.forEach((t) => {
      const isCompleted = t.status?.toLowerCase() === "completed";
      if (isCompleted) {
        completed.push(t);
      } else {
        const days = getDaysRemaining(t.dueDate);
        if (days !== null && days < 0) {
          overdue.push(t);
        } else {
          upcoming.push(t);
        }
      }
    });

    return { upcoming, overdue, completed };
  }, [myTasks]);

  const activeTabTasks = React.useMemo(() => {
    if (taskTab === "Upcoming") return taskStats.upcoming;
    if (taskTab === "Overdue") return taskStats.overdue;
    return taskStats.completed;
  }, [taskTab, taskStats]);

  const recentProjects = React.useMemo(() => {
    if (!projects) return [];
    const currentUserId = user?._id || user?.id;
    return [...projects]
      .filter((p) => {
        const creatorId = p.createdBy?._id || p.createdBy;
        return creatorId === currentUserId;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);
  }, [projects, user]);

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const chartData = React.useMemo(() => {
    const departmentCounts =
      users?.reduce((acc, user) => {
        if (user.department) {
          acc[user.department] = (acc[user.department] || 0) + 1;
        }
        return acc;
      }, {}) || {};

    return {
      labels: Object.keys(departmentCounts),
      datasets: [
        {
          data: Object.values(departmentCounts),
          backgroundColor: [
            "rgba(59, 130, 246, 0.8)", // blue-500
            "rgba(16, 185, 129, 0.8)", // emerald-500
            "rgba(245, 158, 11, 0.8)", // amber-500
            "rgba(239, 68, 68, 0.8)", // red-500
            "rgba(139, 92, 246, 0.8)", // violet-500
            "rgba(236, 72, 153, 0.8)", // pink-500
            "rgba(6, 182, 212, 0.8)", // cyan-500
            "rgba(249, 115, 22, 0.8)", // orange-500
          ],
          borderColor: [
            "#3b82f6",
            "#10b981",
            "#f59e0b",
            "#ef4444",
            "#8b5cf6",
            "#ec4899",
            "#06b6d4",
            "#f97316",
          ],
          borderWidth: 1,
          hoverOffset: 6,
        },
      ],
    };
  }, [users]);

  const legendColor = isDark ? "#94a3b8" : "#475569";

  const chartOptions = React.useMemo(() => ({
    plugins: {
      legend: {
        position: isMobile ? "bottom" : "right",
        labels: {
          color: legendColor,
          font: {
            family: "'Inter', sans-serif",
            size: isMobile ? 9 : 11,
            weight: 600,
          },
          usePointStyle: true,
          padding: isMobile ? 8 : 16,
        },
      },
      tooltip: {
        backgroundColor: isDark
          ? "rgba(15, 23, 42, 0.97)"
          : "rgba(30, 41, 59, 0.95)",
        titleColor: "#f1f5f9",
        bodyColor: "#cbd5e1",
        padding: 12,
        cornerRadius: 8,
        displayColors: true,
        usePointStyle: true,
        borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.12)",
        borderWidth: 1,
      },
    },
    cutout: "72%",
    maintainAspectRatio: false,
    animation: {
      animateScale: true,
      animateRotate: true,
    },
  }), [isMobile, isDark, legendColor]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("Active");
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [activeDeptTab, setActiveDeptTab] = useState("Graphic Designer");
  const [access, setAccess] = useState("Private");

  const filterClients = React.useMemo(() => {
    const uniqueClientsMap = new Map();
    projects?.forEach((p) => {
      if (p.client && p.client._id) {
        uniqueClientsMap.set(p.client._id, p.client);
      } else if (p.client && typeof p.client === "string") {
        // Fallback if client is only ID
        const matched = clients?.find((c) => c._id === p.client);
        if (matched) uniqueClientsMap.set(matched._id, matched);
      }
    });
    clients?.forEach((c) => {
      if (c && c._id) {
        uniqueClientsMap.set(c._id, c);
      }
    });
    return Array.from(uniqueClientsMap.values());
  }, [projects, clients]);

  const filteredClientsList = React.useMemo(() => {
    if (!clients) return [];
    if (!clientSearchQuery) return clients;
    return clients.filter(
      (c) =>
        c.companyName
          ?.toLowerCase()
          .includes(clientSearchQuery.toLowerCase()) ||
        c.industry?.toLowerCase().includes(clientSearchQuery.toLowerCase()),
    );
  }, [clients, clientSearchQuery]);

  const uniqueDepartments = React.useMemo(() => {
    const depts = (users || [])
      .map((u) => u.department)
      .filter((d) => d && d.trim() !== "");
    const unique = Array.from(new Set(depts));

    const isExcluded = (d) => {
      const lower = (d || "").trim().toLowerCase();
      return (
        lower.includes("managing partner") ||
        lower.includes("managingpartner") ||
        lower.includes("operation manager") ||
        lower.includes("operationmanager") ||
        lower.includes("operations manager")
      );
    };

    const isGraphic = (d) => {
      const lower = (d || "").trim().toLowerCase();
      return lower.includes("graphic") || lower.includes("design");
    };

    const isCinema = (d) => {
      const lower = (d || "").trim().toLowerCase();
      return (
        lower.includes("cinematog") ||
        lower.includes("video") ||
        lower.includes("cinema") ||
        lower.includes("edit")
      );
    };

    // Find actual department key present in database or fallback to formatted default name
    const graphicKey = unique.find(isGraphic) || "Graphic Designer";
    const cinemaKey = unique.find(isCinema) || "Cinematographer";

    // Only Graphic Designer and Cinematographer tabs are shown on this dashboard
    return [graphicKey, cinemaKey];
  }, [users]);

  const getInitials = (name) => {
    if (!name) return "";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const initialFetchDoneRef = React.useRef(null);
  useEffect(() => {
    const currentUserId = (user?._id || user?.id)?.toString();
    if (!currentUserId) return;

    if (
      initialFetchDoneRef.current !== currentUserId ||
      (!projectsLoading && (!projects || projects.length === 0))
    ) {
      initialFetchDoneRef.current = currentUserId;
      dispatch(getProjects());
      dispatch(getUsers());
      dispatch(getClients());
    }
  }, [dispatch, user?._id, user?.id, projects?.length, projectsLoading]);

  useEffect(() => {
    if (clients && clients.length > 0 && !clientId && clients[0]?._id) {
      setClientId(clients[0]._id);
    }
  }, [clients, clientId]);

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!name || !clientId) return;
    dispatch(
      createProject({
        name,
        client: clientId,
        status,
        access,
      }),
    );
    setShowCreateModal(false);
    setName("");
    setClientId(clients[0]?._id || "");
    setStatus("Active");
    setAccess("Private");
  };

  const projectColors = [
    "bg-fuchsia-300 text-fuchsia-900 dark:bg-fuchsia-400 dark:text-fuchsia-950",
    "bg-emerald-300 text-emerald-900 dark:bg-emerald-400 dark:text-emerald-950",
    "bg-lime-300 text-lime-900 dark:bg-lime-400 dark:text-lime-950",
    "bg-indigo-300 text-indigo-900 dark:bg-indigo-400 dark:text-indigo-950",
    "bg-rose-300 text-rose-900 dark:bg-rose-400 dark:text-rose-950",
    "bg-cyan-300 text-cyan-900 dark:bg-cyan-400 dark:text-cyan-950",
  ];

  const handleToggleTaskComplete = async (task) => {
    const isCompleted = task.status === "Completed";
    const newStatus = isCompleted ? "Not Started" : "Completed";
    try {
      await updateTask({
        id: task._id,
        taskData: { status: newStatus },
      }).unwrap();
      toast.success(`Task marked as ${newStatus}`);
    } catch (err) {
      toast.error("Failed to update task status");
    }
  };

  const renderRocketCelebration = () => {
    if (!showCelebration || typeof document === "undefined") return null;
    return createPortal(
      <div className="fixed inset-0 z-[999999] pointer-events-none overflow-hidden select-none">
        <style
          dangerouslySetInnerHTML={{
            __html: `
        @keyframes launchSuperman {
          /* 1. START: Left Side Bottom Corner */
          0% {
            transform: translate3d(-100px, calc(100vh - 80px), 0) scale(0.5);
            opacity: 0;
          }
          12% {
            transform: translate3d(calc(12vw - 40px), calc(80vh - 100px), 0) scale(0.8);
            opacity: 1;
          }

          /* 2. CENTER: Grand Heroic View (Eye-level & larger for clear user view) */
          45% {
            transform: translate3d(calc(50vw - 160px), calc(48vh - 160px), 0) scale(1.3);
            opacity: 1;
          }
          62% {
            transform: translate3d(calc(65vw - 150px), calc(33vh - 150px), 0) scale(1.22);
            opacity: 1;
          }

          /* 3. END: Flying up and out directly through Top Right Corner */
          85% {
            transform: translate3d(calc(88vw - 100px), calc(12vh - 80px), 0) scale(0.95);
            opacity: 1;
          }
          100% {
            transform: translate3d(calc(100vw + 60px), -180px, 0) scale(0.65);
            opacity: 0;
          }
        }

        .superman-container {
          position: absolute;
          top: 0;
          left: 0;
          animation: launchSuperman 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          will-change: transform, opacity;
          filter: drop-shadow(0 20px 35px rgba(0, 0, 0, 0.35)) drop-shadow(0 0 25px rgba(59, 130, 246, 0.35));
        }
      `,
          }}
        />

        <div className="superman-container w-[320px] h-[320px]">
          <img
            src={supermanImg}
            alt="Superman"
            decoding="async"
            className="w-full h-full object-contain select-none pointer-events-none"
          />
        </div>
      </div>,
      document.body
    );
  };
  const roleNorm = (user?.role || "").toLowerCase().replace(/[\s_]+/g, "");
  const desigNorm = (
    user?.designation ||
    user?.department ||
    user?.profile?.department ||
    ""
  ).toLowerCase();
  const deptNorm = (
    user?.department ||
    user?.profile?.department ||
    ""
  ).toLowerCase();
  const isFinance =
    roleNorm === "finance" ||
    roleNorm === "accountant" ||
    deptNorm.includes("finance") ||
    deptNorm.includes("account") ||
    desigNorm.includes("finance") ||
    desigNorm.includes("account");
  const isSocialMediaManager =
    roleNorm === "socialmediamanager" ||
    roleNorm === "socialmediahead" ||
    deptNorm.includes("social media head") ||
    deptNorm.includes("social media manager") ||
    desigNorm.includes("social media head") ||
    desigNorm.includes("social media manager") ||
    (typeof window !== "undefined" &&
      window.location.pathname.includes("/socialmediamanager"));

  const isGraphicDesigner =
    roleNorm !== "admin" &&
    roleNorm !== "operationmanager" &&
    (roleNorm === "graphicdesigner" ||
      roleNorm === "designer" ||
      deptNorm.includes("graphic") ||
      deptNorm.includes("design") ||
      desigNorm.includes("graphic") ||
      desigNorm.includes("design"));

  const isCinematographer =
    roleNorm !== "admin" &&
    roleNorm !== "operationmanager" &&
    (roleNorm.includes("cinema") ||
      roleNorm.includes("video") ||
      roleNorm.includes("edit") ||
      deptNorm.includes("cinema") ||
      deptNorm.includes("video") ||
      deptNorm.includes("edit") ||
      deptNorm.includes("shoot") ||
      deptNorm.includes("camera") ||
      desigNorm.includes("cinema") ||
      desigNorm.includes("video") ||
      desigNorm.includes("edit") ||
      desigNorm.includes("shoot") ||
      desigNorm.includes("camera") ||
      (typeof window !== "undefined" &&
        (window.location.pathname.includes("/cinematographer") ||
          window.location.pathname.includes("/videographer"))));

  const isSocialMediaExecutive =
    roleNorm !== "admin" &&
    roleNorm !== "operationmanager" &&
    !isSocialMediaManager &&
    (roleNorm === "socialmediaexecutive" ||
      roleNorm.includes("executive") ||
      deptNorm.includes("social media executive") ||
      desigNorm.includes("social media executive") ||
      (deptNorm.includes("social") && deptNorm.includes("executive")) ||
      (desigNorm.includes("social") && desigNorm.includes("executive")) ||
      (deptNorm.includes("social media") && !deptNorm.includes("head") && !deptNorm.includes("manager")) ||
      (desigNorm.includes("social media") && !desigNorm.includes("head") && !desigNorm.includes("manager")) ||
      (deptNorm.includes("smm") && !deptNorm.includes("head") && !deptNorm.includes("manager")));

  // Full Stack Developer: no Shoot / Content calendar overview or Task Board widget
  const isFullStackDeveloper =
    roleNorm !== "admin" &&
    roleNorm !== "operationmanager" &&
    [deptNorm, desigNorm].some((v) => /full[\s_-]*stack/.test(v));

  // Mobile Developer: no Content Calendar overview on the dashboard
  const isMobileDev = isMobileDeveloper(user);

  const canShowShootCalendar =
    canReadShootCalendar && !isSocialMediaExecutive && !isFullStackDeveloper;

  // Sales department: no content calendar / task board widgets (admins & operation managers unaffected)
  const isSales =
    deptNorm.includes("sales") &&
    roleNorm !== "admin" &&
    roleNorm !== "operationmanager";

  const showContentCalendar =
    !isFinance &&
    !isGraphicDesigner &&
    !isCinematographer &&
    !isSales &&
    !isFullStackDeveloper &&
    !isMobileDev;

  const isOperationManager =
    roleNorm === "operationmanager" ||
    roleNorm === "operation manager" ||
    deptNorm.includes("operation manager") ||
    desigNorm.includes("operation manager") ||
    (typeof window !== "undefined" &&
      window.location.pathname.includes("/operationmanager"));

  const canSeeProjectsShortcut =
    !isSocialMediaManager &&
    !isOperationManager &&
    (roleNorm === "admin" ||
      roleNorm === "socialmediaexecutive" ||
      deptNorm.includes("social media executive") ||
      desigNorm.includes("social media executive") ||
      (deptNorm.includes("social media") && !isSocialMediaManager) ||
      (desigNorm.includes("social media") && !isSocialMediaManager) ||
      desigNorm.includes("admin"));

  return (
    <div className="space-y-4 pb-6 ">
      {renderRocketCelebration()}
      {/* GREETING */}
      <WelcomeUser />

      {/* Goal tasks (Left) & My Projects / View Task Board (Right) */}
      <div
        className={`grid grid-cols-1 ${canSeeProjectsShortcut || isGraphicDesigner || isCinematographer ? "xl:grid-cols-2" : "grid-cols-1"} gap-4 mt-2 relative z-10 items-stretch`}
      >
        {/* My Goals tasks card */}
        <div className="sidebar-bg rounded-xl border border-slate-200 dark:border-white/5 shadow-xs p-4 sm:p-5 flex flex-col min-h-[340px] relative w-full">
          {/* Header: Avatar, Title, Lock, and Dots menu */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              {/* Yellow initials avatar */}
              <div className="w-8 h-8 rounded-full bg-[#f5d05e] dark:bg-[#eab308]/90 text-[#543d02] font-semibold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                {getInitials(user?.name) || "Aw"}
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-gray-800 dark:text-gray-100">
                  My Goals tasks
                </h3>
                <FiLock
                  size={12}
                  className="text-slate-400 dark:text-slate-500 fill-slate-400 dark:fill-slate-500"
                />
                {goals.length > 0 && (
                  <span className="hidden sm:inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40 ml-1">
                    {goalStats.completed.length}/{goals.length} Done
                  </span>
                )}
              </div>
            </div>

            {/* Header Right: Sort Control & Menu */}
            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowGoalSortMenu((prev) => !prev)}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                  showGoalSortMenu || goalSortBy !== "newest"
                    ? "border-blue-500/40 bg-blue-50/60 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-400"
                    : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400"
                }`}
                title="Sort tasks"
              >
                <FiSliders
                  size={11}
                  className={goalSortBy !== "newest" ? "text-blue-500 dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}
                />
                <span className="text-[11px] font-semibold">
                  {goalSortBy === "dueDate"
                    ? "Due date"
                    : goalSortBy === "oldest"
                    ? "Oldest"
                    : goalSortBy === "alphabetical"
                    ? "A–Z"
                    : "Newest"}
                </span>
                <FiChevronDown
                  size={10}
                  className={`transition-transform duration-200 text-slate-400 dark:text-slate-500 ${
                    showGoalSortMenu ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* Rounded rectangular ... button */}
              <button
                type="button"
                onClick={() => setShowGoalSortMenu((prev) => !prev)}
                className={`w-7 h-6 rounded-lg border transition-all flex items-center justify-center cursor-pointer ${
                  showGoalSortMenu
                    ? "border-blue-500/40 bg-blue-50/60 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-400"
                    : "border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                }`}
                title="Sort options"
              >
                <span className="text-xs font-bold tracking-widest leading-none">
                  •••
                </span>
              </button>

              {/* Sort Popover Dropdown */}
              <AnimatePresence>
                {showGoalSortMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowGoalSortMenu(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-full mt-1.5 w-52 bg-white dark:bg-[#182234] rounded-xl border border-slate-200 dark:border-white/10 shadow-xl p-1.5 z-40"
                    >
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-white/5 mb-1 flex items-center justify-between">
                        <span>Sort tasks by</span>
                        <FiSliders size={10} />
                      </div>
                      {[
                        {
                          id: "newest",
                          label: "Newest posted",
                          desc: "Most recently created at top",
                        },
                        {
                          id: "oldest",
                          label: "Oldest posted",
                          desc: "First created at top",
                        },
                        {
                          id: "dueDate",
                          label: "Due date",
                          desc: "Closest deadline first",
                        },
                        {
                          id: "alphabetical",
                          label: "Alphabetical (A–Z)",
                          desc: "Order by task title",
                        },
                      ].map((opt) => {
                        const isSelected = goalSortBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setGoalSortBy(opt.id);
                              localStorage.setItem("my_goals_sort_by", opt.id);
                              setGoalPage(1);
                              setShowGoalSortMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                              isSelected
                                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold"
                                : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                            }`}
                          >
                            <div className="pr-2">
                              <div className="font-medium text-xs leading-none">
                                {opt.label}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-tight">
                                {opt.desc}
                              </div>
                            </div>
                            {isSelected ? (
                              <FiCheck
                                size={13}
                                className="text-blue-600 dark:text-blue-400 shrink-0"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Tabs matching reference image & Create task button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-white/5 pb-1 mb-2">
            <div className="flex items-center gap-4 sm:gap-6">
              {[
                {
                  id: "Pending",
                  label: `Pending (${goalStats.pending.length})`,
                },
                {
                  id: "Completed",
                  label: `Completed (${goalStats.completed.length})`,
                },
              ].map((tab) => {
                const isActive = goalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setGoalTab(tab.id);
                      setEditingGoalId(null);
                    }}
                    className={`text-xs font-semibold pb-1.5 cursor-pointer relative transition-colors ${
                      isActive
                        ? "text-slate-900 dark:text-white"
                        : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <motion.div
                        layoutId="activeAdminGoalTab"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-indigo-600 dark:bg-indigo-400 rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* + Create task button - only visible in Pending tab */}
            {goalTab === "Pending" && (
              <button
                type="button"
                onClick={() => handleCreateGoal(null, "")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
              >
                <FiPlus size={13} />
                <span>Create task</span>
              </button>
            )}
          </div>
          <div className="flex-1 flex flex-col pt-0.5">
            {/* Tasks List with bottom border lines */}
            <div className="flex-1 min-h-46.25 overflow-y-auto custom-scrollbar pr-1 mt-0.5 divide-y divide-slate-100 dark:divide-white/5">
              {goalsLoading || (goalsFetching && goals.length === 0) ? (
                <div className="space-y-2 py-2">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="flex items-center justify-between py-2 px-1 animate-pulse"
                    >
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-white/10 shrink-0" />
                        <div className="h-3.5 bg-slate-200 dark:bg-white/10 rounded w-48 max-w-[70%]" />
                      </div>
                      <div className="w-16 h-3.5 bg-slate-200 dark:bg-white/10 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {paginatedGoals.map((g) => {
                    const dateText = formatGoalDates(g.startDate, g.endDate);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const isOverdueGoal =
                      g.endDate && new Date(g.endDate) < today && !g.completed;

                    return (
                      <div
                        key={g._id}
                        className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors group/row"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1 pl-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleGoalComplete(g);
                            }}
                            className="shrink-0 focus:outline-none cursor-pointer active:scale-90 transition-transform duration-150"
                          >
                            {g.completed ? (
                              <div className="w-5 h-5 rounded-full bg-gradient-to-br from-emerald-400 to-green-600 border border-emerald-600 shadow-sm shadow-emerald-500/40 flex items-center justify-center text-white transform transition-all duration-300 scale-105">
                                <FiCheck size={11} className="stroke-[4]" />
                              </div>
                            ) : (
                              <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 flex items-center justify-center hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-all duration-300 group-hover:border-emerald-400">
                                <FiCheck
                                  size={11}
                                  className="text-transparent group-hover/row:text-slate-200 dark:group-hover/row:text-slate-700 transition-colors"
                                />
                              </div>
                            )}
                          </button>

                          {/* Title Editable Directly */}
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              placeholder="Write a task name"
                              defaultValue={g.taskName}
                              autoFocus={g._id === newCreatedGoalId}
                              onFocus={() => {
                                if (g._id === newCreatedGoalId) {
                                  setTimeout(() => {
                                    setNewCreatedGoalId(null);
                                  }, 50);
                                }
                              }}
                              onBlur={async (e) => {
                                const val = e.target.value.trim();
                                if (val !== g.taskName) {
                                  try {
                                    await updateGoal({
                                      id: g._id,
                                      goalData: { taskName: val },
                                    }).unwrap();
                                    toast.success("Goal updated");
                                  } catch {
                                    toast.error("Failed to update goal name");
                                  }
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleExistingGoalEnter(g, e.target.value);
                                }
                              }}
                              className={`goal-inline-input text-xs w-full focus:outline-none py-0.5 ${
                                g.completed
                                  ? "goal-completed-text"
                                  : "text-slate-700 dark:text-slate-200"
                              }`}
                            />
                            {g.completed && g.completedAt && (
                              <span className="text-[9px] text-slate-400 dark:text-slate-550 block -mt-0.5 font-medium pl-0.5">
                                {(() => {
                                  const d = new Date(g.completedAt);
                                  const timeStr = d.toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  });
                                  const dateStr = d.toLocaleDateString([], {
                                    month: "short",
                                    day: "numeric",
                                  });
                                  return `Completed at ${timeStr}, ${dateStr}`;
                                })()}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right Date and Actions */}
                        <div className="flex items-center gap-2 shrink-0 pr-0.5">
                          {/* Start Date Badge */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCalendarGoalId(
                                activeCalendarGoalId === g._id ? null : g._id,
                              );
                              setCalendarTarget("start");
                            }}
                            className="text-[11px] text-slate-450 dark:text-slate-500 font-normal cursor-pointer hover:underline flex items-center gap-1"
                          >
                            {dateText ? (
                              <span
                                className={`px-1.5 py-0.5 rounded-full font-semibold text-[10px] border ${
                                  isOverdueGoal
                                    ? "bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900/25"
                                    : "bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-950/20 dark:text-blue-400 dark:border-white/5"
                                }`}
                              >
                                {dateText}
                              </span>
                            ) : (
                              /* Dashed circle wrapper around calendar icon when date is missing */
                              <div className="w-5 h-5 rounded-full border border-dashed border-slate-350 dark:border-slate-650 flex items-center justify-center text-slate-455 hover:text-blue-500 cursor-pointer">
                                <FiCalendar size={10} />
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGoalClick(g._id);
                            }}
                            className="w-5 h-5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/20 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0 opacity-0 group-hover/row:opacity-100"
                          >
                            <FiTrash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {activeTabGoals.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center py-8">
                      <FiCheck className="w-6 h-6 text-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 rounded-full p-1 mb-1" />
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {goalTab === "Pending"
                          ? "No pending goals — you're all caught up!"
                          : "No completed goals yet"}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        {goalTab === "Pending"
                          ? "Click '+ Create task' above to add your first goal"
                          : "Track your target & completed goals here"}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Pagination Controls - always rendered (hidden when 1 page) so card height stays fixed */}
            {(
              <div
                className={`flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5 mt-auto bg-transparent px-0.5 ${
                  totalGoalPages > 1 ? "" : "invisible"
                }`}
                aria-hidden={totalGoalPages > 1 ? undefined : true}
              >
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-550 select-none">
                  Page {goalPage} of {totalGoalPages}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setGoalPage((prev) => Math.max(prev - 1, 1))}
                    disabled={goalPage === 1}
                    className="w-6 h-6 rounded-md border border-slate-200 dark:border-white/10 flex items-center justify-center text-xs text-slate-455 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer"
                  >
                    &lt;
                  </button>
                  <button
                    onClick={() =>
                      setGoalPage((prev) => Math.min(prev + 1, totalGoalPages))
                    }
                    disabled={goalPage === totalGoalPages}
                    className="w-6 h-6 rounded-md border border-slate-200 dark:border-white/10 flex items-center justify-center text-xs text-slate-455 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>
              </div>
            )}
          </div>

          {activeCalendarGoalId && (
            <>
              <div
                className="fixed inset-0 z-40 bg-transparent cursor-default"
                onClick={() => setActiveCalendarGoalId(null)}
              />
              {renderCalendarPopover(
                activeCalendarGoalId,
                goals.find((g) => g._id === activeCalendarGoalId)?.startDate,
                goals.find((g) => g._id === activeCalendarGoalId)?.endDate,
                async (start, end) => {
                  try {
                    await updateGoal({
                      id: activeCalendarGoalId,
                      goalData: {
                        startDate: start ? start.toISOString() : null,
                        endDate: end ? end.toISOString() : null,
                      },
                    }).unwrap();
                  } catch (err) {
                    toast.error("Failed to update dates");
                  }
                },
              )}
            </>
          )}
        </div>

        {/* MY PROJECTS card - shown ONLY for Admin, Operation Manager, and Social Media Executive */}
        {canSeeProjectsShortcut && (
          <div className="sidebar-bg rounded-xl border border-slate-200 dark:border-[#223149] shadow-xs p-4 sm:p-5 flex flex-col justify-between min-h-[200px]">
            <div>
              {/* Header: Title, Count, Go to project page, Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-black text-indigo-700 dark:text-white uppercase tracking-wider">
                    My Projects
                  </h3>
                  <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/50 dark:border-indigo-800/40">
                    {userProjects?.length || 0}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Link
                    to={`/${user?.role}/projects`}
                    className="text-[11px] font-bold text-indigo-600 dark:text-[#a5b4fc] hover:underline cursor-pointer flex items-center gap-0.5"
                  >
                    <span>Go to project page</span>
                    <FiChevronRight size={12} />
                  </Link>

                  {/* Header Quick Pagination Controls */}
                  {totalProjectPages > 1 && (
                    <div className="flex items-center gap-1 bg-white/60 dark:bg-[#131d2e] border border-slate-200 dark:border-[#223149] rounded-lg p-0.5">
                      <button
                        type="button"
                        disabled={projectPage === 1}
                        onClick={() =>
                          setProjectPage((prev) => Math.max(1, prev - 1))
                        }
                        className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all"
                        title="Previous page"
                      >
                        ‹
                      </button>
                      <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 px-1">
                        {projectPage}/{totalProjectPages}
                      </span>
                      <button
                        type="button"
                        disabled={projectPage >= totalProjectPages}
                        onClick={() =>
                          setProjectPage((prev) =>
                            Math.min(totalProjectPages, prev + 1),
                          )
                        }
                        className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all"
                        title="Next page"
                      >
                        ›
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Grid list of project blocks */}
              <div className="flex flex-wrap gap-2.5 items-center align-top content-start">
                {/* Compact Dashed Create Project Button */}
                <div
                  onClick={() => setShowCreateModal(true)}
                  className="w-36 h-12 border-2 border-dashed border-indigo-400/60 hover:border-indigo-500 dark:border-indigo-500/50 hover:dark:border-indigo-400 rounded-xl flex items-center justify-center gap-2 cursor-pointer bg-indigo-50/50 dark:bg-[#131d2e] hover:bg-indigo-50 dark:hover:bg-[#1a2538] transition-all text-indigo-700 dark:text-indigo-200 px-3 py-1.5 shrink-0 group shadow-2xs"
                >
                  <div className="w-5 h-5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 flex items-center justify-center text-indigo-600 dark:text-indigo-300 group-hover:scale-110 transition-transform">
                    <FiPlus size={13} className="stroke-[3]" />
                  </div>
                  <span className="text-[11px] font-black tracking-tight truncate text-indigo-900 dark:text-[#f8fafc]">
                    Create Project
                  </span>
                </div>

                {/* Paginated projects list */}
                {projectsLoading && (!projects || projects.length === 0) ? (
                  [1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="w-48 sm:w-52 h-12 bg-slate-100 dark:bg-white/5 rounded-xl px-3 py-1.5 flex items-center gap-2.5 animate-pulse border border-slate-200/50 dark:border-white/5 shrink-0"
                    >
                      <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-white/10 shrink-0" />
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <div className="h-3 bg-slate-200 dark:bg-white/10 rounded w-24 max-w-[80%]" />
                        <div className="h-2 bg-slate-200 dark:bg-white/10 rounded w-14" />
                      </div>
                    </div>
                  ))
                ) : (
                  <>
                    {paginatedUserProjects &&
                      paginatedUserProjects.map((proj) => {
                        const clientObj = getClientObjectForProject(proj);
                        return (
                          <Link
                            key={proj._id}
                            to={`/${user?.role}/projects?id=${proj._id}`}
                            className="w-48 sm:w-52 h-12 bg-white dark:bg-[#131d2e] rounded-xl px-3 py-1.5 flex items-center gap-2.5 border border-slate-200/90 dark:border-[#223149] shadow-2xs hover:shadow-md hover:border-indigo-400 dark:hover:border-indigo-500/50 transition-all cursor-pointer text-left block shrink-0 group"
                          >
                            <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 border border-indigo-100 dark:border-indigo-900/40 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                              <FiLayers size={13} />
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col justify-center">
                              <h4 className="text-[11.5px] font-black text-[#0f172a] dark:text-[#f8fafc] truncate leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {proj.name}
                              </h4>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                {clientObj && (
                                  <ClientBadge
                                    client={clientObj}
                                    size="sm"
                                    className="!text-[8px] !py-[0.5px] !px-1.5 font-black"
                                  />
                                )}
                                <span className="text-[8px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                                  {proj.status || "Active"}
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })}

                    {(!paginatedUserProjects || paginatedUserProjects.length === 0) && !projectsLoading && (
                      <div className="flex items-center gap-2 py-2 px-3 text-slate-400 dark:text-slate-500 text-xs">
                        <span>No projects yet. Click Create Project to begin!</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Footer Pagination Bar */}
            {totalProjectPages > 1 && (
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200 dark:border-[#223149] text-[10px] font-bold text-slate-500 dark:text-slate-400">
                <span>
                  Showing {(projectPage - 1) * PROJECTS_PER_PAGE + 1}–
                  {Math.min(
                    projectPage * PROJECTS_PER_PAGE,
                    userProjects?.length || 0,
                  )}{" "}
                  of {userProjects?.length || 0} projects
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={projectPage === 1}
                    onClick={() =>
                      setProjectPage((prev) => Math.max(1, prev - 1))
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#223149] text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#131d2e] hover:bg-slate-100 dark:hover:bg-[#1a2538] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all flex items-center gap-1"
                  >
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={projectPage >= totalProjectPages}
                    onClick={() =>
                      setProjectPage((prev) =>
                        Math.min(totalProjectPages, prev + 1),
                      )
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#223149] text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-[#131d2e] hover:bg-slate-100 dark:hover:bg-[#1a2538] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all flex items-center gap-1"
                  >
                    <span>Next</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right side: View Task Board (Graphic Designer & Cinematographer) */}
        {!canSeeProjectsShortcut && (isGraphicDesigner || isCinematographer) && (
          <div className="w-full flex">
            <GraphicDesignerDeadlines user={user} />
          </div>
        )}
      </div>

      {/* ─── CALENDAR OVERVIEW SECTION ───
          Admin & Operation Manager: row 1 = Content Calendar (left) + Pending Commitments chart (right),
          row 2 = Shoot Calendar full width.
          Others: two columns (Left: Shoot, Right: Content). */}
      {!isFinance && (canShowShootCalendar || showContentCalendar) && (roleNorm === "admin" || isOperationManager) && (
        <div className="flex flex-col gap-4 mt-4 mb-4">
          {showContentCalendar && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
              <div className="w-full flex min-w-0">
                <ContentCalendarOverview />
              </div>
              <div className="w-full flex min-w-0">
                <PendingCommitmentChart />
              </div>
            </div>
          )}

          {canShowShootCalendar && (
            <div className="w-full flex">
              <ShootCalendarOverview />
            </div>
          )}
        </div>
      )}

      {!isFinance && (canShowShootCalendar || showContentCalendar) && !(roleNorm === "admin" || isOperationManager) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4 mb-4 items-stretch">
          {canShowShootCalendar && (
            <div className={`w-full flex ${!showContentCalendar ? "xl:col-span-2" : ""}`}>
              <ShootCalendarOverview />
            </div>
          )}

          {showContentCalendar && (
            <div className={`w-full flex ${!canShowShootCalendar ? "xl:col-span-2" : ""}`}>
              <ContentCalendarOverview />
            </div>
          )}
        </div>
      )}

      {/* .................................................Dashboard Cards / Assigned Clients.............................. */}
      {!isFinance && !isGraphicDesigner && !isCinematographer && (() => {
        const deptLower = (user?.department || "").toLowerCase();
        const roleLower = (user?.role || "").toLowerCase();
        const isHr =
          roleLower === "humanresource" ||
          roleLower === "hr" ||
          deptLower.includes("hr") ||
          deptLower.includes("human resource");

        const canViewFullCards =
          user?.role === "admin" ||
          user?.role === "operationmanager" ||
          isHr;

        return (
          <div className="mb-4 md:p-4">
            <DashboardCards />
          </div>
        );
      })()}

      {/* ............................................status cards .......................................... */}
      {(user?.role === "admin" ||
        user?.role === "operationmanager" ||
        isSocialMediaExecutive) &&
        !isSocialMediaManager && (
        <div className="w-full py-4 md:py-10">
          {/* Department Tabs */}
          <div className="flex justify-center w-full mb-8 px-2">
            <div
              className={`flex gap-1.5 p-2.5 border rounded-full shadow-inner max-w-full overflow-x-auto scrollbar-hide no-scrollbar backdrop-blur-md ${isDark ? "bg-slate-50 border-slate-100" : "bg-slate-100/80 border-slate-200/50"}`}
              style={{
                scrollbarWidth: "none",
                msOverflowStyle: "none",
              }}
            >
              {uniqueDepartments.map((dept) => {
                const isActive = activeDeptTab === dept;
                return (
                  <button
                    key={dept}
                    onClick={() => setActiveDeptTab(dept)}
                    className={`relative px-4 py-2 rounded-full text-[12px] font-bold transition-colors duration-300 whitespace-nowrap cursor-pointer z-10 ${
                      isActive
                        ? "text-white"
                        : isDark
                          ? "text-slate-400 hover:text-yellow-400"
                          : "text-slate-600 hover:text-slate-800"
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeDeptTabIndicator"
                        className={`absolute inset-0 ${activeAccentBgClass} rounded-full -z-10 shadow-md dark:shadow-none`}
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 30,
                        }}
                      />
                    )}
                    <span>{dept}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content */}
          <React.Suspense
            fallback={
              <GraphicDesignerDashboardSkeleton targetDept={activeDeptTab} />
            }
          >
            {(["Graphic Designer", "VideoGrapher", "Cinematographer"].some(
              (k) => activeDeptTab?.toLowerCase().includes(k.toLowerCase()),
            ) ||
              activeDeptTab?.toLowerCase().includes("design") ||
              activeDeptTab?.toLowerCase().includes("cinema") ||
              activeDeptTab?.toLowerCase().includes("video")) &&
              !isSocialMediaManager && (
              <GraphicDesignerDashboard
                targetDept={activeDeptTab}
                parentTasks={tasks}
                parentLoading={tasksLoading}
              />
            )}
            {activeDeptTab?.toLowerCase().includes("web") && (
              <WebDeveloperDashboard targetDept={activeDeptTab} parentTasks={tasks} />
            )}
            {activeDeptTab?.toLowerCase().includes("mobile") && (
              <MobileDeveloperDashboard targetDept={activeDeptTab} parentTasks={tasks} />
            )}
            {activeDeptTab?.toLowerCase().includes("social") && (
              <SocialMediaManagerDashboard targetDept={activeDeptTab} />
            )}
            {activeDeptTab?.toLowerCase().includes("seo") && (
              <SEOSpecialistDashboard targetDept={activeDeptTab} parentTasks={tasks} />
            )}
            {activeDeptTab?.toLowerCase().includes("performance") && (
              <PerformanceMarketerDashboard targetDept={activeDeptTab} parentTasks={tasks} />
            )}

            {!activeDeptTab?.toLowerCase().includes("graphic") &&
              !activeDeptTab?.toLowerCase().includes("design") &&
              !activeDeptTab?.toLowerCase().includes("cinema") &&
              !activeDeptTab?.toLowerCase().includes("video") &&
              !activeDeptTab?.toLowerCase().includes("web") &&
              !activeDeptTab?.toLowerCase().includes("mobile") &&
              !activeDeptTab?.toLowerCase().includes("social") &&
              !activeDeptTab?.toLowerCase().includes("seo") &&
              !activeDeptTab?.toLowerCase().includes("performance") &&
              !isSocialMediaManager && (
                <GraphicDesignerDashboard
                  targetDept={activeDeptTab}
                  parentTasks={tasks}
                  parentLoading={tasksLoading}
                />
              )}
          </React.Suspense>
        </div>
      )}
      {/* end................................................................................................... */}

      {/* Task status shortcut widget for non-admin team members */}
      {user &&
        user?.role !== "admin" &&
        user?.role !== "operationmanager" &&
        user?.department?.toLowerCase() !== "social media manager" &&
        user?.department?.toLowerCase() !== "social media executive" &&
        !user?.department?.toLowerCase()?.includes("social media") &&
        !isSocialMediaManager &&
        !isSocialMediaExecutive &&
        !isFinance &&
        !isSales &&
        !isGraphicDesigner &&
        !isCinematographer &&
        !isFullStackDeveloper && (
          <div className="w-full mt-4">
            <GraphicDesignerDeadlines user={user} />
          </div>
        )}

      {/* CREATE PROJECT OFFCANVAS DRAWER */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateModal(false)}
              className="absolute inset-0 bg-slate-900/40 dark:bg-[#111111]/70 backdrop-blur-[2px]"
            />
            {/* Side Sheet */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", ease: "easeOut", duration: 0.3 }}
              className="relative w-full max-w-md bg-white dark:bg-[#111111] h-full shadow-2xl flex flex-col z-10 border-l border-slate-100 dark:border-white/5"
            >
              {/* Header */}
              <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50/50 dark:bg-[#1a1a1a]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-[#3b82f6]/10 border border-blue-100 dark:border-[#3b82f6]/20 flex items-center justify-center text-blue-600 dark:text-[#3b82f6]">
                    <FiBriefcase size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-800 dark:text-white">
                      Add New Project
                    </h2>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                      Project Details
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-center text-slate-400 hover:text-slate-650 transition-colors"
                >
                  <FiX size={18} />
                </button>
              </div>

              {/* Form Content */}
              <form
                onSubmit={handleCreateSubmit}
                className="flex-1 flex flex-col overflow-hidden"
              >
                <div className="flex-1 p-6 space-y-6 overflow-y-auto">
                  {/* Name field */}
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                      Project Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter project name..."
                      className="w-full px-4 py-3 rounded-2xl bg-slate-50/60 dark:bg-[#0a0a0a] border border-slate-155 dark:border-white/10 focus:outline-none focus:border-blue-500 dark:focus:border-[#3b82f6] focus:bg-white dark:focus:bg-[#111111] text-sm text-slate-700 dark:text-white placeholder-slate-400 transition-all focus:shadow-sm"
                    />
                  </div>

                  {/* Client Select field */}
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                      Client <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        required
                        className="w-full px-4 py-3 pr-10 rounded-2xl bg-slate-50/60 dark:bg-[#0a0a0a] border border-slate-155 dark:border-white/10 focus:outline-none focus:border-blue-500 dark:focus:border-[#3b82f6] focus:bg-white dark:focus:bg-[#111111] text-sm text-slate-700 dark:text-white cursor-pointer appearance-none transition-all focus:shadow-sm"
                      >
                        <option value="" className="dark:bg-[#111111]">
                          Select a client
                        </option>
                        {clients?.map((c) => (
                          <option
                            key={c._id}
                            value={c._id}
                            className="dark:bg-[#111111]"
                          >
                            {c.companyName || c.name}
                          </option>
                        ))}
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <FiChevronDown size={16} />
                      </div>
                    </div>
                  </div>

                  {/* Access Select field */}
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                      Access
                    </label>
                    <div className="relative">
                      <select
                        value={access}
                        onChange={(e) => setAccess(e.target.value)}
                        className="w-full px-4 py-3 pr-10 rounded-2xl bg-slate-50/60 dark:bg-[#0a0a0a] border border-slate-155 dark:border-white/10 focus:outline-none focus:border-blue-500 dark:focus:border-[#3b82f6] focus:bg-white dark:focus:bg-[#111111] text-sm text-slate-700 dark:text-white cursor-pointer appearance-none transition-all focus:shadow-sm"
                      >
                        <option value="Private" className="dark:bg-[#111111]">
                          Private
                        </option>
                        <option value="Public" className="dark:bg-[#111111]">
                          Public
                        </option>
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <FiChevronDown size={16} />
                      </div>
                    </div>
                  </div>

                  {/* Status Select field */}
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                      Status
                    </label>
                    <div className="relative">
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="w-full px-4 py-3 pr-10 rounded-2xl bg-slate-50/60 dark:bg-[#0a0a0a] border border-slate-155 dark:border-white/10 focus:outline-none focus:border-blue-500 dark:focus:border-[#3b82f6] focus:bg-white dark:focus:bg-[#111111] text-sm text-slate-700 dark:text-white cursor-pointer appearance-none transition-all focus:shadow-sm"
                      >
                        <option value="Active" className="dark:bg-[#111111]">
                          Active
                        </option>
                        <option value="On Hold" className="dark:bg-[#111111]">
                          On Hold
                        </option>
                        <option value="Completed" className="dark:bg-[#111111]">
                          Completed
                        </option>
                        <option value="Inactive" className="dark:bg-[#111111]">
                          Inactive
                        </option>
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <FiChevronDown size={16} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="p-6 border-t border-slate-100 dark:border-white/5 bg-slate-50/30 dark:bg-[#1a1a1a] flex justify-end gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-5 py-3 rounded-2xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 active:scale-95 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-3 rounded-2xl bg-blue-600 dark:bg-[#3b82f6] hover:bg-blue-500 dark:hover:bg-[#ccff00] text-white dark:text-black text-sm font-bold shadow-md shadow-blue-500/10 dark:shadow-[#3b82f6]/20 active:scale-95 transition-all"
                  >
                    Create Project
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboardmain;
