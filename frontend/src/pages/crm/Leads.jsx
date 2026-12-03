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
  FiUserPlus,
  FiInbox,
  FiStar,
  FiTarget,
  FiCheckCircle,
  FiTrendingUp,
  FiDollarSign,
  FiHelpCircle,
  FiBriefcase,
  FiFilter,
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
  getLeadClientOptions,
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

const AVATAR_GRADIENTS = [
  "from-emerald-500 to-teal-600",
  "from-blue-500 to-indigo-600",
  "from-violet-500 to-purple-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-cyan-500 to-sky-600",
];

const avatarGradient = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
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
  amber: {
    card: "from-amber-100 via-orange-50/40 to-white border-amber-200 dark:from-amber-500/20 dark:via-transparent dark:to-transparent dark:border-amber-500/30",
    tile: "from-amber-400 to-orange-500 shadow-amber-500/30",
    num: "text-amber-700 dark:text-amber-300",
    label: "text-amber-700/80 dark:text-amber-300/80",
    bar: "from-amber-400 to-orange-500",
  },
  violet: {
    card: "from-violet-100 via-fuchsia-50/40 to-white border-violet-200 dark:from-violet-500/20 dark:via-transparent dark:to-transparent dark:border-violet-500/30",
    tile: "from-violet-500 to-purple-600 shadow-violet-500/30",
    num: "text-violet-700 dark:text-violet-300",
    label: "text-violet-700/80 dark:text-violet-300/80",
    bar: "from-violet-400 to-purple-600",
  },
};

const formatINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const formatCompactINR = (n) => {
  const v = Number(n || 0);
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2).replace(/\.?0+$/, "")}Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(2).replace(/\.?0+$/, "")}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `₹${v}`;
};

const getInitials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

