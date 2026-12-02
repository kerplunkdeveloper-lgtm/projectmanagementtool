import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, Link } from "react-router-dom";
import { getUsers } from "../../../features/users/userSlice";
import {
  FiCalendar,
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiChevronRight,
  FiChevronLeft,
  FiPlus,
  FiSearch,
  FiEye,
  FiX,
  FiExternalLink,
  FiFilm,
  FiImage,
  FiLayers,
  FiFilter,
  FiStar,
  FiUser,
  FiFileText,
  FiPlay,
  FiTrendingUp,
  FiTag,
  FiBriefcase,
  FiRefreshCw,
  FiList,
  FiGrid,
  FiDownload,
} from "react-icons/fi";
import toast from "react-hot-toast";
import { format, isToday, isTomorrow, isThisWeek, parseISO, isSameMonth, addMonths, subMonths } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import axiosInstance from "../../../services/axiosInstance";
import {
  monthCacheKey,
  readCachedMonth,
  fetchContentCalendarMonth,
} from "../../../utils/contentCalendarMonthCache";

// Status styles helper
const getStatusStyles = (status = "") => {
  const s = (status || "").toLowerCase().trim();
  if (s.includes("live") || s.includes("published")) {
    return {
      rowBg: "bg-green-100/85 hover:bg-green-200/80 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/50",
      cardBg: "bg-green-100 dark:bg-emerald-950/35 border-green-300 dark:border-emerald-800/60",
      badge: "bg-green-200 dark:bg-emerald-500/20 text-green-900 dark:text-emerald-300 border-green-300 dark:border-emerald-500/35",
      dot: "bg-green-600 dark:bg-emerald-400",
      cardBorder: "hover:border-green-400 dark:hover:border-emerald-500/50",
    };
  }
  if (s.includes("schedule")) {
    return {
      rowBg: "",
      cardBg: "bg-[#e8f4fd] dark:bg-sky-950/25 border-sky-200/90 dark:border-sky-800/60",
      badge: "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30",
      dot: "bg-sky-500",
      cardBorder: "hover:border-sky-400 dark:hover:border-sky-500/50",
    };
  }
  if (s.includes("qc")) {
    return {
      rowBg: "",
      cardBg: "bg-[#fef7e3] dark:bg-amber-950/25 border-amber-200/90 dark:border-amber-800/60",
      badge: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30",
      dot: "bg-amber-500",
      cardBorder: "hover:border-amber-400 dark:hover:border-amber-500/50",
    };
  }
  if (s.includes("progress")) {
    return {
      rowBg: "",
      cardBg: "bg-[#eef0fe] dark:bg-indigo-950/25 border-indigo-200/90 dark:border-indigo-800/60",
      badge: "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30",
      dot: "bg-indigo-500",
      cardBorder: "hover:border-indigo-400 dark:hover:border-indigo-500/50",
    };
  }
  if (s.includes("overdue") || s.includes("past due")) {
    return {
      rowBg: "bg-red-100/80 hover:bg-red-200/75 dark:bg-rose-950/35 dark:hover:bg-rose-950/50",
      cardBg: "bg-red-100 dark:bg-rose-950/35 border-red-300 dark:border-rose-800/60",
      badge: "bg-red-200 dark:bg-rose-500/20 text-red-900 dark:text-rose-300 border-red-300 dark:border-rose-500/35",
      dot: "bg-red-600 dark:bg-rose-400",
      cardBorder: "hover:border-red-400 dark:hover:border-rose-500/50",
    };
  }
  if (s.includes("completed")) {
    return {
      rowBg: "bg-green-100/70 hover:bg-green-200/70 dark:bg-teal-950/25 dark:hover:bg-teal-950/40",
      cardBg: "bg-[#e6f9ee] dark:bg-teal-950/25 border-teal-200/90 dark:border-teal-800/60",
      badge: "bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-500/30",
      dot: "bg-teal-500",
      cardBorder: "hover:border-teal-400 dark:hover:border-teal-500/50",
    };
  }
  // Not Started / default -> light red background
  return {
    rowBg: "bg-red-100/85 hover:bg-red-200/80 dark:bg-rose-950/35 dark:hover:bg-rose-950/50",
    cardBg: "bg-red-100 dark:bg-rose-950/35 border-red-300 dark:border-rose-800/60",
    badge: "bg-red-200 dark:bg-rose-500/20 text-red-900 dark:text-rose-300 border-red-300 dark:border-rose-500/35",
    dot: "bg-red-600 dark:bg-rose-400",
    cardBorder: "hover:border-red-400 dark:hover:border-rose-500/50",
  };
};

// Content type helper & icon
const getNormalizedContentType = (contentType = "") => {
  const type = (contentType || "").trim().toLowerCase();
  if (type === "reel" || type === "reels" || type.includes("reel")) return "Reels";
  if (type === "story" || type === "stories" || type.includes("stor")) return "Stories";
  return "Post";
};

const isAllowedContentType = (contentType = "") => {
  const type = (contentType || "").trim().toLowerCase();
  if (type === "others task" || type === "other" || type === "seo" || type === "website" || type === "shoot") {
    return false;
  }
  return true;
};

const getContentTypeIcon = (type = "") => {
  const normalized = getNormalizedContentType(type);
  if (normalized === "Reels") return <FiFilm size={11} className="text-pink-500 shrink-0" />;
  if (normalized === "Stories") return <FiClock size={11} className="text-amber-500 shrink-0" />;
  return <FiImage size={11} className="text-indigo-500 shrink-0" />;
};

// Relative date indicator
const getRelativeDateLabel = (dateStr, status = "") => {
  if (!dateStr) return null;
  try {
    const d = typeof dateStr === "string" ? parseISO(dateStr) : dateStr;
    if (isToday(d)) return { text: "Today", color: "bg-emerald-500 text-white font-black animate-pulse" };
    if (isTomorrow(d)) return { text: "Tomorrow", color: "bg-sky-500 text-white font-bold" };
    const now = new Date();
    const isCompleted = ["completed", "live", "published", "published live"].includes((status || "").toLowerCase().trim());
    if (d < now && !isToday(d)) {
      if (isCompleted) return null;
      return { text: "Past Due", color: "bg-rose-500 text-white font-black" };
    }
    if (isThisWeek(d)) return { text: "This Week", color: "bg-indigo-500 text-white font-semibold" };
  } catch {
    return null;
  }
  return null;
};

