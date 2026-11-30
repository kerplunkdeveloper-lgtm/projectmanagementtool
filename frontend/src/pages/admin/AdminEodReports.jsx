import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { getEodReports, createEodReport, deleteEodReport } from "../../features/eodReports/eodReportSlice";
import { getDesignerEodReports, deleteDesignerEodReport } from "../../features/eodReports/designerEodReportSlice";
import { getUsers } from "../../features/users/userSlice";
import { getClients } from "../../features/clients/clientslice";
import ClientBadge from "../../components/common/ClientBadge";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  FiImage,
  FiFile,
  FiSearch,
  FiCalendar,
  FiFilter,
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiEye,
  FiChevronDown,
  FiTrash2,
  FiUsers,
  FiCheckCircle,
  FiActivity,
  FiAlertCircle,
  FiUpload,
  FiDownload,
  FiUploadCloud,
} from "react-icons/fi";
import { LuPalette, LuVideo } from "react-icons/lu";

const tabs = [
  { id: "Graphic Designer", label: "Graphic Designer", icon: LuPalette },
  { id: "Cinematographer", label: "Cinematographer", icon: LuVideo },
];

const getContentTypeStyle = (contentType) => {
  if (!contentType)
    return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  const type = contentType.toLowerCase().trim();
  if (type.includes("reel")) {
    return "bg-pink-50 text-pink-650 border border-pink-200/50 dark:bg-pink-500/10 dark:text-pink-400 dark:border-pink-500/20";
  }
  if (type.includes("static") || type.includes("single")) {
    return "bg-sky-50 text-sky-650 border border-sky-200/50 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20";
  }
  if (type.includes("video")) {
    return "bg-violet-50 text-violet-650 border border-violet-200/50 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20";
  }
  if (type.includes("carousel") || type.includes("slider")) {
    return "bg-amber-50 text-amber-650 border border-amber-200/50 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20";
  }
  if (type.includes("story")) {
    return "bg-emerald-50 text-emerald-650 border border-emerald-200/50 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
  }
  if (type.includes("logo") || type.includes("brand")) {
    return "bg-indigo-50 text-indigo-650 border border-indigo-200/50 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20";
  }
  return "bg-slate-50 text-slate-655 border border-slate-200/50 dark:bg-slate-500/10 dark:text-slate-450 dark:border-slate-500/20";
};

const loggedTimeCache = new Map();
const calculateTotalLoggedTime = (report) => {
  if (!report || !report.tasks || !Array.isArray(report.tasks)) {
    return report?.timeSpentToday || "-";
  }
  const cacheKey = report._id || report.id;
  if (cacheKey && loggedTimeCache.has(cacheKey)) {
    return loggedTimeCache.get(cacheKey);
  }

  let totalMinutes = 0;
  report.tasks.forEach((t) => {
    if (!t.loggedTime) return;
    const timeStr = t.loggedTime.toLowerCase().trim();

    if (/^\d+(\.\d+)?$/.test(timeStr)) {
      totalMinutes += parseFloat(timeStr) * 60;
    } else {
      const hMatch = timeStr.match(/(\d+(\.\d+)?)\s*h/);
      const mMatch = timeStr.match(/(\d+)\s*m/);
      if (hMatch) totalMinutes += parseFloat(hMatch[1]) * 60;
      if (mMatch) totalMinutes += parseInt(mMatch[1], 10);
    }
  });

  if (totalMinutes === 0) {
    const res = report.timeSpentToday || "-";
    if (cacheKey) loggedTimeCache.set(cacheKey, res);
    return res;
  }

  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  const res = h > 0 && m > 0 ? `${h}h ${m}m` : h > 0 ? `${h}h` : `${m}m`;
  if (cacheKey) loggedTimeCache.set(cacheKey, res);
  return res;
};

const isTaskCompleted = (t) => {
  if (!t || !t.statusAtEod) return false;
  const s = t.statusAtEod.trim().toLowerCase();
  return s === "completed" || s === "in review" || s === "in-review" || s === "in_review";
};

const getTaskStatusMeta = (status) => {
  const raw = (status || "").trim();
  const s = raw.toLowerCase();
  if (s === "completed") {
    return {
      label: raw,
      badge:
        "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
      dot: "bg-emerald-500",
    };
  }
  if (s === "in review" || s === "in-review" || s === "in_review") {
    return {
      label: raw,
      badge:
        "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
      dot: "bg-purple-500",
    };
  }
  if (s === "in progress" || s === "inprogress" || s === "in-progress") {
    return {
      label: raw,
      badge:
        "bg-blue-100 text-blue-700 border-blue-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
      dot: "bg-blue-500 dark:bg-sky-400",
    };
  }
  if (s === "rejected" || s === "cancelled" || s === "delayed") {
    return {
      label: raw,
      badge:
        "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
      dot: "bg-rose-500",
    };
  }
  return {
    label: raw || "Pending",
    badge:
      "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-500",
  };
};

const isCinematographerUser = (user) => {
  if (!user) return false;
  const dept = (user.department || "").toLowerCase().trim();
  const role = (user.role || "").toLowerCase().trim();
  return (
    dept.includes("cinema") ||
    dept.includes("video") ||
    dept.includes("edit") ||
    dept.includes("shoot") ||
    dept.includes("camera") ||
    role.includes("cinema") ||
    role.includes("video") ||
    role.includes("edit") ||
    role.includes("shoot") ||
    role.includes("camera")
  );
};

const isGraphicDesignerUser = (user) => {
  if (!user) return false;
  const dept = (user.department || "").toLowerCase().trim();
  const role = (user.role || "").toLowerCase().trim();
  return (
    dept.includes("graphic") ||
    dept.includes("design") ||
    dept.includes("ui") ||
    dept.includes("ux") ||
    role.includes("graphic") ||
    role.includes("design")
  );
};

const isCarryForwardTask = (task, reportDate) => {
  if (!task || !reportDate) return false;
  const assignmentDateStr = task.assignedDate || task.assignedAt || task.startDate || task.createdAt;
  if (!assignmentDateStr) return false;
  return String(assignmentDateStr).slice(0, 10) < String(reportDate).slice(0, 10);
};

