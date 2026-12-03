import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiSearch,
  FiUpload,
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiGlobe,
  FiUsers,
  FiPhone,
  FiTag,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiFileText,
  FiInbox,
  FiStar,
  FiTarget,
  FiCheckCircle,
  FiXCircle,
  FiMessageCircle,
  FiHelpCircle,
  FiFilter,
  FiBriefcase,
  FiCheck,
} from "react-icons/fi";
import { FaInfinity, FaWhatsapp } from "react-icons/fa";
import CustomSelect from "./components/CustomSelect";
import { useSocketContext } from "../../context/SocketContext";
import {
  getLeads,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  importLeads,
} from "../../services/leadService";

const STATUS_TABS = [
  { key: "All", label: "All Leads" },
  { key: "New", label: "New" },
  { key: "Contacted", label: "Contacted" },
  { key: "Qualified", label: "Qualified" },
  { key: "Proposal", label: "Proposal" },
  { key: "Won", label: "Won" },
  { key: "Lost", label: "Lost" },
];

const STATUS_STYLES = {
  New: "bg-blue-50 text-blue-600 border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30",
  Contacted:
    "bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  Qualified:
    "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  Proposal:
    "bg-purple-50 text-purple-700 border-purple-200/70 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30",
  Won: "bg-teal-50 text-teal-700 border-teal-200/70 dark:bg-teal-500/15 dark:text-teal-400 dark:border-teal-500/30",
  Lost: "bg-rose-50 text-rose-600 border-rose-200/70 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
};

const STATUS_DOT = {
  New: "bg-blue-500",
  Contacted: "bg-amber-500",
  Qualified: "bg-emerald-500",
  Proposal: "bg-purple-500",
  Won: "bg-teal-500",
  Lost: "bg-rose-500",
};

const STAT_THEMES = {
  slate: {
    card: "from-slate-100 via-white to-white border-slate-300/70 dark:from-slate-400/15 dark:via-transparent dark:to-transparent dark:border-slate-400/30",
    tile: "from-slate-600 to-slate-900 shadow-slate-500/30",
    num: "text-slate-900 dark:text-white",
    label: "text-slate-600 dark:text-slate-300",
    bar: "from-slate-500 to-slate-800",
  },
  blue: {
    card: "from-blue-100 via-blue-50/40 to-white border-blue-200 dark:from-blue-500/20 dark:via-transparent dark:to-transparent dark:border-blue-500/30",
    tile: "from-blue-500 to-indigo-600 shadow-blue-500/30",
    num: "text-blue-700 dark:text-blue-300",
    label: "text-blue-700/80 dark:text-blue-300/80",
    bar: "from-blue-400 to-indigo-600",
  },
  amber: {
    card: "from-amber-100 via-orange-50/40 to-white border-amber-200 dark:from-amber-500/20 dark:via-transparent dark:to-transparent dark:border-amber-500/30",
    tile: "from-amber-400 to-orange-500 shadow-amber-500/30",
    num: "text-amber-700 dark:text-amber-300",
    label: "text-amber-700/80 dark:text-amber-300/80",
    bar: "from-amber-400 to-orange-500",
  },
  emerald: {
    card: "from-emerald-100 via-emerald-50/40 to-white border-emerald-200 dark:from-emerald-500/20 dark:via-transparent dark:to-transparent dark:border-emerald-500/30",
    tile: "from-emerald-500 to-green-600 shadow-emerald-500/30",
    num: "text-emerald-700 dark:text-emerald-300",
    label: "text-emerald-700/80 dark:text-emerald-300/80",
    bar: "from-emerald-400 to-green-600",
  },
  teal: {
    card: "from-teal-100 via-cyan-50/40 to-white border-teal-200 dark:from-teal-500/20 dark:via-transparent dark:to-transparent dark:border-teal-500/30",
    tile: "from-teal-500 to-cyan-600 shadow-teal-500/30",
    num: "text-teal-700 dark:text-teal-300",
    label: "text-teal-700/80 dark:text-teal-300/80",
    bar: "from-teal-400 to-cyan-600",
  },
  rose: {
    card: "from-rose-100 via-rose-50/40 to-white border-rose-200 dark:from-rose-500/20 dark:via-transparent dark:to-transparent dark:border-rose-500/30",
    tile: "from-rose-500 to-pink-600 shadow-rose-500/30",
    num: "text-rose-700 dark:text-rose-300",
    label: "text-rose-700/80 dark:text-rose-300/80",
    bar: "from-rose-400 to-pink-600",
  },
};

