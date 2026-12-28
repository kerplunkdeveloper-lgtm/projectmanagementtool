import React, { useEffect, useState, useRef, useMemo } from "react";
import ReactDOM from "react-dom";
import { useSelector, useDispatch } from "react-redux";
import { logoutUser } from "../../features/auth/authSlice";
import { getProfile, clearProfile } from "../../features/profile/profileSlice";
import { getClients } from "../../features/clients/clientslice";
import { useNavigate, useLocation } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import {
  useGetNotificationsQuery,
  useMarkAsReadMutation,
  useMarkAllAsReadMutation,
  useDeleteNotificationMutation,
  useGetProjectsQuery,
  useGetTasksQuery,
  useGetTeamActivityQuery,
} from "../../features/api/apiSlice";
import toast from "react-hot-toast";
import { HiOutlineMenuAlt3 } from "react-icons/hi";
import {
  FiBell,
  FiSearch,
  FiUser,
  FiLogOut,
  FiChevronDown,
  FiCheckSquare,
  FiBriefcase,
  FiCheck,
  FiInfo,
  FiTrash2,
  FiSun,
  FiMoon,
  FiMonitor,
  FiMessageSquare,
  FiCompass,
  FiArrowLeft,
  FiX,
  FiFileText,
  FiVideo,
  FiCalendar,
  FiClock,
  FiUsers,
  FiStar,
  FiGrid,
  FiPackage,
  FiKey,
  FiTarget,
} from "react-icons/fi";
import { LuDoorOpen } from "react-icons/lu";
import { FaMapMarkerAlt } from "react-icons/fa";
import { motion, AnimatePresence } from "framer-motion";
import TeamActiveDrawer from "../common/TeamActiveDrawer";
import { useSocketContext } from "../../context/SocketContext";

const ACCENT_NAVBAR_MAP = {
  emerald: {
    hoverBorder: "hover:border-emerald-500/50",
    dot: "bg-emerald-500",
    ping: "bg-emerald-400",
    badge: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    hoverText: "group-hover:text-emerald-500",
  },
  "neon-green": {
    hoverBorder: "hover:border-[#00f721]/60",
    dot: "bg-[#00f721]",
    ping: "bg-[#00f721]",
    badge: "bg-[#00f721]/15 text-[#009e15] dark:text-[#00f721] border-[#00f721]/30",
    hoverText: "group-hover:text-[#00b018] dark:group-hover:text-[#00f721]",
  },
  volt: {
    hoverBorder: "hover:border-[#a3c921]/60",
    dot: "bg-[#a3c921] dark:bg-[#ccf141]",
    ping: "bg-[#ccf141]",
    badge: "bg-[#ccf141]/30 text-[#567500] dark:bg-[#ccf141]/15 dark:text-[#ccf141] border-[#a3c921]/40 dark:border-[#ccf141]/30",
    hoverText: "group-hover:text-[#567500] dark:group-hover:text-[#ccf141]",
  },
  default: {
    hoverBorder: "hover:border-blue-500/50",
    dot: "bg-blue-500",
    ping: "bg-blue-400",
    badge: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/20",
    hoverText: "group-hover:text-blue-500",
  },
  violet: {
    hoverBorder: "hover:border-violet-500/50",
    dot: "bg-violet-500",
    ping: "bg-violet-400",
    badge: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/20",
    hoverText: "group-hover:text-violet-500",
  },
  amber: {
    hoverBorder: "hover:border-amber-500/50",
    dot: "bg-amber-500",
    ping: "bg-amber-400",
    badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20",
    hoverText: "group-hover:text-amber-500",
  },
  rose: {
    hoverBorder: "hover:border-rose-500/50",
    dot: "bg-rose-500",
    ping: "bg-rose-400",
    badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/20",
    hoverText: "group-hover:text-rose-500",
  },
  cyan: {
    hoverBorder: "hover:border-cyan-500/50",
    dot: "bg-cyan-500",
    ping: "bg-cyan-400",
    badge: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
    hoverText: "group-hover:text-cyan-500",
  },
  indigo: {
    hoverBorder: "hover:border-indigo-500/50",
    dot: "bg-indigo-500",
    ping: "bg-indigo-400",
    badge: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
    hoverText: "group-hover:text-indigo-500",
  },
  teal: {
    hoverBorder: "hover:border-teal-500/50",
    dot: "bg-teal-500",
    ping: "bg-teal-400",
    badge: "bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/20",
    hoverText: "group-hover:text-teal-500",
  },
};

// Status words inside notification messages get their own colour
const NOTIFICATION_STATUS_COLORS = {
  "not started": "text-slate-500 dark:text-slate-400",
  pending: "text-slate-500 dark:text-slate-400",
  "in progress": "text-blue-600 dark:text-blue-400",
  "in review": "text-violet-600 dark:text-violet-400",
  review: "text-violet-600 dark:text-violet-400",
  "on hold": "text-amber-600 dark:text-amber-400",
  blocked: "text-amber-600 dark:text-amber-400",
  correction: "text-orange-600 dark:text-orange-400",
  rejected: "text-rose-600 dark:text-rose-400",
  cancelled: "text-rose-600 dark:text-rose-400",
  completed: "text-emerald-600 dark:text-emerald-400",
  approved: "text-emerald-600 dark:text-emerald-400",
  done: "text-emerald-600 dark:text-emerald-400",
};

// Matches statuses like "In Review", "in-progress", "On Hold" (whole words only)
const NOTIFICATION_STATUS_REGEX =
  /\b(not[\s-]started|in[\s-]progress|in[\s-]review|on[\s-]hold|pending|blocked|correction|rejected|cancelled|completed|approved)\b/gi;

const renderNotificationMessage = (message) => {
  if (!message) return null;
  const parts = message.split(NOTIFICATION_STATUS_REGEX);
  return parts.map((part, i) => {
    // split() with a capture group puts matches at odd indexes
    if (i % 2 === 0) return part;
    const key = part.toLowerCase().replace("-", " ");
    return (
      <span
        key={i}
        className={`${NOTIFICATION_STATUS_COLORS[key] || "text-indigo-600 dark:text-indigo-400"} font-black`}
      >
        {part}
      </span>
    );
  });
};