// Avatar helper
const extractAvatarUrl = (target) => {
  if (!target) return null;
  if (typeof target === "string") {
    const trimmed = target.trim();
    if (!trimmed) return null;
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("data:") ||
      trimmed.startsWith("blob:")
    ) {
      return trimmed;
    }
    const backendBase = (
      import.meta.env.VITE_API_BASE_URL ||
      axiosInstance.defaults.baseURL ||
      ""
    ).replace(/\/api\/?$/, "");

    if (trimmed.startsWith("/")) {
      return backendBase ? `${backendBase}${trimmed}` : trimmed;
    }
    return backendBase ? `${backendBase}/${trimmed}` : `/${trimmed}`;
  }
  if (typeof target === "object") {
    if (typeof target.url === "string" && target.url.trim()) return extractAvatarUrl(target.url);
    if (target.profile?.profileImage) return extractAvatarUrl(target.profile.profileImage);
    if (target.profileImage) return extractAvatarUrl(target.profileImage);
    if (target.avatar) return extractAvatarUrl(target.avatar);
    if (target.profilePic) return extractAvatarUrl(target.profilePic);
  }
  return null;
};

// Workflow order for the overview list: Not started first … Published Live last.
const STATUS_SORT_ORDER = {
  "not started": 0,
  draft: 0,
  overdue: 1,
  "in progress": 2,
  inprogress: 2,
  "waiting for response": 3,
  "in qc": 4,
  qc: 4,
  scheduled: 5,
  "completed and wait client approval": 6,
  completed: 7,
  published: 8,
  live: 9,
  "published live": 10,
};
const statusRank = (status) => {
  const r = STATUS_SORT_ORDER[(status || "not started").trim().toLowerCase()];
  return r === undefined ? 5 : r;
};

// Pagination sizing: list rows are fitted to the height the card is given.
const TABLE_ROW_FALLBACK_PX = 52;
const TABLE_HEAD_PX = 30;
const GRID_CARD_FALLBACK_PX = 120;
const MIN_PAGE_SIZE = 3;