const GUIDE_STEPS = [
  { icon: FiPlus, title: "Add a lead", desc: "Click Add Lead, fill the sheet columns. Contact Number is the only required field." },
  { icon: FiUpload, title: "Import from CSV", desc: "Upload a CSV with the same columns. Download the Sample CSV for the right format." },
  { icon: FiTarget, title: "Update status", desc: "Change the status pill in any row. It saves instantly." },
  { icon: FiSearch, title: "Search & filter", desc: "Search company, client, industry, number, location or requirements. Filter by status tab or lead source." },
  { icon: FiPhone, title: "Call or WhatsApp", desc: "Use the phone or chat icon at the end of a row." },
  { icon: FiEdit2, title: "Edit or delete", desc: "Use the pencil to update a lead, or the bin to remove it." },
  { icon: FiTrash2, title: "Bulk delete", desc: "Tick checkboxes (or the header box for the page) and use Delete Selected." },
];

const SOURCE_OPTIONS = [
  "Manual",
  "Meta Lead Ad",
  "Website",
  "Referral",
  "WhatsApp",
  "Cold Call",
  "Other",
];
const SOURCE_SELECT = SOURCE_OPTIONS.map((x) => ({ value: x, label: x }));
const STATUS_SELECT = Object.keys(STATUS_DOT).map((x) => ({ value: x, label: x, dot: STATUS_DOT[x] }));

const todayISO = () => new Date().toISOString().slice(0, 10);

const EMPTY_FORM = () => ({
  date: todayISO(),
  clientName: "", // Company Name
  name: "", // Client Name
  industry: "",
  phone: "",
  location: "",
  interest: "", // Requirements
  source: "Manual",
  status: "New",
  column12: "",
  notes: "", // Remarks
});

const formatDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const toInputDate = (d) => {
  const dt = d ? new Date(d) : null;
  return dt && !Number.isNaN(dt.getTime()) ? dt.toISOString().slice(0, 10) : todayISO();
};

const phoneDigits = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

const renderSourceIcon = (source) => {
  const s = (source || "").toLowerCase();
  if (s.includes("meta") || s.includes("facebook") || s.includes("insta")) {
    return <FaInfinity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
  }
  if (s.includes("website") || s.includes("web")) {
    return <FiGlobe className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />;
  }
  if (s.includes("referral")) {
    return <FiUsers className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />;
  }
  if (s.includes("whatsapp")) {
    return <FaWhatsapp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }
  if (s.includes("call")) {
    return <FiPhone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />;
  }
  if (s.includes("manual")) {
    return <FiEdit2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
  }
  return <FiTag className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
};

// RFC-4180 CSV parser supporting quoted commas & newlines
const parseCsvText = (text) => {
  const rows = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;

  const clean = text.replace(/^﻿/, "");
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const idx = (aliases) => headers.findIndex((h) => aliases.includes(h));
  const col = {
    date: idx(["date"]),
    clientName: idx(["companyname", "company"]),
    name: idx(["clientname", "name", "fullname", "contactname"]),
    industry: idx(["industrytype", "industry", "category"]),
    phone: idx(["contactnumber", "phone", "phonenumber", "mobile", "contact"]),
    location: idx(["location", "city", "place", "area"]),
    interest: idx(["requirements", "requirement", "interest", "service"]),
    source: idx(["leadsource", "source", "channel"]),
    status: idx(["status", "stage", "leadstatus"]),
    column12: idx(["column12"]),
    notes: idx(["remarks", "remark", "notes", "note", "comment"]),
  };
  const get = (cols, key) => (col[key] >= 0 ? cols[col[key]] || "" : "");

  return rows.slice(1).map((cols) => ({
    date: get(cols, "date"),
    clientName: get(cols, "clientName"),
    name: get(cols, "name"),
    industry: get(cols, "industry"),
    phone: get(cols, "phone"),
    location: get(cols, "location"),
    interest: get(cols, "interest"),
    source: get(cols, "source") || "Manual",
    status: get(cols, "status") || "New",
    column12: get(cols, "column12"),
    notes: get(cols, "notes"),
  }));
};

const inputCls =
  "w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all";
const labelCls = "block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5";

const Dash = () => <span className="text-slate-300 dark:text-slate-600">—</span>;

