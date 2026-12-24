import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  FaInstagram,
  FaFacebook,
  FaYoutube,
  FaGoogle,
  FaTwitter,
  FaLinkedin,
} from "react-icons/fa";
import {
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
  FiPlus,
  FiFilter,
  FiGrid,
  FiList,
  FiCalendar,
  FiClock,
  FiAlertCircle,
  FiCheckCircle,
  FiCheck,
  FiTrendingUp,
  FiX,
  FiLayers,
  FiMenu,
  FiEdit2,
  FiTrash2,
  FiRefreshCw,
  FiLock,
  FiEye,
  FiDownload,
  FiPlay,
  FiImage,
  FiVideo,
  FiFilm,
  FiZap,
  FiBarChart2,
  FiTarget,
  FiArrowRight,
  FiUpload,
  FiCheckSquare,
  FiSquare,
  FiBriefcase,
  FiUsers,
} from "react-icons/fi";
import toast from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  getSocialmediaTasks,
  getSocialmediaStats,
  prefetchSocialmediaTasks,
  makeTasksKey,
  rescheduleSocialmediaTask,
  deleteSocialmediaTask,
  updateSocialmediaTask,
  bulkDeleteSocialmediaTasks,
} from "../../features/socialmediaTasks/socialmediaTaskSlice";
import {
  MetricCardsSkeleton,
  MonthGridSkeleton,
  WeekSkeleton,
  ListSkeleton,
  InlineTextSkeleton,
} from "./ContentCalendarSkeletons";
import CalendarLoaderModal from "./CalendarLoaderModal";
import { getClients } from "../../features/clients/clientslice";
import { getUsers } from "../../features/users/userSlice";
import SmTaskModal from "./SmTaskModal";
import SmTaskCards from "./SmTaskCards";
import SmPlatformWarningModal from "./SmPlatformWarningModal";
import ContentCalendarGuide from "./ContentCalendarGuide";
import SmImportExcelModal from "./SmImportExcelModal";
import SearchableDropdown from "../../components/common/SearchableDropdown";
import PendingCommitmentModal from "../../components/common/PendingCommitmentModal";
import ContentCalendarSubmitModal from "./ContentCalendarSubmitModal";
import { getMonthStatus } from "../../services/contentCalendarSubmissionService";
import BranchTabs from "../../components/common/BranchTabs";
import { useBranchTab, useBranchFilter } from "../../hooks/useBranchFilter";
import {
  computeAllClientsCommitments,
  computeSingleClientCommitments,
  formatCommitmentDate,
} from "../../utils/smCommitmentUtils";
import { formatLocalDateKey } from "../../utils/dateUtils";

const ALL_PLATFORMS_MAP = [
  { id: "Instagram", name: "Instagram", icon: FaInstagram, color: "#E1306C" },
  { id: "Facebook", name: "Facebook", icon: FaFacebook, color: "#1877F2" },
  { id: "YouTube", name: "YouTube", icon: FaYoutube, color: "#FF0000" },
  { id: "GMB", name: "GMB", icon: FaGoogle, color: "#4285F4" },
  { id: "Twitter", name: "Twitter", icon: FaTwitter, color: "#1DA1F2" },
  { id: "LinkedIn", name: "LinkedIn", icon: FaLinkedin, color: "#0A66C2" },
];

