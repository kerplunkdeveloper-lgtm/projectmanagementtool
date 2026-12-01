import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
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
  FiMessageCircle,
  FiTag,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiFileText,
  FiUserPlus,
} from "react-icons/fi";
import { FaInfinity } from "react-icons/fa";
import { useSocketContext } from "../../context/SocketContext";
import { getClients } from "../../features/clients/clientslice";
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
    return <FiMessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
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
    notes: idxNotes >= 0 ? cols[idxNotes] || "" : "",
  }));
};

const Leads = () => {
  const dispatch = useDispatch();
  const { socket } = useSocketContext() || {};
  const { clients = [] } = useSelector((state) => state.clients || {});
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
  const [clientFilter, setClientFilter] = useState("All");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;

  useEffect(() => {
    if (!clients || clients.length === 0) {
      dispatch(getClients());
    }
  }, [dispatch, clients?.length]);

  const sortedClients = useMemo(
    () =>
      [...(clients || [])].sort((a, b) =>
        (a.companyName || "").localeCompare(b.companyName || "")
      ),
    [clients]
  );

  const [selectedIds, setSelectedIds] = useState([]);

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
      "Name,CountryCode,Phone,Email,ClientName,Source,Status,Interest,Notes",
      "Arjun Kumar,+91,98765 43210,arjun@example.com,,Meta Lead Ad,New,Social Media Marketing,Interested in monthly retainer",
      "Priya S,+91,98401 11223,priya@example.com,,Website,Contacted,Website Development,Requested quotation",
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

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Leads
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage and track all your leads in one place.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAddModal("import")}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <FiUpload className="w-4 h-4" />
            Import Leads
          </button>
          <button
            type="button"
            onClick={() => openAddModal("manual")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <FiPlus className="w-4 h-4" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-[#161616] rounded-xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto px-4 border-b border-slate-200/80 dark:border-white/10">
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
                className={`inline-flex items-center gap-2 px-3 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                    : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                  }`}
                >
                  {countVal}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-100 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs min-w-[200px]">
             
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search leads..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1e1e1e] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1e1e1e] text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
            >
              <option value="All">All Sources</option>
              {SOURCE_OPTIONS.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <select
              value={clientFilter}
              onChange={(e) => {
                setClientFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1e1e1e] text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer max-w-[190px]"
            >
              <option value="All">All Clients</option>
              {sortedClients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FiTrash2 className="w-3.5 h-3.5" />
              Delete Selected ({selectedIds.length})
            </button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">Name</th>
                <th className="py-3 px-3">Client</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 hidden md:table-cell">Interest</th>
                <th className="py-3 pr-4 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-sm">
              {loading && leads.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 pl-4 pr-2">
                      <div className="w-4 h-4 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-4 w-32 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-4 w-24 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-4 w-28 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-4 w-24 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-6 w-20 bg-slate-200 dark:bg-white/10 rounded-md" />
                    </td>
                    <td className="py-3.5 px-3 hidden md:table-cell">
                      <div className="h-4 w-28 bg-slate-200 dark:bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 pr-4 pl-3 text-right">
                      <div className="h-6 w-14 bg-slate-200 dark:bg-white/10 rounded ml-auto" />
                    </td>
                  </tr>
                ))
              ) : leads.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-slate-500 dark:text-slate-400 text-sm"
                  >
                    No leads found. Click{" "}
                    <button
                      type="button"
                      onClick={() => openAddModal("manual")}
                      className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                    >
                      + Add Lead
                    </button>{" "}
                    or{" "}
                    <button
                      type="button"
                      onClick={() => openAddModal("import")}
                      className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                    >
                      Import Leads
                    </button>{" "}
                    to get started.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => {
                  const isChecked = selectedIds.includes(lead._id);
                  const displayPhone = [lead.countryCode, lead.phone]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <tr
                      key={lead._id}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(lead._id)}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {lead.name}
                        </div>
                        {lead.email && (
                          <div className="text-xs text-slate-400 dark:text-slate-500">
                            {lead.email}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                        {(typeof lead.client === "object" && lead.client?.companyName) ||
                          lead.clientName ||
                          "—"}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {displayPhone}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
                          {renderSourceIcon(lead.source)}
                          <span>{lead.source || "Manual"}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <select
                          value={lead.status || "New"}
                          onChange={(e) =>
                            handleInlineStatusChange(lead, e.target.value)
                          }
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer focus:outline-none ${
                            STATUS_STYLES[lead.status] || STATUS_STYLES.New
                          }`}
                        >
                          {STATUS_TABS.filter((t) => t.key !== "All").map((st) => (
                            <option
                              key={st.key}
                              value={st.key}
                              className="bg-white dark:bg-[#1e1e1e] text-slate-800 dark:text-slate-100"
                            >
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-3 hidden md:table-cell text-xs text-slate-600 dark:text-slate-400 max-w-[200px] truncate">
                        {lead.interest || "—"}
                      </td>
                      <td className="py-3.5 pr-4 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            title="Edit lead"
                            className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          >
                            <FiEdit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead._id)}
                            title="Delete lead"
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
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
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing {startIndex}–{endIndex} of {total} leads
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                <FiChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit / Import Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]">
          <div className="w-full max-w-lg bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10">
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
              <form onSubmit={handleSaveLead} className="p-6 space-y-4">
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
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Phone <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex rounded-lg border border-slate-200 dark:border-white/15 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500">
                      <select
                        value={form.countryCode}
                        onChange={(e) =>
                          setForm({ ...form, countryCode: e.target.value })
                        }
                        className="px-2 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-[#2a2a2a] text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-white/15 focus:outline-none cursor-pointer"
                      >
                        {COUNTRY_CODES.map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        value={form.phone}
                        onChange={(e) =>
                          setForm({ ...form, phone: e.target.value })
                        }
                        placeholder="Enter phone number"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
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
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Source
                    </label>
                    <select
                      value={form.source}
                      onChange={(e) =>
                        setForm({ ...form, source: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
                    >
                      {SOURCE_OPTIONS.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {editingLead && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
                    >
                      {STATUS_TABS.filter((t) => t.key !== "All").map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Client Name
                    </label>
                    <select
                      value={form.client}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const matched = sortedClients.find((c) => c._id === selectedId);
                        setForm({
                          ...form,
                          client: selectedId,
                          clientName: matched ? matched.companyName : "",
                        });
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="">Select client (optional)</option>
                      {sortedClients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.companyName}
                        </option>
                      ))}
                    </select>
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
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                    <datalist id="lead-interest-options">
                      {INTEREST_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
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
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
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
                      Name, Phone, Email, Source, Status, Interest, Notes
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
                  className="border-2 border-dashed border-slate-200 dark:border-white/15 rounded-xl p-6 text-center hover:border-emerald-500/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-500/5 transition-colors cursor-pointer"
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
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting || validImportCount === 0}
                    onClick={handleImportSubmit}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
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
    </div>
  );
};

export default Leads;