const GUIDE_STEPS = [
  { icon: FiPlus, title: "Add a lead", desc: "Click Add Lead, fill name and phone (required), then pick source, client and interest." },
  { icon: FiUpload, title: "Import from CSV", desc: "Use Import to upload a CSV from Excel or Google Sheets. Download the Sample CSV for the right format." },
  { icon: FiTarget, title: "Move leads through stages", desc: "Change the status pill in any row: New, Contacted, Qualified, Proposal, Won or Lost. It saves instantly." },
  { icon: FiSearch, title: "Search & filter", desc: "Search by name, phone or email. Filter by status pill, source or client." },
  { icon: FiPhone, title: "Call or WhatsApp", desc: "Hover over a row and use the phone or chat icon to reach the lead right away." },
  { icon: FiEdit2, title: "Edit or delete", desc: "Use the pencil to update details and notes, or the bin to remove a lead." },
  { icon: FiTrash2, title: "Bulk actions", desc: "Tick the checkboxes (or the header box to select the page) and use Delete Selected." },
  { icon: FiTrendingUp, title: "Track performance", desc: "The cards on top show totals and your Win Rate (Won ÷ Total) live. They update in real time when teammates change leads." },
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

const COUNTRY_CODES = ["+91", "+1", "+971", "+44", "+65", "+61"];

const INTEREST_SUGGESTIONS = [
  "Social Media Marketing",
  "Website Development",
  "Performance Marketing",
  "Branding & Design",
  "SEO",
  "Video Production",
  "Mobile App",
  "Other",
];

const SOURCE_SELECT = SOURCE_OPTIONS.map((x) => ({ value: x, label: x }));
const STATUS_SELECT = Object.keys(STATUS_DOT).map((x) => ({ value: x, label: x, dot: STATUS_DOT[x] }));
const COUNTRY_SELECT = COUNTRY_CODES.map((x) => ({ value: x, label: x }));

const EMPTY_FORM = {
  name: "",
  countryCode: "+91",
  phone: "",
  email: "",
  client: "",
  clientName: "",
  source: "Manual",
  status: "New",
  interest: "",
  value: "",
  notes: "",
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

  const clean = text.replace(/^\uFEFF/, "");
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
  const pickIndex = (aliases) => headers.findIndex((h) => aliases.includes(h));

  const idxName = pickIndex(["name", "fullname", "leadname", "clientname"]);
  const idxCode = pickIndex(["countrycode", "code", "dialcode"]);
  const idxPhone = pickIndex(["phone", "phonenumber", "mobile", "contact", "whatsapp"]);
  const idxEmail = pickIndex(["email", "emailaddress", "mail"]);
  const idxSource = pickIndex(["source", "leadsource", "channel"]);
  const idxStatus = pickIndex(["status", "stage", "leadstatus"]);
  const idxInterest = pickIndex(["interest", "project", "service", "projectserviceinterest", "serviceinterest"]);
  const idxValue = pickIndex(["value", "dealvalue", "amount", "budget"]);
  const idxClient = pickIndex(["client", "clientname", "company", "companyname"]);
  const idxNotes = pickIndex(["notes", "note", "remarks", "comment"]);

  return rows.slice(1).map((cols) => ({
    name: idxName >= 0 ? cols[idxName] || "" : cols[0] || "",
    countryCode: idxCode >= 0 && cols[idxCode] ? cols[idxCode] : "+91",
    phone: idxPhone >= 0 ? cols[idxPhone] || "" : cols[1] || "",
    email: idxEmail >= 0 ? cols[idxEmail] || "" : "",
    clientName: idxClient >= 0 ? cols[idxClient] || "" : "",
    source: idxSource >= 0 && cols[idxSource] ? cols[idxSource] : "Manual",
    status: idxStatus >= 0 && cols[idxStatus] ? cols[idxStatus] : "New",
    interest: idxInterest >= 0 ? cols[idxInterest] || "" : "",
    value: idxValue >= 0 ? cols[idxValue] || "" : "",
    notes: idxNotes >= 0 ? cols[idxNotes] || "" : "",
  }));
};

const Leads = () => {
  const { socket } = useSocketContext() || {};
  const [clients, setClients] = useState([]);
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
  const [values, setValues] = useState({ pipeline: 0, won: 0, lost: 0 });
  const [loading, setLoading] = useState(true);

  const [activeStatus, setActiveStatus] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [clientFilter, setClientFilter] = useState("All");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;

  useEffect(() => {
    let alive = true;
    getLeadClientOptions()
      .then((res) => alive && setClients(res.data || []))
      .catch(() => alive && toast.error("Failed to load clients"));
    return () => {
      alive = false;
    };
  }, []);

  const sortedClients = useMemo(
    () =>
      [...(clients || [])].sort((a, b) =>
        (a.companyName || "").localeCompare(b.companyName || "")
      ),
    [clients]
  );

  const clientOptions = useMemo(
    () => sortedClients.map((c) => ({ value: c._id, label: c.companyName || "Untitled" })),
    [sortedClients]
  );

  const [selectedIds, setSelectedIds] = useState([]);
  const [guideOpen, setGuideOpen] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState("manual"); // "manual" | "import"
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  // Import state
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState("");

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
          client: clientFilter,
          search: debouncedSearch,
          page,
          limit,
        });
        setLeads(res.data || []);
        setTotal(res.total || 0);
        if (res.counts) setCounts(res.counts);
        if (res.values) setValues(res.values);
      } catch (err) {
        if (!silent) {
          toast.error(err.response?.data?.message || "Failed to load leads");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeStatus, sourceFilter, clientFilter, debouncedSearch, page]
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

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(leads.map((l) => l._id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openAddModal = (tab = "manual") => {
    setEditingLead(null);
    setForm(EMPTY_FORM);
    setImportRows([]);
    setImportFileName("");
    setModalTab(tab);
    setModalOpen(true);
  };

  const openEditModal = (lead) => {
    setEditingLead(lead);
    const resolvedClientId =
      typeof lead.client === "object" && lead.client?._id
        ? lead.client._id
        : lead.client || "";
    const resolvedClientName =
      (typeof lead.client === "object" && lead.client?.companyName) ||
      lead.clientName ||
      "";
    setForm({
      name: lead.name || "",
      countryCode: lead.countryCode || "+91",
      phone: lead.phone || "",
      email: lead.email || "",
      client: resolvedClientId,
      clientName: resolvedClientName,
      source: lead.source || "Manual",
      status: lead.status || "New",
      interest: lead.interest || "",
      value: lead.value ? String(lead.value) : "",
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
    if (!form.name.trim()) {
      toast.error("Please enter lead name");
      return;
    }
    if (!form.phone.trim()) {
      toast.error("Please enter phone number");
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
    setLeads((prev) =>
      prev.map((item) =>
        item._id === lead._id ? { ...item, status: nextStatus } : item
      )
    );
    try {
      await updateLead(lead._id, { status: nextStatus });
      toast.success(`Status updated to ${nextStatus}`);
      fetchLeads({ silent: true });
    } catch (err) {
      setLeads((prev) =>
        prev.map((item) =>
          item._id === lead._id ? { ...item, status: previous } : item
        )
      );
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleDeleteLead = async (id) => {
    try {
      await deleteLead(id);
      setSelectedIds((prev) => prev.filter((item) => item !== id));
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
      const text = String(ev.target?.result || "");
      const parsed = parseCsvText(text);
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
      "Name,CountryCode,Phone,Email,ClientName,Source,Status,Interest,Value,Notes",
      "Arjun Kumar,+91,98765 43210,arjun@example.com,,Meta Lead Ad,New,Social Media Marketing,25000,Interested in monthly retainer",
      "Priya S,+91,98401 11223,priya@example.com,,Website,Contacted,Website Development,60000,Requested quotation",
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
      const msg = res.skippedCount
        ? `Imported ${res.insertedCount} leads (${res.skippedCount} skipped)`
        : `Imported ${res.insertedCount} leads`;
      toast.success(msg);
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
    () => importRows.filter((r) => r.name.trim() && r.phone.trim()).length,
    [importRows]
  );

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, total);

  const statCards = [
    {
      label: "Total Leads",
      value: counts.all || 0,
      icon: FiInbox,
      theme: "slate",
      hint: "All pipeline entries",
    },
    {
      label: "New",
      value: counts.New || 0,
      icon: FiStar,
      theme: "blue",
      hint: "Awaiting first contact",
    },
    {
      label: "Qualified",
      value: counts.Qualified || 0,
      icon: FiTarget,
      theme: "emerald",
      hint: "Sales-ready leads",
    },
    {
      label: "Won",
      value: counts.Won || 0,
      icon: FiCheckCircle,
      theme: "teal",
      hint: "Closed deals",
    },
    {
      label: "Pipeline Value",
      value: formatCompactINR(values.pipeline),
      title: formatINR(values.pipeline),
      icon: FiDollarSign,
      theme: "amber",
      hint: `Won: ${formatCompactINR(values.won)}`,
    },
    {
      label: "Win Rate",
      value: `${counts.all ? Math.round(((counts.Won || 0) / counts.all) * 100) : 0}%`,
      icon: FiTrendingUp,
      theme: "violet",
      hint: "Won ÷ total leads",
    },
  ];

  const inputCls =
    "w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1c] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all";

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
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Leads
              </h1>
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
              title={card.title}
              className={`relative overflow-hidden rounded-xl border bg-gradient-to-br p-3 hover:shadow-lg hover:-translate-y-0.5 transition-all ${t.card}`}
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${t.bar}`} />
              <div className="relative flex items-start justify-between gap-2 pt-1">
                <div className="min-w-0">
                  <p className={`text-[10px] font-bold uppercase tracking-wider ${t.label}`}>
                    {card.label}
                  </p>
                  <p className={`mt-0.5 text-xl sm:text-2xl font-extrabold tabular-nums ${t.num}`}>
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {card.hint}
                  </p>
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
          {/* Status pills */}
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
                  {tab.key !== "All" && (
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[tab.key]}`} />
                  )}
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

          {/* Search & filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-sm min-w-[220px]">
                <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by name, phone, email…"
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

              <div className="w-48">
                <CustomSelect
                  compact
                  searchable
                  icon={FiBriefcase}
                  value={clientFilter}
                  onChange={(v) => {
                    setClientFilter(v);
                    setPage(1);
                  }}
                  options={[{ value: "All", label: "All Clients" }, ...clientOptions]}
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
                <th className="py-2.5 px-3">Lead</th>
                <th className="py-2.5 px-3">Client</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Interest</th>
                <th className="py-2.5 px-3 hidden md:table-cell text-right">Value</th>
                <th className="py-2.5 pr-4 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-xs">
              {loading && leads.length === 0 ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 pl-5 pr-2">
                      <div className="w-4 h-4 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-white/10" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-28 bg-slate-200 dark:bg-white/10 rounded" />
                          <div className="h-3 w-36 bg-slate-100 dark:bg-white/5 rounded" />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3"><div className="h-4 w-24 bg-slate-200 dark:bg-white/10 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-4 w-28 bg-slate-200 dark:bg-white/10 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-4 w-24 bg-slate-200 dark:bg-white/10 rounded" /></td>
                    <td className="py-4 px-3"><div className="h-7 w-24 bg-slate-200 dark:bg-white/10 rounded-full" /></td>
                    <td className="py-4 px-3 hidden md:table-cell"><div className="h-4 w-28 bg-slate-200 dark:bg-white/10 rounded" /></td>
                    <td className="py-4 px-3 hidden md:table-cell"><div className="h-4 w-16 bg-slate-200 dark:bg-white/10 rounded ml-auto" /></td>
                    <td className="py-4 pr-5 pl-3"><div className="h-7 w-20 bg-slate-200 dark:bg-white/10 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center">
                    <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-4">
                      <FiInbox className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                      No leads found
                    </p>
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
                  const displayPhone = [lead.countryCode, lead.phone]
                    .filter(Boolean)
                    .join(" ");
                  const waNumber = `${lead.countryCode || ""}${lead.phone || ""}`.replace(/\D/g, "");
                  const clientLabel =
                    (typeof lead.client === "object" && lead.client?.companyName) ||
                    lead.clientName ||
                    "";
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
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-full bg-gradient-to-br ${avatarGradient(
                              lead.name
                            )} text-white text-[11px] font-bold flex items-center justify-center shadow-sm shrink-0`}
                          >
                            {getInitials(lead.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {lead.name}
                            </div>
                            {lead.email && (
                              <div className="text-xs text-slate-400 dark:text-slate-500 truncate max-w-[200px]">
                                {lead.email}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {clientLabel ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {clientLabel}
                          </span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium tabular-nums">
                        {displayPhone}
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
                      <td className="py-2.5 px-3 hidden md:table-cell text-xs text-slate-600 dark:text-slate-400 max-w-[200px] truncate">
                        {lead.interest || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      <td className="py-2.5 px-3 hidden md:table-cell text-right text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {lead.value > 0 ? formatINR(lead.value) : <span className="text-slate-300 dark:text-slate-600 font-normal">—</span>}
                      </td>
                      <td className="py-2.5 pr-4 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
                          {lead.phone && (
                            <a
                              href={`tel:+${waNumber}`}
                              title="Call"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/10 transition-colors"
                            >
                              <FiPhone className="w-4 h-4" />
                            </a>
                          )}
                          {lead.phone && (
                            <a
                              href={`https://wa.me/${waNumber}`}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[92vh] flex flex-col bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-white/10 bg-gradient-to-r from-emerald-50/70 to-transparent dark:from-emerald-500/[0.07]">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {editingLead ? "Edit Lead" : "Add Lead"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs (only for Add Lead) */}
            {!editingLead && (
              <div className="flex items-center gap-4 px-6 border-b border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setModalTab("manual")}
                  className={`inline-flex items-center gap-2 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                    modalTab === "manual"
                      ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                      : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  <FiUserPlus className="w-4 h-4" />
                  Manual Lead
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab("import")}
                  className={`inline-flex items-center gap-2 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                    modalTab === "import"
                      ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                      : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  <FiUpload className="w-4 h-4" />
                  Import from File
                </button>
              </div>
            )}

            {/* Modal Body */}
            {modalTab === "manual" ? (
              <form onSubmit={handleSaveLead} className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Enter lead name"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Phone <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex rounded-lg border border-slate-200 dark:border-white/10 focus-within:ring-4 focus-within:ring-emerald-500/10 focus-within:border-emerald-500 transition-all">
                      <div className="w-[88px] shrink-0 border-r border-slate-200 dark:border-white/10">
                        <CustomSelect
                          value={form.countryCode}
                          onChange={(v) => setForm({ ...form, countryCode: v })}
                          options={COUNTRY_SELECT}
                          className="!border-0 !rounded-none !ring-0 bg-slate-50 dark:bg-[#2a2a2a]"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={form.phone}
                        onChange={(e) =>
                          setForm({ ...form, phone: e.target.value })
                        }
                        placeholder="Enter phone number"
                        className="w-full px-3 py-2.5 text-xs rounded-r-lg bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="Enter email address"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Source
                    </label>
                    <CustomSelect
                      value={form.source}
                      onChange={(v) => setForm({ ...form, source: v })}
                      options={SOURCE_SELECT}
                    />
                  </div>
                </div>

                {editingLead && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Status
                    </label>
                    <CustomSelect
                      value={form.status}
                      onChange={(v) => setForm({ ...form, status: v })}
                      options={STATUS_SELECT}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Client Name
                    </label>
                    <CustomSelect
                      searchable
                      value={form.client}
                      placeholder="Select client (optional)"
                      onChange={(v) => {
                        const matched = sortedClients.find((c) => c._id === v);
                        setForm({
                          ...form,
                          client: v,
                          clientName: matched ? matched.companyName : "",
                        });
                      }}
                      options={[{ value: "", label: "No client" }, ...clientOptions]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Project / Service Interest
                    </label>
                    <input
                      type="text"
                      list="lead-interest-options"
                      value={form.interest}
                      onChange={(e) =>
                        setForm({ ...form, interest: e.target.value })
                      }
                      placeholder="Select or type interest"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500"
                    />
                    <datalist id="lead-interest-options">
                      {INTEREST_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Expected Value
                    </label>
                    <div className="flex rounded-lg border border-slate-200 dark:border-white/10 focus-within:ring-4 focus-within:ring-emerald-500/10 focus-within:border-emerald-500 transition-all">
                      <span className="px-3 flex items-center text-xs font-semibold text-slate-500 bg-slate-50 dark:bg-[#2a2a2a] border-r border-slate-200 dark:border-white/10 rounded-l-lg">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={form.value}
                        onChange={(e) => setForm({ ...form, value: e.target.value })}
                        placeholder="0"
                        className="w-full px-3 py-2.5 text-xs rounded-r-lg bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">Estimated deal worth (optional)</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Add notes (optional)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {submitting
                      ? "Saving..."
                      : editingLead
                        ? "Save Changes"
                        : "Add Lead"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a <strong>.csv</strong> file with{" "}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Name, Phone, Email, Source, Status, Interest, Value, Notes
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
                  <p className="text-xs text-slate-400 mt-1">
                    Supports UTF-8 CSV exported from Excel or Google Sheets
                  </p>
                </div>

                {importRows.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 dark:bg-white/5 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span>Preview ({validImportCount} valid leads ready)</span>
                      {importRows.length > validImportCount && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {importRows.length - validImportCount} missing Name/Phone
                        </span>
                      )}
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 text-xs">
                      {importRows.slice(0, 5).map((r, i) => (
                        <div
                          key={i}
                          className="px-3 py-2 flex items-center justify-between gap-3"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {r.name || "—"}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">
                            {r.countryCode} {r.phone || "—"}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">
                            {r.source}
                          </span>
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
                    {submitting
                      ? "Importing..."
                      : `Import ${validImportCount || ""} Leads`}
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {step.desc}
                      </p>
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