const Navbar = ({ setSidebarOpen, sidebarOpen, presence }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const dropdownRef = useRef(null);
  const appsRef = useRef(null);
  const [openApps, setOpenApps] = useState(false);
  const notificationRef = useRef(null);
  const [openDropdown, setOpenDropdown] = useState(false);
  const [openNotifications, setOpenNotifications] = useState(false);
  const [isTeamActiveOpen, setIsTeamActiveOpen] = useState(false);

  const { user } = useSelector((state) => state.auth);
  const deptLower = (user?.department || "").toLowerCase();
  const isHr =
    user?.role === "humanresource" ||
    user?.role === "hr" ||
    deptLower.includes("hr") ||
    deptLower.includes("human resource") ||
    user?.department === "HR";
  const userPerm = user?.permissions?.manage_users;
  const hasUsersPerm = userPerm === true || Boolean(userPerm?.read || userPerm?.write);
  const canViewTeamActive = Boolean(
    user?.role === "admin" ||
    user?.role === "operationmanager" ||
    isHr ||
    hasUsersPerm
  );

  // Real-time team activity summary for live active counter badge (Admin, Operation Manager & HR)
  const { data: teamActivitySummary } = useGetTeamActivityQuery(undefined, {
    skip: !canViewTeamActive,
    pollingInterval: 30000,
  });
  const { onlineUserIds } = useSocketContext() || {};
  const teamOnlineCount = useMemo(() => {
    if (Array.isArray(onlineUserIds) && onlineUserIds.length > 0) {
      if (teamActivitySummary?.users) {
        return teamActivitySummary.users.filter((u) =>
          onlineUserIds.includes(u._id?.toString())
        ).length;
      }
      return onlineUserIds.length;
    }
    return teamActivitySummary?.summary?.onlineCount || 0;
  }, [onlineUserIds, teamActivitySummary]);
  const { profile, loading: profileLoading } = useSelector((state) => state.profile);
  const { clients = [], loading: clientsLoading } = useSelector((state) => state.clients);
  const { theme, setTheme, sidebarLayout, accentColor = "neon-green" } = useTheme();
  const activeAccent = ACCENT_NAVBAR_MAP[accentColor] || ACCENT_NAVBAR_MAP["neon-green"];

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  // BUG-06 FIX: Only fetch projects & tasks when search modal is open (lazy fetch)
  const { data: projects = [] } = useGetProjectsQuery(undefined, {
    skip: !user || !showSearchModal,
  });
  const { data: tasks = [] } = useGetTasksQuery(undefined, {
    skip: !user || !showSearchModal,
  });

  const { data: notifications = [] } = useGetNotificationsQuery(undefined, {
    skip: !user,
    pollingInterval: 120000, // 2 min polling instead of 60s
    refetchOnFocus: false,   // avoid tab-switch refetch storms
    refetchOnReconnect: true,
  });

  const [markAsReadTrigger] = useMarkAsReadMutation();
  const [markAllAsReadTrigger] = useMarkAllAsReadMutation();
  const [deleteNotificationTrigger] = useDeleteNotificationMutation();

  const unreadCount = (notifications || []).filter((n) => !n.isRead).length;

  const getNotificationDateMeta = (dateStr) => {
    if (!dateStr) return { label: "Earlier", type: "other" };
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return { label: "Earlier", type: "other" };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const itemDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());

    const diffTime = today.getTime() - itemDate.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      return { label: "Today", type: "today" };
    } else if (diffDays === 1) {
      return { label: "Yesterday", type: "yesterday" };
    } else {
      const isSameYear = d.getFullYear() === now.getFullYear();
      const label = d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        ...(isSameYear ? {} : { year: "numeric" }),
      });
      return { label, type: "other" };
    }
  };

  // Real-time ticker to keep "Just now" and "Xm ago" fresh automatically.
  // Those labels only exist inside the notifications dropdown, so tick only while it is open
  // (otherwise the whole navbar re-rendered every 10s on every page).
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!openNotifications) return undefined;
    const timer = setInterval(() => setTick((t) => t + 1), 10000);
    return () => clearInterval(timer);
  }, [openNotifications]);

  const getNotificationTimeInfo = (dateStr) => {
    if (!dateStr) return { text: "", isJustNow: false };
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return { text: "", isJustNow: false };

    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);

    // If within 60 seconds (or slight server clock drift), display "Just now"
    if (diffSec < 60) {
      return { text: "Just now", isJustNow: true };
    }

    // Under 60 minutes -> relative minutes (e.g. 5m ago)
    if (diffMin < 60) {
      return { text: `${diffMin}m ago`, isJustNow: false };
    }

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const itemDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round(
      (today.getTime() - itemDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    const timeStr = d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (diffDays <= 0) {
      return { text: `Today at ${timeStr}`, isJustNow: false };
    } else if (diffDays === 1) {
      return { text: `Yesterday at ${timeStr}`, isJustNow: false };
    } else {
      const dateFormatted = d.toLocaleDateString([], {
        month: "short",
        day: "numeric",
      });
      return { text: `${dateFormatted} at ${timeStr}`, isJustNow: false };
    }
  };

  const formatNotificationTime = (dateStr) => {
    return getNotificationTimeInfo(dateStr).text;
  };

  const groupedNotifications = useMemo(() => {
    if (!notifications || notifications.length === 0) return [];

    const sorted = [...notifications].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );

    const groups = [];
    let currentGroup = null;

    sorted.forEach((n) => {
      const meta = getNotificationDateMeta(n.createdAt);
      if (!currentGroup || currentGroup.label !== meta.label) {
        currentGroup = {
          label: meta.label,
          type: meta.type,
          items: [n],
        };
        groups.push(currentGroup);
      } else {
        currentGroup.items.push(n);
      }
    });

    return groups;
  }, [notifications]);

  const getSenderDepartment = (n) => {
    if (n?.sender?.department) return n.sender.department;

    // Smart fallback: parse department from message (e.g. "Graphic Designer - Manikandan updated...")
    if (n?.message && n.message.includes(" - ")) {
      const parts = n.message.split(" - ");
      const prefix = parts[0]?.trim();
      if (
        prefix &&
        prefix.length <= 30 &&
        !prefix.toLowerCase().includes("task") &&
        !prefix.toLowerCase().includes("client")
      ) {
        return prefix;
      }
    }

    if (n?.sender?.role) {
      if (n.sender.role === "admin") return "Admin";
      if (n.sender.role === "operationmanager") return "Operations";
      if (n.sender.role === "humanresource") return "HR";
      if (n.sender.role === "socialmediamanager" || n.sender.role === "socialmediahead") return "Social Media Manager";
    }

    return null;
  };

  const getDepartmentBadgeStyle = (dept) => {
    const d = (dept || "").toLowerCase().trim();
    if (d.includes("social media head") || d.includes("smm head")) {
      return "text-orange-600 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 border-orange-400 dark:border-orange-600";
    }
    if (d.includes("graphic") || d.includes("design")) {
      return "text-purple-600 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border-purple-400 dark:border-purple-600";
    }
    if (
      d.includes("cinema") ||
      d.includes("video") ||
      d.includes("shoot") ||
      d.includes("editor")
    ) {
      return "text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600";
    }
    if (d.includes("social") || d.includes("smm") || d.includes("media")) {
      return "text-pink-600 dark:text-pink-300 bg-pink-50 dark:bg-pink-950/50 border-pink-400 dark:border-pink-600";
    }
    if (
      d.includes("web") ||
      d.includes("dev") ||
      d.includes("code") ||
      d.includes("software")
    ) {
      return "text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600";
    }
    if (d.includes("market") || d.includes("seo") || d.includes("growth")) {
      return "text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600";
    }
    if (d.includes("admin")) {
      return "text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-600";
    }
    if (d.includes("operation") || d.includes("manager")) {
      return "text-cyan-600 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 border-cyan-400 dark:border-cyan-600";
    }
    return "text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600";
  };

  const getNotificationDetails = (n) => {
    const type = n?.type;
    const message = n?.message || "";
    if (
      type === "client_assigned" ||
      message.toLowerCase().includes("client:")
    ) {
      return {
        icon: FiUser,
        bgColor:
          "bg-indigo-50 dark:bg-indigo-950/20 text-indigo-650 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30",
      };
    }
    if (
      message &&
      message.toLowerCase().includes("mom point")
    ) {
      return {
        icon: FiFileText,
        bgColor:
          "bg-teal-50 dark:bg-teal-950/20 text-teal-600 dark:text-teal-400 border border-teal-100/50 dark:border-teal-900/30",
      };
    }
    if (
      type === "report_submitted" ||
      (message &&
        (message.toLowerCase().includes("submitted a new designer eod report") ||
         message.toLowerCase().includes("submitted a new eod report")))
    ) {
      return {
        icon: FiFileText,
        bgColor:
          "bg-fuchsia-50 dark:bg-fuchsia-950/20 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-100/50 dark:border-fuchsia-900/30",
      };
    }
    switch (type) {
      case "resource_alert":
      case "seo_alert":
        return {
          icon: FiCheckSquare,
          bgColor:
            "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30",
        };
      case "sm_task_created":
      case "sm_task_assigned":
      case "sm_task_updated":
        return {
          icon: FiCheckSquare,
          bgColor:
            "bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30",
        };
      case "message_received":
        return {
          icon: FiMessageSquare,
          bgColor:
            "bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30",
        };
      case "project_assigned":
        return {
          icon: FiBriefcase,
          bgColor:
            "bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-100/50 dark:border-amber-900/30",
        };
      case "shoot_assigned":
        return {
          icon: FiVideo,
          bgColor:
            "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30",
        };
      case "task_assigned":
        return {
          icon: FiCheckSquare,
          bgColor:
            "bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-100/50 dark:border-blue-900/30",
        };
      case "task_completed":
        return {
          icon: FiCheck,
          bgColor:
            "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30",
        };
      case "task_updated":
        return {
          icon: FiInfo,
          bgColor:
            "bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 border border-purple-100/50 dark:border-purple-900/30",
        };
      case "mom_assigned":
      case "mom_updated":
        return {
          icon: FiFileText,
          bgColor:
            "bg-teal-50 dark:bg-teal-950/20 text-teal-600 dark:text-teal-400 border border-teal-100/50 dark:border-teal-900/30",
        };
      case "mom_overdue":
        return {
          icon: FiInfo,
          bgColor:
            "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-100/50 dark:border-rose-900/30 ring-2 ring-rose-500/20 animate-pulse",
        };
      case "candidate_new":
      case "interview_feedback_new":
        return {
          icon: type === "candidate_new" ? FiUsers : FiStar,
          bgColor:
            type === "candidate_new"
              ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30"
              : "bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-100/50 dark:border-amber-900/30",
        };
      case "hr_task_assigned":
      case "hr_task_updated":
      case "hr_task_submitted":
      case "hr_task_reviewed":
      case "hr_task_blocker":
      case "hr_task_due_soon":
      case "hr_task_cancelled":
      case "hr_task_comment":
      case "hr_task_status":
        return {
          icon: FiBriefcase,
          bgColor:
            type === "hr_task_blocker" || type === "hr_task_due_soon"
              ? "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-100/50 dark:border-rose-900/30 ring-2 ring-rose-500/20 animate-pulse"
              : type === "hr_task_reviewed"
              ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30"
              : "bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30",
        };
      default:
        return {
          icon: FiBell,
          bgColor:
            "bg-slate-50 dark:bg-slate-800/30 text-slate-600 dark:text-slate-400 border border-slate-100/50 dark:border-slate-800/30",
        };
    }
  };

  const getPageTitle = () => {
    const path = location.pathname.toLowerCase();

    const renderDashboardTitle = () => {
      return user?.department ? (
        <>
          <span className="theme-text-accent">{user.department}</span>{" "}
          <span className="text-black dark:text-white">Dashboard</span>
        </>
      ) : (
        <span className="text-black dark:text-white">Dashboard</span>
      );
    };

    if (
      path.endsWith("/dashboard") ||
      path === "/admin" ||
      path === "/admin/" ||
      path === "/operationmanager" ||
      path === "/operationmanager/" ||
      path === "/humanresource" ||
      path === "/humanresource/" ||
      path === "/socialmediamanager" ||
      path === "/socialmediamanager/" ||
      path === "/team" ||
      path === "/team/"
    ) {
      return renderDashboardTitle();
    }

    if (path.endsWith("/habits")) return "Habit Tracker";
    if (path.includes("clients")) return "Clients Management";
    if (path.includes("portfolio")) return "Portfolio Groups";

    if (path.includes("designer-tasks") || path.includes("designer-task")) {
      return "Designer Tasks";
    }

    if (path.includes("hr-tasks") || path.includes("hr-task")) {
      return "HR Tasks";
    }

    if (
      path.includes("cinematographer-tasks") ||
      path.includes("cinematographer-task")
    ) {
      return "Cinematographer Tasks";
    }

    if (path.includes("projects")) {
      const searchParams = new URLSearchParams(location.search);
      return searchParams.get("id")
        ? "Project task assign"
        : "Projects Management";
    }

    if (path.includes("sm-tasks") || path.includes("sm-task")) return "SM Tasks";
    if (path.includes("content-calendar") || path.includes("content-calendor")) return "Content Calendar";
    if (path.includes("tasks")) return "Assigned Tasks";
    if (path.includes("partnerhub")) return "PartnerHub";
    if (path.includes("profile")) return "Profile";

    if (
      path.includes("/team-members") ||
      path.endsWith("/team-members") ||
      path.endsWith("/team")
    ) {
      return "Team";
    }

    if (path.includes("users")) return "Users Management";
    if (path.includes("workload")) return "Workload";
    if (path.includes("chat")) return "Chat";
    if (path.includes("notifications")) return "Notifications";
    if (path.includes("settings")) return "Settings";

    if (path.includes("report") || path.includes("eod")) return "EOD Reports";

    if (
      path.includes("shootcalendor") ||
      path.includes("shootcalendar") ||
      path.includes("shoot-calendar")
    )
      return "Shoot Calendar";
    if (path.includes("calendar") || path.includes("calendor"))
      return "Calendar";
    return renderDashboardTitle();
  };
  const pageTitle = getPageTitle();

  const fetchedProfileRef = useRef(false);
  useEffect(() => {
    if (user && !profileLoading && !fetchedProfileRef.current) {
      const profileUserId = profile?.user?._id || profile?.user;
      if (!profile || profileUserId !== (user.id || user._id)) {
        fetchedProfileRef.current = true;
        dispatch(getProfile());
      }
    }
  }, [dispatch, user, profileLoading, profile]);

  const categories = ["Navigation", "Projects", "Tasks", "Clients"];

  const getSearchItems = () => {
    const items = [];

    // 1. Pages / Navigation
    const pages = [
      {
        id: "nav-dashboard",
        category: "Navigation",
        title: "Go to Dashboard",
        path: `/${user?.role}`,
      },
      {
        id: "nav-projects",
        category: "Navigation",
        title: "Go to Projects",
        path: `/${user?.role}/projects`,
      },
      {
        id: "nav-designer-tasks",
        category: "Navigation",
        title: "Go to Designer Tasks",
        path: `/${user?.role}/designer-tasks`,
      },
      {
        id: "nav-cinematographer-tasks",
        category: "Navigation",
        title: "Go to Cinematographer Tasks",
        path: `/${user?.role}/cinematographer-tasks`,
      },
      {
        id: "nav-tasks",
        category: "Navigation",
        title: "Go to Tasks",
        path: `/${user?.role}/tasks`,
      },
      {
        id: "nav-clients",
        category: "Navigation",
        title: "Go to Clients",
        path: `/${user?.role}/clients`,
      },
      {
        id: "nav-portfolio",
        category: "Navigation",
        title: "Go to Portfolio Groups",
        path: `/${user?.role}/portfolio`,
      },
      {
        id: "nav-chat",
        category: "Navigation",
        title: "Go to Chat / Messages",
        path: `/${user?.role}/chat`,
      },
      {
        id: "nav-workload",
        category: "Navigation",
        title: "Go to Workload",
        path: `/${user?.role}/workload`,
      },
      {
        id: "nav-settings",
        category: "Navigation",
        title: "Go to Settings",
        path: `/${user?.role}/settings`,
      },
      {
        id: "nav-profile",
        category: "Navigation",
        title: "Go to Profile",
        path: `/${user?.role}/profile`,
      },
    ];

    pages.forEach((p) => {
      if (
        !searchQuery ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        items.push({ ...p, type: "navigation" });
      }
    });

    // 2. Projects
    (projects || []).forEach((proj) => {
      if (
        !searchQuery ||
        (proj.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        items.push({
          id: proj._id,
          category: "Projects",
          title: proj.name,
          subtitle: proj.description || "No description",
          path: `/${user?.role}/projects?id=${proj._id}`,
          type: "project",
        });
      }
    });

    // 3. Tasks
    (tasks || []).forEach((t) => {
      if (
        !searchQuery ||
        (t.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.taskId && t.taskId.toLowerCase().includes(searchQuery.toLowerCase()))
      ) {
        items.push({
          id: t._id,
          category: "Tasks",
          title: t.taskId ? `[${t.taskId}] ${t.title}` : t.title,
          subtitle: `Status: ${t.status || "To Do"}`,
          path: t.project
            ? `/${user?.role}/projects?id=${t.project}`
            : `/${user?.role}/tasks`,
          type: "task",
        });
      }
    });

    // 4. Clients
    (clients || []).forEach((c) => {
      if (
        !searchQuery ||
        (c.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        items.push({
          id: c._id,
          category: "Clients",
          title: c.name,
          subtitle: c.email || "No email",
          path: `/${user?.role}/clients`,
          type: "client",
        });
      }
    });

    return items;
  };

  const allFilteredItems = getSearchItems();

  const clientsFetchedForUserRef = useRef(null);
  useEffect(() => {
    const currentUserId = user?._id || user?.id;
    if (currentUserId && clientsFetchedForUserRef.current !== currentUserId) {
      clientsFetchedForUserRef.current = currentUserId;
      dispatch(getClients());
    }
  }, [dispatch, user?._id, user?.id]);

  const handleCloseSearch = () => {
    setShowSearchModal(false);
    setSearchQuery("");
    setSelectedIndex(0);
  };

  // Automatically clear search bar text and close modal on page navigation
  useEffect(() => {
    handleCloseSearch();
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal((prev) => {
          if (prev) {
            setSearchQuery("");
            setSelectedIndex(0);
            return false;
          } else {
            setSearchQuery("");
            setSelectedIndex(0);
            return true;
          }
        });
      }

      if (!showSearchModal) return;

      if (e.key === "Escape") {
        handleCloseSearch();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < allFilteredItems.length - 1 ? prev + 1 : 0,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : allFilteredItems.length - 1,
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (allFilteredItems[selectedIndex]) {
          const selectedItem = allFilteredItems[selectedIndex];
          navigate(selectedItem.path);
          handleCloseSearch();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSearchModal, allFilteredItems, selectedIndex, navigate]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpenDropdown(false);
      }
      if (appsRef.current && !appsRef.current.contains(event.target)) {
        setOpenApps(false);
      }
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setOpenNotifications(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    dispatch(clearProfile());
    toast.success("Logout Success");
    navigate("/");
  };

  const getThemeIcon = () => {
    if (theme === "dark")
      return <FiMoon size={14} className="theme-text-accent" />;
    return <FiSun size={14} className="theme-text-accent" />;
  };

  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="
        sticky top-0 z-50
        h-14
      bg-white  dark:bg-black
        px-3 md:px-5
        flex items-center justify-between
      
      

    
      "
    >
      {/* LEFT */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
        {/* SIDEBAR TOGGLE BUTTON - hidden on lg when horizontal layout */}
        {!(sidebarLayout === "horizontal") && (
          <button
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="
              lg:hidden
              w-8 h-8 sm:w-8.5 sm:h-8.5
              rounded-xl border theme-border theme-bg-card
              theme-text-secondary hover:theme-text-primary
              flex items-center justify-center shrink-0
              hover:bg-slate-50 dark:hover:bg-white/5
              transition-all duration-200 cursor-pointer active:scale-95
            "
            title={sidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
          >
            <HiOutlineMenuAlt3
              className={`text-base sm:text-[1.125rem] transform hover:scale-105 transition-transform duration-200 ${
                !sidebarOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        )} 

        {/* PAGE TITLE */}
        <h1 className="text-xs sm:text-sm md:text-[1.05rem] theme-text-accent font-bold truncate max-w-[130px] xs:max-w-[170px] sm:max-w-[260px] md:max-w-none">
          {pageTitle}
        </h1>
      </div>


      {/* RIGHT */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* USER LOCATION (Desktop/Tablet only) */}
        <div
          className="
            hidden sm:flex items-center gap-1.5
            px-2.5 py-2
          
            text-slate-700 dark:text-slate-200
            text-xs font-semibold shrink-0
          "
          title={`Location: ${user?.location || profile?.user?.location || "Chennai"}`}
        >
          <FaMapMarkerAlt className="text-[13px] text-rose-500 shrink-0" />
          <span className="truncate max-w-[90px] md:max-w-[130px] text-[11.5px] font-bold">
            {user?.location || profile?.user?.location || "Chennai"}
          </span>
        </div>
        {/* NOTIFICATIONS */}
        <div className="relative" ref={notificationRef}>
          <button
            onClick={() => setOpenNotifications(!openNotifications)}
            className={`
              relative w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-xl border flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95
              ${
                openNotifications
                  ? "theme-bg-main border-indigo-500 dark:border-indigo-400 theme-text-primary ring-2 ring-indigo-500/10"
                  : unreadCount > 0
                  ? "theme-border theme-bg-card theme-text-primary hover:theme-bg-main ring-1 ring-amber-500/20 shadow-xs"
                  : "theme-border theme-bg-card theme-text-secondary hover:theme-bg-main hover:theme-text-primary"
              }
            `}
          >
            <FiBell
              className={`text-[0.9375rem] transition-all ${
                unreadCount > 0 && !openNotifications
                  ? "animate-bell-ring origin-top text-amber-500 dark:text-amber-400"
                  : ""
              }`}
            />
            {unreadCount > 0 && (
              <>
                <span
                  className="
                  absolute -top-1.5 -right-1.5
                  min-w-[1.0625rem] h-[1.0625rem] px-1
                  rounded-full bg-rose-500
                  text-white text-[0.5rem] font-black
                  flex items-center justify-center
                  border-2 border-white  shadow-lg z-10
                "
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
                <span className="absolute -top-1.5 -right-1.5 w-[1.0625rem] h-[1.0625rem] rounded-full bg-rose-500 animate-ping opacity-60 border-2 border-white dark:border-slate-900" />
              </>
            )}
          </button>

          {/* DROPDOWN MENU */}
          <AnimatePresence>
            {openNotifications && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="
                  fixed top-[3.875rem] left-4 right-4
                  md:absolute md:top-auto md:left-auto md:right-0 md:mt-2
                  md:w-[21.25rem] md:max-w-none
                  bg-white dark:bg-slate-900 rounded-2xl border theme-border
                  shadow-2xl z-50 overflow-hidden
                "
              >
                {/* Header */}
                <div className="px-4 py-3 theme-bg-accent text-white dark:text-black border-b theme-border flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-[0.6875rem] text-white dark:text-black uppercase tracking-wider">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="bg-white/20 dark:bg-black/10 text-white dark:text-black text-[0.625rem] font-extrabold px-2 py-0.5 rounded-full">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => {
                        markAllAsReadTrigger();
                      }}
                      className="text-[0.625rem] text-white/85 dark:text-black/85 hover:text-white dark:hover:text-black font-bold transition-colors cursor-pointer hover:underline"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {/* List */}
                <div className="max-h-[320px] overflow-y-auto scrollbar-thin">
                  {groupedNotifications.length === 0 ? (
                    <div className="py-12 text-center flex flex-col items-center justify-center text-slate-400">
                      <FiBell className="text-2xl mb-2 opacity-30 text-slate-400" />
                      <span className="text-[11px] font-bold">
                        No notifications yet
                      </span>
                      <p className="text-[9px] text-slate-400 mt-0.5 px-6">
                        You will be notified here when tasks are assigned or
                        updated.
                      </p>
                    </div>
                  ) : (
                    groupedNotifications.map((group) => (
                      <div key={group.label} className="relative">
                        {/* Centered Date Separator Header */}
                        <div className="sticky top-0 z-10 py-1.5 px-3 bg-white/95 dark:bg-[#000000] backdrop-blur-xs flex items-center justify-center select-none">
                          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-200 dark:via-white/10 to-transparent" />
                          <div
                            className={`
                              mx-2.5 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider
                              flex items-center gap-1.5 shadow-2xs border
                              ${
                                group.type === "today"
                                  ? "bg-emerald-50 dark:bg-black text-emerald-600 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-800/50"
                                  : group.type === "yesterday"
                                  ? "bg-indigo-50/80 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40"
                                  : "bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/60"
                              }
                            `}
                          >
                            {group.type === "today" ? (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            ) : group.type === "yesterday" ? (
                              <FiClock size={10} className="text-indigo-500 dark:text-indigo-400" />
                            ) : (
                              <FiCalendar size={10} className="text-slate-400 dark:text-slate-400" />
                            )}
                            <span>{group.label}</span>
                          </div>
                          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-200 dark:via-white/10 to-transparent" />
                        </div>

                        {/* Notifications in this Date Group */}
                        <div className="divide-y theme-border">
                          {group.items.map((n) => {
                            const details = getNotificationDetails(n);
                            const Icon = details.icon;
                            return (
                              <div
                                key={n._id}
                                onClick={() => {
                                  if (!n.isRead) {
                                    markAsReadTrigger(n._id);
                                  }
                                  setOpenNotifications(false);
                                  if ((n.type === "seo_alert" || n.type === "resource_alert" || n.type === "candidate_new" || n.type === "interview_feedback_new") && n.link) {
                                    navigate(`/${user?.role}/${n.link}`);
                                  } else if (n.type === "sm_task_created" || n.type === "sm_task_assigned" || n.type === "sm_task_updated" || (n.message && (n.message.toLowerCase().includes("sme task") || n.tab === "sme"))) {
                                    const taskId = n.smTaskId || (typeof n.smTask === "object" ? n.smTask?._id : n.smTask);
                                    navigate(`/${user?.role}/sm-tasks?tab=sme${taskId ? `&taskId=${taskId}` : ""}`);
                                  } else if (n.type === "message_received" || n.chatRoomId) {
                                    navigate(
                                      `/${user?.role}/chat?id=${n.chatRoomId}`,
                                    );
                                  } else if (
                                    n.type === "report_submitted" ||
                                    (n.message &&
                                      (n.message.toLowerCase().includes("submitted a new designer eod report") ||
                                       n.message.toLowerCase().includes("submitted a new eod report")))
                                  ) {
                                    navigate(`/${user?.role}/eod-reports`);
                                  } else if (
                                    n.type === "shoot_assigned" ||
                                    n.shoot ||
                                    (n.message &&
                                      n.message.toLowerCase().includes("shoot"))
                                  ) {
                                    const shootId = typeof n.shoot === "object" ? n.shoot?._id : n.shoot;
                                    navigate(`/${user?.role}/Shootcalendor${shootId ? `?shoot=${shootId}` : ""}`);
                                  } else if (
                                    n.type === "client_assigned" ||
                                    (n.message &&
                                      n.message.toLowerCase().includes("client:"))
                                  ) {
                                    navigate(`/${user?.role}/clients`);
                                  } else if (
                                    n.message &&
                                    n.message.toLowerCase().includes("mom point")
                                  ) {
                                    navigate(`/${user?.role}/mom-points`);
                                  } else if (
                                    n.type?.startsWith("hr_task_") ||
                                    n.hrTask ||
                                    (n.message &&
                                      (n.message.toLowerCase().includes("hr task") ||
                                        n.message.toLowerCase().includes("hr department"))) ||
                                    (n.sender?.department &&
                                      (n.sender.department.toLowerCase() === "hr" ||
                                        n.sender.department.toLowerCase().includes("human resource")) &&
                                      n.message &&
                                      n.message.toLowerCase().includes("task"))
                                  ) {
                                    const taskId = typeof n.hrTask === "object" ? n.hrTask?._id : n.hrTask;
                                    navigate(
                                      `/${user?.role}/hr-tasks${taskId ? `?id=${taskId}` : ""}`
                                    );
                                  } else if (n.type === "task_assigned" || n.type?.startsWith("task_")) {
                                    const isProjectRedirect = n.message && /in-review|in progress|on-hold|on hold/i.test(n.message);
                                    if (n.project && (user?.role !== "team" || isProjectRedirect)) {
                                      const projectId = typeof n.project === 'object' ? n.project._id : n.project;
                                      navigate(`/${user?.role}/projects?id=${projectId}`);
                                    } else {
                                      navigate(`/${user?.role}/tasks`);
                                    }
                                  } else if (n.project) {
                                    const projectId = typeof n.project === 'object' ? n.project._id : n.project;
                                    navigate(
                                      `/${user?.role}/projects?id=${projectId}`,
                                    );
                                  } else {
                                    navigate(`/${user?.role}/tasks`);
                                  }
                                }}
                                className={`
                                  px-4 py-3 text-left transition-all cursor-pointer flex items-start gap-3 relative group
                                  ${
                                    !n.isRead
                                      ? "bg-indigo-500/5 hover:bg-indigo-500/10"
                                      : "theme-bg-card hover:theme-bg-main"
                                  }
                                `}
                              >
                                {/* Sender Profile Avatar or Notification Icon */}
                                <div className="relative shrink-0">
                                  <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-indigo-500/20 shadow-sm">
                                    {n.sender?.name ? (
                                      <div className="w-full h-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white text-xs font-black shadow-sm">
                                        {n.sender.name.charAt(0).toUpperCase()}
                                      </div>
                                    ) : (
                                      <div
                                        className={`w-full h-full flex items-center justify-center shadow-sm ${details.bgColor}`}
                                      >
                                        <Icon size={14} />
                                      </div>
                                    )}
                                    {n.sender?.profile?.profileImage?.url && (
                                      <img
                                        src={n.sender.profile.profileImage.url}
                                        alt={n.sender.name || "User"}
                                        className="absolute inset-0 w-full h-full object-cover"
                                        onError={(e) => {
                                          e.currentTarget.style.display = "none";
                                        }}
                                      />
                                    )}
                                  </div>

                                  {/* Floating type badge overlay if sender avatar exists */}
                                  {(n.sender?.profile?.profileImage?.url || n.sender?.name) && (
                                    <div
                                      className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border border-white dark:border-slate-900 flex items-center justify-center text-white shadow-xs ${details.bgColor}`}
                                    >
                                      <Icon size={9} />
                                    </div>
                                  )}
                                </div>

                                <div className="flex-1 min-w-0 pr-6">
                                  {(() => {
                                    const clientName =
                                      n.clientName ||
                                      n.client?.companyName ||
                                      n.project?.client?.companyName ||
                                      n.task?.project?.client?.companyName ||
                                      (n.message?.match(/for client\s+["']?([^"'.\n]+)["']?/i)?.[1]?.trim());

                                    return (
                                      <>
                                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                          {n.sender?.name && (
                                            <>
                                              <span className="text-[11px] font-black text-indigo-600 dark:text-indigo-400 truncate">
                                                {n.sender.name}
                                              </span>
                                              {(() => {
                                                const dept = getSenderDepartment(n);
                                                return dept ? (
                                                  <span
                                                    className={`text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-md border tracking-wider uppercase shadow-2xs ${getDepartmentBadgeStyle(
                                                      dept,
                                                    )}`}
                                                  >
                                                    {dept}
                                                  </span>
                                                ) : null;
                                              })()}
                                              <span className="text-[9px] text-slate-400 font-semibold">•</span>
                                            </>
                                          )}

                                          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                            {n.type === "task_assigned"
                                              ? "Task Assigned"
                                              : n.type === "task_updated"
                                              ? "Task Update"
                                              : n.type === "shoot_assigned"
                                              ? "Shoot Assigned"
                                              : n.sender?.name ? "Sender" : "Alert"}
                                          </span>

                                          {/* Client Pill Badge */}
                                          {clientName && (
                                            <span
                                              className="inline-flex items-center gap-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 shadow-2xs"
                                              title={`Client: ${clientName}`}
                                            >
                                              <FiBriefcase size={9} className="text-amber-600 dark:text-amber-400 shrink-0" />
                                              <span className="truncate max-w-[130px]">{clientName}</span>
                                            </span>
                                          )}
                                        </div>

                                        <p
                                          className={`text-[11px] leading-relaxed break-words ${
                                            !n.isRead ? "theme-text-primary font-black" : "theme-text-secondary font-medium"
                                          }`}
                                        >
                                          {renderNotificationMessage(n.message)}
                                        </p>
                                      </>
                                    );
                                  })()}
                                  {(() => {
                                    const timeInfo = getNotificationTimeInfo(n.createdAt);
                                    const exactTime = n.createdAt
                                      ? new Date(n.createdAt).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })
                                      : "";

                                    if (timeInfo.isJustNow) {
                                      return (
                                        <span
                                          title={exactTime}
                                          className="text-[9px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mt-1 font-extrabold"
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 shadow-sm shadow-emerald-500/50" />
                                          <span>Just now</span>
                                        </span>
                                      );
                                    }

                                    return (
                                      <span
                                        title={exactTime}
                                        className="text-[9px] text-slate-400 dark:text-slate-500 flex items-center gap-1 mt-1 font-semibold"
                                      >
                                        <FiClock size={9} className="opacity-70 shrink-0" />
                                        <span>{timeInfo.text}</span>
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="flex items-center gap-1 shrink-0 absolute right-3 top-1/2 -translate-y-1/2">
                                  {!n.isRead && (
                                    <span className="w-1.5 h-1.5 rounded-full theme-bg-accent animate-pulse shadow-lg shadow-[var(--accent-color)]/50" />
                                  )}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteNotificationTrigger(n._id);
                                      toast.success("Notification deleted");
                                    }}
                                    className="
                                      p-1 rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all duration-150
                                      opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 cursor-pointer
                                    "
                                    title="Delete Notification"
                                  >
                                    <FiTrash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Footer */}
                <div className="px-4 py-2.5 theme-bg-main border-t theme-border text-center">
                  <button
                    onClick={() => {
                      setOpenNotifications(false);
                      navigate(`/${user?.role}/notifications`);
                    }}
                    className="text-[10px] theme-text-secondary hover:theme-text-primary font-bold tracking-wide uppercase transition-colors cursor-pointer"
                  >
                    View All History
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* LIGHT/DARK MODE TOGGLE */}
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="
            w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-xl border flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95
            theme-border theme-bg-card hover:theme-bg-main
          "
          title="Toggle Theme"
        >
          {getThemeIcon()}
        </button>

        {/* TEAM ACTIVE BUTTON (Clean on desktop, tucked into profile menu on mobile) */}
        {canViewTeamActive && (
          <button
            id="team-active-navbar-btn"
            onClick={() => setIsTeamActiveOpen(true)}
            className={`
              hidden sm:flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-xl border transition-all duration-200 cursor-pointer
              theme-border theme-bg-card hover:theme-bg-main ${activeAccent.hoverBorder}
              hover:shadow-xs group relative
            `}
            title="View Active Team Members"
          >
            <div className="relative flex items-center justify-center">
              <FiUsers
                size={14}
                className={`text-slate-600 dark:text-slate-300 ${activeAccent.hoverText} transition-colors`}
              />
              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${activeAccent.ping} opacity-75`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${activeAccent.dot}`} />
              </span>
            </div>

            <span className="text-[12px] font-bold theme-text-primary whitespace-nowrap">
              Team Active
            </span>

            <span className={`text-[10px] font-black px-1.5 py-0.5 leading-none rounded-full ${activeAccent.badge} border`}>
              {teamOnlineCount}
            </span>
          </button>
        )}

        {/* APPS MENU (admin only) */}
        {user?.role === "admin" && (
          <div className="relative" ref={appsRef}>
            <button
              type="button"
              onClick={() => setOpenApps((v) => !v)}
              aria-label="Apps menu"
              aria-expanded={openApps}
              title="Menu"
              className="w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-xl border theme-border theme-bg-card theme-text-secondary hover:theme-text-primary hover:theme-bg-main flex items-center justify-center transition-all cursor-pointer active:scale-95"
            >
              <FiGrid className="text-[0.9375rem]" />
            </button>
            {openApps && (
              <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80 grid grid-cols-3 gap-2 rounded-2xl theme-bg-card border-2 border-[color-mix(in_srgb,var(--accent-color)_45%,transparent)] p-2.5 z-50 shadow-2xl">
                {[
                  { name: "Users", path: "/admin/users", icon: FiUsers },
                  { name: "SM Credentials", path: "/admin/social-accounts", icon: FiKey },
                  { name: "Influencer / Model Data", path: "/admin/influencers&modalData", icon: FiStar },
                  { name: "Invoice", path: "/invoice", icon: FiFileText },
                  { name: "HR", path: "/admin/hr-tasks", icon: FiBriefcase },
                  { name: "CRM", path: "/admin/crm/leads", icon: FiTarget },
                  { name: "Assets Request", path: "/admin/resources", icon: FiPackage },
                  { name: "Rooms", path: "/admin/rooms", icon: LuDoorOpen },
                ].map(({ name, path, icon: Icon }) => {
                  const current = location.pathname === path;
                  return (
                    <button
                      key={path}
                      type="button"
                      aria-current={current ? "page" : undefined}
                      onClick={() => {
                        setOpenApps(false);
                        navigate(path);
                      }}
                      className={`min-h-20 px-1 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-center text-[11px] font-semibold leading-tight theme-text-primary hover:theme-bg-main hover:-translate-y-0.5 transition-all cursor-pointer ${
                        current ? "border-[var(--accent-color)] theme-bg-main" : "theme-border"
                      }`}
                    >
                      <Icon className="theme-text-accent" size={20} />
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PROFILE DROPDOWN */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setOpenDropdown(!openDropdown)}
            className="
              flex items-center gap-1.5
              px-1.5 py-2
  
              rounded-md sidebar-bg
              transition-all cursor-pointer
            "
          >
            <div className="relative shrink-0">
              <div className="relative w-7 h-7 rounded-full overflow-hidden">
                <div className="w-full h-full theme-bg-accent flex items-center justify-center text-white dark:text-black">
                  <FiUser size={13} />
                </div>
                {profile?.profileImage?.url && (
                  <img
                    src={profile.profileImage.url}
                    alt="profile"
                    className="absolute inset-0 w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                )}
              </div>
              {/* Online status indicator dot */}
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 animate-pulse" />
            </div>

            <div className="text-left hidden md:block">
              <h3 className="text-[12px] font-black theme-text-primary leading-tight">
                {user?.name}
              </h3>
              <p className="text-[10px] theme-text-secondary capitalize leading-tight">
                {user?.role}
                {user?.companyName ? ` · ${user.companyName}` : ""}
              </p>
            </div>

            <FiChevronDown
              className={`hidden sm:block text-slate-400 text-xs transition-transform ${openDropdown ? "rotate-180" : ""}`}
            />
          </button>

          {/* DROPDOWN */}
          <AnimatePresence>
            {openDropdown && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="
                  absolute right-0 top-10
                  w-52 rounded-xl
                  theme-bg-card border theme-border
                  p-1.5 z-50
                "
              >
                {/* User Info Header */}
                <div className="px-3 py-2 border-b theme-border mb-1 flex items-center justify-between gap-2">
                  <div className="truncate">
                    <p className="text-[12px] font-black theme-text-primary truncate">
                      {user?.name}
                    </p>
                    <p className="text-[10px] theme-text-secondary truncate capitalize font-medium">
                      {user?.role}
                    </p>
                    {user?.companyName && (
                      <p className="text-[10px] theme-text-primary truncate font-bold">{user.companyName}</p>
                    )}
                  </div>
                  <span className="flex items-center gap-1 text-[9px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/20 shrink-0">
                    <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                    ACTIVE
                  </span>
                </div>

                {/* Mobile-only Team Active entry */}
                {canViewTeamActive && (
                  <button
                    onClick={() => {
                      setIsTeamActiveOpen(true);
                      setOpenDropdown(false);
                    }}
                    className="
                      sm:hidden w-full px-3 py-2 rounded-lg mb-1
                      flex items-center justify-between
                      text-xs theme-text-primary hover:theme-bg-main transition-all cursor-pointer
                    "
                  >
                    <span className="flex items-center gap-2">
                      <FiUsers className="theme-text-accent" size={13} />
                      <span className="font-semibold">Team Active</span>
                    </span>
                    <span className={`text-[10px] font-black px-1.5 py-0.5 leading-none rounded-full ${activeAccent.badge} border`}>
                      {teamOnlineCount} online
                    </span>
                  </button>
                )}

                <button
                  onClick={() => {
                    navigate(`/${user?.role}/profile`);
                    setOpenDropdown(false);
                  }}
                  className="
                    w-full px-3 py-2 rounded-lg
                    flex items-center gap-2
                    text-xs theme-text-primary hover:theme-bg-main transition-all cursor-pointer
                  "
                >
                  <FiUser className="theme-text-accent" size={13} />
                  <span>Edit Profile</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="
                    w-full px-3 py-2 rounded-lg
                    flex items-center gap-2
                    text-xs text-red-500
                    hover:bg-red-50 dark:hover:bg-red-950/20 transition-all cursor-pointer
                  "
                >
                  <FiLogOut size={13} />
                  Logout
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {ReactDOM.createPortal(
        <AnimatePresence>
          {showSearchModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-md z-[9999] flex items-start justify-center pt-10 sm:pt-20 px-3 sm:px-4"
              onClick={handleCloseSearch}
            >
              <motion.div
                initial={{ opacity: 0, y: -40, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -30, scale: 0.96 }}
                transition={{ type: "spring", damping: 26, stiffness: 320 }}
                className="w-full max-h-[85vh] sm:h-auto sm:max-w-2xl bg-white/95 dark:bg-[#0b0f1a]/95 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-2xl shadow-black/30 overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Search Bar Input inside modal */}
                <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800/60">
                  <FiSearch className="text-slate-400 text-lg shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSelectedIndex(0);
                    }}
                    placeholder="Search projects, tasks, clients, and pages..."
                    className="w-full bg-transparent border-none text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-0 placeholder-slate-400 font-medium"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedIndex(0);
                      }}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800/60 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-all cursor-pointer flex items-center justify-center shrink-0"
                      title="Clear Search"
                    >
                      <FiX size={15} />
                    </button>
                  )}
                  <button
                    onClick={handleCloseSearch}
                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800/60 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-all cursor-pointer flex items-center justify-center shrink-0"
                    title="Close Search"
                  >
                    <FiX size={16} />
                  </button>
                </div>

                {/* Results List */}
                <div className="flex-1 sm:max-h-[380px] overflow-y-auto p-2 scrollbar-thin">
                  {allFilteredItems.length === 0 ? (
                    <div className="py-12 text-center flex flex-col items-center justify-center text-slate-400">
                      <FiSearch className="text-3xl mb-2 opacity-35" />
                      <span className="text-xs font-bold">No matches found</span>
                      <p className="text-[10px] text-slate-450 mt-1">
                        No results for "{searchQuery}"
                      </p>
                    </div>
                  ) : (
                    <div>
                      {(() => {
                        let globalItemIndex = 0;
                        return categories.map((cat) => {
                          const catItems = allFilteredItems.filter(
                            (item) => item.category === cat,
                          );
                          if (catItems.length === 0) return null;

                          return (
                            <div key={cat} className="mb-3">
                              <div className="px-3 py-1.5 text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest">
                                {cat}
                              </div>
                              <div className="space-y-0.5">
                                {catItems.map((item) => {
                                  const isHighlighted =
                                    globalItemIndex === selectedIndex;
                                  const itemIndex = globalItemIndex;
                                  globalItemIndex++;

                                  return (
                                    <div
                                      key={item.id}
                                      onClick={() => {
                                        navigate(item.path);
                                        handleCloseSearch();
                                      }}
                                      onMouseEnter={() =>
                                        setSelectedIndex(itemIndex)
                                      }
                                      className={`
                                        flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150
                                        ${
                                          isHighlighted
                                            ? "bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300"
                                            : "hover:bg-slate-100 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300"
                                        }
                                      `}
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div
                                          className={`w-7 h-7 rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-700 shrink-0 ${
                                            isHighlighted
                                              ? "bg-indigo-500/20 border-indigo-300 dark:border-indigo-700"
                                              : "bg-slate-100 dark:bg-slate-800"
                                          }`}
                                        >
                                          {item.type === "navigation" && (
                                            <FiCompass size={13} />
                                          )}
                                          {item.type === "project" && (
                                            <FiBriefcase size={13} />
                                          )}
                                          {item.type === "task" && (
                                            <FiCheckSquare size={13} />
                                          )}
                                          {item.type === "client" && (
                                            <FiUser size={13} />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <span className="text-xs font-bold block truncate">
                                            {item.title}
                                          </span>
                                          {item.subtitle && (
                                            <span className="text-[10px] opacity-75 mt-0.5 block truncate font-medium">
                                              {item.subtitle}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {isHighlighted && (
                                        <span className="text-[9px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 shrink-0 mr-1 animate-pulse">
                                          ⏎ Go
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                {/* Footer navigation guide */}
                <div className="hidden sm:flex px-4 py-2.5 bg-slate-50/80 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800/60 items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 font-semibold select-none">
                  <div className="flex items-center gap-2">
                    <span>↑↓ to navigate</span>
                    <span>·</span>
                    <span>↵ to select</span>
                    <span>·</span>
                    <span>esc to close</span>
                  </div>
                  <div>Press Ctrl+K to open anywhere</div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* TEAM ACTIVE OFFCANVAS DRAWER */}
      {canViewTeamActive && (
        <TeamActiveDrawer
          isOpen={isTeamActiveOpen}
          onClose={() => setIsTeamActiveOpen(false)}
        />
      )}
    </motion.div>
  );
};

export default Navbar;