const Leads = () => {
  const { socket } = useSocketContext() || {};
  const fileInputRef = useRef(null);

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    all: 0,
    New: 0,
    Contacted: 0,
    Qualified: 0,
    Proposal: 0,
    Won: 0,
    Lost: 0,
  });
  const [loading, setLoading] = useState(true);

  const [activeStatus, setActiveStatus] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;

  const [selectedIds, setSelectedIds] = useState([]);
  const [guideOpen, setGuideOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState("manual"); // "manual" | "import"
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [submitting, setSubmitting] = useState(false);

  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState("");

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchLeads = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await getLeads({
          status: activeStatus,
          source: sourceFilter,
          search: debouncedSearch,
          page,
          limit,
        });
        setLeads(res.data || []);
        setTotal(res.total || 0);
        if (res.counts) setCounts(res.counts);
      } catch (err) {
        if (!silent) toast.error(err.response?.data?.message || "Failed to load leads");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeStatus, sourceFilter, debouncedSearch, page]
  );

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    if (!socket) return;
    const onLeadUpdated = () => fetchLeads({ silent: true });
    socket.on("lead_updated", onLeadUpdated);
    return () => socket.off("lead_updated", onLeadUpdated);
  }, [socket, fetchLeads]);

  const allVisibleSelected = useMemo(
    () => leads.length > 0 && leads.every((l) => selectedIds.includes(l._id)),
    [leads, selectedIds]
  );

  const toggleSelectAll = () =>
    setSelectedIds(allVisibleSelected ? [] : leads.map((l) => l._id));

  const toggleSelectOne = (id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));

  const openAddModal = (tab = "manual") => {
    setEditingLead(null);
    setForm(EMPTY_FORM());
    setImportRows([]);
    setImportFileName("");
    setModalTab(tab);
    setModalOpen(true);
  };

  const openEditModal = (lead) => {
    setEditingLead(lead);
    setForm({
      date: toInputDate(lead.date || lead.createdAt),
      clientName: lead.clientName || "",
      name: lead.name || "",
      industry: lead.industry || "",
      phone: lead.phone || "",
      location: lead.location || "",
      interest: lead.interest || "",
      source: lead.source || "Manual",
      status: lead.status || "New",
      column12: lead.column12 || "",
      notes: lead.notes || "",
    });
    setModalTab("manual");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingLead(null);
  };

  const handleSaveLead = async (e) => {
    e.preventDefault();
    if (!form.phone.trim()) {
      toast.error("Please enter contact number");
      return;
    }
    setSubmitting(true);
    try {
      if (editingLead) {
        await updateLead(editingLead._id, form);
        toast.success("Lead updated");
      } else {
        await createLead(form);
        toast.success("Lead added");
      }
      setModalOpen(false);
      setEditingLead(null);
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save lead");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInlineStatusChange = async (lead, nextStatus) => {
    if (lead.status === nextStatus) return;
    const previous = lead.status;
    setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, status: nextStatus } : i)));
    try {
      await updateLead(lead._id, { status: nextStatus });
      toast.success(`Status updated to ${nextStatus}`);
      fetchLeads({ silent: true });
    } catch (err) {
      setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, status: previous } : i)));
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleDeleteLead = async (id) => {
    try {
      await deleteLead(id);
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      toast.success("Lead deleted");
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete lead");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await bulkDeleteLeads(selectedIds);
      toast.success(`Deleted ${res.deletedCount || selectedIds.length} lead(s)`);
      setSelectedIds([]);
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCsvText(String(ev.target?.result || ""));
      if (parsed.length === 0) {
        toast.error("No valid rows found in CSV file");
        setImportRows([]);
        return;
      }
      setImportRows(parsed);
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const csvContent = [
      "Date,Company Name,Client Name,Industry Type,Contact Number,Location,Requirements,Lead Source,Status,Column 12,Remarks",
      "2026-01-15,Sri Textiles,Arjun Kumar,Retail,9876543210,Chennai,Social media marketing,Meta Lead Ad,New,,Interested in monthly retainer",
      "2026-01-16,Bright Academy,Priya S,Education,9840111223,Coimbatore,Website development,Website,Contacted,,Requested quotation",
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leads-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async () => {
    if (importRows.length === 0) {
      toast.error("Please select a CSV file with lead rows first");
      return;
    }
    setSubmitting(true);
    try {
      const res = await importLeads(importRows);
      toast.success(
        res.skippedCount
          ? `Imported ${res.insertedCount} leads (${res.skippedCount} skipped)`
          : `Imported ${res.insertedCount} leads`
      );
      setModalOpen(false);
      setImportRows([]);
      setImportFileName("");
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setSubmitting(false);
    }
  };

  const validImportCount = useMemo(
    () => importRows.filter((r) => r.phone.trim()).length,
    [importRows]
  );

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, total);

  const statCards = [
    { label: "Total Leads", value: counts.all || 0, icon: FiInbox, theme: "slate", hint: "All entries" },
    { label: "New", value: counts.New || 0, icon: FiStar, theme: "blue", hint: "Awaiting first contact" },
    { label: "Contacted", value: counts.Contacted || 0, icon: FiMessageCircle, theme: "amber", hint: "Reached out" },
    { label: "Qualified", value: counts.Qualified || 0, icon: FiTarget, theme: "emerald", hint: "Sales-ready" },
    { label: "Won", value: counts.Won || 0, icon: FiCheckCircle, theme: "teal", hint: "Closed deals" },
    { label: "Lost", value: counts.Lost || 0, icon: FiXCircle, theme: "rose", hint: "Not converted" },
  ];

  const COLS = 12;

  return (
    <div className="p-3 sm:p-4 max-w-[1440px] mx-auto space-y-4">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#171717] dark:via-[#171717] dark:to-emerald-500/[0.07] px-4 sm:px-5 py-3.5">
        <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <FiTarget className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">Leads</h1>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Capture, qualify and convert — your whole pipeline in one place.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => openAddModal("import")}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 backdrop-blur text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 hover:shadow-sm transition-all cursor-pointer"
            >
              <FiUpload className="w-4 h-4" />
              Import
            </button>
            <button
              type="button"
              onClick={() => openAddModal("manual")}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-lg shadow-emerald-600/25 hover:shadow-emerald-600/40 hover:-translate-y-px transition-all cursor-pointer"
            >
              <FiPlus className="w-4 h-4" />
              Add Lead
            </button>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          const t = STAT_THEMES[card.theme];
          return (
            <div
              key={card.label}
              className={`relative overflow-hidden rounded-xl border bg-gradient-to-br p-3 hover:shadow-lg hover:-translate-y-0.5 transition-all ${t.card}`}
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${t.bar}`} />
              <div className="relative flex items-start justify-between gap-2 pt-1">
                <div className="min-w-0">
                  <p className={`text-[10px] font-bold uppercase tracking-wider ${t.label}`}>{card.label}</p>
                  <p className={`mt-0.5 text-xl sm:text-2xl font-extrabold tabular-nums ${t.num}`}>{card.value}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">{card.hint}</p>
                </div>
                <div className={`w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br text-white shadow-md flex items-center justify-center ${t.tile}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-[#161616] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
        {/* Toolbar */}
        <div className="p-3 sm:p-4 space-y-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {STATUS_TABS.map((tab) => {
              const countVal = tab.key === "All" ? counts.all : counts[tab.key] || 0;
              const isActive = activeStatus === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveStatus(tab.key);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  {tab.key !== "All" && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[tab.key]}`} />}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 min-w-[20px] text-center rounded-full text-[11px] font-bold ${
                      isActive
                        ? "bg-white/20 text-white dark:bg-slate-900/10 dark:text-slate-900"
                        : "bg-white text-slate-500 dark:bg-white/10 dark:text-slate-300"
                    }`}
                  >
                    {countVal}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-sm min-w-[220px]">
                <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search company, client, number, location…"
                  className={`${inputCls} !pl-10`}
                />
              </div>

              <div className="w-40">
                <CustomSelect
                  compact
                  icon={FiFilter}
                  value={sourceFilter}
                  onChange={(v) => {
                    setSourceFilter(v);
                    setPage(1);
                  }}
                  options={[{ value: "All", label: "All Sources" }, ...SOURCE_SELECT]}
                />
              </div>
            </div>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors cursor-pointer"
              >
                <FiTrash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                </th>
                {[
                  "Date",
                  "Company Name",
                  "Client Name",
                  "Industry Type",
                  "Contact Number",
                  "Location",
                  "Requirements",
                  "Lead Source",
                  "Status",
                  "Column 12",
                  "Remarks",
                ].map((h) => (
                  <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                    {h}
                  </th>
                ))}
                <th className="py-2.5 pr-4 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-xs">
              {loading && leads.length === 0 ? (
                Array.from({ length: 6 }).map((_, r) => (
                  <tr key={r} className="animate-pulse">
                    {Array.from({ length: COLS + 1 }).map((__, c) => (
                      <td key={c} className="py-4 px-3">
                        <div className="h-4 w-20 bg-slate-200 dark:bg-white/10 rounded" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={COLS + 1} className="py-10 text-center">
                    <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-4">
                      <FiInbox className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-base font-semibold text-slate-800 dark:text-slate-100">No leads found</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Try changing filters, or add your first lead to get started.
                    </p>
                    <div className="mt-5 flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openAddModal("import")}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        Import Leads
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddModal("manual")}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                      >
                        + Add Lead
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                leads.map((lead) => {
                  const isChecked = selectedIds.includes(lead._id);
                  const wa = phoneDigits(lead.phone);
                  const textCell = "py-2.5 px-3 text-slate-600 dark:text-slate-400";
                  return (
                    <tr
                      key={lead._id}
                      className={`group transition-colors ${
                        isChecked
                          ? "bg-emerald-50/60 dark:bg-emerald-500/[0.07]"
                          : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(lead._id)}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </td>
                      <td className={`${textCell} whitespace-nowrap tabular-nums`}>
                        {formatDate(lead.date || lead.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {lead.clientName || <Dash />}
                      </td>
                      <td className={`${textCell} whitespace-nowrap`}>{lead.name || <Dash />}</td>
                      <td className={`${textCell} whitespace-nowrap`}>{lead.industry || <Dash />}</td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium tabular-nums">
                        {lead.phone}
                      </td>
                      <td className={`${textCell} whitespace-nowrap`}>{lead.location || <Dash />}</td>
                      <td className={`${textCell} max-w-[200px] truncate`} title={lead.interest}>
                        {lead.interest || <Dash />}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-2 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                          {renderSourceIcon(lead.source)}
                          <span>{lead.source || "Manual"}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <CustomSelect
                          pill
                          value={lead.status || "New"}
                          onChange={(v) => handleInlineStatusChange(lead, v)}
                          options={STATUS_SELECT}
                          className={STATUS_STYLES[lead.status] || STATUS_STYLES.New}
                        />
                      </td>
                      <td className={`${textCell} whitespace-nowrap`}>{lead.column12 || <Dash />}</td>
                      <td className={`${textCell} max-w-[220px] truncate`} title={lead.notes}>
                        {lead.notes || <Dash />}
                      </td>
                      <td className="py-2.5 pr-4 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
                          {lead.phone && (
                            <a
                              href={`tel:+${wa}`}
                              title="Call"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/10 transition-colors"
                            >
                              <FiPhone className="w-4 h-4" />
                            </a>
                          )}
                          {lead.phone && (
                            <a
                              href={`https://wa.me/${wa}`}
                              target="_blank"
                              rel="noreferrer"
                              title="WhatsApp"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors"
                            >
                              <FaWhatsapp className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            title="Edit lead"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          >
                            <FiEdit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead._id)}
                            title="Delete lead"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <FiTrash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing{" "}
            <b className="text-slate-700 dark:text-slate-200">
              {startIndex}–{endIndex}
            </b>{" "}
            of <b className="text-slate-700 dark:text-slate-200">{total}</b> leads
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <FiChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit / Import Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="relative flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-white/10 bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                  {modalTab === "import" ? <FiUpload className="w-5 h-5" /> : editingLead ? <FiEdit2 className="w-5 h-5" /> : <FiPlus className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold leading-tight">
                    {editingLead ? "Edit Lead" : modalTab === "import" ? "Import Leads" : "Add New Lead"}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-white/80 truncate">
                    {editingLead
                      ? editingLead.clientName || editingLead.name || editingLead.phone
                      : modalTab === "import"
                        ? "Bulk upload leads from a CSV file"
                        : "Fill in the details below. Contact Number is required."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {modalTab === "manual" ? (
              <form onSubmit={handleSaveLead} className="flex flex-col min-h-0">
                <div className="p-5 sm:p-6 space-y-6 overflow-y-auto">
                  {/* Company details */}
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiBriefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Company Details</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>Company Name</label>
                        <input type="text" value={form.clientName} onChange={setField("clientName")} placeholder="Enter company name" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Client Name</label>
                        <input type="text" value={form.name} onChange={setField("name")} placeholder="Enter client name" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Industry Type</label>
                        <input type="text" value={form.industry} onChange={setField("industry")} placeholder="e.g. Retail, Education" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Location</label>
                        <input type="text" value={form.location} onChange={setField("location")} placeholder="City / area" className={inputCls} />
                      </div>
                    </div>
                  </section>

                  {/* Contact & lead info */}
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiPhone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Contact &amp; Lead Info</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>
                          Contact Number <span className="text-rose-500">*</span>
                        </label>
                        <input type="text" required value={form.phone} onChange={setField("phone")} placeholder="Enter contact number" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Date</label>
                        <input type="date" value={form.date} onChange={setField("date")} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Lead Source</label>
                        <CustomSelect value={form.source} onChange={(v) => setForm({ ...form, source: v })} options={SOURCE_SELECT} />
                      </div>
                      <div>
                        <label className={labelCls}>Status</label>
                        <CustomSelect value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={STATUS_SELECT} />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Column 12</label>
                        <input type="text" value={form.column12} onChange={setField("column12")} className={inputCls} />
                      </div>
                    </div>
                  </section>

                  {/* Requirements & remarks */}
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiFileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Requirements &amp; Remarks</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="space-y-4">
                      <div>
                        <label className={labelCls}>Requirements</label>
                        <textarea rows={2} value={form.interest} onChange={setField("interest")} placeholder="What does the client need?" className={`${inputCls} resize-none`} />
                      </div>
                      <div>
                        <label className={labelCls}>Remarks</label>
                        <textarea rows={3} value={form.notes} onChange={setField("notes")} placeholder="Add remarks (optional)" className={`${inputCls} resize-none`} />
                      </div>
                    </div>
                  </section>
                </div>

                <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
                  <p className="text-[11px] text-slate-400 hidden sm:block">
                    <span className="text-rose-500">*</span> Required field
                  </p>
                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="px-5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-white dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-emerald-600/25 transition-all cursor-pointer"
                    >
                      <FiCheck className="w-4 h-4" />
                      {submitting ? "Saving..." : editingLead ? "Save Changes" : "Add Lead"}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a <strong>.csv</strong> with columns{" "}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Date, Company Name, Client Name, Industry Type, Contact Number, Location, Requirements, Lead Source,
                      Status, Column 12, Remarks
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                  >
                    <FiDownload className="w-3.5 h-3.5" />
                    Sample CSV
                  </button>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 dark:border-white/15 rounded-2xl p-8 text-center hover:border-emerald-500/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-500/5 transition-colors cursor-pointer"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <FiFileText className="w-8 h-8 mx-auto text-emerald-600 dark:text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {importFileName || "Click to choose a CSV file"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Supports UTF-8 CSV exported from Excel or Google Sheets</p>
                </div>

                {importRows.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 dark:bg-white/5 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span>Preview ({validImportCount} valid leads ready)</span>
                      {importRows.length > validImportCount && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {importRows.length - validImportCount} missing Contact Number
                        </span>
                      )}
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 text-xs">
                      {importRows.slice(0, 5).map((r, i) => (
                        <div key={i} className="px-3 py-2 flex items-center justify-between gap-3">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {r.clientName || r.name || "—"}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{r.phone || "—"}</span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{r.source}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting || validImportCount === 0}
                    onClick={handleImportSubmit}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {submitting ? "Importing..." : `Import ${validImportCount || ""} Leads`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Guide */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
        {guideOpen && (
          <div className="w-[300px] max-w-[calc(100vw-2.5rem)] max-h-[70vh] flex flex-col rounded-2xl bg-white dark:bg-[#181818] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
              <div>
                <p className="text-sm font-bold">Leads Guide</p>
                <p className="text-[11px] text-white/80">What you can do on this page</p>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3 space-y-1">
              {GUIDE_STEPS.map((step, i) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="flex gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
                        {i + 1}. {step.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5">
              <FiCheck className="w-3.5 h-3.5 text-emerald-500" />
              Changes sync live across your team.
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex items-center gap-2 pl-3 pr-3.5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          {guideOpen ? <FiX className="w-4 h-4" /> : <FiHelpCircle className="w-4 h-4" />}
          {guideOpen ? "Close" : "Guide"}
        </button>
      </div>
    </div>
  );
};

export default Leads;