const ContentCalendarOverview = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth?.user);
  const usersFromStore = useSelector((state) => state.users?.users || []);
  const clientsFromStore = useSelector((state) => state.clients?.clients || []);

  useEffect(() => {
    if (!usersFromStore || usersFromStore.length === 0) {
      dispatch(getUsers());
    }
  }, [dispatch, usersFromStore]);

  // Fast user lookup map for creator/assignee profile images and names
  const usersMap = useMemo(() => {
    const map = new Map();
    if (currentUser) {
      if (currentUser._id) map.set(currentUser._id.toString(), currentUser);
      if (currentUser.id) map.set(currentUser.id.toString(), currentUser);
      if (currentUser.name) map.set(currentUser.name.trim().toLowerCase(), currentUser);
    }
    (usersFromStore || []).forEach((u) => {
      if (u._id) map.set(u._id.toString(), u);
      if (u.id) map.set(u.id.toString(), u);
      if (u.name) map.set(u.name.trim().toLowerCase(), u);
    });
    return map;
  }, [usersFromStore, currentUser]);

  const getSingleUserInfo = useCallback(
    (userTarget, nameTarget) => {
      const uId = (typeof userTarget === "object" ? userTarget?._id : userTarget)?.toString();
      const rawName =
        (typeof userTarget === "object" ? userTarget?.name : null) ||
        nameTarget ||
        (typeof userTarget === "string" && !userTarget.match(/^[0-9a-fA-F]{24}$/) ? userTarget : "");

      const matched =
        (uId && usersMap.get(uId)) ||
        (rawName && usersMap.get(rawName.trim().toLowerCase())) ||
        (typeof userTarget === "object" ? userTarget : null);

      const name = matched?.name || rawName || "Unassigned";
      const avatarUrl = extractAvatarUrl(matched) || extractAvatarUrl(userTarget) || null;
      const initials =
        (name || "U")
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((n) => n[0].toUpperCase())
          .join("") || "U";

      return { name, avatarUrl, initials };
    },
    [usersMap]
  );

  const getCreatorOrAssigneeInfo = useCallback(
    (task) => {
      const assigneeInfo = getSingleUserInfo(task?.assignee, task?.assigneeName);
      const creatorInfo = getSingleUserInfo(task?.createdBy, task?.createdByName);

      const hasValidAssignee =
        assigneeInfo.name &&
        assigneeInfo.name.trim().toLowerCase() !== "unassigned";

      if (hasValidAssignee) {
        return {
          name: assigneeInfo.name,
          // Only the assignee's own photo — borrowing the creator's (often the importing
          // Admin) showed the wrong person's face next to the assignee's name.
          avatarUrl: assigneeInfo.avatarUrl,
          initials: assigneeInfo.initials,
        };
      }

      const hasValidCreator =
        creatorInfo.name &&
        creatorInfo.name.trim().toLowerCase() !== "unassigned";

      if (hasValidCreator) {
        return creatorInfo;
      }

      return assigneeInfo;
    },
    [getSingleUserInfo]
  );

  const [selectedMonthDate, setSelectedMonthDate] = useState(new Date());
  const currentUserId = String(currentUser?._id || currentUser?.id || "anon");
  const latestRequestRef = useRef(0);
  const [fetching, setFetching] = useState(false); // background refresh indicator
  // Raw month data from the API. Seeded from cache so the card renders instantly
  // on revisits; a background refresh then updates it (stale-while-revalidate).
  const [rawTasks, setRawTasks] = useState(
    () => readCachedMonth(monthCacheKey(selectedMonthDate, currentUserId)) || []
  );
  const [loading, setLoading] = useState(
    () => !readCachedMonth(monthCacheKey(selectedMonthDate, currentUserId))
  );
  const [selectedClient, setSelectedClient] = useState("all");
  const [selectedContentType, setSelectedContentType] = useState("all");
  const [selectedExecutive, setSelectedExecutive] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTaskForModal, setSelectedTaskForModal] = useState(null);
  const [viewMode, setViewMode] = useState("table"); // "table" | "grid"

  const isCurrentMonthSelected = useMemo(
    () => isSameMonth(selectedMonthDate, new Date()),
    [selectedMonthDate]
  );

  const goToPreviousMonth = () => setSelectedMonthDate((prev) => subMonths(prev, 1));
  const goToNextMonth = () => setSelectedMonthDate((prev) => addMonths(prev, 1));
  const goToCurrentMonth = () => setSelectedMonthDate(new Date());

  const userRole = (currentUser?.role?.name || currentUser?.role || "")
    .toString()
    .toLowerCase()
    .replace(/[\s_]/g, "")
    .trim();
  const isSuperOrAdmin =
    userRole === "admin" ||
    userRole === "operationmanager";

  const isSocialMediaHead = useMemo(() => {
    if (!currentUser) return false;
    const dept = (currentUser.department || currentUser.profile?.department || "").toLowerCase().trim();
    const r = (currentUser.role?.name || currentUser.role || "").toLowerCase().trim();
    if (dept.includes("executive") || r.includes("executive")) return false;
    return (
      r === "socialmediahead" ||
      r === "socialmediamanager" ||
      dept.includes("social media head") ||
      dept.includes("social media manager") ||
      dept.includes("social media")
    );
  }, [currentUser]);

  const isReadOnly = isSuperOrAdmin || isSocialMediaHead;

  // Chennai branch clients sets and checker for Social Media Head
  const activeClients = useMemo(() => {
    return (clientsFromStore || []).filter((c) => (c.status || "Active").toLowerCase() !== "inactive");
  }, [clientsFromStore]);

  const inactiveClientIdentSet = useMemo(() => {
    const set = new Set();
    (clientsFromStore || []).forEach((c) => {
      if ((c.status || "Active").toLowerCase() === "inactive") {
        if (c.companyName) set.add(c.companyName.trim().toLowerCase());
        if (c._id) set.add(c._id.toString());
        if (c.id) set.add(c.id.toString());
      }
    });
    return set;
  }, [clientsFromStore]);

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

  const { chennaiClientIdSet, chennaiClientNameSet } = useMemo(() => {
    const idSet = new Set();
    const nameSet = new Set();
    (activeClients || []).forEach((c) => {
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
  }, [activeClients, isSocialMediaHead]);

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

  const deptNorm = (
    currentUser?.department ||
    currentUser?.profile?.department ||
    ""
  ).toLowerCase();
  const desigNorm = (
    currentUser?.designation ||
    currentUser?.department ||
    currentUser?.profile?.department ||
    ""
  ).toLowerCase();

  const isCinematographer =
    !isSuperOrAdmin &&
    (userRole.includes("cinema") ||
      userRole.includes("video") ||
      userRole.includes("edit") ||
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

  // Fetch depends only on the month, so the clients/users store loading later
  // no longer triggers a second request. Client-based filtering is done below in useMemo.
  const fetchTasks = useCallback(async () => {
    if (isCinematographer) return;
    const key = monthCacheKey(selectedMonthDate, currentUserId);
    const cached = readCachedMonth(key);
    if (cached) {
      setRawTasks(cached);
      setLoading(false); // show cached data immediately, refresh silently
    } else {
      setRawTasks([]);
      setLoading(true);
    }
    const reqId = ++latestRequestRef.current;
    setFetching(true);
    try {
      const list = await fetchContentCalendarMonth(selectedMonthDate, currentUserId);
      if (reqId !== latestRequestRef.current) return; // user switched month meanwhile
      setRawTasks(list);
    } catch (error) {
      console.error("Failed to fetch content calendar tasks:", error);
    } finally {
      if (reqId === latestRequestRef.current) {
        setLoading(false);
        setFetching(false);
      }
    }
  }, [isCinematographer, selectedMonthDate, currentUserId]);

  const tasks = useMemo(
    () =>
      rawTasks.filter(
        (t) =>
          (t.commitment === true || t.commitment === "true" || t.commitment === "Yes") &&
          isAllowedContentType(t.contentType) &&
          (!isSocialMediaHead || isTaskFromChennaiClient(t)) &&
          !isTaskFromInactiveClient(t) &&
          (() => {
            const dateStr = t.publishDate || t.dueDate;
            if (!dateStr) return false;
            try {
              const d = typeof dateStr === "string" ? parseISO(dateStr) : new Date(dateStr);
              return isSameMonth(d, selectedMonthDate);
            } catch {
              return false;
            }
          })()
      ),
    [rawTasks, selectedMonthDate, isSocialMediaHead, isTaskFromChennaiClient, isTaskFromInactiveClient]
  );

  useEffect(() => {
    if (!isCinematographer) {
      fetchTasks();
    }
  }, [fetchTasks, isCinematographer]);

  // Clients list for filter dropdown (filtered to Chennai branch for Social Media Head, excluding inactive clients)
  const clientOptions = useMemo(() => {
    const map = new Map();
    activeClients.forEach((c) => {
      if (isSocialMediaHead) {
        const b = (c.branch || "").trim().toLowerCase();
        if (b && b !== "chennai") return;
      }
      if (c.companyName) {
        map.set(c.companyName.trim().toLowerCase(), c.companyName.trim());
      }
    });
    tasks.forEach((t) => {
      if (isSocialMediaHead && !isTaskFromChennaiClient(t)) return;
      if (isTaskFromInactiveClient(t)) return;
      if (t.clientName && !inactiveClientIdentSet.has(t.clientName.trim().toLowerCase())) {
        map.set(t.clientName.trim().toLowerCase(), t.clientName.trim());
      }
      if (t.client?.companyName && !inactiveClientIdentSet.has(t.client.companyName.trim().toLowerCase())) {
        map.set(t.client.companyName.trim().toLowerCase(), t.client.companyName.trim());
      }
    });
    return Array.from(map.values()).sort();
  }, [activeClients, tasks, isSocialMediaHead, isTaskFromChennaiClient, isTaskFromInactiveClient, inactiveClientIdentSet]);

  // Content types list for filter dropdown - strictly Post, Reels, Stories
  const contentTypeOptions = useMemo(() => ["Post", "Reels", "Stories"], []);

  // All Social Media Executives for filter dropdown
  const socialMediaExecutiveOptions = useMemo(() => {
    const list = [];
    const seen = new Set();
    (usersFromStore || []).forEach((u) => {
      if (!u || u.isDeleted) return;
      if ((u.status || "Active").toLowerCase() === "inactive") return;
      const dept = (u.department || u.profile?.department || "").toLowerCase().trim();
      const desig = (u.designation || u.profile?.designation || "").toLowerCase().trim();
      const roleStr = (u.role?.name || u.role || "").toLowerCase().trim();
      const isExec =
        dept.includes("social media executive") ||
        dept.includes("socialmediaexecutive") ||
        desig.includes("social media executive") ||
        desig.includes("socialmediaexecutive") ||
        roleStr.includes("socialmediaexecutive") ||
        roleStr.includes("social media executive");
      if (!isExec) return;
      const id = String(u._id || u.id || "");
      const name = (u.name || "").trim();
      if (!id || !name || seen.has(id)) return;
      seen.add(id);
      list.push({ id, name });
    });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [usersFromStore]);

  // Metrics calculation
  const metrics = useMemo(() => {
    const total = tasks.length;
    let todayCount = 0;
    let scheduledCount = 0;
    let inQcCount = 0;
    let liveCount = 0;
    let overdueCount = 0;
    const now = new Date();

    tasks.forEach((t) => {
      const dateStr = t.publishDate || t.dueDate;
      if (dateStr) {
        try {
          const parsed = parseISO(dateStr);
          if (isToday(parsed)) {
            todayCount += 1;
          }
          if (parsed < now && t.status !== "Completed" && t.status !== "Live") {
            overdueCount += 1;
          }
        } catch {}
      }

      const st = (t.status || "").toLowerCase();
      if (st === "scheduled") scheduledCount += 1;
      else if (st === "in qc") inQcCount += 1;
      else if (st === "live" || st === "completed") liveCount += 1;
      else if (st === "overdue") overdueCount += 1;
    });

    return {
      total,
      today: todayCount,
      scheduled: scheduledCount,
      inQc: inQcCount,
      live: liveCount,
      overdue: overdueCount,
    };
  }, [tasks]);

  // Filtered tasks based on Today's date, excluding Published/Live, client, content type, executive, and search query
  const filteredTasks = useMemo(() => {
    let list = tasks.filter(
      (t) => {
        return (
          (t.commitment === true || t.commitment === "true" || t.commitment === "Yes") &&
          (!isSocialMediaHead || isTaskFromChennaiClient(t)) &&
          (() => {
            const dateStr = t.publishDate || t.dueDate;
            if (!dateStr) return false;
            try {
              const d = typeof dateStr === "string" ? parseISO(dateStr) : new Date(dateStr);
              return isToday(d);
            } catch {
              return false;
            }
          })()
        );
      }
    );

    // Social Media Executive filter
    if (selectedExecutive !== "all") {
      const execObj = socialMediaExecutiveOptions.find((e) => e.id === selectedExecutive);
      const execId = selectedExecutive;
      const execName = (execObj?.name || "").toLowerCase();
      list = list.filter((t) => {
        const aId = String(typeof t.assignee === "object" ? t.assignee?._id || "" : t.assignee || "");
        const cId = String(typeof t.createdBy === "object" ? t.createdBy?._id || "" : t.createdBy || "");
        const aName = (t.assignee?.name || t.assigneeName || "").trim().toLowerCase();
        const cName = (t.createdBy?.name || t.createdByName || "").trim().toLowerCase();
        return (
          aId === execId ||
          cId === execId ||
          (execName && (aName === execName || cName === execName))
        );
      });
    }

    // Client filter
    if (selectedClient !== "all") {
      const cl = selectedClient.toLowerCase();
      list = list.filter(
        (t) =>
          (t.clientName || "").toLowerCase() === cl ||
          (t.client?.companyName || "").toLowerCase() === cl
      );
    }

    // Content Type filter (strictly Post, Reels, Stories)
    if (selectedContentType !== "all") {
      const ct = selectedContentType.toLowerCase();
      list = list.filter((t) => getNormalizedContentType(t.contentType).toLowerCase() === ct);
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((t) => {
        const titleMatch = (t.taskTitle || "").toLowerCase().includes(q);
        const codeMatch = (t.taskCode || "").toLowerCase().includes(q);
        const clientMatch = (t.clientName || t.client?.companyName || "").toLowerCase().includes(q);
        const catMatch = (t.category || "").toLowerCase().includes(q);
        const normCt = getNormalizedContentType(t.contentType);
        const ctMatch = normCt.toLowerCase().includes(q) || (t.contentType || "").toLowerCase().includes(q);
        const assigneeMatch = (t.assigneeName || t.assignee?.name || "").toLowerCase().includes(q);
        const creatorMatch = (t.createdByName || t.createdBy?.name || "").toLowerCase().includes(q);
        return (
          titleMatch ||
          codeMatch ||
          clientMatch ||
          catMatch ||
          ctMatch ||
          assigneeMatch ||
          creatorMatch
        );
      });
    }

    // Sort by workflow status (Not started first, Published Live last), then by date
    list.sort((a, b) => {
      const rankDiff = statusRank(a.status) - statusRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      const dateA = new Date(a.publishDate || a.dueDate || 0);
      const dateB = new Date(b.publishDate || b.dueDate || 0);
      return dateA - dateB;
    });

    return list;
  }, [tasks, selectedClient, selectedContentType, selectedExecutive, socialMediaExecutiveOptions, searchQuery, selectedMonthDate, isSocialMediaHead, isTaskFromChennaiClient]);

  const hasActiveFilters =
    !isCurrentMonthSelected ||
    selectedClient !== "all" ||
    selectedContentType !== "all" ||
    selectedExecutive !== "all" ||
    searchQuery.trim() !== "";

  // ─── Pagination fitted to the available height ───────────────────────────
  const listAreaRef = useRef(null);
  const [listAreaHeight, setListAreaHeight] = useState(0);
  const [itemHeight, setItemHeight] = useState({ table: TABLE_ROW_FALLBACK_PX, grid: GRID_CARD_FALLBACK_PX });
  const [gridCols, setGridCols] = useState(1);

  useEffect(() => {
    const el = listAreaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const h = Math.floor(entries[0].contentRect.height);
      setListAreaHeight((prev) => (prev === h ? prev : h));
      setGridCols(window.matchMedia("(min-width: 640px)").matches ? 2 : 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure a real rendered row/card once so the fit is exact
  const measureItem = useCallback(
    (node) => {
      if (!node) return;
      const h = node.offsetHeight;
      if (!h) return;
      setItemHeight((prev) => (Math.abs(prev[viewMode] - h) <= 1 ? prev : { ...prev, [viewMode]: h }));
    },
    [viewMode]
  );

  const pageSize = useMemo(() => {
    if (!listAreaHeight) return viewMode === "table" ? 6 : 4;
    if (viewMode === "table") {
      return Math.max(MIN_PAGE_SIZE, Math.floor((listAreaHeight - TABLE_HEAD_PX) / itemHeight.table));
    }
    const rows = Math.max(1, Math.floor((listAreaHeight + 10) / (itemHeight.grid + 10)));
    return Math.max(MIN_PAGE_SIZE, rows * gridCols);
  }, [listAreaHeight, itemHeight, viewMode, gridCols]);

  // Page resets to 1 whenever the filters / data / view change (derived, no effect needed)
  const pageSignature = `${filteredTasks.length}|${selectedClient}|${selectedContentType}|${selectedExecutive}|${searchQuery}|${viewMode}|${selectedMonthDate.getTime()}`;
  const [pageState, setPageState] = useState({ sig: pageSignature, page: 1 });
  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const currentPage = Math.min(pageState.sig === pageSignature ? pageState.page : 1, totalPages);
  const goToPage = (p) => setPageState({ sig: pageSignature, page: Math.min(Math.max(1, p), totalPages) });
  const pageStart = (currentPage - 1) * pageSize;
  const pagedTasks = useMemo(
    () => filteredTasks.slice(pageStart, pageStart + pageSize),
    [filteredTasks, pageStart, pageSize]
  );

  const clearFilters = () => {
    setSelectedMonthDate(new Date());
    setSelectedClient("all");
    setSelectedContentType("all");
    setSelectedExecutive("all");
    setSearchQuery("");
  };

  const handleExportExcel = () => {
    if (!filteredTasks || filteredTasks.length === 0) {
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

    const rows = filteredTasks.map((task) => {
      const clientName = task.client?.companyName || task.clientName || "General";
      const creator = task.createdByName || task.createdBy?.name || "Admin";
      const assignee = task.assigneeName || task.assignee?.name || "Unassigned";
      let publishDateStr = "-";
      if (task.publishDate) {
        try {
          publishDateStr = format(new Date(task.publishDate), "yyyy-MM-dd HH:mm");
        } catch {
          publishDateStr = String(task.publishDate);
        }
      }
      let dueDateStr = "-";
      if (task.dueDate) {
        try {
          dueDateStr = format(new Date(task.dueDate), "yyyy-MM-dd");
        } catch {
          dueDateStr = String(task.dueDate);
        }
      }

      return [
        escapeCsv(task.taskCode || ""),
        escapeCsv(task.taskTitle || ""),
        escapeCsv(clientName),
        escapeCsv(task.category || "Content"),
        escapeCsv(getNormalizedContentType(task.contentType)),
        escapeCsv(task.status || "Not started"),
        escapeCsv(task.priority || "Medium"),
        escapeCsv(task.qc || "-"),
        escapeCsv(task.commitment ? "Yes" : "No"),
        escapeCsv(publishDateStr),
        escapeCsv(dueDateStr),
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
    const fileName = `Content_Calendar_Table_${todayStr}.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredTasks.length} posts to Excel!`);
  };

  const calendarPath = `/${userRole || "admin"}/content-calendar`;

  if (isCinematographer) {
    return null;
  }

  return (
    <div className="w-full sidebar-bg rounded-2xl border border-slate-200 dark:border-[#223149] shadow-xs p-3.5 sm:p-4 transition-all flex flex-col">
      {/* ─── Top Section: Header, Metrics, Actions ─────────────────── */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-white/10">
          {/* Title & Description */}
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl theme-bg-accent text-white shadow-xs shrink-0">
              <FiCalendar size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[13px] sm:text-sm font-black text-slate-900 dark:text-white tracking-tight">
                  Content Calendar Overview
                </h2>
                {metrics.today > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-black bg-emerald-500 text-white shadow-xs animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    {metrics.today} Today
                  </span>
                )}
              </div>
              
            </div>
          </div>

          {/* Action & View Mode Controls */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {/* Present Month Navigator */}
            <div className="flex items-center bg-slate-100 dark:bg-[#131d2e] p-0.5 rounded-lg border border-slate-200/80 dark:border-white/10 shadow-2xs">
              <button
                type="button"
                onClick={goToPreviousMonth}
                title="Previous Month"
                className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
              >
                <FiChevronLeft size={13} />
              </button>
              <span className="text-[10px] font-extrabold text-slate-800 dark:text-slate-200 px-1.5 flex items-center gap-1 whitespace-nowrap">
                <FiCalendar size={11} className="theme-text-accent shrink-0" />
                {format(selectedMonthDate, "MMM yyyy")}
              </span>
              <button
                type="button"
                onClick={goToNextMonth}
                title="Next Month"
                className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
              >
                <FiChevronRight size={13} />
              </button>
              {!isCurrentMonthSelected && (
                <button
                  type="button"
                  onClick={goToCurrentMonth}
                  title="Return to Present Month"
                  className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500 text-white hover:bg-indigo-600 transition-colors cursor-pointer ml-0.5"
                >
                  This Month
                </button>
              )}
            </div>

            {/* Table / Grid Switcher */}
            <div className="flex items-center bg-slate-100 dark:bg-[#131d2e] p-0.5 rounded-lg border border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                title="Table View"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white dark:bg-[#1a2538] theme-text-accent shadow-2xs font-bold"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <FiList size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Cards View"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white dark:bg-[#1a2538] theme-text-accent shadow-2xs font-bold"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <FiGrid size={13} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => fetchTasks()}
              title="Refresh Content Tasks"
              className="p-1.5 rounded-lg border border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-[#131d2e] hover:bg-slate-100 dark:hover:bg-[#1a2538] text-slate-600 dark:text-slate-300 transition-all cursor-pointer shadow-2xs"
            >
              <FiRefreshCw size={13} className={loading || fetching ? "animate-spin" : ""} />
            </button>

            {!isReadOnly && (
              <Link
                to={calendarPath}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold rounded-lg theme-bg-accent text-white shadow-2xs hover:opacity-95 transition-all cursor-pointer"
              >
                <FiPlus size={12} /> Create
              </Link>
            )}

            <Link
              to={calendarPath}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#131d2e] hover:bg-slate-100 dark:hover:bg-[#1a2538] text-slate-700 dark:text-slate-200 transition-all cursor-pointer group"
            >
              <span>Full View</span>
              <FiChevronRight size={12} className="group-hover:translate-x-0.5 transition-transform theme-text-accent" />
            </Link>
          </div>
        </div>

        {/* ─── Minimalist Filter Bar: Client, Type & Search ───────────── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mb-3.5">
          {/* Client Selector Filter */}
          <div className="relative shrink-0 sm:max-w-[140px] w-full">
            <select
              value={selectedClient}
              onChange={(e) => setSelectedClient(e.target.value)}
              className="w-full text-[10px] font-semibold py-1.5 pl-2.5 pr-6 bg-slate-50 dark:bg-[#131d2e] border border-slate-200 dark:border-white/10 rounded-lg text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer truncate"
            >
              <option value="all">🏢 All Clients</option>
              {clientOptions.map((cName) => (
                <option key={cName} value={cName}>
                  {cName}
                </option>
              ))}
            </select>
          </div>

          {/* Content Type Selector Filter */}
          <div className="relative shrink-0 sm:max-w-[120px] w-full">
            <select
              value={selectedContentType}
              onChange={(e) => setSelectedContentType(e.target.value)}
              className="w-full text-[10px] font-semibold py-1.5 pl-2.5 pr-6 bg-slate-50 dark:bg-[#131d2e] border border-slate-200 dark:border-white/10 rounded-lg text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer truncate"
            >
              <option value="all">🎬 All Types</option>
              {contentTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Social Media Executive Selector Filter */}
          <div className="relative shrink-0 sm:max-w-[155px] w-full">
            <select
              value={selectedExecutive}
              onChange={(e) => setSelectedExecutive(e.target.value)}
              className="w-full text-[10px] font-semibold py-1.5 pl-2.5 pr-6 bg-slate-50 dark:bg-[#131d2e] border border-slate-200 dark:border-white/10 rounded-lg text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer truncate"
            >
              <option value="all">👤 All Executives</option>
              {socialMediaExecutiveOptions.map((exec) => (
                <option key={exec.id} value={exec.id}>
                  {exec.name}
                </option>
              ))}
            </select>
          </div>

          {/* Live Search */}
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search post, client, creator..."
              className="w-full pl-7 pr-6 py-1.5 text-[10px] bg-slate-50 dark:bg-[#131d2e] border border-slate-200 dark:border-white/10 rounded-lg font-medium text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <FiX size={11} />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2 py-1.5 rounded-lg text-[9px] font-bold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 border border-slate-200 dark:border-white/10 shrink-0 transition-colors cursor-pointer"
            >
              Reset
            </button>
          )}

          {/* Export to Excel */}
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-all cursor-pointer shrink-0"
            title="Export content calendar table to Excel"
          >
            <FiDownload size={13} />
            <span>Export to Excel</span>
          </button>
        </div>

        {/* ─── Content Body: Table or Cards ──────────────────────────── */}
        {/* Fills the height given by the row (matches the Pending Commitments card).
            Inner box is absolute so the list never pushes the card taller. */}
        <div ref={listAreaRef} className="relative flex-1 min-h-[420px] mt-0.5">
        <div className="absolute inset-0 overflow-hidden">
        {loading ? (
          <div className="space-y-2 py-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`cco-skel-${idx}`}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-slate-100 dark:border-white/5"
              >
                <div className="skel h-3 w-20 rounded" />
                <div className="skel h-3 w-36 rounded flex-1 max-w-[180px]" />
                <div className="skel h-5 w-14 rounded-md hidden sm:block" />
                <div className="skel h-5 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center bg-slate-50/50 dark:bg-[#111927]/60 rounded-xl border border-dashed border-slate-200 dark:border-white/10">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2 border border-indigo-500/20">
              <FiCalendar size={18} />
            </div>
            <h4 className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
              No Commitment Posts for Today
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 max-w-xs mt-0.5 mb-3 font-medium">
              {hasActiveFilters
                ? "No commitment posts match your current search or filters."
                : `No committed client calendar posts scheduled for today (${format(new Date(), "MMM d, yyyy")}).`}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-1 text-[10px] font-bold rounded-lg bg-slate-100 dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#1a2538] transition-all cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : viewMode === "table" ? (
          /* ─── MINIMALIST TABLE VIEW ─── */
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 scrollbar-thin">
            <table className="w-full text-left border-collapse dashboard-overview-table">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-[#111927] border-b border-slate-200/80 dark:border-white/10 text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 select-none">
                  <th className="py-1.5 px-2.5">Date</th>
                  <th className="py-1.5 px-2.5">Post & Client</th>
                  <th className="py-1.5 px-2.5 hidden sm:table-cell">Type</th>
                  <th className="py-1.5 px-2.5 hidden md:table-cell">Creator / Assignee</th>
                  <th className="py-1.5 px-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-[11px]">
                {pagedTasks.map((task, rowIdx) => {
                  const statusStyle = getStatusStyles(task.status);
                  const dateStr = task.publishDate || task.dueDate;
                  const relativeDate = getRelativeDateLabel(dateStr, task.status);
                  const formattedDate = dateStr
                    ? format(new Date(dateStr), "EEE, MMM d")
                    : "No Date";
                  const clientName = task.client?.companyName || task.clientName || "General";
                  const creatorOrAssignee = getCreatorOrAssigneeInfo(task);

                  return (
                    <tr
                      key={task._id}
                      ref={rowIdx === 0 ? measureItem : undefined}
                      onClick={() => setSelectedTaskForModal(task)}
                      className={`${statusStyle.rowBg || "hover:bg-slate-50/80 dark:hover:bg-[#162235]"} transition-colors cursor-pointer group`}
                    >
                      {/* Date */}
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-800 dark:text-slate-200 text-[10.5px]">
                              {formattedDate}
                            </span>
                            {relativeDate && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${relativeDate.color}`}
                              >
                                {relativeDate.text}
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">
                            {task.publishDate ? "Publish Date" : "Due Date"}
                          </span>
                        </div>
                      </td>

                      {/* Post & Client */}
                      <td className="py-1.5 px-2.5">
                        <div className="flex flex-col min-w-0 max-w-[180px] sm:max-w-[220px]">
                          <div className="flex items-center gap-1">
                            <span className="font-bold text-slate-900 dark:text-white text-[10.5px] truncate group-hover:text-indigo-500 transition-colors">
                              {task.taskTitle}
                            </span>
                            {task.commitment && (
                              <FiStar size={10} className="fill-amber-500 text-amber-500 shrink-0" title="Commitment" />
                            )}
                          </div>
                          <span className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                            {clientName}
                          </span>
                        </div>
                      </td>

                      {/* Content Type */}
                      <td className="py-1.5 px-2.5 hidden sm:table-cell whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold bg-slate-100 dark:bg-[#1a2538] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10">
                          {getContentTypeIcon(task.contentType)}
                          <span>{getNormalizedContentType(task.contentType)}</span>
                        </span>
                      </td>

                      {/* Creator / Assignee */}
                      <td className="py-1.5 px-2.5 hidden md:table-cell whitespace-nowrap">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="relative shrink-0 w-5 h-5 rounded-full overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131d2e] shadow-2xs">
                            {creatorOrAssignee.avatarUrl ? (
                              <img
                                src={creatorOrAssignee.avatarUrl}
                                alt={creatorOrAssignee.name}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  const fb = e.currentTarget.parentElement?.querySelector(".cal-avatar-fallback");
                                  if (fb) fb.classList.remove("hidden");
                                }}
                              />
                            ) : null}
                            <div
                              className={`cal-avatar-fallback w-full h-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-[8.5px] ${
                                creatorOrAssignee.avatarUrl ? "hidden" : "flex"
                              }`}
                            >
                              {creatorOrAssignee.initials}
                            </div>
                          </div>
                          <span className="text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate max-w-[90px]" title={creatorOrAssignee.name}>
                            {creatorOrAssignee.name}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-bold border shadow-2xs ${statusStyle.badge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                          <span>{task.status || "Not started"}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* ─── FALLBACK GRID VIEW ─── */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pagedTasks.map((task, cardIdx) => {
              const statusStyle = getStatusStyles(task.status);
              const dateStr = task.publishDate || task.dueDate;
              const formattedDate = dateStr
                ? format(new Date(dateStr), "EEE, MMM d")
                : "No Date";
              const clientName = task.client?.companyName || task.clientName || "General";
              const creatorOrAssignee = getCreatorOrAssigneeInfo(task);

              return (
                <div
                  key={task._id}
                  ref={cardIdx === 0 ? measureItem : undefined}
                  onClick={() => setSelectedTaskForModal(task)}
                  className={`p-2.5 rounded-xl border ${statusStyle.cardBg || "border-slate-200/80 bg-slate-50/50 dark:bg-[#111927]/60"} hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                      {formattedDate}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[8.5px] font-bold border shadow-2xs ${statusStyle.badge}`}
                    >
                      {task.status || "Not started"}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-[11px] truncate group-hover:text-indigo-500 transition-colors">
                    {task.taskTitle}
                  </h4>
                  <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate mb-2">
                    {clientName}
                  </p>
                  <div className="flex items-center justify-between text-[9px] pt-1.5 border-t border-slate-100 dark:border-white/10">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                      {getContentTypeIcon(task.contentType)}
                      <span>{getNormalizedContentType(task.contentType)}</span>
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0 max-w-[95px]">
                      <div className="relative shrink-0 w-4 h-4 rounded-full overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131d2e]">
                        {creatorOrAssignee.avatarUrl ? (
                          <img
                            src={creatorOrAssignee.avatarUrl}
                            alt={creatorOrAssignee.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                              const fb = e.currentTarget.parentElement?.querySelector(".cal-grid-avatar-fallback");
                              if (fb) fb.classList.remove("hidden");
                            }}
                          />
                        ) : null}
                        <div
                          className={`cal-grid-avatar-fallback w-full h-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-[8px] ${
                            creatorOrAssignee.avatarUrl ? "hidden" : "flex"
                          }`}
                        >
                          {creatorOrAssignee.initials}
                        </div>
                      </div>
                      <span className="font-medium text-slate-500 dark:text-slate-400 truncate text-[9px]" title={creatorOrAssignee.name}>
                        {creatorOrAssignee.name}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
        </div>
      </div>

      {/* ─── Bottom Footer: Count & Calendar Link ─────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-slate-100 dark:border-white/10 text-[10px]">
        <span className="text-slate-400 dark:text-slate-500 font-medium">
          {filteredTasks.length > 0
            ? `Showing ${pageStart + 1}–${pageStart + pagedTasks.length} of ${filteredTasks.length} posts`
            : "0 posts"}{" "}
          (Today · {format(new Date(), "MMM d, yyyy")})
        </span>

        {totalPages > 1 && (
          <div className="flex items-center gap-1" role="navigation" aria-label="Content calendar pages">
            <button
              type="button"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Previous page"
            >
              <FiChevronLeft size={13} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
              .reduce((acc, p, i, arr) => {
                if (i > 0 && p - arr[i - 1] > 1) acc.push(`gap-${p}`);
                acc.push(p);
                return acc;
              }, [])
              .map((p) =>
                typeof p === "string" ? (
                  <span key={p} className="px-1 text-slate-400 dark:text-slate-500 font-bold">…</span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => goToPage(p)}
                    aria-current={p === currentPage ? "page" : undefined}
                    className={`min-w-7 h-7 px-1.5 rounded-lg text-[10px] font-black transition-colors ${
                      p === currentPage
                        ? "theme-bg-accent text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                  >
                    {p}
                  </button>
                )
              )}
            <button
              type="button"
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Next page"
            >
              <FiChevronRight size={13} />
            </button>
          </div>
        )}

        <Link
          to={calendarPath}
          className="font-bold theme-text-accent hover:underline flex items-center gap-0.5"
        >
          <span>Open Content Calendar</span>
          <FiChevronRight size={13} />
        </Link>
      </div>

      {/* ─── Task Quick View Modal ─────────────────────────────────── */}
      <AnimatePresence>
        {selectedTaskForModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedTaskForModal(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden z-10 flex flex-col max-h-[85vh]"
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50/50 dark:bg-[#131d2e]/50">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    {selectedTaskForModal.taskCode && (
                      <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-800/40">
                        {selectedTaskForModal.taskCode}
                      </span>
                    )}
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                      {getNormalizedContentType(selectedTaskForModal.contentType)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        getStatusStyles(selectedTaskForModal.status).badge
                      }`}
                    >
                      {selectedTaskForModal.status || "Not started"}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {selectedTaskForModal.taskTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Client:{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {selectedTaskForModal.client?.companyName ||
                        selectedTaskForModal.clientName ||
                        "General"}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedTaskForModal(null)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <FiX size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {/* Schedule & Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#131d2e] border border-slate-200/80 dark:border-slate-800/80">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Publish Date
                    </span>
                    <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <FiCalendar size={13} className="text-indigo-500" />
                      {selectedTaskForModal.publishDate
                        ? format(new Date(selectedTaskForModal.publishDate), "EEE, MMM d, yyyy")
                        : "No publish date"}
                    </p>
                    {selectedTaskForModal.dueDate && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1">
                        <FiClock size={12} />
                        Due: {format(new Date(selectedTaskForModal.dueDate), "MMM d, yyyy")}
                      </p>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Deliverable Info
                    </span>
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Category: <span className="font-bold">{selectedTaskForModal.category || "Content"}</span>
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                      Priority:{" "}
                      <span className="font-bold">{selectedTaskForModal.priority || "Medium"}</span>
                    </p>
                    {selectedTaskForModal.qc && (
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                        QC Status: <span className="font-bold">{selectedTaskForModal.qc}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Team & Assignee Info */}
                {(() => {
                  const modalAssignee = getSingleUserInfo(
                    selectedTaskForModal.assignee,
                    selectedTaskForModal.assigneeName
                  );
                  const modalCreator = getSingleUserInfo(
                    selectedTaskForModal.createdBy,
                    selectedTaskForModal.createdByName
                  );

                  return (
                    <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111927] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Assignee:</span>
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <div className="relative shrink-0 w-5 h-5 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                            {modalAssignee.avatarUrl ? (
                              <img
                                src={modalAssignee.avatarUrl}
                                alt={modalAssignee.name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  const fb = e.currentTarget.parentElement?.querySelector(".cal-modal-assignee-fallback");
                                  if (fb) fb.classList.remove("hidden");
                                }}
                              />
                            ) : null}
                            <div
                              className={`cal-modal-assignee-fallback w-full h-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-[9px] ${
                                modalAssignee.avatarUrl ? "hidden" : "flex"
                              }`}
                            >
                              {modalAssignee.initials}
                            </div>
                          </div>
                          <span>{modalAssignee.name}</span>
                        </span>
                      </div>

                      {selectedTaskForModal.createdBy && (
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500 dark:text-slate-400">Created By:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <div className="relative shrink-0 w-5 h-5 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                              {modalCreator.avatarUrl ? (
                                <img
                                  src={modalCreator.avatarUrl}
                                  alt={modalCreator.name}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                    const fb = e.currentTarget.parentElement?.querySelector(".cal-modal-creator-fallback");
                                    if (fb) fb.classList.remove("hidden");
                                  }}
                                />
                              ) : null}
                              <div
                                className={`cal-modal-creator-fallback w-full h-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-[9px] ${
                                  modalCreator.avatarUrl ? "hidden" : "flex"
                                }`}
                              >
                                {modalCreator.initials}
                              </div>
                            </div>
                            <span>{modalCreator.name}</span>
                          </span>
                        </div>
                      )}

                      {selectedTaskForModal.commitment && (
                        <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-amber-600 dark:text-amber-400 font-bold">
                          <FiStar size={12} className="fill-amber-500" />
                          <span>Committed to Client Calendar</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Notes or caption */}
                {selectedTaskForModal.notes && (
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                      Notes & Copy Preview
                    </h4>
                    <p className="p-3 rounded-xl bg-slate-50 dark:bg-[#131d2e] border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {selectedTaskForModal.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#131d2e]/50 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTaskForModal(null)}
                  className="px-4 py-2 text-xs font-bold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTaskForModal(null);
                    navigate(calendarPath);
                  }}
                  className="px-4 py-2 text-xs font-bold rounded-xl theme-bg-accent hover:opacity-95 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>Open in Calendar</span>
                  <FiExternalLink size={13} />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ContentCalendarOverview;