const AdminEodReports = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const { eodReports, loading: generalLoading } = useSelector(
    (state) => state.eodReports,
  );
  const { designerEodReports, loading: designerLoading } = useSelector(
    (state) => state.designerEodReports,
  );
  const { users: allUsers } = useSelector((state) => state.users || {});
  const { clients = [] } = useSelector((state) => state.clients || state.client || {});

  const [activeTab, setActiveTab] = useState(() => {
    const fromUrl = searchParams.get("tab");
    const fromStorage = sessionStorage.getItem("admin_eod_tab");
    const initial = fromUrl || fromStorage;
    if (initial === "Cinematographer" || initial === "Videographer") {
      return "Cinematographer";
    }
    return "Graphic Designer";
  });

  // Filters State with Debounced Search
  const [searchInput, setSearchInput] = useState(() => {
    return (
      searchParams.get("search") ||
      sessionStorage.getItem("admin_eod_search") ||
      ""
    );
  });
  const [searchQuery, setSearchQuery] = useState(searchInput);

  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 150);
    return () => clearTimeout(handler);
  }, [searchInput]);
  const [statusFilter, setStatusFilter] = useState(() => {
    return (
      searchParams.get("status") ||
      sessionStorage.getItem("admin_eod_status") ||
      "All"
    );
  });
  const [clientFilter, setClientFilter] = useState(() => {
    return (
      searchParams.get("client") ||
      sessionStorage.getItem("admin_eod_client") ||
      "All"
    );
  });
  const [userFilter, setUserFilter] = useState(() => {
    return (
      searchParams.get("user") ||
      sessionStorage.getItem("admin_eod_user") ||
      "All"
    );
  });
  const getLocalDateStr = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getYesterdayDateStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateStr(d);
  };

  const [selectedDate, setSelectedDate] = useState(() => {
    const fromUrl = searchParams.get("date");
    const fromStorage = sessionStorage.getItem("admin_eod_selectedDate");
    if (fromUrl !== null) return fromUrl;
    if (fromStorage !== null) return fromStorage;
    return getLocalDateStr();
  });
  const [currentPage, setCurrentPage] = useState(() => {
    const pageFromUrl = searchParams.get("page");
    const pageFromStorage = sessionStorage.getItem("admin_eod_page");
    return parseInt(pageFromUrl || pageFromStorage || "1", 10) || 1;
  });
  const [openViewModal, setOpenViewModal] = useState(false);
  const [openImportModal, setOpenImportModal] = useState(false);
  const [importPreviewData, setImportPreviewData] = useState([]);
  const [importFileName, setImportFileName] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, target: null });
  const [deleting, setDeleting] = useState(false);
  const itemsPerPage = 10;

  const isInitialMount = useRef(true);

  // Sync state changes to searchParams & sessionStorage
  useEffect(() => {
    const params = {};
    if (activeTab) params.tab = activeTab;
    if (searchQuery) params.search = searchQuery;
    if (statusFilter && statusFilter !== "All") params.status = statusFilter;
    if (clientFilter && clientFilter !== "All") params.client = clientFilter;
    if (userFilter && userFilter !== "All") params.user = userFilter;
    if (selectedDate) params.date = selectedDate;
    if (currentPage && currentPage > 1) params.page = currentPage.toString();

    setSearchParams(params, { replace: true });

    sessionStorage.setItem("admin_eod_tab", activeTab);
    sessionStorage.setItem("admin_eod_search", searchQuery);
    sessionStorage.setItem("admin_eod_status", statusFilter);
    sessionStorage.setItem("admin_eod_client", clientFilter);
    sessionStorage.setItem("admin_eod_user", userFilter);
    sessionStorage.setItem("admin_eod_selectedDate", selectedDate);
    sessionStorage.setItem("admin_eod_page", currentPage.toString());
  }, [
    activeTab,
    searchQuery,
    statusFilter,
    clientFilter,
    userFilter,
    selectedDate,
    currentPage,
    setSearchParams,
  ]);

  useEffect(() => {
    setSelectedIds([]);
    setUserFilter("All");
  }, [activeTab]);

  const handlePrevDay = () => {
    const base = selectedDate && selectedDate !== "all" ? new Date(selectedDate) : new Date();
    base.setDate(base.getDate() - 1);
    setSelectedDate(getLocalDateStr(base));
  };

  const handleNextDay = () => {
    const base = selectedDate && selectedDate !== "all" ? new Date(selectedDate) : new Date();
    base.setDate(base.getDate() + 1);
    setSelectedDate(getLocalDateStr(base));
  };

  const handleSetToday = () => {
    setSelectedDate(getLocalDateStr());
  };

  const handleSetYesterday = () => {
    setSelectedDate(getYesterdayDateStr());
  };

  const handleSetAllDate = () => {
    setSelectedDate("all");
  };

  // EXCEL EXPORT HANDLER
  const handleExportExcel = () => {
    const dataToExport =
      selectedIds.length > 0
        ? filteredReports.filter((r) => selectedIds.includes(r._id))
        : filteredReports;

    if (dataToExport.length === 0) {
      toast.error("No reports found to export");
      return;
    }

    const headers = [
      "Date",
      "Team Member",
      "Department",
      "Client Name",
      "Task Name",
      "Task Assigned by",
      "Total Completed Designs",
      "Pending Tasks",
      "Reason for Not Started",
      "Tomorrow Plan",
      "Total Time Spent",
      "Overall Status",
      "Last Submitted",
    ];

    const escapeCsv = (str) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = dataToExport.map((r) => {
      const dateStr = new Date(r.date).toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      });

      const member = r.user?.name || "Anonymous";
      const dept = r.user?.department || r.user?.role || activeTab || "-";

      const client = r.tasks
        ? [...new Set(r.tasks.map((t) => t.client).filter(Boolean))].join(", ")
        : r.clientName || "-";

      const taskName =
        r.tasks && Array.isArray(r.tasks)
          ? r.tasks
              .map((t) => `${t.title || ""}${t.contentType ? ` (${t.contentType})` : ""}`)
              .join("; ")
          : r.projectsWorkedOn || "-";

      const assignedBy =
        r.tasks && Array.isArray(r.tasks) && r.tasks[0]?.reviewedBy?.name
          ? [...new Set(r.tasks.map((t) => t.reviewedBy?.name).filter(Boolean))].join(", ")
          : "-";

      const completedDesigns = r.tasks
        ? `${r.tasks.filter(isTaskCompleted).length} / ${r.tasks.length}`
        : r.designCount || "-";

      const pendingTasks = r.tasks
        ? r.tasks.filter((t) => !isTaskCompleted(t)).map((t) => t.title).join("; ")
        : r.pendingTasks || "-";

      const reasonPending = r.tasks
        ? r.tasks.filter((t) => t.reason).map((t) => `${t.title}: ${t.reason}`).join("; ")
        : r.reasonForPending || "-";

      const tomorrowPlan = r.tomorrowPlan || "-";
      const timeSpent = calculateTotalLoggedTime(r);
      const overallStatus = r.overallStatus || "-";
      const lastSubmitted =
        r.updatedAt || r.createdAt
          ? new Date(r.updatedAt || r.createdAt).toLocaleString("en-US")
          : "-";

      return [
        escapeCsv(dateStr),
        escapeCsv(member),
        escapeCsv(dept),
        escapeCsv(client),
        escapeCsv(taskName),
        escapeCsv(assignedBy),
        escapeCsv(completedDesigns),
        escapeCsv(pendingTasks),
        escapeCsv(reasonPending),
        escapeCsv(tomorrowPlan),
        escapeCsv(timeSpent),
        escapeCsv(overallStatus),
        escapeCsv(lastSubmitted),
      ].join(",");
    });

    const csvContent =
      "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const fileName = `EOD_Reports_${activeTab.replace(/[^a-zA-Z0-9]/g, "_")}_${
      selectedDate || "All"
    }.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${dataToExport.length} reports successfully`);
  };

  // EXCEL / CSV SAMPLE TEMPLATE DOWNLOAD
  const handleDownloadSampleTemplate = () => {
    const headers = [
      "Date (YYYY-MM-DD)",
      "Team Member Name/Email",
      "Client Name",
      "Projects/Tasks Worked On",
      "Pending Tasks",
      "Reason for Not Started",
      "Tomorrow Plan",
      "Total Time Spent",
      "Overall Status (On Track/Completed/Delayed/Blocked)",
    ];
    const sampleRow = [
      getLocalDateStr(),
      "John Doe",
      "Acme Corp",
      "Landing Page UI Design",
      "None",
      "None",
      "Start Mobile Responsive layout",
      "4h 30m",
      "Completed",
    ];

    const escapeCsv = (str) => `"${String(str || "").replace(/"/g, '""')}"`;
    const csvContent =
      "\uFEFF" +
      [
        headers.map(escapeCsv).join(","),
        sampleRow.map(escapeCsv).join(","),
      ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "EOD_Report_Import_Template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // CSV FILE PARSER
  const parseCsvText = (text) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) return [];

    const parseRow = (line) => {
      const result = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"' || char === "'") {
          if (inQuotes && line[i + 1] === char) {
            current += char;
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === "," && !inQuotes) {
          result.push(current.trim());
          current = "";
        } else {
          current += char;
        }
      }
      result.push(current.trim());
      return result;
    };

    const parsedRows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseRow(lines[i]);
      if (cols.length >= 3 && cols.some((c) => c.length > 0)) {
        parsedRows.push({
          date: cols[0] || getLocalDateStr(),
          userIdentifier: cols[1] || "",
          clientName: cols[2] || "",
          projectsWorkedOn: cols[3] || "",
          pendingTasks: cols[4] || "None",
          reasonForPending: cols[5] || "None",
          tomorrowPlan: cols[6] || "",
          timeSpentToday: cols[7] || "0h",
          overallStatus: cols[8] || "Completed",
        });
      }
    }
    return parsedRows;
  };

  // FILE UPLOAD HANDLER
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const content = evt.target.result;
        const rows = parseCsvText(content);
        if (rows.length === 0) {
          toast.error("No valid data rows found in file");
          return;
        }
        setImportPreviewData(rows);
        setImportFileName(file.name);
      } catch (err) {
        toast.error("Failed to parse file: " + err.message);
      }
    };
    reader.readAsText(file);
  };

  // IMPORT EXECUTION
  const handleExecuteImport = async () => {
    if (!importPreviewData || importPreviewData.length === 0) {
      toast.error("No rows to import");
      return;
    }

    setIsImporting(true);
    let successCount = 0;
    let failCount = 0;

    for (const item of importPreviewData) {
      try {
        const matchedUser = (allUsers || []).find(
          (u) =>
            (u.name &&
              u.name.toLowerCase() === item.userIdentifier.toLowerCase()) ||
            (u.email &&
              u.email.toLowerCase() === item.userIdentifier.toLowerCase()),
        );

        const payload = {
          date: item.date || getLocalDateStr(),
          clientName: item.clientName,
          projectsWorkedOn: item.projectsWorkedOn,
          pendingTasks: item.pendingTasks,
          reasonForPending: item.reasonForPending,
          tomorrowPlan: item.tomorrowPlan,
          timeSpentToday: item.timeSpentToday,
          overallStatus: item.overallStatus || "Completed",
        };

        if (matchedUser) {
          payload.user = matchedUser._id || matchedUser.id;
        }

        await dispatch(createEodReport(payload)).unwrap();
        successCount++;
      } catch (err) {
        console.error("Row import failed:", item, err);
        failCount++;
      }
    }

    setIsImporting(false);
    setOpenImportModal(false);
    setImportPreviewData([]);
    setImportFileName("");

    dispatch(getEodReports());
    dispatch(getDesignerEodReports());

    if (successCount > 0) {
      toast.success(`Successfully imported ${successCount} EOD reports!`);
    }
    if (failCount > 0) {
      toast.error(`${failCount} records failed to import`);
    }
  };

  const clientsMap = useMemo(() => {
    const map = new Map();
    (clients || []).forEach((c) => {
      if (!c) return;
      if (c._id) map.set(c._id.toString(), c);
      if (c.id) map.set(c.id.toString(), c);
      if (c.companyName) {
        map.set(c.companyName.trim().toLowerCase(), c);
        map.set(c.companyName.trim(), c);
      }
    });
    return map;
  }, [clients]);

  const getClientObject = useCallback(
    (clientNameOrObj) => {
      if (!clientNameOrObj) return null;
      if (typeof clientNameOrObj === "object" && clientNameOrObj.companyName) {
        return clientNameOrObj;
      }
      const nameStr =
        typeof clientNameOrObj === "string" ? clientNameOrObj.trim() : "";
      if (
        !nameStr ||
        nameStr === "-" ||
        nameStr === "—" ||
        nameStr.toLowerCase() === "none"
      )
        return null;

      const matched =
        clientsMap.get(nameStr) || clientsMap.get(nameStr.toLowerCase());
      if (matched) return matched;
      return { companyName: nameStr };
    },
    [clientsMap],
  );

  useEffect(() => {
    dispatch(getEodReports());
    dispatch(getDesignerEodReports());
    if (!allUsers || allUsers.length === 0) dispatch(getUsers());
    if (!clients || clients.length === 0) dispatch(getClients());
  }, [dispatch]);

  // Group reports by User Department (Graphic Designer and Cinematographer) with pre-normalization
  const groupedDepartments = useMemo(() => {
    const groups = {
      "Graphic Designer": [],
      "Cinematographer": [],
    };

    const allDesigner = designerEodReports || [];
    const allGeneral = eodReports || [];
    const isCinematographer = isCinematographerUser;

    const normalizeReport = (report) => {
      const dateStr = report.date ? String(report.date).slice(0, 10) : "";

      const clientSet = new Set();
      const clientNames = [];
      if (report.tasks && Array.isArray(report.tasks)) {
        report.tasks.forEach((t) => {
          if (t.client) {
            const ct = t.client.trim();
            clientSet.add(ct);
            clientNames.push(ct);
          }
        });
      } else if (report.clientName) {
        report.clientName.split(/[,;\n]+/).forEach((c) => {
          const ct = c.trim();
          if (ct) {
            clientSet.add(ct);
            clientNames.push(ct);
          }
        });
      }

      let taskText = "";
      if (report.tasks && Array.isArray(report.tasks)) {
        taskText = report.tasks.map((t) => `${t.title || ""} ${t.project || ""}`).join(" ");
      } else {
        taskText = report.projectsWorkedOn || "";
      }

      const userName = report.user?.name || "";
      const searchTarget = `${clientNames.join(" ")} ${taskText} ${userName}`.toLowerCase();
      const userId = (report.user?._id || report.user?.id || report.user?.name || "").toString();

      return {
        ...report,
        _dateStr: dateStr,
        _clientSet: clientSet,
        _clientList: clientNames,
        _searchTarget: searchTarget,
        _userId: userId,
        _userNameLower: userName.toLowerCase(),
      };
    };

    // 1. Process reports with task lists (designerEodReports)
    allDesigner.forEach((report) => {
      const norm = normalizeReport(report);
      if (isCinematographer(report.user)) {
        groups["Cinematographer"].push(norm);
      } else {
        groups["Graphic Designer"].push(norm);
      }
    });

    // 2. Process general reports
    allGeneral.forEach((report) => {
      const norm = normalizeReport(report);
      if (isCinematographer(report.user)) {
        groups["Cinematographer"].push(norm);
      } else {
        groups["Graphic Designer"].push(norm);
      }
    });

    groups["Graphic Designer"].sort(
      (a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt)
    );
    groups["Cinematographer"].sort(
      (a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt)
    );

    return groups;
  }, [eodReports, designerEodReports]);

  // Extract unique clients based on the active tab's reports
  const uniqueClients = useMemo(() => {
    const reports = groupedDepartments[activeTab] || [];
    const clientsSet = new Set();
    reports.forEach((report) => {
      if (report._clientList) {
        report._clientList.forEach((c) => clientsSet.add(c));
      }
    });
    return Array.from(clientsSet).sort();
  }, [groupedDepartments, activeTab]);

  // Extract unique users in active tab
  const uniqueDepartmentUsers = useMemo(() => {
    const userMap = new Map();

    // 1. From all registered users matching department
    if (Array.isArray(allUsers)) {
      allUsers.forEach((u) => {
        const uId = (u._id || u.id || u.name || "").toString();
        if (!uId || !u.name) return;

        const isMatch =
          activeTab === "Cinematographer"
            ? isCinematographerUser(u)
            : isGraphicDesignerUser(u);

        if (isMatch) {
          userMap.set(uId, { id: uId, name: u.name });
        }
      });
    }

    // 2. Also check active reports in case user is in report
    const reports = groupedDepartments[activeTab] || [];
    reports.forEach((r) => {
      if (r.user && r.user.name) {
        const uId = (r.user._id || r.user.id || r.user.name).toString();
        if (!userMap.has(uId)) {
          userMap.set(uId, { id: uId, name: r.user.name });
        }
      }
    });

    return Array.from(userMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allUsers, groupedDepartments, activeTab]);

  const userFilterLabel = useMemo(() => {
    if (activeTab === "Cinematographer") return "All Cinematographers";
    return "All Designers";
  }, [activeTab]);

  // Ultra-fast filter using pre-normalized properties
  const applyFilters = useCallback(
    (reportsList) => {
      if (!reportsList || !Array.isArray(reportsList)) return [];
      const searchLower = searchQuery.trim().toLowerCase();
      const hasSearch = searchLower.length > 0;
      const hasStatus = statusFilter !== "All";
      const hasUser = userFilter !== "All";
      const userFilterLower = userFilter.toLowerCase();
      const hasClient = clientFilter !== "All";
      const hasDate = selectedDate && selectedDate !== "all";

      return reportsList.filter((report) => {
        if (hasDate && report._dateStr !== selectedDate) return false;
        if (hasStatus && report.overallStatus !== statusFilter) return false;
        if (
          hasUser &&
          report._userId !== userFilter &&
          report._userNameLower !== userFilterLower
        )
          return false;
        if (hasClient && !report._clientSet?.has(clientFilter)) return false;
        if (hasSearch && !report._searchTarget?.includes(searchLower))
          return false;
        return true;
      });
    },
    [searchQuery, statusFilter, clientFilter, userFilter, selectedDate],
  );

  // Filter reports of active department
  const filteredReports = useMemo(() => {
    const reports = groupedDepartments[activeTab] || [];
    return applyFilters(reports);
  }, [groupedDepartments, activeTab, applyFilters]);

  // Dynamic department counts based on active date/status/search filters
  const departmentCounts = useMemo(() => {
    return {
      "Graphic Designer": applyFilters(
        groupedDepartments["Graphic Designer"] || [],
      ).length,
      Cinematographer: applyFilters(groupedDepartments["Cinematographer"] || [])
        .length,
    };
  }, [groupedDepartments, applyFilters]);

  // Total registered users count in active department from users database
  const totalUsersCount = useMemo(() => {
    const userSet = new Set();

    if (Array.isArray(allUsers) && allUsers.length > 0) {
      allUsers.forEach((u) => {
        const uKey = (u._id || u.id || u.email || u.name || "").toString();
        if (!uKey) return;

        const isMatch =
          activeTab === "Cinematographer"
            ? isCinematographerUser(u)
            : isGraphicDesignerUser(u);

        if (isMatch) {
          userSet.add(uKey);
        }
      });
      return userSet.size;
    }

    // Fallback if allUsers array is not yet populated
    const deptReports = groupedDepartments[activeTab] || [];
    deptReports.forEach((r) => {
      const uKey = (r.user?._id || r.user?.id || r.user?.name || r.user || "").toString();
      if (uKey) userSet.add(uKey);
    });

    return userSet.size;
  }, [allUsers, groupedDepartments, activeTab]);

  // Dynamic department user label (e.g. Total Designers, Total Cinematographers)
  const totalUsersLabel = useMemo(() => {
    if (activeTab === "Cinematographer") return "Total Cinematographers";
    return "Total Designers";
  }, [activeTab]);

  // Pagination Logic
  const totalPages = Math.ceil(filteredReports.length / itemsPerPage);
  const currentReports = useMemo(() => {
    return filteredReports.slice(
      (currentPage - 1) * itemsPerPage,
      currentPage * itemsPerPage,
    );
  }, [filteredReports, currentPage, itemsPerPage]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    setCurrentPage(1);
  }, [activeTab, searchQuery, statusFilter, clientFilter, userFilter, selectedDate]);

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 text-emerald-600 border border-emerald-200/50 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
      case "On Track":
      case "In Progress":
        return "bg-blue-50 text-blue-650 border border-blue-200/50 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20";
      case "Delayed":
        return "bg-rose-50 text-rose-600 border border-rose-200/50 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20";
      case "Blocked":
        return "bg-amber-50 text-amber-600 border border-amber-200/50 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20";
      default:
        return "bg-slate-50 text-slate-655 border border-slate-200/50 dark:bg-slate-500/10 dark:text-slate-450 dark:border-slate-500/20";
    }
  };

  const getStatusDotStyle = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-500";
      case "On Track":
      case "In Progress":
        return "bg-blue-500";
      case "Delayed":
        return "bg-rose-500";
      case "Blocked":
        return "bg-amber-500";
      default:
        return "bg-slate-400";
    }
  };

  const handleView = (report) => {
    setSelectedReport(report);
    setOpenViewModal(true);
  };

  const handleDelete = (report) => {
    setDeleteConfirm({ show: true, target: report });
  };

  const confirmDeleteAction = async () => {
    setDeleting(true);
    try {
      if (deleteConfirm.target === "bulk") {
        const designerIdsSet = new Set((designerEodReports || []).map((r) => r._id));
        await Promise.all(
          selectedIds.map((id) => {
            if (designerIdsSet.has(id)) {
              return dispatch(deleteDesignerEodReport({ id, silent: true })).unwrap();
            } else {
              return dispatch(deleteEodReport({ id, silent: true })).unwrap();
            }
          })
        );
        toast.success("EOD Reports deleted successfully");
        setSelectedIds([]);
      } else if (deleteConfirm.target) {
        const targetReport = deleteConfirm.target;
        const id = targetReport._id;
        const isDesigner =
          (designerEodReports || []).some((r) => r._id === id) ||
          targetReport.tasks !== undefined;

        if (isDesigner) {
          await dispatch(deleteDesignerEodReport(id)).unwrap();
        } else {
          await dispatch(deleteEodReport(id)).unwrap();
        }
        setSelectedIds((prev) => prev.filter((item) => item !== id));
      }
      setDeleteConfirm({ show: false, target: null });
    } catch (err) {
      console.error("Deletion failed:", err);
    } finally {
      setDeleting(false);
    }
  };
  const loading =
    (designerLoading || generalLoading) &&
    (!eodReports || eodReports.length === 0) &&
    (!designerEodReports || designerEodReports.length === 0);
  const totalColumnsCount = 13;

  return (
    <div className="min-h-screen py-6 transition-colors duration-300">
      <div className="max-w-8xl mx-auto">
        
        {/* HEADER SECTION (Tabs & Date Navigation) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-6">
          {/* Left: Department Tabs (Graphic Designer & Cinematographer) */}
          <div className="flex items-center">
            <div className="flex items-center bg-slate-100/80 dark:bg-slate-900/80 p-1 rounded-2xl border border-slate-200/60 dark:border-slate-800/80 shadow-xs">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const count = departmentCounts[tab.id] || 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setClientFilter("All");
                      setUserFilter("All");
                    }}
                    className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none h-[38px] ${
                      isActive
                        ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm font-extrabold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <Icon
                      size={14}
                      className={
                        isActive
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-slate-400 dark:text-slate-500"
                      }
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                        isActive
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                          : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>


          {/* Right: Date Navigation Filter (Reference Image Style) */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-900/50 p-1.5 rounded-2xl border border-slate-200/50 dark:border-slate-800/80 w-full sm:w-auto">
            {/* Today Button */}
            <button
              type="button"
              onClick={handleSetToday}
              className={`px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer h-[38px] ${
                selectedDate === getLocalDateStr()
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Today
            </button>

            {/* Yesterday Button */}
            <button
              type="button"
              onClick={handleSetYesterday}
              className={`px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer h-[38px] ${
                selectedDate === getYesterdayDateStr()
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Yesterday
            </button>

            {/* All Date Button */}
            <button
              type="button"
              onClick={handleSetAllDate}
              className={`px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer h-[38px] ${
                !selectedDate || selectedDate === "all"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              All Date
            </button>

            {/* Date Picker Button */}
            <div className="relative">
              <button 
                type="button"
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-750 rounded-xl flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 shadow-xs cursor-pointer h-[38px]"
              >
                <FiCalendar className="text-emerald-500 dark:text-emerald-400" size={14} />
                <span>
                  {selectedDate && selectedDate !== "all"
                    ? new Date(selectedDate).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "Select Date"}
                </span>
                <FiChevronDown className="text-slate-400 dark:text-slate-500" size={12} />
              </button>
              <input
                type="date"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                value={selectedDate && selectedDate !== "all" ? selectedDate : ""}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
              />
            </div>

            {/* Prev / Next buttons group */}
            <div className="flex items-center bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-750 rounded-xl overflow-hidden divide-x divide-slate-200 dark:divide-slate-750 shadow-xs h-[38px]">
              <button
                type="button"
                onClick={handlePrevDay}
                className="px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-355 cursor-pointer transition-all active:scale-95"
              >
                <FiChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={handleNextDay}
                className="px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-355 cursor-pointer transition-all active:scale-95"
              >
                <FiChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* METRICS CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
          {/* Card 1: Registered Users */}
          <div
            onClick={() => setUserFilter("All")}
            className={`p-3.5 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-600 text-white flex flex-col justify-between shadow-md shadow-indigo-500/20 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer ${
              userFilter !== "All" ? "ring-2 ring-indigo-300 ring-offset-2 dark:ring-offset-slate-900" : ""
            }`}
            title={`Click to show all ${totalUsersLabel.toLowerCase()}`}
          >
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider text-left">
                {totalUsersLabel}
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
                <FiUsers size={14} />
              </div>
            </div>
            <span className="text-2xl font-black text-white text-left mt-2 tabular-nums">
              {totalUsersCount}
            </span>
          </div>

          {/* Card 2: Total Reports */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-600 text-white flex flex-col justify-between shadow-md shadow-cyan-500/20 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider text-left">
                Total Reports
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
                <FiFile size={14} />
              </div>
            </div>
            <span className="text-2xl font-black text-white text-left mt-2 tabular-nums">
              {filteredReports.length}
            </span>
          </div>

          {/* Card 3: Completed */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 text-white flex flex-col justify-between shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider text-left">
                Completed
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
                <FiCheckCircle size={14} />
              </div>
            </div>
            <span className="text-2xl font-black text-white text-left mt-2 tabular-nums">
              {
                filteredReports.filter((r) => r.overallStatus === "Completed")
                  .length
              }
            </span>
          </div>

          {/* Card 4: Active / On Track */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 text-white flex flex-col justify-between shadow-md shadow-blue-500/20 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider text-left">
                Active / On Track
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
                <FiActivity size={14} />
              </div>
            </div>
            <span className="text-2xl font-black text-white text-left mt-2 tabular-nums">
              {
                filteredReports.filter(
                  (r) =>
                    r.overallStatus === "On Track" ||
                    r.overallStatus === "In Progress",
                ).length
              }
            </span>
          </div>

          {/* Card 5: Delayed / Blocked */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-500 via-red-500 to-orange-500 text-white flex flex-col justify-between shadow-md shadow-rose-500/20 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider text-left">
                Delayed / Blocked
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
                <FiAlertCircle size={14} />
              </div>
            </div>
            <span className="text-2xl font-black text-white text-left mt-2 tabular-nums">
              {
                filteredReports.filter(
                  (r) =>
                    r.overallStatus === "Delayed" ||
                    r.overallStatus === "Blocked",
                ).length
              }
            </span>
          </div>
        </div>

        {/* FILTER BAR */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 mb-6 flex flex-col xl:flex-row gap-4 justify-between items-center transition-colors border border-slate-100 dark:border-slate-700/40">
          {/* SEARCH */}
          <div className="relative w-full xl:max-w-md">
            <input
              type="text"
              placeholder="Search by teammate, client, project, or task..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto justify-end">
            {/* TEAM MEMBER / DESIGNER FILTER */}
            <div className="relative w-full sm:w-auto">
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="w-full pl-4 pr-10 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all cursor-pointer appearance-none min-w-[160px] bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23475569%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[position:right_0.75rem_center] bg-[length:0.85em_0.85em]"
              >
                <option value="All">{userFilterLabel}</option>
                {uniqueDepartmentUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            {/* STATUS FILTER */}
            <div className="relative w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full pl-4 pr-10 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all cursor-pointer appearance-none min-w-[150px] bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23475569%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[position:right_0.75rem_center] bg-[length:0.85em_0.85em]"
              >
                <option value="All">All Statuses</option>
                <option value="On Track">On Track</option>
                <option value="Completed">Completed</option>
                <option value="Delayed">Delayed</option>
              </select>
            </div>

            {/* CLIENT FILTER */}
            <div className="relative w-full sm:w-auto">
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="w-full pl-4 pr-10 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all cursor-pointer appearance-none min-w-[150px] bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23475569%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[position:right_0.75rem_center] bg-[length:0.85em_0.85em]"
              >
                <option value="All">All Clients</option>
                {uniqueClients.map((client) => (
                  <option key={client} value={client}>
                    {client}
                  </option>
                ))}
              </select>
            </div>

            {/* EXCEL IMPORT / EXPORT BUTTONS */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setImportPreviewData([]);
                  setImportFileName("");
                  setOpenImportModal(true);
                }}
                className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95 flex-1 sm:flex-initial h-[38px]"
                title="Import Reports from Excel / CSV"
              >
                <FiUpload className="text-blue-500 dark:text-blue-400" size={13} />
                <span>Import Excel</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95 flex-1 sm:flex-initial h-[38px]"
                title="Export filtered reports to Excel / CSV"
              >
                <FiDownload size={13} />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* TABLE SECTION */}
        <div className="bg-white dark:bg-[#111827] shadow-sm overflow-hidden transition-colors rounded-xl border border-slate-200/80 dark:border-slate-800">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-290px)] custom-scrollbar">
            <table className="w-full text-left border-collapse border border-slate-200 dark:border-slate-850 [&_th]:border [&_th]:border-slate-200 [&_th]:dark:border-slate-850 [&_td]:border [&_td]:border-slate-200 [&_td]:dark:border-slate-850 text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 dark:bg-[#0f172a] shadow-2xs">
                  <th className="px-2.5 py-2 text-center w-10 min-w-[40px]">
                    <input
                      type="checkbox"
                      checked={
                        currentReports.length > 0 &&
                        currentReports.every((r) => selectedIds.includes(r._id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          const pageIds = currentReports.map((r) => r._id);
                          setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                        } else {
                          const pageIds = currentReports.map((r) => r._id);
                          setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                        }
                      }}
                      className="rounded border-slate-350 dark:border-slate-700 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer transition-all"
                    />
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap min-w-[92px]">
                    Date
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap min-w-[130px]">
                    Team Member
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap min-w-[310px]">
                    Task Details (Task • Status • Client • Assigned By)
                  </th>

                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap">
                    {activeTab === "Cinematographer" ? "Completed" : "Completed"}
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap min-w-[140px]">
                    Pending Tasks
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap">
                    Reason
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap min-w-[180px]">
                    Tomorrow Plan
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap">
                    Time Spent
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-3 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap">
                    Submitted
                  </th>
                  <th className="px-2.5 py-2 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={`eod-skel-${idx}`}>
                      <td className="px-4 py-3 text-center w-12">
                        <div className="skel w-3.5 h-3.5 rounded mx-auto" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-3 w-20 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <div className="skel w-7 h-7 rounded-full shrink-0" />
                          <div className="space-y-1.5 flex-1">
                            <div className="skel h-3 w-24 rounded" />
                            <div className="skel h-2 w-16 rounded" />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 min-w-[380px]">
                        <div className="space-y-1.5">
                          <div className="skel h-8 w-full rounded-lg" />
                          <div className="skel h-8 w-full rounded-lg" />
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-3 w-10 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-3 w-28 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-3 w-20 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-3 w-40 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-6 w-14 rounded-lg" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="skel h-5 w-20 rounded" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="space-y-1">
                          <div className="skel h-3 w-20 rounded" />
                          <div className="skel h-2.5 w-14 rounded" />
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <div className="skel w-7 h-7 rounded-lg" />
                          <div className="skel w-7 h-7 rounded-lg" />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : currentReports.length === 0 ? (
                  <tr>
                    <td
                      colSpan={totalColumnsCount}
                      className="text-center py-16"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-10 h-10 rounded-full bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center border border-slate-100 dark:border-slate-800">
                          <FiFile
                            className="text-slate-400 dark:text-slate-500"
                            size={16}
                          />
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 font-medium text-xs mt-2">
                          No reports found.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  currentReports.map((report) => (
                    <tr
                      key={report._id}
                      className={`transition-colors group no-hover-row ${
                        report.overallStatus?.trim() === "On Track"
                          ? "bg-yellow-300 dark:bg-yellow-600"
                          : report.overallStatus?.trim() === "Completed"
                            ? "bg-emerald-200 dark:bg-emerald-600"
                            : report.overallStatus?.trim() === "Delayed"
                              ? "bg-rose-200 dark:bg-rose-200"
                              : ""
                      }`}
                    >
                      {/* CHECKBOX */}
                      <td className="px-2.5 py-2 text-center w-10 min-w-[40px]">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(report._id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) => [...prev, report._id]);
                            } else {
                              setSelectedIds((prev) => prev.filter((id) => id !== report._id));
                            }
                          }}
                          className="rounded border-slate-350 dark:border-slate-700 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer transition-all"
                        />
                      </td>

                      {/* DATE */}
                      <td className="px-3 py-2 whitespace-nowrap">
                        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          {new Date(report.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "2-digit",
                            year: "numeric",
                          })}
                        </p>
                      </td>

                      {/* TEAM MEMBER */}
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2 min-w-[130px]">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-indigo-650 flex items-center justify-center text-white text-[9.5px] font-bold shadow-sm shrink-0 overflow-hidden">
                            {report.user?.profile?.profileImage?.url ? (
                              <img
                                src={report.user.profile.profileImage.url}
                                alt={report.user?.name || "User"}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              report.user?.name?.charAt(0) || "U"
                            )}
                          </div>
                          <div className="min-w-0 flex flex-col">
                            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate text-left">
                              {report.user?.name || "Anonymous"}
                            </p>
                            <p className="text-[8.5px] text-slate-450 dark:text-slate-500 uppercase tracking-wider font-bold truncate mt-0.5 text-left">
                              {report.user?.department ||
                                report.user?.role ||
                                "Team"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* TASK DETAILS: TASK NAME + CONTENT TYPE + STATUS + CLIENT + SM EXECUTIVE */}
                      <td className="px-3 py-2 text-left min-w-[310px] max-w-[420px]">
                        {report.tasks && Array.isArray(report.tasks) && report.tasks.length > 0 ? (
                          <div className="flex flex-col gap-1.5">
                            {report.tasks.map((t, idx) => {
                              const clientObj = getClientObject(t.client);
                              const reviewer =
                                t.reviewedBy ||
                                report.tasks.find((x) => x.reviewedBy)?.reviewedBy;
                              const taskStatus = t.statusAtEod || t.status;
                              const statusMeta = getTaskStatusMeta(taskStatus);

                              return (
                                <div
                                  key={idx}
                                  className="group flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg bg-slate-50/70 hover:bg-slate-100/90 dark:bg-slate-800/40 dark:hover:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 transition-all shadow-2xs"
                                >
                                  {/* Left: Task Name + CF + Content Type */}
                                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                    <span
                                      className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate"
                                      title={t.title}
                                    >
                                      {t.title || "-"}
                                    </span>
                                    {isCarryForwardTask(t, report.date) && (
                                      <span
                                        className="px-1 py-[1px] border border-amber-300 dark:border-amber-600/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 rounded text-[9px] font-bold shrink-0"
                                        title="Carry Forward"
                                      >
                                        CF
                                      </span>
                                    )}
                                    {t.contentType && (
                                      <span
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider shrink-0 ${getContentTypeStyle(t.contentType)}`}
                                      >
                                        {t.contentType}
                                      </span>
                                    )}
                                  </div>

                                  {/* Task Status Pill */}
                                  {taskStatus && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border whitespace-nowrap shrink-0 ${statusMeta.badge}`}
                                      title={`Status: ${statusMeta.label}`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dot}`} />
                                      <span>{statusMeta.label}</span>
                                    </span>
                                  )}

                                  {/* Middle: Client Name Badge */}
                                  <div className="shrink-0">
                                    {clientObj ? (
                                      <ClientBadge client={clientObj} size="sm" />
                                    ) : t.client ? (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {t.client}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </div>

                                  {/* Right: Social Media Executive */}
                                  <div className="shrink-0 flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-700/70">
                                    {reviewer ? (
                                      <div
                                        className="flex items-center gap-1.5"
                                        title={`Social Media Executive: ${reviewer.name || "Assigned"}`}
                                      >
                                        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-[8px] font-bold shadow-2xs shrink-0 overflow-hidden">
                                          {reviewer.profile?.profileImage?.url ? (
                                            <img
                                              src={reviewer.profile.profileImage.url}
                                              alt={reviewer.name || "User"}
                                              loading="lazy"
                                              className="w-full h-full object-cover"
                                            />
                                          ) : (
                                            (reviewer.name || "U").charAt(0).toUpperCase()
                                          )}
                                        </div>
                                        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[85px]">
                                          {reviewer.name}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 italic">No SM</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : report.projectsWorkedOn || report.clientName ? (
                          <div className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                            <span
                              className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate flex-1"
                              title={report.projectsWorkedOn}
                            >
                              {report.projectsWorkedOn || "-"}
                            </span>
                            {report.clientName && (
                              <div className="shrink-0">
                                {getClientObject(report.clientName) ? (
                                  <ClientBadge client={getClientObject(report.clientName)} size="sm" />
                                ) : (
                                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    {report.clientName}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      {/* COMPLETED DESIGNS / TASKS */}
                      <td className="px-3 py-2 text-left whitespace-nowrap">
                        <span className="text-slate-655 dark:text-slate-400 text-[11px] font-semibold tabular-nums">
                          {report.tasks
                            ? `${report.tasks.filter(isTaskCompleted).length} / ${report.tasks.length}`
                            : report.designCount || "-"}
                        </span>
                      </td>

                      {/* PENDING TASKS */}
                      <td
                        className="px-3 py-2 min-w-[140px] max-w-[180px] truncate text-left text-[11px] text-slate-700 dark:text-slate-355"
                        title={
                          report.tasks
                            ? report.tasks
                                .filter((t) => !isTaskCompleted(t))
                                .map((t) => t.title)
                                .join(", ")
                            : report.pendingTasks
                        }
                      >
                        {report.tasks
                          ? report.tasks
                              .filter((t) => !isTaskCompleted(t))
                              .map((t) => t.title)
                              .join(", ") || "None"
                          : report.pendingTasks || "-"}
                      </td>

                      {/* REASON FOR PENDING */}
                      <td
                        className="px-3 py-2 max-w-[130px] truncate text-left text-[11px] text-slate-500 dark:text-slate-400"
                        title={
                          report.tasks
                            ? report.tasks
                                .filter((t) => t.reason)
                                .map((t) => `${t.title}: ${t.reason}`)
                                .join(" | ")
                            : report.reasonForPending
                        }
                      >
                        {report.tasks
                          ? report.tasks
                              .filter((t) => t.reason)
                              .map((t) => `${t.title}: ${t.reason}`)
                              .join(" | ") || "None"
                          : report.reasonForPending || "-"}
                      </td>

                      {/* TOMORROW PLAN */}
                      <td
                        className="px-3 py-2 min-w-[180px] max-w-[230px] truncate text-left text-[11px] text-slate-500 dark:text-slate-400"
                        title={report.tomorrowPlan}
                      >
                        {report.tomorrowPlan || "-"}
                      </td>

                      {/* TOTAL TIME SPENT */}
                      <td className="px-3 py-2 text-left whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-black bg-violet-50 text-violet-700 border border-violet-200/50 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20 tabular-nums">
                          {calculateTotalLoggedTime(report)}
                        </span>
                      </td>

                      {/* OVERALL STATUS */}
                      <td className="px-3 py-2 whitespace-nowrap">
                        {report.overallStatus ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[9.5px] font-bold ${getStatusBadgeStyle(report.overallStatus)}`}
                          >
                            <span
                              className={`w-1 h-1 rounded-full mr-1 ${getStatusDotStyle(report.overallStatus)}`}
                            ></span>
                            {report.overallStatus}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            —
                          </span>
                        )}
                      </td>

                      {/* LAST SUBMITTED */}
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        <p className="text-[11px] font-semibold text-slate-605 dark:text-slate-350">
                          {report.updatedAt || report.createdAt ? (
                            <>
                              <span className="block">
                                {new Date(report.updatedAt || report.createdAt).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "2-digit",
                                  year: "numeric",
                                })}
                              </span>
                              <span className="block text-[9.5px] text-slate-400 dark:text-slate-500 mt-0.5 font-normal">
                                {new Date(report.updatedAt || report.createdAt).toLocaleTimeString("en-US", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  hour12: true,
                                })}
                              </span>
                            </>
                          ) : (
                            "-"
                          )}
                        </p>
                      </td>

                      {/* ACTIONS */}
                      <td className="px-2.5 py-2 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleView(report)}
                            title="View Details"
                            className="w-7 h-7 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition-all cursor-pointer"
                          >
                            <FiEye size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(report)}
                            title="Delete Report"
                            className="w-7 h-7 rounded-lg bg-transparent hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-400 hover:text-rose-600 dark:hover:text-rose-450 flex items-center justify-center transition-all cursor-pointer"
                          >
                            <FiTrash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          {!loading && filteredReports.length > itemsPerPage && (
            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Showing{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {(currentPage - 1) * itemsPerPage + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {Math.min(currentPage * itemsPerPage, filteredReports.length)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {filteredReports.length}
                </span>{" "}
                entries
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <FiChevronLeft size={14} />
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const page = idx + 1;
                    if (
                      page === 1 ||
                      page === totalPages ||
                      (page >= currentPage - 1 && page <= currentPage + 1)
                    ) {
                      return (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`min-w-[24px] h-6 px-1.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                            currentPage === page
                              ? "bg-blue-650 text-white"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {page}
                        </button>
                      );
                    } else if (
                      page === currentPage - 2 ||
                      page === currentPage + 2
                    ) {
                      return (
                        <span
                          key={page}
                          className="px-1 text-[11px] text-slate-400"
                        >
                          ...
                        </span>
                      );
                    }
                    return null;
                  })}
                </div>

                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  className="p-1 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <FiChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* DETAILS VIEW MODAL */}
        {openViewModal && selectedReport && (
          <div className="fixed inset-0 bg-slate-900/60 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white dark:bg-slate-800 w-full max-w-[640px] rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
              {/* HEADER */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-700/50 bg-slate-50/50 dark:bg-slate-800/50">
                <div className="text-left">
                  <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">
                    {selectedReport.tasks ? (activeTab === "Cinematographer" ? "Cinematographer " : "Graphic Designer ") : ""}EOD Report
                    Details
                  </h2>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold mt-0.5 flex items-center gap-1">
                    <FiCalendar size={11} />
                    Submitted on{" "}
                    {new Date(selectedReport.date).toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "short",
                      day: "2-digit",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <button
                  onClick={() => setOpenViewModal(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <FiX size={16} />
                </button>
              </div>

              {/* DETAILS CONTENT */}
              <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar text-left">
                {/* User Card */}
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/30 border border-slate-200/50 dark:border-slate-800/60">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-650 flex items-center justify-center text-white text-xs font-bold shadow-sm shrink-0 overflow-hidden">
                    {selectedReport.user?.profile?.profileImage?.url ? (
                      <img
                        src={selectedReport.user.profile.profileImage.url}
                        alt={selectedReport.user?.name || "User"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      selectedReport.user?.name?.charAt(0) || "U"
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-855 dark:text-slate-100">
                      {selectedReport.user?.name || "Anonymous Member"}
                    </p>
                    <p className="text-[10px] text-slate-450 dark:text-slate-500 uppercase tracking-widest font-bold mt-0.5">
                      {selectedReport.user?.department || "Team Member"} •{" "}
                      {selectedReport.user?.email || ""}
                    </p>
                  </div>
                </div>

                {selectedReport.tasks && selectedReport.tasks.length > 0 ? (
                  /* GRAPHIC DESIGNER BREAKDOWN */
                  <div className="space-y-4">
                    {/* Visual Stats */}
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/30 border border-slate-200/50 dark:border-slate-800/60 grid grid-cols-3 gap-4 text-center">
                      <div>
                        <span className="text-[9px] font-black text-slate-450 uppercase tracking-wider block">
                          Completed
                        </span>
                        <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-450">
                          {
                            selectedReport.tasks.filter(isTaskCompleted).length
                          }
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-black text-slate-450 uppercase tracking-wider block">
                          Pending
                        </span>
                        <span className="text-sm font-extrabold text-amber-600 dark:text-amber-450">
                          {
                            selectedReport.tasks.filter(
                              (t) =>
                                !isTaskCompleted(t) &&
                                t.statusAtEod !== "Rejected",
                            ).length
                          }
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-black text-slate-450 uppercase tracking-wider block">
                          Rejected
                        </span>
                        <span className="text-sm font-extrabold text-rose-600 dark:text-rose-450">
                          {
                            selectedReport.tasks.filter(
                              (t) => t.statusAtEod === "Rejected",
                            ).length
                          }
                        </span>
                      </div>
                    </div>

                    {/* Task List */}
                    <div className="space-y-2">
                      <span className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest block">
                        Logged Tasks
                      </span>
                      <div className="space-y-3">
                        {selectedReport.tasks.map((task, idx) => (
                          <div
                            key={idx}
                            className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 relative overflow-hidden"
                          >
                            <div
                              className={`absolute top-0 left-0 bottom-0 w-1 ${
                                isTaskCompleted(task)
                                  ? "bg-emerald-500"
                                  : task.statusAtEod === "Rejected"
                                    ? "bg-rose-500"
                                    : "bg-amber-500"
                              }`}
                            />

                            <div className="flex justify-between items-start gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                    {task.title}
                                    {isCarryForwardTask(task, selectedReport.date) && (
                                      <span className="px-1 py-[1px] border border-slate-300 dark:border-slate-600 rounded text-[9px] font-bold text-slate-500 dark:text-slate-400 shrink-0" title="Carry Forward">
                                        CF
                                      </span>
                                    )}
                                  </h4>
                                  {task.contentType && (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${getContentTypeStyle(task.contentType)}`}
                                    >
                                      {task.contentType}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex items-center gap-1.5">
                                  {getClientObject(task.client) ? (
                                    <ClientBadge client={getClientObject(task.client)} size="sm" />
                                  ) : (
                                    <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                                      • Client: {task.client || "None"}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                  isTaskCompleted(task)
                                    ? "bg-emerald-50 text-emerald-600 border border-emerald-200/40"
                                    : task.statusAtEod === "Rejected"
                                      ? "bg-rose-50 text-rose-600 border border-rose-200/40"
                                      : "bg-amber-50 text-amber-600 border border-amber-200/40"
                                }`}
                              >
                                {task.statusAtEod}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2 text-[10px]">
                              <div>
                                <span className="text-[8px] text-slate-400 uppercase tracking-wider block font-bold">
                                  Time Spent
                                </span>
                                <span className="font-bold text-slate-700 dark:text-slate-350">
                                  {task.loggedTime || "0m"}
                                </span>
                              </div>
                              <div>
                                <span className="text-[8px] text-slate-400 uppercase tracking-wider block font-bold">
                                  Content Type
                                </span>
                                <span className="font-bold text-slate-700 dark:text-slate-350">
                                  {task.contentType || "IMAGE"}
                                </span>
                              </div>
                              {task.outputLink && (
                                <div className="col-span-2">
                                  <span className="text-[8px] text-slate-400 uppercase tracking-wider block font-bold">
                                    Output Link
                                  </span>
                                  <a
                                    href={task.outputLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-500 hover:underline font-bold truncate block"
                                  >
                                    {task.outputLink}
                                  </a>
                                </div>
                              )}
                              {task.reason && (
                                <div className="col-span-2 bg-amber-50/50 dark:bg-amber-950/10 p-2 rounded text-amber-700 dark:text-amber-400 font-semibold">
                                  <span className="text-[8px] text-amber-600 uppercase tracking-wider block font-black">
                                    Reason
                                  </span>
                                  {task.reason}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Operational Summary */}
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/30 border border-slate-200/50 dark:border-slate-800/60 space-y-2">
                      <span className="text-[9px] font-black text-slate-455 dark:text-slate-500 uppercase tracking-widest block border-b border-slate-200/60 pb-1">
                        Operational Summary
                      </span>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-[8px] text-slate-400 uppercase tracking-wider block font-bold">
                            Tools Issues
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-350">
                            {selectedReport.daySummary?.toolsIssues || "None"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[8px] text-slate-400 uppercase tracking-wider block font-bold">
                            Client Calls
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-350">
                            {selectedReport.daySummary?.clientCalls || "None"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* GENERAL EOD BREAKDOWN */
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-xs font-semibold">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                        Client Name
                      </span>
                      <p className="text-slate-800 dark:text-slate-200">
                        {selectedReport.clientName || "-"}
                      </p>
                    </div>

                    <div className="space-y-1 md:col-span-2">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                        Projects Worked On (Task Name)
                      </span>
                      <p className="text-slate-800 dark:text-slate-200">
                        {selectedReport.projectsWorkedOn || "-"}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                        Time Spent Today
                      </span>
                      <p className="text-slate-800 dark:text-slate-200">
                        {selectedReport.timeSpentToday || "-"}
                      </p>
                    </div>

                    <div className="space-y-1 md:col-span-2">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                        Pending Tasks
                      </span>
                      <p className="text-slate-655 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {selectedReport.pendingTasks || "None"}
                      </p>
                    </div>

                    {selectedReport.reasonForPending && (
                      <div className="space-y-1 md:col-span-2">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                          Reason for Pending
                        </span>
                        <p className="text-slate-655 dark:text-slate-300">
                          {selectedReport.reasonForPending}
                        </p>
                      </div>
                    )}

                    {selectedReport.challengesFaced && (
                      <div className="space-y-1 md:col-span-2">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                          Challenges Faced
                        </span>
                        <p className="text-slate-655 dark:text-slate-300">
                          {selectedReport.challengesFaced}
                        </p>
                      </div>
                    )}

                    {selectedReport.supportNeeded && (
                      <div className="space-y-1 md:col-span-2">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                          Support Needed
                        </span>
                        <p className="text-slate-655 dark:text-slate-300">
                          {selectedReport.supportNeeded}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Common fields (Tomorrow plan and attachments) */}
                <div className="space-y-1 pt-2">
                  <span className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest block">
                    Tomorrow's Plan
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 font-medium whitespace-pre-line leading-relaxed bg-blue-50/20 dark:bg-blue-900/10 p-3 rounded-lg border border-blue-100/30 dark:border-blue-900/20">
                    {selectedReport.tomorrowPlan}
                  </p>
                </div>

                {selectedReport.attachments?.length > 0 && (
                  <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-700/50">
                    <span className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest block">
                      Attachments
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                      {selectedReport.attachments.map((att, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-3 p-2 rounded-lg border border-slate-200/60 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 overflow-hidden"
                        >
                          <div className="text-slate-400 dark:text-slate-500 shrink-0">
                            {att.fileType === "image" ? (
                              <FiImage size={15} />
                            ) : (
                              <FiFile size={15} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-blue-550 truncate block text-left"
                            >
                              {att.filename}
                            </a>
                            <span className="text-[8px] text-slate-400 uppercase tracking-wider block mt-0.5 text-left">
                              {att.fileType || "File"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Overall status display */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <span className="text-[9px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest">
                    Overall Status:
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeStyle(selectedReport.overallStatus)}`}
                  >
                    <span
                      className={`w-1 h-1 rounded-full mr-1.5 ${getStatusDotStyle(selectedReport.overallStatus)}`}
                    ></span>
                    {selectedReport.overallStatus || "Completed"}
                  </span>
                </div>
              </div>

              {/* FOOTER */}
              <div className="flex items-center justify-end px-6 py-3.5 border-t border-slate-100 dark:border-slate-700/50 bg-slate-50/50 dark:bg-slate-800/50">
                <button
                  type="button"
                  onClick={() => setOpenViewModal(false)}
                  className="px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-750 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BULK ACTION FLOATING BAR */}
        <AnimatePresence>
          {selectedIds.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 50, x: "-50%" }}
              animate={{ opacity: 1, y: 0, x: "-50%" }}
              exit={{ opacity: 0, y: 50, x: "-50%" }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="fixed bottom-6 left-1/2 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-5 py-3 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-xl flex items-center gap-4"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 dark:bg-blue-500 text-white font-extrabold text-[10px] flex items-center justify-center shadow-sm">
                  {selectedIds.length}
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Reports Selected
                </span>
              </div>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-850" />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  onClick={() => setDeleteConfirm({ show: true, target: "bulk" })}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm hover:shadow-rose-500/20 hover:scale-[1.01] transition-all cursor-pointer"
                >
                  <FiTrash2 size={12} />
                  Delete Selected
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* IMPORT FROM EXCEL / CSV MODAL */}
        <AnimatePresence>
          {openImportModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !isImporting && setOpenImportModal(false)}
                className="absolute inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm"
              />

              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden relative z-10 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
              >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <FiUpload className="text-blue-500" size={16} />
                      Import EOD Reports from Excel / CSV
                    </h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 font-medium">
                      Upload your Excel (.csv) file to import EOD reports in bulk.
                    </p>
                  </div>
                  <button
                    disabled={isImporting}
                    onClick={() => setOpenImportModal(false)}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <FiX size={16} />
                  </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-4 text-left">
                  {/* Sample Template Download Box */}
                  <div className="flex items-center justify-between p-3.5 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                        <FiFile size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Need sample format?
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Download the CSV template with column headers and sample data
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSampleTemplate}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95 shrink-0"
                    >
                      <FiDownload size={12} />
                      Download Template
                    </button>
                  </div>

                  {/* Upload Dropzone */}
                  {!importPreviewData.length ? (
                    <label className="border-2 border-dashed border-slate-200 dark:border-slate-750 hover:border-blue-400 dark:hover:border-blue-500/60 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all bg-slate-50/40 dark:bg-slate-900/40 group">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/30 text-blue-500 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform shadow-xs">
                        <FiUploadCloud size={24} />
                      </div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Click to browse or drag & drop file
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                        Supports .csv, .xlsx, .xls files
                      </p>
                      <input
                        type="file"
                        accept=".csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
                        <div className="flex items-center gap-2">
                          <FiFile className="text-emerald-500" size={16} />
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {importFileName}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            {importPreviewData.length} records ready
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isImporting}
                          onClick={() => {
                            setImportPreviewData([]);
                            setImportFileName("");
                          }}
                          className="text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer"
                        >
                          Change File
                        </button>
                      </div>

                      {/* Preview Table */}
                      <div className="border border-slate-200 dark:border-slate-750 rounded-xl overflow-hidden max-h-60 overflow-y-auto custom-scrollbar">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 sticky top-0">
                            <tr>
                              <th className="p-2 font-bold">#</th>
                              <th className="p-2 font-bold">Date</th>
                              <th className="p-2 font-bold">Member</th>
                              <th className="p-2 font-bold">Client</th>
                              <th className="p-2 font-bold">Task / Project</th>
                              <th className="p-2 font-bold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                            {importPreviewData.slice(0, 10).map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                                <td className="p-2 font-bold text-slate-400">{idx + 1}</td>
                                <td className="p-2 whitespace-nowrap">{row.date}</td>
                                <td className="p-2 font-medium">{row.userIdentifier || "—"}</td>
                                <td className="p-2">{row.clientName || "—"}</td>
                                <td className="p-2 truncate max-w-[140px]">{row.projectsWorkedOn || "—"}</td>
                                <td className="p-2 whitespace-nowrap">
                                  <span className="px-1.5 py-0.5 text-[9px] rounded font-bold bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                                    {row.overallStatus}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {importPreviewData.length > 10 && (
                        <p className="text-[10px] text-slate-400 text-center">
                          + {importPreviewData.length - 10} more rows...
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                  <button
                    disabled={isImporting}
                    onClick={() => setOpenImportModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isImporting || !importPreviewData.length}
                    onClick={handleExecuteImport}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-sm shadow-blue-500/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {isImporting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Importing...</span>
                      </>
                    ) : (
                      <>
                        <FiUpload size={13} />
                        <span>Import {importPreviewData.length ? `${importPreviewData.length} Reports` : ""}</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* DELETE CONFIRMATION MODAL */}
        <AnimatePresence>
          {deleteConfirm.show && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !deleting && setDeleteConfirm({ show: false, target: null })}
                className="absolute inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm"
              />

              {/* Modal Card */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                transition={{ type: "spring", duration: 0.3 }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden relative z-10 p-6 flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/20 text-rose-500 flex items-center justify-center mb-4 ring-4 ring-rose-500/10">
                  <FiTrash2 size={22} className="animate-pulse" />
                </div>

                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 mb-2">
                  {deleteConfirm.target === "bulk" ? "Confirm Bulk Deletion" : "Confirm Deletion"}
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
                  {deleteConfirm.target === "bulk"
                    ? `Are you sure you want to permanently delete the ${selectedIds.length} selected EOD reports? This action will remove them from the database and cannot be undone.`
                    : "Are you sure you want to delete this EOD report? This action will permanently remove the record from the database and cannot be undone."}
                </p>

                <div className="flex items-center gap-3 w-full">
                  <button
                    disabled={deleting}
                    onClick={() => setDeleteConfirm({ show: false, target: null })}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={deleting}
                    onClick={confirmDeleteAction}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:shadow-rose-500/20 hover:scale-[1.01] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {deleting ? (
                      <div className="w-4.5 h-4.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      "Yes, Delete"
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default AdminEodReports;