const MONTH_NAMES = [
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

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Stable empty array so `state.x || EMPTY_ARRAY` doesn't create a new reference every render
// (a fresh [] would invalidate every useMemo/useCallback that depends on it).
const EMPTY_ARRAY = [];

const CATEGORIES = [
  "All",
  "Content Calendar",
  "Content Creation",
  "Meeting",
  "Ad campaign check",
  "Google review reply",
  "Engagement monitor",
  "Platform qc",
  "Client app",
  "Influencer",
  "Client call",
  "Model arrangement",
  "Content kt",
  "Business development",
  "Competitor analysis",
  "Trend analysis",
  "Insight report",
];
const CONTENT_TYPES = [
  "All",
  "Post",
  "Reel",
  "Story",
];
const STATUSES = [
  "All",
  "Not started",
  "Inprogress",
  "QC",
  "Completed and wait CLient Approval",
  "Published Live",
];
const COMMITMENTS = ["All", "Yes", "No"];

const CLIENT_FALLBACK_COLORS = [
  "#4f46e5", // Indigo
  "#059669", // Emerald
  "#e11d48", // Rose
  "#d97706", // Amber
  "#0284c7", // Sky
  "#7c3aed", // Violet
  "#db2777", // Pink
  "#0d9488", // Teal
  "#ea580c", // Orange
  "#2563eb", // Blue
];

/**
 * Returns the client's configured color, or a deterministic distinct color
 * derived from the client name so each client has a consistent visual identity.
 */
const getClientDisplayColor = (clientName, clientColor) => {
  if (clientColor && typeof clientColor === "string" && clientColor.trim()) {
    return clientColor.trim();
  }
  const name = String(clientName || "").trim();
  if (!name) return "#6366f1";
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CLIENT_FALLBACK_COLORS[hash % CLIENT_FALLBACK_COLORS.length];
};

const ContentCalendar = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const role = user?.role || "admin";
  const userRoleClean = (user?.role || role || "").toLowerCase().replace(/[\s_]/g, "");
  const deptLower = (user?.department || user?.profile?.department || "").toLowerCase();

  const isSocialMediaHead = useMemo(() => {
    if (!user) return false;
    const dept = (user.department || user.profile?.department || "").toLowerCase().trim();
    const r = (user.role || "").toLowerCase().trim();
    if (dept.includes("executive") || r.includes("executive")) return false;
    return (
      r === "socialmediahead" ||
      r === "socialmediamanager" ||
      dept.includes("social media head") ||
      dept.includes("social media manager") ||
      dept.includes("social media")
    );
  }, [user]);

  const isSocialMediaManagerRole =
    userRoleClean === "socialmediamanager" ||
    userRoleClean === "socialmediahead" ||
    isSocialMediaHead;

  const isPrivileged =
    userRoleClean === "admin" ||
    userRoleClean === "operationmanager" ||
    isSocialMediaManagerRole;
  const canFilterBySMM = isPrivileged;
  const isReadOnly =
    userRoleClean === "admin" ||
    userRoleClean === "operationmanager" ||
    isSocialMediaHead;

  const { tasks, stats, loading, tasksKey, error: tasksError } = useSelector((state) => state.socialmediaTasks);
  const clientsState = useSelector((state) => state.clients);
  const clients = clientsState?.clients || EMPTY_ARRAY;

  // Branch tabs (Pondicherry / Chennai) for Admin & Operation Manager
  const canSwitchBranch =
    (userRoleClean === "admin" || userRoleClean === "operationmanager") && !isSocialMediaHead;
  const [branchTab, setBranchTab] = useBranchTab();
  const { isClientInBranch, isTaskInBranch } = useBranchFilter(clients, branchTab, canSwitchBranch);

  // Active clients list (filter out inactive and temporary clients, and by selected branch tab)
  const activeClients = useMemo(() => {
    return (clients || []).filter(
      (c) =>
        (c.status || "Active").toLowerCase() !== "inactive" &&
        !c.isTemporary &&
        isClientInBranch(c)
    );
  }, [clients, isClientInBranch]);

  // Set of inactive client identifiers (companyName lowercase, _id, id)
  const inactiveClientIdentSet = useMemo(() => {
    const set = new Set();
    (clients || []).forEach((c) => {
      if ((c.status || "Active").toLowerCase() === "inactive") {
        if (c.companyName) set.add(c.companyName.trim().toLowerCase());
        if (c._id) set.add(c._id.toString());
        if (c.id) set.add(c.id.toString());
      }
    });
    return set;
  }, [clients]);

  const isTaskFromInactiveClient = useCallback(
    (t) => {
      if (!t) return false;
      if (t.client && typeof t.client === "object" && (t.client.status || "").toLowerCase() === "inactive") {
        return true;
      }
      const cId = (t.client?._id || t.client)?.toString();
      if (cId && inactiveClientIdentSet.has(cId)) return true;
      const cName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
      if (cName && inactiveClientIdentSet.has(cName)) return true;
      return false;
    },
    [inactiveClientIdentSet]
  );
  const usersState = useSelector((state) => state.users);
  const users = usersState?.users || EMPTY_ARRAY;

  // Helper to extract clean avatar image URL from various User/Profile structures
  const extractAvatarUrl = useCallback((target) => {
    if (!target) return null;
    if (typeof target === "string") {
      const trimmed = target.trim();
      if (trimmed.startsWith("http")) return trimmed;
      if (trimmed.startsWith("/")) {
        const backendBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/api\/?$/, "");
        return backendBase ? `${backendBase}${trimmed}` : trimmed;
      }
      return trimmed;
    }
    if (typeof target === "object") {
      if (typeof target.url === "string" && target.url.trim()) return extractAvatarUrl(target.url);
      if (target.profile?.profileImage) return extractAvatarUrl(target.profile.profileImage);
      if (target.profileImage) return extractAvatarUrl(target.profileImage);
      if (target.avatar) return extractAvatarUrl(target.avatar);
      if (target.profilePic) return extractAvatarUrl(target.profilePic);
    }
    return null;
  }, []);

  // Fast user lookup map for creator profile images and names
  const usersMap = useMemo(() => {
    const map = new Map();
    if (user) {
      if (user._id) map.set(user._id.toString(), user);
      if (user.id) map.set(user.id.toString(), user);
      if (user.name) map.set(user.name.trim().toLowerCase(), user);
    }
    (users || []).forEach((u) => {
      if (u._id) map.set(u._id.toString(), u);
      if (u.id) map.set(u.id.toString(), u);
      if (u.name) map.set(u.name.trim().toLowerCase(), u);
    });
    return map;
  }, [users, user]);

  // Resolve user information (prefer assigned member, fallback to creator).
  // Uncached — use getUserInfo (defined after uniqueTasks) which serves precomputed results.
  const resolveUserInfo = useCallback(
    (task) => {
      const assignee = task?.assignee;
      const createdBy = task?.createdBy;

      const aId = (typeof assignee === "object" ? assignee?._id : assignee)?.toString();
      const aName = (typeof assignee === "object" ? assignee?.name : null) || task?.assigneeName;

      const cId = (typeof createdBy === "object" ? createdBy?._id : createdBy)?.toString();
      const cName = (typeof createdBy === "object" ? createdBy?.name : null) || task?.createdByName;

      const hasValidAssignee = aName && aName !== "Unassigned" && aName.trim().length > 0;

      let targetUser = null;
      let resolvedName = "";
      let isAssignee = false;

      if (hasValidAssignee) {
        targetUser =
          (aId && usersMap.get(aId)) ||
          (aName && usersMap.get(aName.trim().toLowerCase())) ||
          (typeof assignee === "object" ? assignee : null);
        resolvedName = targetUser?.name || aName;
        isAssignee = true;
      }

      if (!resolvedName || resolvedName === "Unassigned") {
        targetUser =
          (cId && usersMap.get(cId)) ||
          (cName && usersMap.get(cName.trim().toLowerCase())) ||
          (typeof createdBy === "object" ? createdBy : null);
        resolvedName =
          targetUser?.name ||
          cName ||
          (typeof createdBy === "string" && !/^[0-9a-fA-F]{24}$/.test(createdBy) ? createdBy : null) ||
          "";
        isAssignee = false;

        // Bulk imports record the importing Admin / Operation Manager as creator. Showing that
        // person on every unassigned post is misleading, so treat those as "Unassigned".
        const creatorRole = (targetUser?.role?.name || targetUser?.role || "")
          .toString()
          .toLowerCase()
          .replace(/[\s_]/g, "");
        if (!resolvedName || creatorRole === "admin" || creatorRole === "operationmanager") {
          targetUser = null;
          resolvedName = "Unassigned";
        }
      }

      // Avatar must belong to the person whose name is shown — never borrow the creator's
      // photo for the assignee (that showed the Admin's photo next to the assignee's name).
      const avatarUrl =
        extractAvatarUrl(targetUser) ||
        (isAssignee ? extractAvatarUrl(assignee) : targetUser ? extractAvatarUrl(createdBy) : null) ||
        null;

      const initials = (resolvedName || "U")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0].toUpperCase())
        .join("") || "U";

      return {
        name: resolvedName,
        avatarUrl,
        initials,
        isAssignee,
      };
    },
    [usersMap, extractAvatarUrl]
  );

  // Month & Year state (Dynamic current date)
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState("Month"); // "Month" | "Week" | "List"

  // Filter States
  const [selectedClient, setSelectedClient] = useState("All");

  // Reset client & user filters when the branch tab changes
  useEffect(() => {
    setSelectedClient("All");
    setSelectedAssignee("All");
  }, [branchTab]);
  const [selectedCategory, setSelectedCategory] = useState("Content Calendar");
  const [selectedContentType, setSelectedContentType] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [selectedAssignee, setSelectedAssignee] = useState("All");
  const [isContentTypeOpen, setIsContentTypeOpen] = useState(false);
  const contentTypeRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (contentTypeRef.current && !contentTypeRef.current.contains(event.target)) {
        setIsContentTypeOpen(false);
      }
    };
    if (isContentTypeOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isContentTypeOpen]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskForEdit, setSelectedTaskForEdit] = useState(null);
  const [initialDateForCreate, setInitialDateForCreate] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Day popover / expanded list modal
  const [selectedDayPosts, setSelectedDayPosts] = useState(null);

  // Drag and Drop
  const [draggedTaskId, setDraggedTaskId] = useState(null);



  // Multi-Select & Bulk Delete State
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  // O(1) lookup for "is this task selected?" — used on every card/row render
  const selectedIdSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const handleTogglePlatformSubtask = async (task, platformId, e) => {
    if (e) e.stopPropagation();
    if (!task || !task._id || isReadOnly) return;

    const currentCompleted = Array.isArray(task.completedPlatforms)
      ? task.completedPlatforms
      : [];
    const isCompleted = currentCompleted.some(
      (p) => p.toLowerCase() === platformId.toLowerCase()
    );

    const newCompleted = isCompleted
      ? currentCompleted.filter((p) => p.toLowerCase() !== platformId.toLowerCase())
      : [...currentCompleted, platformId];

    // optimistic: tick shows instantly, server save happens in the background and is
    // rolled back automatically (with an error toast from the thunk) if it fails.
    // silent: avoid a second generic "Task updated" toast on top of the one below.
    try {
      await dispatch(
        updateSocialmediaTask({
          id: task._id,
          data: {
            completedPlatforms: newCompleted,
          },
          optimistic: true,
          silent: true,
        })
      ).unwrap();

      if (!isCompleted) {
        toast.success(`✓ ${platformId} marked as completed`, { id: `plat-${task._id}` });
      } else {
        toast(`Unchecked ${platformId}`, { icon: "↩️", id: `plat-${task._id}` });
      }
    } catch {
      // Error toast already shown by the thunk; optimistic change has been rolled back.
    }
  };

  const handleConfirmPlatformWarning = async ({ task, targetStatus, completedPlatforms }) => {
    try {
      await dispatch(
        updateSocialmediaTask({
          id: task._id,
          data: {
            status: targetStatus,
            completedPlatforms,
          },
        })
      ).unwrap();
      toast.success(`✓ Status updated to "${targetStatus}"`);
      dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
    } catch (err) {
      toast.error(err?.message || "Failed to update status");
    } finally {
      setPlatformWarningModal({ isOpen: false, task: null, targetStatus: "" });
    }
  };

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth(); // 0-indexed
  const realTodayStr = formatLocalDateKey(new Date());

  // Pending Commitments & Calendar Date State
  const [isPendingCommitmentOpen, setIsPendingCommitmentOpen] = useState(false);

  // Monthly submission (close month) — Admin & Operation Manager only
  const canSubmitMonth = userRoleClean === "admin" || userRoleClean === "operationmanager";
  const [isSubmitMonthOpen, setIsSubmitMonthOpen] = useState(false);
  const [monthSubmission, setMonthSubmission] = useState(null);
  const monthStatusReqRef = useRef(0);
  const loadMonthSubmission = useCallback(() => {
    if (!canSubmitMonth) return;
    // Only the latest month/branch request may update the badge
    const reqId = ++monthStatusReqRef.current;
    getMonthStatus({ year: currentYear, month: currentMonth + 1, branch: branchTab })
      .then((doc) => reqId === monthStatusReqRef.current && setMonthSubmission(doc))
      .catch(() => reqId === monthStatusReqRef.current && setMonthSubmission(null));
  }, [canSubmitMonth, currentYear, currentMonth, branchTab]);
  useEffect(() => {
    setMonthSubmission(null);
    loadMonthSubmission();
  }, [loadMonthSubmission]);
  const isMonthClosed = monthSubmission?.status === "Closed";
  const [platformWarningModal, setPlatformWarningModal] = useState({
    isOpen: false,
    task: null,
    targetStatus: "",
  });
  const [selectedCalendarDateKey, setSelectedCalendarDateKey] = useState(realTodayStr);
  const [mobileCalView, setMobileCalView] = useState("agenda");
  const [showMetricsMobile, setShowMetricsMobile] = useState(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  // (commitmentOverview moved after calendarTasks for dynamic filter reactivity)

  // Clients & users are month-independent: load them once, not on every month switch
  useEffect(() => {
    if (!clients || clients.length === 0) dispatch(getClients());
    if (!users || users.length === 0) dispatch(getUsers());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const buildMonthQueryParams = useCallback(
    (y, m) => ({
      year: y,
      month: m,
      commitment: true,
      lite: true,
      ...(canSwitchBranch ? { branch: branchTab } : {}),
    }),
    [canSwitchBranch, branchTab]
  );

  // Fetch tasks and stats for the visible month. Cached months render instantly and are
  // refreshed in the background (see socialmediaTaskSlice); stale responses are ignored.
  useEffect(() => {
    dispatch(getSocialmediaTasks(buildMonthQueryParams(currentYear, currentMonth + 1)));
    dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
  }, [dispatch, buildMonthQueryParams, currentYear, currentMonth, canSwitchBranch, branchTab]);

  // Loading states:
  //  - showSkeleton: the list in the store isn't for this month yet (first load, or a month
  //    that isn't cached) → render skeletons instead of the previous month's posts.
  //  - isRefreshing: this month's data is on screen and a background refresh is running.
  const currentTasksKey = makeTasksKey(buildMonthQueryParams(currentYear, currentMonth + 1));
  const hasDataForMonth = tasksKey === currentTasksKey;
  const tasksLoadFailed = !hasDataForMonth && !loading && Boolean(tasksError);
  const showSkeleton = !hasDataForMonth && !tasksLoadFailed;
  const isRefreshing = loading && hasDataForMonth;

  // Full-page loader modal: only while the page is opening (first load). Later month
  // switches just show the skeleton. If this month is already cached (e.g. coming back
  // to the page) the data is there immediately and the modal never appears.
  const [initialLoadDone, setInitialLoadDone] = useState(false);
  if (!initialLoadDone && (hasDataForMonth || tasksLoadFailed)) {
    setInitialLoadDone(true);
  }
  const showLoaderModal = !initialLoadDone && showSkeleton;
  const isCalendarLoading = loading;
  const visibleTasks = hasDataForMonth ? tasks : EMPTY_ARRAY;

  const reloadCurrentMonth = useCallback(() => {
    dispatch(getSocialmediaTasks(buildMonthQueryParams(currentYear, currentMonth + 1)));
    dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
  }, [dispatch, buildMonthQueryParams, currentYear, currentMonth, canSwitchBranch, branchTab]);

  // Warm the cache for the month the user is about to open (hover / focus on prev / next)
  const prefetchMonthOffset = useCallback(
    (offset) => {
      if (viewMode === "Week") {
        const d = new Date(currentDate);
        d.setDate(d.getDate() + offset * 7);
        if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) return;
        dispatch(prefetchSocialmediaTasks(buildMonthQueryParams(d.getFullYear(), d.getMonth() + 1)));
        return;
      }
      const d = new Date(currentYear, currentMonth + offset, 1);
      dispatch(prefetchSocialmediaTasks(buildMonthQueryParams(d.getFullYear(), d.getMonth() + 1)));
    },
    [dispatch, buildMonthQueryParams, viewMode, currentDate, currentMonth, currentYear]
  );

  // Idle-prefetch adjacent months once the visible month has settled so prev/next switches are instant
  useEffect(() => {
    if (!hasDataForMonth || loading) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      const prevD = new Date(currentYear, currentMonth - 1, 1);
      const nextD = new Date(currentYear, currentMonth + 1, 1);
      dispatch(prefetchSocialmediaTasks(buildMonthQueryParams(prevD.getFullYear(), prevD.getMonth() + 1)));
      dispatch(prefetchSocialmediaTasks(buildMonthQueryParams(nextD.getFullYear(), nextD.getMonth() + 1)));
    };
    const timer = setTimeout(run, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasDataForMonth, loading, currentYear, currentMonth, dispatch, buildMonthQueryParams]);

  // Ensure tasks are unique by document _id and filter out inactive client tasks
  const uniqueTasks = useMemo(() => {
    const seen = new Set();
    return (visibleTasks || []).filter((t) => {
      if (isTaskFromInactiveClient(t)) return false;
      if (!isTaskInBranch(t)) return false;
      const key = t._id ? t._id.toString() : JSON.stringify(t);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [visibleTasks, isTaskFromInactiveClient, isTaskInBranch]);

  // Precompute user info once per task. getUserInfo is called many times per task per render
  // (filters, KPI stats, search, every card/row). Redux task objects are immutable, so a WeakMap
  // keyed by task object is safe; it's rebuilt only when tasks or users change.
  const userInfoByTask = useMemo(() => {
    const map = new WeakMap();
    uniqueTasks.forEach((t) => map.set(t, resolveUserInfo(t)));
    return map;
  }, [uniqueTasks, resolveUserInfo]);

  const getUserInfo = useCallback(
    (task) => (task && userInfoByTask.get(task)) || resolveUserInfo(task),
    [userInfoByTask, resolveUserInfo]
  );

  // Backward compatible alias for existing logic
  const getCreatorInfo = getUserInfo;

  // Sets of Chennai branch client IDs and Names for Social Media Head filtering
  const { chennaiClientIdSet, chennaiClientNameSet } = useMemo(() => {
    const idSet = new Set();
    const nameSet = new Set();
    (clients || []).forEach((c) => {
      if (!c) return;
      const b = (c.branch || "").trim().toLowerCase();
      if (b === "chennai" || isSocialMediaHead) {
        if (c._id) idSet.add(String(c._id));
        if (c.id) idSet.add(String(c.id));
        const name = (c.companyName || c.name || "").trim().toLowerCase();
        if (name) nameSet.add(name);
      }
    });
    return { chennaiClientIdSet: idSet, chennaiClientNameSet: nameSet };
  }, [clients, isSocialMediaHead]);

  const isTaskFromChennaiClient = useCallback(
    (t) => {
      if (!t) return false;
      const cId = (t.client?._id || t.client)?.toString();
      if (cId && chennaiClientIdSet.has(cId)) return true;
      const cName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
      if (cName && chennaiClientNameSet.has(cName)) return true;
      const b = (t.client?.branch || "").trim().toLowerCase();
      if (b === "chennai") return true;
      return false;
    },
    [chennaiClientIdSet, chennaiClientNameSet]
  );

  // Dynamic client options (alphabetically sorted, filtered to Chennai branch for Social Media Head, excluding inactive clients)
  // Every active registered client of the selected branch is listed (same set as the SM Team
  // panel), even if it has no Posts/Reels/Stories commitment set. Names that exist only on
  // tasks (import typos) are never shown.
  const clientOptions = useMemo(() => {
    const set = new Set();

    // When a "Created By" user is selected, only show that user's clients
    // (clients assigned to them + clients they created/assigned calendar tasks for).
    const filterByUser = isPrivileged && selectedAssignee !== "All";
    const selectedLower = filterByUser ? selectedAssignee.trim().toLowerCase() : "";
    const userClientNames = new Set();
    const userClientIds = new Set();
    if (filterByUser) {
      uniqueTasks.forEach((t) => {
        const names = [
          t.createdBy?.name,
          t.createdByName,
          t.assignee?.name,
          t.assigneeName,
          getCreatorInfo(t)?.name,
        ];
        if (!names.some((n) => n && n.trim().toLowerCase() === selectedLower)) return;
        const cId = (t.client?._id || t.client)?.toString();
        if (cId) userClientIds.add(cId);
        const cName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
        if (cName) userClientNames.add(cName);
      });
    }

    (activeClients || []).forEach((c) => {
      if (isSocialMediaHead) {
        const b = (c.branch || "").trim().toLowerCase();
        if (b && b !== "chennai") return;
      }
      if (!isClientInBranch(c)) return;
      if (!c.companyName) return;

      if (filterByUser) {
        const assignees = Array.isArray(c.assignedTo) ? c.assignedTo : c.assignedTo ? [c.assignedTo] : [];
        const isAssigned = assignees.some((a) => {
          const id = (a && typeof a === "object" ? a._id : a)?.toString();
          const matched = (id && usersMap.get(id)) || (a && typeof a === "object" ? a : null);
          return matched?.name && matched.name.trim().toLowerCase() === selectedLower;
        });
        const hasTasks =
          (c._id && userClientIds.has(String(c._id))) ||
          userClientNames.has(c.companyName.trim().toLowerCase());
        if (!isAssigned && !hasTasks) return;
      }

      set.add(c.companyName.trim());
    });
    const sorted = Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
    return ["All", ...sorted];
  }, [
    activeClients,
    isSocialMediaHead,
    isClientInBranch,
    isPrivileged,
    selectedAssignee,
    uniqueTasks,
    getCreatorInfo,
    usersMap,
  ]);

  // If the selected client is no longer valid for the chosen user, reset it
  useEffect(() => {
    if (selectedClient !== "All" && !clientOptions.includes(selectedClient)) {
      setSelectedClient("All");
    }
  }, [clientOptions, selectedClient]);

  // Helper to identify Social Media Executives
  const isSocialMediaManager = useCallback((u) => {
    if (!u) return false;
    if (u.employmentStatus === "relieved") return false;
    const dept = (u.department || "").toLowerCase().trim();
    const role = (u.role || "").toLowerCase().trim();
    const desig = (u.designation || "").toLowerCase().trim();
    return (
      dept.includes("social media") ||
      dept.includes("social manager") ||
      dept.includes("smm") ||
      role.includes("social media") ||
      role.includes("smm") ||
      role === "socialmediamanager" ||
      role === "socialmediaexecutive" ||
      desig.includes("social media") ||
      desig.includes("smm")
    );
  }, []);

  // Dynamic creator / assignee options - ONLY Social Media Executives (scoped to selected branch when a branch tab is active)
  const assigneeOptions = useMemo(() => {
    const nameMap = new Map();
    const isBranchScoped = canSwitchBranch && branchTab && branchTab !== "All";

    if (isBranchScoped) {
      // Only Social Media Executives assigned to clients in the selected branch
      (activeClients || []).forEach((c) => {
        if (!isClientInBranch(c)) return;
        const assignees = Array.isArray(c.assignedTo) ? c.assignedTo : c.assignedTo ? [c.assignedTo] : [];
        assignees.forEach((a) => {
          const id = (a && typeof a === "object" ? a._id : a)?.toString();
          const matched = (id && usersMap.get(id)) || (a && typeof a === "object" ? a : null);
          if (matched && matched.name && matched.name.trim() && isSocialMediaManager(matched)) {
            nameMap.set(matched.name.trim().toLowerCase(), matched.name.trim());
          }
        });
      });
    } else {
      // 1. All active Social Media Executives in users list
      (users || []).forEach((u) => {
        if (u.name && u.name.trim() && isSocialMediaManager(u)) {
          nameMap.set(u.name.trim().toLowerCase(), u.name.trim());
        }
      });
    }

    // 2. Also check uniqueTasks (already branch-filtered): if creator or assignee is matched to an SMM user
    uniqueTasks.forEach((t) => {
      const cId = (t.createdBy?._id || t.createdBy)?.toString();
      const aId = (t.assignee?._id || t.assignee)?.toString();
      const matched =
        (cId && usersMap.get(cId)) ||
        (aId && usersMap.get(aId)) ||
        (t.createdBy?.name && usersMap.get(t.createdBy.name.trim().toLowerCase())) ||
        (t.createdByName && usersMap.get(t.createdByName.trim().toLowerCase())) ||
        (t.assignee?.name && usersMap.get(t.assignee.name.trim().toLowerCase())) ||
        (t.assigneeName && usersMap.get(t.assigneeName.trim().toLowerCase()));

      if (matched && isSocialMediaManager(matched)) {
        nameMap.set(matched.name.trim().toLowerCase(), matched.name.trim());
      }
    });

    // 3. Current user if SMM (when not scoped to another branch)
    if (!isBranchScoped && user && isSocialMediaManager(user) && user.name && user.name.trim()) {
      nameMap.set(user.name.trim().toLowerCase(), user.name.trim());
    }

    const sorted = Array.from(nameMap.values()).sort((a, b) => a.localeCompare(b));
    return ["All", ...sorted];
  }, [users, activeClients, uniqueTasks, usersMap, user, isSocialMediaManager, canSwitchBranch, branchTab, isClientInBranch]);

  // Registered clients (id / normalized name -> canonical key) so the "N clients" count
  // matches real clients of the selected branch, not raw task name variants.
  const registeredClientKeyMap = useMemo(() => {
    const map = new Map();
    (activeClients || []).forEach((c) => {
      const key = String(c._id || c.id || (c.companyName || "").trim().toLowerCase());
      if (c._id) map.set(String(c._id), key);
      if (c.id) map.set(String(c.id), key);
      const name = (c.companyName || c.name || "").trim().toLowerCase();
      if (name) map.set(name, key);
    });
    return map;
  }, [activeClients]);

  const resolveCalendarClientKey = useCallback(
    (t) => {
      const cId = (t.client?._id || t.client)?.toString();
      if (cId && registeredClientKeyMap.has(cId)) return registeredClientKeyMap.get(cId);
      const cName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
      if (cName && registeredClientKeyMap.has(cName)) return registeredClientKeyMap.get(cName);
      return null;
    },
    [registeredClientKeyMap]
  );

  // Client dropdown match: by client id first, then case/space-insensitive name
  // (exact `clientName ===` dropped posts whose stored name differs slightly from the client record).
  const taskMatchesSelectedClient = useCallback(
    (t) => {
      if (selectedClient === "All") return true;
      const selLower = selectedClient.trim().toLowerCase();
      const selKey = registeredClientKeyMap.get(selLower);
      const tKey = resolveCalendarClientKey(t);
      if (selKey && tKey) return selKey === tKey;
      return (t.clientName || t.client?.companyName || "").trim().toLowerCase() === selLower;
    },
    [selectedClient, registeredClientKeyMap, resolveCalendarClientKey]
  );

  // Filtered tasks for calendar (ONLY Commitment: Yes tasks with publishDate)
  const calendarTasks = useMemo(() => {
    return uniqueTasks.filter((task) => {
      // Must be a commitment (Yes) and have a publishDate or dueDate to be shown on the calendar!
      if (!task.commitment) return false;
      if (!task.publishDate && !task.dueDate) return false;

      // Only the displayed month's posts. The API also returns ±10 days around the month
      // (needed by Week view when a week crosses months), which used to leak previous /
      // next month posts into Month and List views and into the counts.
      if (viewMode !== "Week") {
        const d = new Date(task.publishDate || task.dueDate);
        if (isNaN(d.getTime()) || d.getFullYear() !== currentYear || d.getMonth() !== currentMonth) return false;
      }

      // Social Media Head: strictly restrict to Chennai branch clients
      if (isSocialMediaHead && !isTaskFromChennaiClient(task)) return false;

      // Regular users see tasks created by OR assigned to themselves.
      // Admin and Operation Manager can see all users' tasks.
      if (!isPrivileged) {
        const currentUserId = (user?._id || user?.id)?.toString();
        const currentUserNameLower = (user?.name || "").trim().toLowerCase();

        const taskCreatorId =
          (typeof task.createdBy === "object"
            ? task.createdBy?._id?.toString()
            : task.createdBy?.toString()) || "";
        const taskAssigneeId =
          (typeof task.assignee === "object"
            ? task.assignee?._id?.toString()
            : task.assignee?.toString()) || "";
        const taskCreatedByNameLower = (task.createdByName || "").trim().toLowerCase();
        const taskAssigneeNameLower = (task.assigneeName || "").trim().toLowerCase();

        const creator = getCreatorInfo(task);
        const resolvedCreatorNameLower = (creator?.name || "").trim().toLowerCase();

        const isMine =
          (currentUserId && (taskCreatorId === currentUserId || taskAssigneeId === currentUserId)) ||
          (currentUserNameLower && (
            taskCreatedByNameLower === currentUserNameLower ||
            taskAssigneeNameLower === currentUserNameLower ||
            resolvedCreatorNameLower === currentUserNameLower
          ));

        if (!isMine) return false;
      }

      if (!taskMatchesSelectedClient(task)) return false;
      if (selectedCategory && selectedCategory !== "All") {
        const isSelCal = selectedCategory === "Content Calendar" || selectedCategory === "Content" || selectedCategory === "Content calendor";
        const isTaskCal = !task.category || task.category === "Content Calendar" || task.category === "Content" || task.category === "Content calendor";
        if (!isSelCal || !isTaskCal) {
          if (task.category !== selectedCategory) return false;
        }
      }
      if (selectedContentType !== "All") {
        const selCtLower = selectedContentType.toLowerCase().trim();
        const taskCtLower = (task.contentType || "").toLowerCase().trim();
        if (selCtLower === "reel" || selCtLower === "reels") {
          if (taskCtLower !== "reel" && taskCtLower !== "reels") return false;
        } else if (selCtLower === "story" || selCtLower === "stories") {
          if (taskCtLower !== "story" && taskCtLower !== "stories") return false;
        } else if (selCtLower === "post" || selCtLower === "posts") {
          if (taskCtLower !== "post" && taskCtLower !== "posts") return false;
        } else {
          if (taskCtLower !== selCtLower) return false;
        }
      }
      if (selectedStatus !== "All") {
        const normSelected = selectedStatus.toLowerCase().trim();
        const normTaskStatus = (task.status || "Not started").toLowerCase().trim();

        let match = false;
        if (normSelected === "published live") {
          match = ["published live", "published", "live", "completed"].includes(normTaskStatus);
        } else if (normSelected === "qc" || normSelected === "in qc") {
          // "In QC" card / QC filter = everything awaiting approval: QC, In QC and
          // "Completed and wait Client Approval" — same rule as the card's count
          // (awaitingApprovalCount) and the SM Tasks QC filter.
          match = ["qc", "in qc"].includes(normTaskStatus) || normTaskStatus.includes("client approval");
        } else if (normSelected === "inprogress" || normSelected === "in progress") {
          match = ["inprogress", "in progress"].includes(normTaskStatus);
        } else if (normSelected.includes("client approval") || normSelected === "completed and wait client approval") {
          match = normTaskStatus.includes("client approval");
        } else if (normSelected === "not started") {
          match = ["not started", "draft", ""].includes(normTaskStatus);
        } else {
          match = normTaskStatus === normSelected;
        }

        if (!match) return false;
      }
      if (isPrivileged && selectedAssignee !== "All") {
        const creator = task.createdBy?.name || task.createdByName;
        const assignee = task.assignee?.name || task.assigneeName;
        const creatorInfo = getCreatorInfo(task);
        const selectedLower = selectedAssignee.trim().toLowerCase();

        const matchesCreator = creator && creator.trim().toLowerCase() === selectedLower;
        const matchesAssignee = assignee && assignee.trim().toLowerCase() === selectedLower;
        const matchesResolved = creatorInfo?.name && creatorInfo.name.trim().toLowerCase() === selectedLower;

        if (!matchesCreator && !matchesAssignee && !matchesResolved) return false;
      }

      return true;
    });
  }, [
    uniqueTasks,
    isPrivileged,
    user,
    getCreatorInfo,
    selectedClient,
    taskMatchesSelectedClient,
    selectedCategory,
    selectedContentType,
    selectedStatus,
    selectedAssignee,
    isSocialMediaHead,
    isTaskFromChennaiClient,
    viewMode,
    currentYear,
    currentMonth,
  ]);

  // Count = clients available in the client dropdown for the current filters (same list the
  // user sees), not only clients that happen to have posts in the displayed month.
  const calendarClientCount = useMemo(() => {
    if (selectedClient !== "All") return 1;
    return Math.max(clientOptions.length - 1, 0);
  }, [clientOptions, selectedClient]);

  const relevantClients = useMemo(() => {
    let list = activeClients || [];
    if (isSocialMediaHead) {
      list = list.filter((c) => {
        const b = (c.branch || "").trim().toLowerCase();
        return b === "chennai" || !b;
      });
    }
    if (selectedClient !== "All") {
      list = list.filter(
        (c) => (c.companyName || "").trim().toLowerCase() === selectedClient.trim().toLowerCase()
      );
    }

    // Created By filter: only count "committed" from clients that belong to the selected user
    // (assigned to them on the client record, or clients they have created tasks for).
    if (isPrivileged && selectedAssignee !== "All") {
      const selectedLower = selectedAssignee.trim().toLowerCase();
      const selectedUser = usersMap.get(selectedLower);
      const selectedId = (selectedUser?._id || selectedUser?.id)?.toString();

      const userClientKeys = new Set();
      (uniqueTasks || []).forEach((t) => {
        const creator = t.createdBy?.name || t.createdByName;
        const assignee = t.assignee?.name || t.assigneeName;
        const creatorInfo = getCreatorInfo(t);
        const isUserTask =
          (creator && creator.trim().toLowerCase() === selectedLower) ||
          (assignee && assignee.trim().toLowerCase() === selectedLower) ||
          (creatorInfo?.name && creatorInfo.name.trim().toLowerCase() === selectedLower);
        if (!isUserTask) return;
        const tId = t.client && typeof t.client === "object" ? t.client._id : t.client;
        if (tId) userClientKeys.add(tId.toString());
        const tName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
        if (tName) userClientKeys.add(tName);
      });

      list = list.filter((c) => {
        const assigned = Array.isArray(c.assignedTo) ? c.assignedTo : c.assignedTo ? [c.assignedTo] : [];
        const isAssigned = assigned.some((a) => {
          const aId = (a?._id || a)?.toString();
          const aName = (a?.name || "").trim().toLowerCase();
          return (selectedId && aId === selectedId) || (aName && aName === selectedLower);
        });
        if (isAssigned) return true;
        if (c._id && userClientKeys.has(c._id.toString())) return true;
        return userClientKeys.has((c.companyName || "").trim().toLowerCase());
      });
    }

    return list;
  }, [activeClients, selectedClient, isSocialMediaHead, isPrivileged, selectedAssignee, usersMap, uniqueTasks, getCreatorInfo]);

  const tasksForCommitments = useMemo(() => {
    let list = uniqueTasks || [];
    if (isSocialMediaHead) {
      list = list.filter((t) => isTaskFromChennaiClient(t));
    }
    if (selectedClient !== "All") {
      list = list.filter(taskMatchesSelectedClient);
    }
    if (isPrivileged && selectedAssignee !== "All") {
      const selectedLower = selectedAssignee.trim().toLowerCase();
      list = list.filter((t) => {
        const creator = t.createdBy?.name || t.createdByName;
        const assignee = t.assignee?.name || t.assigneeName;
        const creatorInfo = getCreatorInfo(t);
        return (
          (creator && creator.trim().toLowerCase() === selectedLower) ||
          (assignee && assignee.trim().toLowerCase() === selectedLower) ||
          (creatorInfo?.name && creatorInfo.name.trim().toLowerCase() === selectedLower)
        );
      });
    }
    return list;
  }, [uniqueTasks, selectedClient, taskMatchesSelectedClient, isPrivileged, selectedAssignee, getCreatorInfo, isSocialMediaHead, isTaskFromChennaiClient]);

  // Compute live commitments across all clients (posts, reels, deliverables) - 2nd Reference Image
  const commitmentOverview = useMemo(() => {
    return computeAllClientsCommitments(
      relevantClients,
      tasksForCommitments,
      currentMonth + 1,
      currentYear,
      selectedClient !== "All"
    );
  }, [relevantClients, tasksForCommitments, currentMonth, currentYear, selectedClient]);

  const hasActiveFilters = Boolean(
    selectedClient !== "All" ||
    (selectedCategory !== "All" && selectedCategory !== "Content Calendar") ||
    selectedContentType !== "All" ||
    selectedStatus !== "All" ||
    (isPrivileged && selectedAssignee !== "All")
  );

  // 5 KPI Metric Cards - dynamically calculated when Admin/Operation Manager filters by Created By  or Client
  const displayStats = useMemo(() => {
    const isFilteredByUser = isPrivileged && selectedAssignee !== "All";
    const isFilteredByClient = selectedClient !== "All";

    if (isFilteredByUser || isFilteredByClient) {
      const selectedLower = selectedAssignee.trim().toLowerCase();
      const now = new Date();
      const nowTime = now.getTime();

      const userMonthlyCommitments = uniqueTasks.filter((t) => {
        if (!t.commitment) return false;
        if (!t.publishDate) return false;

        const pDate = new Date(t.publishDate);
        if (isNaN(pDate.getTime())) return false;
        if (pDate.getFullYear() !== currentYear || pDate.getMonth() !== currentMonth) {
          return false;
        }

        if (isFilteredByClient && !taskMatchesSelectedClient(t)) {
          return false;
        }

        if (isFilteredByUser) {
          const creator = t.createdBy?.name || t.createdByName;
          const assignee = t.assignee?.name || t.assigneeName;
          const creatorInfo = getCreatorInfo(t);

          const matchesCreator = creator && creator.trim().toLowerCase() === selectedLower;
          const matchesAssignee = assignee && assignee.trim().toLowerCase() === selectedLower;
          const matchesResolved = creatorInfo?.name && creatorInfo.name.trim().toLowerCase() === selectedLower;

          if (!matchesCreator && !matchesAssignee && !matchesResolved) return false;
        }

        return true;
      });

      const totalCommitments = userMonthlyCommitments.length;

      const doneStatusSet = new Set([
        "completed",
        "live",
        "published",
        "published live",
        "completed and wait client approval",
      ]);
      const pendingStatusSet = new Set([
        "in qc",
        "qc",
        "scheduled",
        "in progress",
        "inprogress",
        "not started",
        "completed and wait client approval",
      ]);

      const completedCount = userMonthlyCommitments.filter((t) =>
        doneStatusSet.has((t.status || "").trim().toLowerCase())
      ).length;

      const overdueCount = userMonthlyCommitments.filter((t) => {
        if (doneStatusSet.has((t.status || "").trim().toLowerCase())) return false;
        const pub = new Date(t.publishDate);
        return pub.getTime() < nowTime || t.status === "Overdue";
      }).length;

      const pendingCount = userMonthlyCommitments.filter((t) => {
        if (!pendingStatusSet.has((t.status || "").trim().toLowerCase())) return false;
        const pub = new Date(t.publishDate);
        return pub.getTime() >= nowTime;
      }).length;


      const achievement = totalCommitments > 0
        ? parseFloat(((completedCount / totalCommitments) * 100).toFixed(1))
        : 0;

      return {
        commitments: totalCommitments,
        completed: completedCount,
        pending: pendingCount,
        overdue: overdueCount,
        // Same source as the At Risk card, so pill count = card count = tasks shown on click
        atRisk: commitmentOverview.atRiskCount,
        achievement,
      };
    }

    return {
      commitments: stats?.commitments ?? 0,
      completed: stats?.completed ?? 0,
      pending: stats?.pending ?? 0,
      overdue: stats?.overdue ?? 0,
      atRisk: commitmentOverview.atRiskCount,
      achievement: stats?.achievement ?? 0,
    };
  }, [
    isPrivileged,
    selectedAssignee,
    selectedClient,
    taskMatchesSelectedClient,
    uniqueTasks,
    currentYear,
    currentMonth,
    stats,
    getCreatorInfo,
    commitmentOverview,
  ]);

  // Selectable tasks based on active view mode
  const selectableTasks = calendarTasks;

  const selectableIds = useMemo(() => {
    return (selectableTasks || []).map((t) => t._id).filter(Boolean);
  }, [selectableTasks]);

  const isAllSelected = useMemo(() => {
    return (
      selectableIds.length > 0 &&
      selectableIds.every((id) => selectedIdSet.has(id))
    );
  }, [selectableIds, selectedTaskIds]);

  const isSomeSelected = useMemo(() => {
    return (
      selectableIds.some((id) => selectedIdSet.has(id)) && !isAllSelected
    );
  }, [selectableIds, selectedTaskIds, isAllSelected]);

  const handleSelectAll = useCallback(() => {
    if (isAllSelected) {
      setSelectedTaskIds((prev) =>
        prev.filter((id) => !selectableIds.includes(id))
      );
    } else {
      setSelectedTaskIds((prev) =>
        Array.from(new Set([...prev, ...selectableIds]))
      );
      setIsSelectMode(true);
    }
  }, [isAllSelected, selectableIds]);

  const handleToggleSelect = useCallback((taskId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedTaskIds((prev) => {
      const next = prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId];
      if (next.length > 0) setIsSelectMode(true);
      return next;
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedTaskIds([]);
    setIsSelectMode(false);
  }, []);

  const handleConfirmBulkDelete = async () => {
    if (isBulkDeleting || selectedTaskIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      await dispatch(bulkDeleteSocialmediaTasks(selectedTaskIds)).unwrap();
      setSelectedTaskIds([]);
      setBulkDeleteModalOpen(false);
      setIsSelectMode(false);
      dispatch(getSocialmediaTasks(buildMonthQueryParams(currentYear, currentMonth + 1)));
      dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
    } catch (err) {
      console.error("Bulk delete failed:", err);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Reset selectedTaskIds on major filter change
  useEffect(() => {
    setSelectedTaskIds([]);
  }, [currentMonth, currentYear, selectedClient, selectedCategory, selectedContentType, selectedStatus, selectedAssignee]);

  // Calendar month grid calculation (Sunday start matching Image 2)
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);

    const firstDayIndex = firstDayOfMonth.getDay(); // 0 is Sunday

    const days = [];

    // Previous month padding
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i;
      const dateObj = new Date(currentYear, currentMonth - 1, d);
      days.push({
        date: dateObj,
        dayNumber: d,
        isCurrentMonth: false,
        dateKey: formatLocalDateKey(dateObj),
      });
    }

    // Current month days
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const dateObj = new Date(currentYear, currentMonth, i);
      days.push({
        date: dateObj,
        dayNumber: i,
        isCurrentMonth: true,
        dateKey: formatLocalDateKey(dateObj),
      });
    }

    // Next month padding to fill multiple of 7
    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        const dateObj = new Date(currentYear, currentMonth + 1, i);
        days.push({
          date: dateObj,
          dayNumber: i,
          isCurrentMonth: false,
          dateKey: formatLocalDateKey(dateObj),
        });
      }
    }

    return days;
  }, [currentYear, currentMonth]);

  // Calendar week view days calculation (Sunday to Saturday matching Image 2)
  const currentWeekDays = useMemo(() => {
    const d = new Date(currentDate);
    const dayOfWeek = d.getDay(); // 0 (Sun) to 6 (Sat)

    const sunday = new Date(d);
    sunday.setDate(d.getDate() - dayOfWeek);
    sunday.setHours(0, 0, 0, 0);

    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(sunday);
      dayDate.setDate(sunday.getDate() + i);
      weekDays.push({
        date: dayDate,
        dayNumber: dayDate.getDate(),
        monthShort: MONTH_NAMES[dayDate.getMonth()].slice(0, 3),
        year: dayDate.getFullYear(),
        dateKey: formatLocalDateKey(dayDate),
        isToday: formatLocalDateKey(dayDate) === realTodayStr,
      });
    }

    return weekDays;
  }, [currentDate, currentMonth, currentYear, realTodayStr]);

  // Group tasks by date string (YYYY-MM-DD)
  const tasksByDate = useMemo(() => {
    const map = {};
    calendarTasks.forEach((task) => {
      const targetDate = task.publishDate || task.dueDate;
      if (!targetDate) return;
      const key = formatLocalDateKey(targetDate);
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(task);
    });

    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => new Date(a.publishDate || a.dueDate) - new Date(b.publishDate || b.dueDate));
    });

    return map;
  }, [calendarTasks]);

  // Navigate months or weeks depending on active viewMode
  const handlePrev = () => {
    if (viewMode === "Week") {
      setCurrentDate((prev) => {
        const next = new Date(prev);
        next.setDate(next.getDate() - 7);
        return next;
      });
    } else {
      setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
    }
  };

  const handleNext = () => {
    if (viewMode === "Week") {
      setCurrentDate((prev) => {
        const next = new Date(prev);
        next.setDate(next.getDate() + 7);
        return next;
      });
    } else {
      setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
    }
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Open modal to create a task on that day
  const handleAddPostOnDate = (dateObj) => {
    if (isReadOnly) return;
    setSelectedTaskForEdit(null);
    setInitialDateForCreate(dateObj);
    setIsModalOpen(true);
  };

  const handleCardClick = (task, e) => {
    e.stopPropagation();
    setSelectedTaskForEdit(task);
    setIsModalOpen(true);
  };

  const handleDeleteTask = (task, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    if (window.confirm(`Delete "${task.taskTitle}"?`)) {
      dispatch(deleteSocialmediaTask(task._id)).then(() => {
        dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
      });
    }
  };

  // HTML5 Drag and Drop handlers
  const handleDragStart = (e, taskId) => {
    if (isReadOnly) return;
    setDraggedTaskId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
  };

  const handleDragOver = (e) => {
    if (isReadOnly) return;
    e.preventDefault();
  };

  const handleDrop = (e, targetDate) => {
    e.preventDefault();
    if (isReadOnly || !draggedTaskId) return;

    const task = tasks.find((t) => t._id === draggedTaskId);
    if (!task) return;

    const origDate = task.publishDate ? new Date(task.publishDate) : new Date();
    const newPublishDate = new Date(targetDate);
    newPublishDate.setHours(origDate.getHours(), origDate.getMinutes(), 0, 0);

    dispatch(
      rescheduleSocialmediaTask({
        id: draggedTaskId,
        data: {
          publishDate: newPublishDate,
        },
      })
    ).then(() => {
      dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
    });
    setDraggedTaskId(null);
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
    dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
  };

  const handleExportExcel = () => {
    if (!calendarTasks || calendarTasks.length === 0) {
      toast.error("No content calendar posts to export");
      return;
    }

    const headers = [
      "Task Code",
      "Task Title",
      "Client",
      "Category",
      "Content Type",
      "Status",
      "Priority",
      "QC Status",
      "Commitment",
      "Publish Date",
      "Due Date",
      "Creator",
      "Assignee",
      "Notes",
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = calendarTasks.map((task) => {
      const clientName = task.clientName || task.client?.companyName || "General";
      const creator = getCreatorInfo(task)?.name || "Admin";
      const assignee = task.assigneeName || task.assignee?.name || "Unassigned";

      let pubStr = "-";
      if (task.publishDate) {
        try {
          const d = new Date(task.publishDate);
          pubStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
            d.getDate()
          ).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(
            d.getMinutes()
          ).padStart(2, "0")}`;
        } catch {
          pubStr = String(task.publishDate);
        }
      }

      let dueStr = "-";
      if (task.dueDate) {
        try {
          const d = new Date(task.dueDate);
          dueStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
            d.getDate()
          ).padStart(2, "0")}`;
        } catch {
          dueStr = String(task.dueDate);
        }
      }

      return [
        escapeCsv(task.taskCode || ""),
        escapeCsv(task.taskTitle || ""),
        escapeCsv(clientName),
        escapeCsv(task.category || "Content"),
        escapeCsv(task.contentType || "Post"),
        escapeCsv(task.status || "Not started"),
        escapeCsv(task.priority || "Medium"),
        escapeCsv(task.qc || "-"),
        escapeCsv(task.commitment ? "Yes" : "No"),
        escapeCsv(pubStr),
        escapeCsv(dueStr),
        escapeCsv(creator),
        escapeCsv(assignee),
        escapeCsv(task.notes || ""),
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const todayStr = new Date().toISOString().split("T")[0];
    const fileName = `Content_Calendar_${MONTH_NAMES[currentMonth]}_${currentYear}_${todayStr}.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${calendarTasks.length} calendar posts to Excel!`);
  };

  // Status card styling helper: returns clearly visible, elegant pastel backgrounds & borders per status
  const getStatusCardStyles = (status = "", isAtRisk = false) => {
    if (isAtRisk) {
      return {
        card: "bg-[#feebee] dark:bg-[#280d13] border-rose-200 dark:border-rose-900/60 hover:bg-[#fed9de] dark:hover:bg-[#35121a] hover:border-rose-300 dark:hover:border-rose-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-rose-100 dark:bg-rose-950/90 text-rose-800 dark:text-rose-300 border-rose-300/80 dark:border-rose-800/70",
        dot: "bg-rose-500 animate-pulse",
        divider: "border-rose-200/80 dark:border-rose-900/40",
        label: "Risk",
      };
    }

    const s = (status || "").trim().toLowerCase();

    if (s.includes("published live") || s === "live" || s === "completed" || s === "published") {
      return {
        card: "bg-[#e6f9ee] dark:bg-[#072418] border-emerald-200 dark:border-emerald-900/60 hover:bg-[#d5f5e2] dark:hover:bg-[#0c3323] hover:border-emerald-300 dark:hover:border-emerald-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-emerald-100 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-800/70",
        dot: "bg-emerald-400",
        divider: "border-emerald-200/80 dark:border-emerald-900/40",
        label: "Live",
      };
    }
    if (s === "qc" || s === "in qc") {
      return {
        card: "bg-[#fef7e3] dark:bg-[#261c0a] border-amber-200 dark:border-amber-900/60 hover:bg-[#fdeec4] dark:hover:bg-[#34260f] hover:border-amber-300 dark:hover:border-amber-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-amber-100 dark:bg-amber-950/90 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-800/70",
        dot: "bg-amber-400",
        divider: "border-amber-200/80 dark:border-amber-900/40",
        label: "QC",
      };
    }
    if (s.includes("client approval") || s.includes("approval")) {
      return {
        card: "bg-[#f3e8ff] dark:bg-[#201335] border-purple-200 dark:border-purple-900/60 hover:bg-[#ede0fe] dark:hover:bg-[#2a1a45] hover:border-purple-300 dark:hover:border-purple-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-purple-100 dark:bg-purple-950/90 text-purple-800 dark:text-purple-300 border-purple-300/80 dark:border-purple-800/70",
        dot: "bg-purple-400",
        divider: "border-purple-200/80 dark:border-purple-900/40",
        label: "Approval",
      };
    }
    if (s === "inprogress" || s === "in progress") {
      return {
        card: "bg-[#eef0fe] dark:bg-[#151936] border-indigo-200 dark:border-indigo-900/60 hover:bg-[#e0e4fe] dark:hover:bg-[#1e234a] hover:border-indigo-300 dark:hover:border-indigo-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-indigo-100 dark:bg-indigo-950/90 text-indigo-800 dark:text-indigo-300 border-indigo-300/80 dark:border-indigo-800/70",
        dot: "bg-indigo-400",
        divider: "border-indigo-200/80 dark:border-indigo-900/40",
        label: "In Prog",
      };
    }
    if (s === "scheduled") {
      return {
        card: "bg-[#e8f4fd] dark:bg-[#0a2139] border-sky-200 dark:border-sky-900/60 hover:bg-[#d8edfd] dark:hover:bg-[#0e2e4e] hover:border-sky-300 dark:hover:border-sky-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-sky-100 dark:bg-sky-950/90 text-sky-800 dark:text-sky-300 border-sky-300/80 dark:border-sky-800/70",
        dot: "bg-sky-400",
        divider: "border-sky-200/80 dark:border-sky-900/40",
        label: "Sched",
      };
    }
    if (s === "overdue") {
      return {
        card: "bg-[#feebee] dark:bg-[#280d13] border-rose-200 dark:border-rose-900/60 hover:bg-[#fed9de] dark:hover:bg-[#35121a] hover:border-rose-300 dark:hover:border-rose-700/70 shadow-2xs hover:shadow-xs",
        badge: "bg-rose-100 dark:bg-rose-950/90 text-rose-800 dark:text-rose-300 border-rose-300/80 dark:border-rose-800/70",
        dot: "bg-rose-500 animate-pulse",
        divider: "border-rose-200/80 dark:border-rose-900/40",
        label: "Overdue",
      };
    }

    return {
      card: "bg-[#f8fafc] dark:bg-[#131b2e] border-slate-200 dark:border-[#202d44] hover:bg-slate-100 dark:hover:bg-[#18233a] hover:border-slate-300 dark:hover:border-[#2b3c5a] shadow-2xs hover:shadow-xs",
      badge: "bg-slate-100 dark:bg-[#1e2a40] text-slate-700 dark:text-[#cbd5e1] border-slate-200 dark:border-[#2c3d5b]",
      dot: "bg-slate-400",
      divider: "border-slate-200/80 dark:border-[#1e2a40]",
      label: "Draft",
    };
  };

  // Status badge styling helper
  const renderStatusBadge = (status, isAtRisk = false) => {
    const style = getStatusCardStyles(status, isAtRisk);
    return (
      <span
        className={`inline-flex items-center gap-1 text-[9px] font-black tracking-wide px-1.5 py-0.5 rounded border uppercase shadow-2xs ${style.badge}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
        <span>{style.label}</span>
      </span>
    );
  };

  const formatCardTime = (dateVal) => {
    if (!dateVal) return "12:00";
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "12:00";
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  // Content type badge style helper
  const getPlatformIcon = (platform) => {
    if (!platform) return null;
    const p = platform.trim().toLowerCase();
    if (p.includes("instagram")) return <FaInstagram className="text-[#E1306C] shrink-0" size={11} title="Instagram" />;
    if (p.includes("facebook")) return <FaFacebook className="text-[#1877F2] shrink-0" size={11} title="Facebook" />;
    if (p.includes("youtube")) return <FaYoutube className="text-[#FF0000] shrink-0" size={11} title="YouTube" />;
    if (p.includes("gmb") || p.includes("google")) return <FaGoogle className="text-[#4285F4] shrink-0" size={10} title="Google My Business" />;
    if (p.includes("twitter")) return <FaTwitter className="text-[#1DA1F2] shrink-0" size={11} title="Twitter / X" />;
    if (p.includes("linkedin")) return <FaLinkedin className="text-[#0A66C2] shrink-0" size={11} title="LinkedIn" />;
    return null;
  };

  const getContentTypeStyle = (contentType) => {
    const type = (contentType || "Post").trim().toLowerCase();
    switch (type) {
      case "reel":
      case "reels":
        return {
          bg: "bg-fuchsia-50 dark:bg-[#290d2e] text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-900/70",
          label: "REEL",
          icon: FiFilm,
          iconColor: "text-pink-600 dark:text-pink-400",
        };
      case "story":
      case "stories":
        return {
          bg: "bg-amber-50 dark:bg-[#2d1b06] text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/70",
          label: "STORY",
          icon: FiZap,
          iconColor: "text-amber-500 dark:text-amber-400",
        };
      case "others task":
      case "other":
        return {
          bg: "bg-slate-100 dark:bg-[#1a2333] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#2b3c5a]",
          label: "TASK",
          icon: FiCheckSquare,
          iconColor: "text-slate-500 dark:text-slate-400",
        };
      case "post":
        return {
          bg: "bg-blue-50 dark:bg-[#0c223d] text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/70",
          label: "POST",
          icon: FiImage,
          iconColor: "text-emerald-600 dark:text-emerald-400",
        };
      case "carousel":
        return {
          bg: "bg-violet-50 dark:bg-[#1f1238] text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-900/70",
          label: "CAROUSEL",
          icon: FiLayers,
          iconColor: "text-violet-600 dark:text-violet-400",
        };
      case "youtube":
        return {
          bg: "bg-rose-50 dark:bg-[#2b0c14] text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/70",
          label: "YT",
          icon: FaYoutube,
          iconColor: "text-rose-600 dark:text-rose-400",
        };
      case "gmb":
        return {
          bg: "bg-emerald-50 dark:bg-[#09261a] text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/70",
          label: "GMB",
          icon: FaGoogle,
          iconColor: "text-emerald-600 dark:text-emerald-400",
        };
      default:
        return {
          bg: "bg-slate-100 dark:bg-[#1a2333] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#2b3c5a]",
          label: (contentType || "POST").toUpperCase(),
          icon: FiImage,
          iconColor: "text-emerald-600 dark:text-emerald-400",
        };
    }
  };



  const outletContext = useOutletContext() || {};
  const setSidebarOpen = outletContext?.setSidebarOpen;

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#090d16] text-slate-900 dark:text-slate-100  p-3 space-y-3.5 sm:space-y-6 relative">
      {/* Page-open loader: modal on top while the calendar loads in the background */}
      <AnimatePresence>
        {showLoaderModal && (
          <CalendarLoaderModal monthName={MONTH_NAMES[currentMonth]} year={currentYear} />
        )}
      </AnimatePresence>

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {setSidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
              title="Open Sidebar"
            >
              <FiMenu size={18} />
            </button>
          )}
          <div>
            <span className="text-[11px] font-bold tracking-widest text-slate-500 dark:text-slate-400 uppercase">
              Social Media Calendar
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {viewMode === "Week" && currentWeekDays.length === 7
                ? `${currentWeekDays[0].dayNumber} ${currentWeekDays[0].monthShort} – ${currentWeekDays[6].dayNumber} ${currentWeekDays[6].monthShort} ${currentWeekDays[6].year}`
                : `${MONTH_NAMES[currentMonth]} ${currentYear}`}
            </h1>
          </div>
        </div>

        {/* Navigation & View switcher */}
        <div className="flex items-center justify-between w-full sm:w-auto gap-1.5 self-start sm:self-auto flex-wrap">
          {/* Month/Week selector navigation */}
          <div className="flex items-center bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-[#1e2a40] rounded-lg p-0.5 shadow-xs">
            {/* Navigation stays enabled while loading: stale responses are ignored by the store */}
            <button
              onClick={handlePrev}
              onMouseEnter={() => prefetchMonthOffset(-1)}
              onFocus={() => prefetchMonthOffset(-1)}
              className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182338] transition-colors cursor-pointer disabled:opacity-40"
              title={viewMode === "Week" ? "Previous Week" : "Previous Month"}
            >
              <FiChevronLeft size={14} />
            </button>
            <button
              onClick={handleToday}
              className="px-2 py-0.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#182338] rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap text-center"
              title="Click to return to Current Month"
            >
              {MONTH_NAMES[currentMonth]}
            </button>
            <button
              onClick={handleNext}
              onMouseEnter={() => prefetchMonthOffset(1)}
              onFocus={() => prefetchMonthOffset(1)}
              className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182338] transition-colors cursor-pointer disabled:opacity-40"
              title={viewMode === "Week" ? "Next Week" : "Next Month"}
            >
              <FiChevronRight size={14} />
            </button>
          </div>

          {/* Quick Refresh Button */}
          <button
            type="button"
            onClick={reloadCurrentMonth}
            disabled={isCalendarLoading}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182338] transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            title="Refresh Calendar"
          >
            <FiRefreshCw size={13} className={isCalendarLoading ? "animate-spin text-indigo-500" : ""} />
          </button>

          {/* Branch Tabs (Admin / Operation Manager only) */}
          {canSwitchBranch && <BranchTabs value={branchTab} onChange={setBranchTab} compact />}

          {/* Monthly submit / closed status (Admin & Operation Manager only) */}
          {canSubmitMonth && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsSubmitMonthOpen(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors shadow-2xs cursor-pointer ${
                  isMonthClosed
                    ? "border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                    : "border-indigo-500/30 bg-indigo-600 text-white hover:bg-indigo-700"
                }`}
                title={
                  isMonthClosed
                    ? `Closed by ${monthSubmission?.submittedByName || "—"} — click to view / reopen`
                    : `Submit & close ${MONTH_NAMES[currentMonth]} ${currentYear} (${branchTab})`
                }
              >
                {isMonthClosed ? <FiLock size={12} /> : <FiCheckCircle size={12} />}
                <span>
                  {isMonthClosed
                    ? `${MONTH_NAMES[currentMonth].slice(0, 3)} Closed`
                    : monthSubmission?.status === "Reopened"
                    ? "Resubmit Month"
                    : "Submit Month"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/${userRoleClean}/content-calendar-report`)}
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182338] transition-colors shadow-xs cursor-pointer"
                title="Month-wise Content Calendar Report"
              >
                <FiBarChart2 size={12} />
                <span>Report</span>
              </button>
            </div>
          )}

          {/* View Mode Switcher (Matching 2nd Reference Image) */}
          <div className="flex items-center bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-[#1e2a40] rounded-lg p-0.5 shadow-xs">
            {["Month", "Week", "List"].map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === mode
                    ? "bg-slate-100 dark:bg-[#182338] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {isReadOnly ? (
            <div className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shadow-2xs">
              <FiLock size={12} />
              <span>Read Only</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors shadow-2xs cursor-pointer"
                title="Import Commitment Posts via Excel / CSV"
              >
                <FiUpload size={14} />
                <span>Import Excel</span>
              </button>
              {calendarTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (isSelectMode && selectedTaskIds.length === 0) {
                      setIsSelectMode(false);
                    } else if (!isSelectMode && selectedTaskIds.length === 0) {
                      setIsSelectMode(true);
                    } else {
                      setIsSelectMode(!isSelectMode);
                    }
                  }}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    isSelectMode || selectedTaskIds.length > 0
                      ? "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700 shadow-2xs"
                      : "border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182338]"
                  }`}
                  title="Toggle Selection Mode for bulk delete"
                >
                  <FiCheckSquare size={14} className={isSelectMode || selectedTaskIds.length > 0 ? "text-indigo-600 dark:text-indigo-400" : ""} />
                  <span>{selectedTaskIds.length > 0 ? `Selected (${selectedTaskIds.length})` : "Select Posts"}</span>
                </button>
              )}
              <button
                onClick={() => handleAddPostOnDate(new Date())}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-xs cursor-pointer"
              >
                <FiPlus size={14} />
                <span>Add Post</span>
              </button>
            </div>
          )}

          <button
            onClick={() => navigate(`/${userRoleClean || "admin"}/sm-tasks`)}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182338] transition-colors shadow-xs cursor-pointer"
          >
            <FiList size={14} />
            <span>Task Table</span>
          </button>
        </div>
      </div>

      {/* Mobile Metrics Toggle Pill */}
      <div className="sm:hidden flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => setShowMetricsMobile(!showMetricsMobile)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
            showMetricsMobile
              ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700"
              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
          }`}
        >
          <FiBarChart2 size={13} className="text-indigo-500" />
          <span>{showMetricsMobile ? "Hide Metrics" : "Show Monthly Deliverables"}</span>
          <FiChevronDown size={13} className={`transition-transform duration-200 ${showMetricsMobile ? "rotate-180" : ""}`} />
        </button>
      </div>

      {/* 2nd Reference Image: Commitments Overview Section (Cards) */}
      {tasksLoadFailed && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold"
        >
          <span>Couldn't load posts for {MONTH_NAMES[currentMonth]} {currentYear}. {typeof tasksError === "string" ? tasksError : ""}</span>
          <button
            type="button"
            onClick={reloadCurrentMonth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer shrink-0"
          >
            <FiRefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      <div className={showMetricsMobile ? "block" : "hidden sm:block"}>
      {showSkeleton || (clientsState?.loading && clients.length === 0) ? (
        <MetricCardsSkeleton />
      ) : (
      <SmTaskCards
        selectedClient={selectedClient}
        selectedMonth={currentMonth + 1}
        selectedYear={currentYear}
        hasActiveFilters={hasActiveFilters}
        commitmentOverview={commitmentOverview}
        onOpenPendingCommitment={() => setIsPendingCommitmentOpen(true)}
        selectedStatus={selectedStatus}
        setSelectedStatus={setSelectedStatus}
      />
      )}
      </div>

      {/* Bulk Selection Bar */}
      <AnimatePresence>
        {!isReadOnly && (selectedTaskIds.length > 0 || isSelectMode) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="bg-gradient-to-r from-indigo-50/95 via-purple-50/95 to-pink-50/95 dark:from-[#0f172a] dark:via-[#131d33] dark:to-[#171c35] border border-indigo-200 dark:border-indigo-900/60 rounded-2xl p-3 shadow-md flex flex-wrap items-center justify-between gap-3 relative z-20"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isSomeSelected;
                  }}
                  onChange={handleSelectAll}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                  id="cal-select-all-banner"
                />
                <label htmlFor="cal-select-all-banner" className="text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                  {isAllSelected ? "Deselect All" : `Select All (${selectableIds.length})`}
                </label>
              </div>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                {selectedTaskIds.length} {selectedTaskIds.length === 1 ? "post" : "posts"} selected
              </span>
              {selectedTaskIds.length > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {selectedTaskIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-98 text-white text-xs font-bold shadow-md shadow-rose-600/25 transition-all cursor-pointer"
                >
                  <FiTrash2 size={13} className="stroke-[2.5]" />
                  <span>Delete Selected ({selectedTaskIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsSelectMode(false);
                  setSelectedTaskIds([]);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800 cursor-pointer"
                title="Exit Select Mode"
              >
                <FiX size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#0b101d] border border-slate-200/80 dark:border-[#1e2a40] rounded-2xl p-3.5 shadow-xs flex flex-wrap max-md:flex-col max-md:items-stretch items-center justify-between gap-3 relative z-30">
        <div className="flex flex-wrap max-md:grid max-md:grid-cols-2 max-md:[&>*]:w-full max-md:[&>*]:min-w-0 items-center gap-2">
          {/* All Clients (Dynamic DB Clients with Search Box) */}
          <SearchableDropdown
            value={selectedClient}
            onChange={(val) => setSelectedClient(val)}
            options={clientOptions.filter((c) => c !== "All")}
            allLabel="All clients"
            placeholder="Client"
            searchPlaceholder="Search clients..."
            emptyText="No clients found"
            menuWidth="w-64 sm:w-72"
            buttonClassName="toolbar-filter-btn"
          />

          {/* Category - Fixed as Content Calendar without dropdown icon */}
          <div
            className="toolbar-filter-btn inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 select-none cursor-default !justify-center"
            title="Category: Content Calendar"
          >
            <span>Content Calendar</span>
          </div>

          {/* Content Type (Post, Reel, Story with icons) */}
          <div className="relative" ref={contentTypeRef}>
            <button
              type="button"
              onClick={() => setIsContentTypeOpen((prev) => !prev)}
              className={`toolbar-filter-btn inline-flex items-center justify-between gap-2 cursor-pointer transition-all ${
                selectedContentType !== "All"
                  ? "!border-blue-500 !bg-blue-50/50 dark:!bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold"
                  : ""
              }`}
            >
              {(() => {
                if (selectedContentType === "Post") {
                  return (
                    <span className="inline-flex items-center gap-1.5 font-bold text-blue-600 dark:text-blue-400">
                      <FiImage size={13} className="text-blue-500 stroke-[2.5]" />
                      <span>Post</span>
                    </span>
                  );
                }
                if (selectedContentType === "Reel" || selectedContentType === "Reels") {
                  return (
                    <span className="inline-flex items-center gap-1.5 font-bold text-pink-600 dark:text-pink-400">
                      <FiFilm size={13} className="text-pink-500 stroke-[2.5]" />
                      <span>Reel</span>
                    </span>
                  );
                }
                if (selectedContentType === "Story" || selectedContentType === "Stories") {
                  return (
                    <span className="inline-flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400">
                      <FiZap size={13} className="text-amber-500 fill-amber-500" />
                      <span>Story</span>
                    </span>
                  );
                }
                return <span>Content type</span>;
              })()}
              <FiChevronDown
                size={13}
                className={`text-slate-400 transition-transform duration-150 shrink-0 ${
                  isContentTypeOpen ? "rotate-180 text-blue-500" : ""
                }`}
              />
            </button>

            {/* Custom Content Type Dropdown Menu */}
            {isContentTypeOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-48 z-50 bg-white dark:bg-[#0c1220] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-xl overflow-hidden p-1.5 animate-in fade-in zoom-in-95 duration-100">
                {/* Option 1: All */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContentType("All");
                    setIsContentTypeOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    selectedContentType === "All"
                      ? "bg-slate-100 dark:bg-[#182338] text-slate-900 dark:text-white font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#182338]/60"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#182338] flex items-center justify-center text-slate-400">
                      <FiGrid size={12} />
                    </div>
                    <span>All Content types</span>
                  </div>
                  {selectedContentType === "All" && (
                    <FiCheck size={14} className="text-emerald-500 stroke-[3]" />
                  )}
                </button>

                {/* Option 2: Post */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContentType("Post");
                    setIsContentTypeOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer mt-0.5 ${
                    selectedContentType === "Post"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold"
                      : "text-slate-700 dark:text-slate-300 hover:bg-blue-50/50 dark:hover:bg-blue-950/30"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <FiImage size={13} className="stroke-[2.5]" />
                    </div>
                    <span className="font-bold">Post</span>
                  </div>
                  {selectedContentType === "Post" && (
                    <FiCheck size={14} className="text-blue-600 stroke-[3]" />
                  )}
                </button>

                {/* Option 3: Reel */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContentType("Reel");
                    setIsContentTypeOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer mt-0.5 ${
                    selectedContentType === "Reel" || selectedContentType === "Reels"
                      ? "bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 font-bold"
                      : "text-slate-700 dark:text-slate-300 hover:bg-pink-50/50 dark:hover:bg-pink-950/30"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-pink-100 dark:bg-pink-900/50 flex items-center justify-center text-pink-600 dark:text-pink-400">
                      <FiFilm size={13} className="stroke-[2.5]" />
                    </div>
                    <span className="font-bold">Reel</span>
                  </div>
                  {(selectedContentType === "Reel" || selectedContentType === "Reels") && (
                    <FiCheck size={14} className="text-pink-600 stroke-[3]" />
                  )}
                </button>

                {/* Option 4: Story */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContentType("Story");
                    setIsContentTypeOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer mt-0.5 ${
                    selectedContentType === "Story" || selectedContentType === "Stories"
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold"
                      : "text-slate-700 dark:text-slate-300 hover:bg-amber-50/50 dark:hover:bg-amber-950/30"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
                      <FiZap size={13} className="fill-amber-500 text-amber-600" />
                    </div>
                    <span className="font-bold">Story</span>
                  </div>
                  {(selectedContentType === "Story" || selectedContentType === "Stories") && (
                    <FiCheck size={14} className="text-amber-600 stroke-[3]" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Status (From Reference Image 2: Not started, Inprogress, QC, Completed and wait CLient Approval, Published Live) */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className={`toolbar-filter-select ${selectedStatus !== "All" ? "is-active" : ""}`}
          >
            <option value="All">Status</option>
            {STATUSES.filter((c) => c !== "All").map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* SMM / Created By Filter with Search Box */}
          {canFilterBySMM && (
            <SearchableDropdown
              value={selectedAssignee}
              onChange={(val) => setSelectedAssignee(val)}
              options={assigneeOptions.filter((a) => a !== "All")}
              allLabel="Created By "
              placeholder="Created By "
              searchPlaceholder="Search creator / SMM..."
              emptyText="No user found"
              menuWidth="w-64 sm:w-72"
              buttonClassName="toolbar-filter-btn"
            />
          )}



          {/* Export to Excel */}
          <button
            type="button"
            onClick={handleExportExcel}
            className="toolbar-filter-btn !bg-emerald-600 hover:!bg-emerald-700 !text-white !border-emerald-600 shadow-sm inline-flex items-center gap-1.5 font-bold cursor-pointer transition-colors"
            title="Export filtered content calendar to Excel"
          >
            <FiDownload size={13} />
            <span>Export to Excel</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          {showSkeleton ? (
            <span className="inline-flex items-center gap-2" aria-live="polite">
              <span className="sr-only">Loading posts…</span>
              <InlineTextSkeleton className="w-36" />
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-50 to-violet-50 dark:from-indigo-500/10 dark:to-violet-500/10 px-3 py-1 shadow-sm">
                <FiUsers size={12} className="text-indigo-500 dark:text-indigo-400" />
                <span className="text-[13px] font-extrabold text-indigo-700 dark:text-indigo-300">{calendarClientCount}</span>
                <span className="text-[11px] font-semibold text-indigo-600/80 dark:text-indigo-300/80">clients</span>
              </span>
              {isRefreshing && (
                <FiRefreshCw size={11} className="animate-spin text-indigo-500 ml-1" aria-label="Refreshing" />
              )}
            </span>
          )}
        </div>
      </div>

      {/* VIEW MODES: MONTH | WEEK | LIST */}
      <div className="space-y-4">
        {/* 1. MONTH VIEW (Full Width View) */}
        {viewMode === "Month" && (
          <div className="w-full bg-white dark:bg-[#080d19] border border-slate-200/80 dark:border-[#1e2a40] rounded-3xl shadow-sm overflow-hidden relative">
            {/* Shimmer loading progress bar */}
            {isRefreshing && (
              <div className="absolute top-0 inset-x-0 h-1 bg-slate-100 dark:bg-slate-800 overflow-hidden z-20">
                <div className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 animate-pulse w-full" />
              </div>
            )}
            {/* MOBILE: compact month + selected-day agenda (desktop keeps the full grid) */}
            <div className="md:hidden">
              <div className="grid grid-cols-7 text-center text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 pt-3 pb-1 px-2">
                {WEEK_DAYS.map((d) => (
                  <div key={d}>{d.slice(0, 1)}</div>
                ))}
              </div>
              {showSkeleton ? (
                <div className="mx-3 mb-3 h-56 rounded-2xl bg-slate-100 dark:bg-white/5 animate-pulse" />
              ) : (
                <div className="grid grid-cols-7 gap-y-1 px-2 pb-3">
                  {calendarDays.map((dayItem, index) => {
                    if (!dayItem.isCurrentMonth) return <div key={index} aria-hidden="true" />;
                    const dayPosts = tasksByDate[dayItem.dateKey] || [];
                    const isToday = dayItem.dateKey === realTodayStr;
                    const isSel = dayItem.dateKey === (selectedCalendarDateKey || realTodayStr);
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setSelectedCalendarDateKey(dayItem.dateKey)}
                        className={`mx-auto w-10 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer ${
                          isSel
                            ? "bg-emerald-600 text-white shadow-md"
                            : isToday
                            ? "ring-2 ring-emerald-500/70 text-emerald-700 dark:text-emerald-300"
                            : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <span className="text-[13px] font-extrabold leading-none">{dayItem.dayNumber}</span>
                        <span className="flex items-center gap-0.5 h-1.5">
                          {dayPosts.slice(0, 3).map((p, i) => (
                            <span
                              key={i}
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: isSel ? "#fff" : getClientDisplayColor(p.clientName, p.clientColor) }}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {(() => {
                const key = selectedCalendarDateKey || realTodayStr;
                const dayItem = calendarDays.find((d) => d.dateKey === key && d.isCurrentMonth);
                if (!dayItem) return null;
                const dayPosts = tasksByDate[key] || [];
                return (
                  <div className="border-t border-slate-200 dark:border-[#1e2a40] bg-slate-50/60 dark:bg-[#0a1020] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-extrabold text-slate-900 dark:text-white">
                          {dayItem.date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {dayPosts.length} {dayPosts.length === 1 ? "post" : "posts"}
                        </div>
                      </div>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => handleAddPostOnDate(dayItem.date)}
                          className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                        >
                          <FiPlus size={14} className="stroke-[3]" /> Add post
                        </button>
                      )}
                    </div>
                    {dayPosts.length === 0 ? (
                      <div className="text-center text-[12px] text-slate-400 py-6">No posts scheduled</div>
                    ) : (
                      dayPosts.map((post) => {
                        const clientColor = getClientDisplayColor(post.clientName, post.clientColor);
                        const typeStyle = getContentTypeStyle(post.contentType);
                        const statusStyle = getStatusCardStyles(post.status);
                        return (
                          <div
                            key={post._id}
                            onClick={(e) => {
                              if (isSelectMode) {
                                handleToggleSelect(post._id, e);
                                return;
                              }
                              handleCardClick(post, e);
                            }}
                            className={`p-3 rounded-2xl border ${statusStyle.card} active:scale-[0.99] transition-transform cursor-pointer flex flex-col gap-1.5 ${
                              selectedIdSet.has(post._id) ? "ring-2 ring-indigo-500" : ""
                            }`}
                            style={{ borderLeftWidth: "4px", borderLeftColor: clientColor }}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                {formatCardTime(post.publishDate)}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide border inline-flex items-center gap-1 ${typeStyle.bg}`}>
                                {typeStyle.icon && <typeStyle.icon size={11} className={typeStyle.iconColor || ""} />}
                                {typeStyle.label}
                              </span>
                            </div>
                            <div className="text-[13.5px] font-extrabold text-slate-900 dark:text-white leading-snug">
                              {post.taskTitle || "Untitled Task"}
                            </div>
                            <div className="inline-flex items-center gap-1 text-[11.5px] font-bold" style={{ color: clientColor }}>
                              <FiBriefcase size={11} />
                              <span className="truncate">{post.clientName}</span>
                            </div>
                            {post.status && (
                              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">{post.status}</div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="max-md:hidden overflow-x-auto scrollbar-thin">
              <div className="min-w-[1050px] 2xl:min-w-full">
                {/* Days of Week Header (Sun to Sat matching Image 2) */}
                <div className="grid grid-cols-7 border-b border-slate-200 dark:border-[#1e2a40] bg-slate-50 dark:bg-[#0c1222] text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center py-2.5">
                  {WEEK_DAYS.map((day) => (
                    <div key={day} className="px-1 truncate">{day}</div>
                  ))}
                </div>

                {/* Days Grid Cells */}
                {showSkeleton ? (
                  <MonthGridSkeleton cells={calendarDays.length || 35} />
                ) : (
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-[#1a2438] border-b border-slate-200 dark:border-[#1e2a40]">
                  {calendarDays.map((dayItem, index) => {
                    // Leading/trailing cells only keep the weekday columns aligned:
                    // no date, no posts, not clickable — the grid shows this month only.
                    if (!dayItem.isCurrentMonth) {
                      return (
                        <div
                          key={index}
                          aria-hidden="true"
                          className="min-h-[175px] sm:min-h-[195px] bg-slate-50/60 dark:bg-[#060a12]"
                        />
                      );
                    }
                    const dateKey = dayItem.dateKey;
                    const postsForDay = tasksByDate[dateKey] || [];
                    const isToday = dayItem.dateKey === realTodayStr;
                    const isSelectedDay =
                      dayItem.dateKey === selectedCalendarDateKey || (isToday && !selectedCalendarDateKey);

                    const displayedPosts = postsForDay.slice(0, 3);
                    const remainingCount = postsForDay.length - displayedPosts.length;

                    return (
                      <div
                        key={index}
                        onDragOver={!isReadOnly ? handleDragOver : undefined}
                        onDrop={!isReadOnly ? (e) => handleDrop(e, dayItem.date) : undefined}
                        onClick={() => {
                          setSelectedCalendarDateKey(dayItem.dateKey);
                          if (!isReadOnly) handleAddPostOnDate(dayItem.date);
                        }}
                        className={`min-h-[175px] sm:min-h-[195px] p-2 flex flex-col justify-between transition-all relative ${
                          isReadOnly ? "cursor-default" : "cursor-pointer"
                        } ${
                          isSelectedDay
                            ? "ring-2 ring-emerald-500/80 rounded-2xl bg-emerald-50/20 dark:bg-emerald-950/25 z-10 shadow-xs"
                            : dayItem.isCurrentMonth
                            ? "bg-white dark:bg-[#0b101d]"
                            : "bg-slate-50/50 dark:bg-[#060a12] text-slate-400"
                        } hover:bg-slate-50/80 dark:hover:bg-[#121a2c] group`}
                      >
                        {/* Cell Top Bar */}
                        <div
                          className="flex items-center justify-between mb-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5">
                            {/* Date chip: "NOV 1" — month + day in a bordered pill; today is filled */}
                            <span
                              title={dayItem.date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                              className={`inline-flex items-center gap-1 h-6 pl-1.5 pr-2 rounded-lg border leading-none whitespace-nowrap transition-colors ${
                                isToday
                                  ? "bg-emerald-600 border-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/25"
                                  : postsForDay.length > 0
                                  ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-800/70 dark:text-indigo-300"
                                  : "bg-white border-slate-200 text-slate-600 dark:bg-[#0f1626] dark:border-[#22314d] dark:text-slate-300"
                              }`}
                            >
                              <span
                                className={`text-[9px] font-black tracking-wider uppercase ${
                                  isToday ? "text-emerald-100" : "opacity-70"
                                }`}
                              >
                                {MONTH_NAMES[currentMonth].slice(0, 3)}
                              </span>
                              <span className="text-xs font-black">{dayItem.dayNumber}</span>
                              {isToday && (
                                <span className="ml-0.5 text-[8.5px] font-extrabold uppercase tracking-wider bg-white/20 rounded px-1 py-0.5">
                                  Today
                                </span>
                              )}
                            </span>

                            {postsForDay.length > 0 && dayItem.isCurrentMonth && (
                              <div className="flex items-center gap-1">
                                {!isReadOnly && (isSelectMode || selectedTaskIds.length > 0) && (
                                  <input
                                    type="checkbox"
                                    checked={postsForDay.every((p) => selectedIdSet.has(p._id))}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      const dayIds = postsForDay.map((p) => p._id).filter(Boolean);
                                      const allDaySel = dayIds.every((id) => selectedIdSet.has(id));
                                      if (allDaySel) {
                                        setSelectedTaskIds((prev) => prev.filter((id) => !dayIds.includes(id)));
                                      } else {
                                        setSelectedTaskIds((prev) => Array.from(new Set([...prev, ...dayIds])));
                                        setIsSelectMode(true);
                                      }
                                    }}
                                    className="w-3 h-3 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                                    title="Select all posts on this day"
                                  />
                                )}
                                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                  {postsForDay.length} {postsForDay.length === 1 ? "post" : "posts"}
                                </span>
                              </div>
                            )}
                          </div>

                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => handleAddPostOnDate(dayItem.date)}
                              className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                              title={`Add post on ${dayItem.dayNumber} ${MONTH_NAMES[currentMonth]}`}
                            >
                              <FiPlus size={13} />
                            </button>
                          )}
                        </div>

                        {/* Posts Cards inside cell */}
                        <div className="space-y-1.5 flex-1 overflow-hidden">
                          {displayedPosts.map((post) => {
                            const clientColor = getClientDisplayColor(post.clientName, post.clientColor);
                            const typeStyle = getContentTypeStyle(post.contentType);
                            const statusStyle = getStatusCardStyles(post.status);
                            const userInfo = getUserInfo(post);

                            return (
                              <div
                                key={post._id}
                                draggable={!isReadOnly}
                                onDragStart={!isReadOnly ? (e) => handleDragStart(e, post._id) : undefined}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isSelectMode) {
                                    handleToggleSelect(post._id, e);
                                    return;
                                  }
                                  setSelectedCalendarDateKey(dayItem.dateKey);
                                  handleCardClick(post, e);
                                }}
                                className={`p-2 rounded-xl border ${statusStyle.card} hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer relative overflow-hidden group/card flex flex-col justify-between gap-1.5 shadow-2xs ${
                                  selectedIdSet.has(post._id)
                                    ? "ring-2 ring-indigo-500 shadow-md bg-indigo-50/60 dark:bg-indigo-950/50"
                                    : ""
                                }`}
                                style={{ borderLeftWidth: "3.5px", borderLeftColor: clientColor }}
                              >
                                {/* Top Row: Checkbox + Time + Content Type Pill */}
                                <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
                                  <div className="flex items-center gap-1 min-w-0">
                                    {!isReadOnly && (isSelectMode || selectedTaskIds.length > 0) && (
                                      <input
                                        type="checkbox"
                                        checked={selectedIdSet.has(post._id)}
                                        onChange={(e) => handleToggleSelect(post._id, e)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 shrink-0 mr-0.5"
                                      />
                                    )}
                                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300 text-[10px] shrink-0">
                                      {formatCardTime(post.publishDate)}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase tracking-wide border shrink-0 ${typeStyle.bg} inline-flex items-center gap-1`}
                                    >
                                      {typeStyle.icon && <typeStyle.icon size={10} className={`shrink-0 ${typeStyle.iconColor || ""}`} />}
                                      <span>{typeStyle.label}</span>
                                    </span>
                                  </div>
                                </div>

                                {/* Task Title (Top, Bold) */}
                                <div
                                  className="text-[11.5px] font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2"
                                  title={post.taskTitle || "Untitled Task"}
                                >
                                  {post.taskTitle || "Untitled Task"}
                                </div>

                                {/* Client Name with Icon & Client Color (Below Task Title) */}
                                <div
                                  className="inline-flex items-center gap-1 text-[10px] font-bold leading-tight truncate"
                                  style={{ color: clientColor }}
                                  title={`Client: ${post.clientName}`}
                                >
                                  <FiBriefcase size={10} className="shrink-0" />
                                  <span className="truncate">{post.clientName}</span>
                                </div>

                                {/* Dynamic Platforms Checklist (Only platforms assigned to this task with Tick option) */}
                                {(() => {
                                  const assigned = Array.isArray(post.platforms) && post.platforms.length > 0
                                    ? post.platforms
                                    : (post.platform ? [post.platform] : []);
                                  const completed = Array.isArray(post.completedPlatforms)
                                    ? post.completedPlatforms
                                    : [];

                                  if (assigned.length === 0) return null;

                                  return (
                                    <div
                                      className="grid grid-cols-3 gap-1.5 w-fit pt-0.5"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {assigned.map((platId) => {
                                        const platObj = ALL_PLATFORMS_MAP.find(
                                          (p) => p.id.toLowerCase() === platId.toLowerCase()
                                        ) || {
                                          id: platId,
                                          name: platId,
                                          icon: FiLayers,
                                          color: "#6366f1",
                                        };
                                        const IconComp = platObj.icon;
                                        const isTicked = completed.some(
                                          (cp) => cp.toLowerCase() === platId.toLowerCase()
                                        );

                                        return (
                                          <button
                                            key={platId}
                                            type="button"
                                            disabled={isReadOnly}
                                            onClick={(e) => handleTogglePlatformSubtask(post, platId, e)}
                                            title={
                                              isTicked
                                                ? `✓ ${platObj.name} (Posted/Ticked - Click to untick)`
                                                : `○ ${platObj.name} (Pending post - Click to tick)`
                                            }
                                            className={`group/tick relative inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg border transition-all duration-150 cursor-pointer ${
                                              isTicked
                                                ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300/90 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 shadow-2xs hover:bg-emerald-100 hover:scale-105"
                                                : "bg-white dark:bg-[#131d31] border-slate-200 dark:border-white/10 text-slate-400 hover:border-emerald-400 hover:bg-emerald-50/30 hover:scale-105 shadow-2xs"
                                            } active:scale-95 disabled:cursor-not-allowed`}
                                          >
                                            {/* Tick Checkbox Indicator */}
                                            <span
                                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[8.5px] transition-colors shrink-0 ${
                                                isTicked
                                                  ? "bg-emerald-500 border-emerald-600 text-white shadow-2xs"
                                                  : "border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 group-hover/tick:border-emerald-400 text-transparent"
                                              }`}
                                            >
                                              <FiCheck className="stroke-[3]" size={9} />
                                            </span>

                                            {/* Platform Icon */}
                                            <IconComp
                                              size={12}
                                              className={`shrink-0 transition-opacity ${
                                                isTicked ? "opacity-100" : "opacity-80 group-hover/tick:opacity-100"
                                              }`}
                                              style={{ color: platObj.color }}
                                            />
                                          </button>
                                        );
                                      })}
                                    </div>
                                  );
                                })()}

                                {/* Bottom Row: User Profile & Name + Risk Badge on right side + Client indicator dot */}
                                <div
                                  className={`pt-1 border-t ${statusStyle.divider || "border-slate-100 dark:border-slate-800/80"} flex items-center justify-between gap-1 text-[10px]`}
                                >
                                  <div
                                    className="flex items-center gap-1.5 min-w-0 flex-1"
                                    title={`${userInfo.isAssignee ? "Assigned to" : "Created by"}: ${userInfo.name}`}
                                  >
                                    <div className="relative shrink-0 w-4 h-4 rounded-full overflow-hidden ring-1 ring-slate-200/90 dark:ring-slate-700 shadow-2xs">
                                      {userInfo.avatarUrl ? (
                                        <img
                                          src={userInfo.avatarUrl}
                                          alt={userInfo.name}
                                          className="w-full h-full object-cover"
                                          loading="lazy"
                                          onError={(e) => {
                                            e.currentTarget.style.display = "none";
                                            const fb = e.currentTarget.parentElement?.querySelector(".cal-card-fallback");
                                            if (fb) fb.style.display = "flex";
                                          }}
                                        />
                                      ) : null}
                                      <div
                                        className="cal-card-fallback w-full h-full bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white font-extrabold text-[7.5px] items-center justify-center uppercase shadow-2xs"
                                        style={{ display: userInfo.avatarUrl ? "none" : "flex" }}
                                      >
                                        {userInfo.initials}
                                      </div>
                                    </div>
                                    <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                      {userInfo.name}
                                    </span>
                                  </div>

                                  {/* Right side of User Name: Risk badge + Client indicator dot */}
                                  <div className="flex items-center gap-1 shrink-0">
                                    {renderStatusBadge(post.status)}
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0 shadow-2xs ring-1 ring-white dark:ring-slate-900"
                                      style={{ backgroundColor: clientColor }}
                                      title={`Client: ${post.clientName}`}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* "+X more" button */}
                        {remainingCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDayPosts({
                                date: dayItem.date,
                                posts: postsForDay,
                              });
                            }}
                            className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:underline pt-1 text-left block w-full cursor-pointer transition-colors"
                          >
                            +{remainingCount} more
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            </div>
          </div>
        )}

      {/* 2. TABLE VIEW (All Data Easy to View & Manage) */}
      {/* 3. WEEK VIEW */}
      {viewMode === "Week" && (
        <div className="bg-white dark:bg-[#080d19] border border-slate-200/80 dark:border-[#1e2a40] rounded-2xl shadow-sm p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Weekly Content Schedule
            </h3>
            <span className="text-xs text-slate-400">
              {isReadOnly ? "Read-only schedule view" : "Click any slot to add post"}
            </span>
          </div>

          {showSkeleton ? (
            <WeekSkeleton />
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
            {currentWeekDays.map((dayItem, idx) => {
              const postsForDay = tasksByDate[dayItem.dateKey] || [];
              return (
                <div
                  key={idx}
                  onDragOver={!isReadOnly ? handleDragOver : undefined}
                  onDrop={!isReadOnly ? (e) => handleDrop(e, dayItem.date) : undefined}
                  onClick={!isReadOnly ? () => handleAddPostOnDate(dayItem.date) : undefined}
                  className={`bg-slate-50 dark:bg-[#0b101d] p-3 rounded-xl border ${
                    dayItem.isToday
                      ? "border-blue-500/80 ring-2 ring-blue-500/20 bg-blue-50/20 dark:bg-blue-950/25"
                      : "border-slate-200 dark:border-[#1e2a40]"
                  } min-h-[220px] flex flex-col justify-between ${
                    isReadOnly ? "cursor-default" : "cursor-pointer"
                  } hover:border-blue-400 transition-colors`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-white/10/50 mb-2">
                    <span className={`text-xs font-black uppercase ${dayItem.isToday ? "text-blue-600 dark:text-blue-400" : "text-slate-500"}`}>
                      {WEEK_DAYS[idx]}
                    </span>
                    <span className={`text-xs font-bold ${dayItem.isToday ? "text-blue-600 dark:text-blue-400" : "text-slate-800 dark:text-slate-200"}`}>
                      {dayItem.dayNumber} {dayItem.monthShort}
                    </span>
                  </div>

                  <div className="space-y-2 flex-1">
                    {postsForDay.map((p) => {
                      const creator = getCreatorInfo(p);
                      const typeStyle = getContentTypeStyle(p.contentType);
                      const statusStyle = getStatusCardStyles(p.status);

                      return (
                        <div
                          key={p._id}
                          draggable={!isReadOnly}
                          onDragStart={!isReadOnly ? (e) => handleDragStart(e, p._id) : undefined}
                          onClick={(e) => {
                            if (isSelectMode) {
                              e.stopPropagation();
                              handleToggleSelect(p._id, e);
                              return;
                            }
                            handleCardClick(p, e);
                          }}
                          className={`p-2 rounded-xl border ${statusStyle.card} text-xs shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-1.5 ${
                            selectedIdSet.has(p._id) ? "ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/50" : ""
                          }`}
                          style={{ borderLeftWidth: "3.5px", borderLeftColor: getClientDisplayColor(p.clientName, p.clientColor) }}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <div className="flex items-center gap-1 min-w-0">
                              {!isReadOnly && (isSelectMode || selectedTaskIds.length > 0) && (
                                <input
                                  type="checkbox"
                                  checked={selectedIdSet.has(p._id)}
                                  onChange={(e) => handleToggleSelect(p._id, e)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 shrink-0 mr-0.5"
                                />
                              )}
                              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                                {formatCardTime(p.publishDate)}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase tracking-wide border ${typeStyle.bg} inline-flex items-center gap-1`}>
                                {typeStyle.icon && <typeStyle.icon size={10} className={`shrink-0 ${typeStyle.iconColor || ""}`} />}
                                <span>{typeStyle.label}</span>
                              </span>
                            </div>
                            <div className="shrink-0">
                              {renderStatusBadge(p.status)}
                            </div>
                          </div>

                          <div className="font-bold text-[11px] text-slate-900 dark:text-white leading-snug line-clamp-2" title={p.taskTitle || p.clientName}>
                            {p.taskTitle || "Untitled Task"}
                          </div>

                          <div className={`flex items-center justify-between pt-1 border-t ${statusStyle.divider} text-[10px]`}>
                            <span
                              className="inline-flex items-center gap-1 font-bold truncate max-w-[90px]"
                              style={{ color: getClientDisplayColor(p.clientName, p.clientColor) }}
                              title={`Client: ${p.clientName}`}
                            >
                              <FiBriefcase size={10} className="shrink-0" />
                              <span className="truncate">{p.clientName}</span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0 max-w-[95px]" title={`${creator.isAssignee ? "Assigned to" : "Created by"}: ${creator.name}`}>
                              <div className="relative shrink-0 w-4 h-4 rounded-full overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 shadow-2xs">
                                {creator.avatarUrl ? (
                                  <img
                                    src={creator.avatarUrl}
                                    alt={creator.name}
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                      const fb = e.currentTarget.parentElement?.querySelector(".cal-week-fallback");
                                      if (fb) fb.style.display = "flex";
                                    }}
                                  />
                                ) : null}
                                <div
                                  className="cal-week-fallback w-full h-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-[7.5px] items-center justify-center uppercase shadow-2xs"
                                  style={{ display: creator.avatarUrl ? "none" : "flex" }}
                                >
                                  {creator.initials}
                                </div>
                              </div>
                              <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-medium truncate">{creator.name}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {postsForDay.length === 0 && (
                      <div className="h-full flex items-center justify-center text-[11px] text-slate-400 italic">
                        No posts scheduled
                      </div>
                    )}
                  </div>

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddPostOnDate(dayItem.date);
                      }}
                      className="w-full mt-2 py-1 text-[11px] font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FiPlus size={12} /> Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* 4. LIST VIEW */}
      {viewMode === "List" && (
        <div className="bg-white dark:bg-[#080d19] border border-slate-200/80 dark:border-[#1e2a40] rounded-2xl shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                All Planned Social Media Posts ({calendarTasks.length})
              </h3>
              {!isReadOnly && calendarTasks.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {isAllSelected ? "Deselect All" : `Select All (${calendarTasks.length})`}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {selectedTaskIds.length > 0 && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => setBulkDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <FiTrash2 size={13} />
                  <span>Delete Selected ({selectedTaskIds.length})</span>
                </button>
              )}
              {!isReadOnly && (
                <button
                  onClick={() => handleAddPostOnDate(new Date())}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <FiPlus size={14} /> Add Post
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {showSkeleton ? (
              <ListSkeleton rows={6} showCheckbox={!isReadOnly} />
            ) : calendarTasks.length === 0 ? (
              <div className="py-12 text-center text-slate-400 italic">
                No scheduled posts found for this month.
              </div>
            ) : (
              calendarTasks.map((task) => {
                const creator = getCreatorInfo(task);
                const typeStyle = getContentTypeStyle(task.contentType);
                const statusStyle = getStatusCardStyles(task.status);

                return (
                  <div
                    key={task._id}
                    onClick={(e) => {
                      if (isSelectMode) {
                        e.stopPropagation();
                        handleToggleSelect(task._id, e);
                        return;
                      }
                      handleCardClick(task, e);
                    }}
                    className={`p-3.5 rounded-xl border ${statusStyle.card} hover:shadow-xs transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      selectedIdSet.has(task._id) ? "ring-2 ring-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40" : ""
                    }`}
                    style={{ borderLeftWidth: "4px", borderLeftColor: getClientDisplayColor(task.clientName, task.clientColor) }}
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      {!isReadOnly && (
                        <div className="shrink-0 flex items-center pr-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIdSet.has(task._id)}
                            onChange={(e) => handleToggleSelect(task._id, e)}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                          />
                        </div>
                      )}
                      <div className="w-14 text-center shrink-0">
                        <div className="font-mono text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          {formatCardTime(task.publishDate)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(task.publishDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-1">
                          {task.taskTitle || "Untitled Task"}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 font-bold text-xs"
                            style={{ color: getClientDisplayColor(task.clientName, task.clientColor) }}
                          >
                            <FiBriefcase size={11} className="shrink-0" />
                            <span>{task.clientName}</span>
                          </span>
                          <span className={`text-[9.5px] font-extrabold px-1.5 py-0.2 rounded border uppercase tracking-wider ${typeStyle.bg} inline-flex items-center gap-1`}>
                            {typeStyle.icon && <typeStyle.icon size={10} className={`shrink-0 ${typeStyle.iconColor || ""}`} />}
                            <span>{typeStyle.label}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end md:self-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                      {/* Creator Profile Chip */}
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#131d31] border border-slate-200/80 dark:border-white/10" title={`${creator.isAssignee ? "Assigned to" : "Created by"}: ${creator.name}`}>
                        <div className="relative w-5 h-5 rounded-full overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 shrink-0 shadow-2xs">
                          {creator.avatarUrl ? (
                            <img
                              src={creator.avatarUrl}
                              alt={creator.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                const fb = e.currentTarget.parentElement?.querySelector(".cal-list-fallback");
                                if (fb) fb.style.display = "flex";
                              }}
                            />
                          ) : null}
                          <div
                            className="cal-list-fallback w-full h-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-[8px] items-center justify-center uppercase shadow-2xs"
                            style={{ display: creator.avatarUrl ? "none" : "flex" }}
                          >
                            {creator.initials}
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-[90px] truncate">
                          {creator.name}
                        </span>
                      </div>

                      {renderStatusBadge(task.status)}

                      <button
                        type="button"
                        onClick={() => handleCardClick(task, { stopPropagation: () => {} })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        title={isReadOnly ? "View post details" : "Edit post"}
                      >
                        {isReadOnly ? <FiEye size={14} /> : <FiEdit2 size={14} />}
                      </button>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteTask(task, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                          title="Delete post"
                        >
                          <FiTrash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
      </div>

      {/* Day Overview Popover / Modal when clicking "+X more" */}
      {selectedDayPosts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0b101d] border border-slate-200 dark:border-[#1e2a40] rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Scheduled Posts
                </span>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {selectedDayPosts.date.getDate()} {MONTH_NAMES[selectedDayPosts.date.getMonth()]}{" "}
                  {selectedDayPosts.date.getFullYear()}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {!isReadOnly && selectedDayPosts.posts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const dayIds = selectedDayPosts.posts.map((p) => p._id).filter(Boolean);
                      const allDaySel = dayIds.every((id) => selectedIdSet.has(id));
                      if (allDaySel) {
                        setSelectedTaskIds((prev) => prev.filter((id) => !dayIds.includes(id)));
                      } else {
                        setSelectedTaskIds((prev) => Array.from(new Set([...prev, ...dayIds])));
                        setIsSelectMode(true);
                      }
                    }}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {selectedDayPosts.posts.every((p) => selectedIdSet.has(p._id))
                      ? "Deselect Day"
                      : "Select Day"}
                  </button>
                )}
                <button
                  onClick={() => setSelectedDayPosts(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <FiX size={16} />
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {selectedDayPosts.posts.map((rawPost) => {
                // The modal holds a snapshot of the day's posts; overlay live platform
                // tick state from the store so ticks made here update instantly.
                const liveTask = Array.isArray(tasks)
                  ? tasks.find((t) => t._id === rawPost._id)
                  : null;
                const post = liveTask
                  ? {
                      ...rawPost,
                      platforms: liveTask.platforms ?? rawPost.platforms,
                      platform: liveTask.platform ?? rawPost.platform,
                      completedPlatforms: liveTask.completedPlatforms ?? rawPost.completedPlatforms,
                    }
                  : rawPost;
                const assignedPlatforms =
                  Array.isArray(post.platforms) && post.platforms.length > 0
                    ? post.platforms
                    : post.platform
                    ? [post.platform]
                    : [];
                const completedPlatforms = Array.isArray(post.completedPlatforms)
                  ? post.completedPlatforms
                  : [];
                const creator = getCreatorInfo(post);
                const typeStyle = getContentTypeStyle(post.contentType);
                const statusStyle = getStatusCardStyles(post.status);

                return (
                  <div
                    key={post._id}
                    onClick={(e) => {
                      if (isSelectMode) {
                        e.stopPropagation();
                        handleToggleSelect(post._id, e);
                        return;
                      }
                      setSelectedDayPosts(null);
                      handleCardClick(post, e);
                    }}
                    className={`p-3 rounded-xl border ${statusStyle.card} hover:shadow-xs transition-all cursor-pointer space-y-2 ${
                      selectedIdSet.has(post._id)
                        ? "ring-2 ring-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                        : ""
                    }`}
                    style={{ borderLeftWidth: "4px", borderLeftColor: getClientDisplayColor(post.clientName, post.clientColor) }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {!isReadOnly && (
                          <input
                            type="checkbox"
                            checked={selectedIdSet.has(post._id)}
                            onChange={(e) => handleToggleSelect(post._id, e)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 shrink-0"
                          />
                        )}
                        <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                          {formatCardTime(post.publishDate)}
                        </span>
                        <span className={`text-[9.5px] font-extrabold px-1.5 py-0.2 rounded border uppercase tracking-wider ${typeStyle.bg} inline-flex items-center gap-1`}>
                          {typeStyle.icon && <typeStyle.icon size={10} className={`shrink-0 ${typeStyle.iconColor || ""}`} />}
                          <span>{typeStyle.label}</span>
                        </span>
                      </div>
                      <div>{renderStatusBadge(post.status)}</div>
                    </div>

                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                      {post.taskTitle || "Untitled Task"}
                    </div>

                    {/* Platform tick checklist (same behaviour as the calendar card) */}
                    {assignedPlatforms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {assignedPlatforms.map((platId) => {
                          const platObj = ALL_PLATFORMS_MAP.find(
                            (p) => p.id.toLowerCase() === String(platId).toLowerCase()
                          ) || { id: platId, name: platId, icon: FiLayers, color: "#6366f1" };
                          const IconComp = platObj.icon;
                          const isTicked = completedPlatforms.some(
                            (cp) => String(cp).toLowerCase() === String(platId).toLowerCase()
                          );
                          return (
                            <button
                              key={platId}
                              type="button"
                              disabled={isReadOnly}
                              onClick={(e) => handleTogglePlatformSubtask(post, platId, e)}
                              title={
                                isTicked
                                  ? `✓ ${platObj.name} (Posted - click to untick)`
                                  : `○ ${platObj.name} (Pending - click to tick)`
                              }
                              className={`group/tick inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-all duration-150 cursor-pointer active:scale-95 disabled:cursor-not-allowed ${
                                isTicked
                                  ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300/90 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                                  : "bg-white dark:bg-[#131d31] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-emerald-400 hover:bg-emerald-50/30"
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                  isTicked
                                    ? "bg-emerald-500 border-emerald-600 text-white"
                                    : "border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 group-hover/tick:border-emerald-400 text-transparent"
                                }`}
                              >
                                <FiCheck className="stroke-[3]" size={9} />
                              </span>
                              <IconComp size={12} className="shrink-0" style={{ color: platObj.color }} />
                              <span>{platObj.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className={`flex items-center justify-between pt-1.5 border-t ${statusStyle.divider} text-xs`}>
                      <span
                        className="inline-flex items-center gap-1 font-bold text-[11px]"
                        style={{ color: getClientDisplayColor(post.clientName, post.clientColor) }}
                      >
                        <FiBriefcase size={11} className="shrink-0" />
                        <span>{post.clientName}</span>
                      </span>
                      <div className="flex items-center gap-1.5" title={`${creator.isAssignee ? "Assigned to" : "Created by"}: ${creator.name}`}>
                        <div className="relative w-4.5 h-4.5 rounded-full overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 shrink-0 shadow-2xs">
                          {creator.avatarUrl ? (
                            <img
                              src={creator.avatarUrl}
                              alt={creator.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                const fb = e.currentTarget.parentElement?.querySelector(".cal-modal-fallback");
                                if (fb) fb.style.display = "flex";
                              }}
                            />
                          ) : null}
                          <div
                            className="cal-modal-fallback w-full h-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-[8px] items-center justify-center uppercase shadow-2xs"
                            style={{ display: creator.avatarUrl ? "none" : "flex" }}
                          >
                            {creator.initials}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{creator.name}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              {!isReadOnly && selectedTaskIds.filter((id) => selectedDayPosts.posts.some((p) => p._id === id)).length > 0 ? (
                <button
                  type="button"
                  onClick={() => setBulkDeleteModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FiTrash2 size={13} />
                  <span>
                    Delete Selected ({selectedTaskIds.filter((id) => selectedDayPosts.posts.some((p) => p._id === id)).length})
                  </span>
                </button>
              ) : (
                <div />
              )}
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    const d = selectedDayPosts.date;
                    setSelectedDayPosts(null);
                    handleAddPostOnDate(d);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FiPlus size={14} /> Add new post
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Creation / Edit Modal */}
      <SmTaskModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        task={selectedTaskForEdit}
        initialDate={initialDateForCreate}
        isReadOnly={isReadOnly}
        initialCommitment={true}
        commitmentOnly={true}
      />

      {/* Pending Commitment Modal (Detailed Client Breakdown) — mounted only when open, so its
          all-clients × all-tasks commitment computation doesn't run on every task change while hidden */}
      {isPendingCommitmentOpen && (
      <PendingCommitmentModal
        isOpen={isPendingCommitmentOpen}
        onClose={() => setIsPendingCommitmentOpen(false)}
        clients={activeClients}
        tasks={uniqueTasks}
        currentMonth={currentMonth + 1}
        currentYear={currentYear}
        onSelectClient={(clientName) => {
          setSelectedClient(clientName);
        }}
        onCreateTaskForClient={isReadOnly ? null : (clientObj) => {
          setSelectedTaskForEdit({
            client: clientObj?._id,
            clientName: clientObj?.companyName,
            clientColor: clientObj?.color,
          });
          setInitialDateForCreate(new Date());
          setIsModalOpen(true);
        }}
      />
      )}

      {/* Monthly Submit / Close Modal (Admin & Operation Manager) */}
      <AnimatePresence>
        {canSubmitMonth && isSubmitMonthOpen && (
          <ContentCalendarSubmitModal
            year={currentYear}
            month={currentMonth + 1}
            branch={branchTab}
            onClose={() => setIsSubmitMonthOpen(false)}
            onChanged={loadMonthSubmission}
          />
        )}
      </AnimatePresence>

      {/* Platform Verification Warning Modal */}
      <SmPlatformWarningModal
        isOpen={platformWarningModal.isOpen}
        onClose={() =>
          setPlatformWarningModal({ isOpen: false, task: null, targetStatus: "" })
        }
        task={platformWarningModal.task}
        targetStatus={platformWarningModal.targetStatus}
        onConfirm={handleConfirmPlatformWarning}
      />

      {/* Floating user guide (bottom-right) */}
      <ContentCalendarGuide isReadOnly={isReadOnly} />

      {/* Excel / CSV Commitment Import Modal */}
      <SmImportExcelModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        clients={clients}
        users={users}
        onSuccess={(meta) => {
          if (meta?.targetMonth !== undefined && meta.targetMonth !== currentMonth) {
            const nextYear = meta.targetYear || currentYear;
            const nextMonth = meta.targetMonth;
            setCurrentDate(new Date(nextYear, nextMonth, 1));
            dispatch(getSocialmediaTasks(buildMonthQueryParams(nextYear, nextMonth + 1)));
            dispatch(getSocialmediaStats({ year: nextYear, month: nextMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
          } else {
            dispatch(getSocialmediaTasks(buildMonthQueryParams(currentYear, currentMonth + 1)));
            dispatch(getSocialmediaStats({ year: currentYear, month: currentMonth + 1, ...(canSwitchBranch ? { branch: branchTab } : {}) }));
          }
          // Reset filters so newly imported posts immediately show up
          setSelectedClient("All");
          setSelectedAssignee("All");
          setSelectedStatus("All");
          setSelectedCategory("Content Calendar");
          setSelectedContentType("All");
        }}
      />

      {/* BULK DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {bulkDeleteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-[#060a14]/90 backdrop-blur-sm animate-fadeIn">
            <div
              className="fixed inset-0"
              onClick={() => !isBulkDeleting && setBulkDeleteModalOpen(false)}
            />
            <div className="relative bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl z-10 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <FiTrash2 size={24} />
              </div>

              <div className="text-center space-y-1.5">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Delete {selectedTaskIds.length} Selected Posts
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Are you sure you want to permanently delete these <strong className="text-rose-600 dark:text-rose-400 font-extrabold">{selectedTaskIds.length}</strong> selected posts from Content Calendar? This action cannot be undone.
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={isBulkDeleting}
                  onClick={() => setBulkDeleteModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBulkDeleting}
                  onClick={handleConfirmBulkDelete}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-98 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isBulkDeleting ? (
                    <>
                      <FiRefreshCw size={14} className="animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <FiTrash2 size={14} />
                      <span>Yes, Delete ({selectedTaskIds.length})</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ContentCalendar;
