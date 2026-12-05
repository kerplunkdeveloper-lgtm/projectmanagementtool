import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiSearch,
  FiUpload,
  FiDownload,
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiPhone,
  FiMail,
  FiCalendar,
  FiTarget,
  FiCheckCircle,
  FiClock,
  FiPhoneCall,
  FiPhoneMissed,
  FiXCircle,
  FiMoreHorizontal,
  FiMenu,
  FiBriefcase,
  FiUser,
  FiUserPlus,
  FiUsers,
  FiMapPin,
  FiTag,
  FiStar,
  FiGrid,
  FiList,
  FiChevronRight,
  FiSave,
  FiFileText,
  FiLayers,
} from "react-icons/fi";
import { FaWhatsapp, FaHandshake } from "react-icons/fa";
import { useNavigate, useOutletContext } from "react-router-dom";
import CustomSelect from "./components/CustomSelect";
import MultiSelect from "./components/MultiSelect";
import { SERVICE_OPTIONS, toServices } from "./components/leadServices";
import CrmPeriodFilter from "./components/CrmPeriodFilter";
import StatCard from "./components/StatCard";
import Pager from "./components/Pager";
import { TableSkeleton, ActivitySkeleton } from "./components/CrmSkeleton";
import { useSocketContext } from "../../context/SocketContext";
import {
  getContacts,
  getLeadFilterOptions,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  importLeads,
} from "../../services/leadService";
import { getFollowUps } from "../../services/followUpService";

const LIFECYCLE_META = {
  "New Lead": {
    label: "New Lead",
    status: "New lead",
    icon: FiClock,
    pill: "bg-amber-200 text-slate-900 border-amber-300 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/35",
  },
  "Under Followup": {
    label: "Under Followup",
    status: "Under followup",
    icon: FiPhoneCall,
    pill: "bg-sky-200 text-blue-700 border-sky-300 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/35",
  },
  Won: {
    label: "Won",
    status: "Won",
    icon: FiCheckCircle,
    pill: "bg-green-600 text-green-100 border-green-700 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35",
  },
  "Not Required": {
    label: "Not Required",
    status: "Not required",
    icon: FiXCircle,
    pill: "bg-red-400 text-slate-900 border-red-500 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35",
  },
  "No Response": {
    label: "No Response",
    status: "No Response",
    icon: FiPhoneMissed,
    pill: "bg-neutral-700 text-neutral-100 border-neutral-800 dark:bg-slate-400/15 dark:text-slate-300 dark:border-slate-400/30",
  },
};

const LIFECYCLE_KEYS = Object.keys(LIFECYCLE_META);

const TAG_TONES = [
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
];

const AVATAR_TONES = [
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
];

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatShortDate = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};

const formatINR = (amount) => `₹${(Number(amount) || 0).toLocaleString("en-IN")}`;

const getInitials = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const toneFromStr = (str, palette = AVATAR_TONES) => {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) | 0;
  return palette[Math.abs(h) % palette.length];
};

const phoneDigits = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

const escapeCsvCell = (val) => {
  const s = String(val ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// RFC-4180 CSV parser
const parseCSV = (text) => {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
};

const EMPTY_FORM = () => ({
  name: "",
  clientName: "",
  email: "",
  phone: "",
  location: "",
  column12: "",
  lifecycleStage: "New Lead",
  interest: "",
  service: [],
  tags: "",
  notes: "",
});

export default function Contacts() {
  const navigate = useNavigate();
  const { socket } = useSocketContext();
  const { setSidebarOpen } = useOutletContext() || {};
  const fetchSeq = useRef(0);
  const fileRef = useRef(null);

  const [contacts, setContacts] = useState([]);
  const [availableTags, setAvailableTags] = useState([]);
  const [kpis, setKpis] = useState({
    totalContacts: 0,
    newThisMonth: 0,
    activeProspects: 0,
    customers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterOptions, setFilterOptions] = useState({ company: [], incharge: [] });

  // Filters & view
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState("All");
  const [companyFilter, setCompanyFilter] = useState("All");
  const [ownerFilter, setOwnerFilter] = useState("All");
  const [tagFilter, setTagFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortField, setSortField] = useState("lastActivity"); // "name" | "company" | "lastActivity"
  const [sortDir, setSortDir] = useState("desc");
  const [viewMode, setViewMode] = useState("table"); // "table" | "grid"
  const [page, setPage] = useState(1);
  const limit = 10;

  // Selection, menus, drawer
  const [selectedIds, setSelectedIds] = useState([]);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [selectedContact, setSelectedContact] = useState(null);
  const selectedContactIdRef = useRef(null);
  useEffect(() => {
    selectedContactIdRef.current = selectedContact?._id || null;
  }, [selectedContact]);
  const [drawerTab, setDrawerTab] = useState("overview"); // "overview" | "deals" | "activities" | "notes"
  const [drawerActivities, setDrawerActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState("");
  const [drawerNotes, setDrawerNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Add / Edit / Import Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [form, setForm] = useState(() => EMPTY_FORM());
  const [submitting, setSubmitting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const loadFilterOptions = useCallback(async () => {
    try {
      const res = await getLeadFilterOptions();
      if (res.success && res.data) setFilterOptions(res.data);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    loadFilterOptions();
  }, [loadFilterOptions]);

  const fetchContacts = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++fetchSeq.current;
      if (silent) loadFilterOptions();
      if (!silent) setLoading(true);
      try {
        const res = await getContacts({
          search: debouncedSearch,
          lifecycle: lifecycleFilter,
          company: companyFilter,
          owner: ownerFilter,
          tag: tagFilter,
          dateFrom,
          dateTo,
        });
        if (reqId !== fetchSeq.current) return;
        const list = res.data || [];
        setContacts(list);
        if (res.tags) setAvailableTags(res.tags);
        if (res.kpis) setKpis(res.kpis);
        // Refresh the open drawer (read via ref so this callback doesn't change on every selection)
        const openId = selectedContactIdRef.current;
        if (openId) {
          const updated = list.find((c) => c._id === openId);
          if (updated) {
            setSelectedContact(updated);
            setDrawerNotes(updated.notes || "");
          }
        }
      } catch (err) {
        if (!silent && reqId === fetchSeq.current) {
          toast.error(err.response?.data?.message || "Failed to load contacts");
        }
      } finally {
        if (!silent && reqId === fetchSeq.current) setLoading(false);
      }
    },
    [debouncedSearch, lifecycleFilter, companyFilter, ownerFilter, tagFilter, dateFrom, dateTo, loadFilterOptions]
  );

  useEffect(() => {
    fetchContacts();
  }, [debouncedSearch, lifecycleFilter, companyFilter, ownerFilter, tagFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (!socket) return;
    let timer;
    const onSync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchContacts({ silent: true }), 250);
    };
    socket.on("lead_updated", onSync);
    socket.on("followup_updated", onSync);
    return () => {
      clearTimeout(timer);
      socket.off("lead_updated", onSync);
      socket.off("followup_updated", onSync);
    };
  }, [socket, fetchContacts]);

  useEffect(() => {
    if (!selectedContact?._id) return;
    let cancelled = false;
    setLoadingActivities(true);
    getFollowUps({ leadId: selectedContact._id, limit: 25 })
      .then((res) => {
        if (!cancelled) setDrawerActivities(res.data || []);
      })
      .catch(() => {
        if (!cancelled) setDrawerActivities([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingActivities(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedContact?._id]);

  const sortedContacts = useMemo(() => {
    const arr = [...contacts];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      if (sortField === "name") {
        return (a.name || a.phone || "").localeCompare(b.name || b.phone || "") * dir;
      }
      if (sortField === "company") {
        return (a.clientName || "").localeCompare(b.clientName || "") * dir;
      }
      return (new Date(a.lastActivityAt || 0) - new Date(b.lastActivityAt || 0)) * dir;
    });
    return arr;
  }, [contacts, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedContacts.length / limit));
  const pagedContacts = useMemo(() => {
    const start = (page - 1) * limit;
    return sortedContacts.slice(start, start + limit);
  }, [sortedContacts, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const linkedDeals = useMemo(() => {
    if (!selectedContact) return [];
    return contacts.filter(
      (c) =>
        c._id === selectedContact._id ||
        (selectedContact.phone && c.phone === selectedContact.phone) ||
        (selectedContact.clientName &&
          c.clientName &&
          c.clientName.toLowerCase() === selectedContact.clientName.toLowerCase())
    );
  }, [contacts, selectedContact]);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const openDrawer = (contact) => {
    setSelectedContact(contact);
    setDrawerNotes(contact.notes || "");
    setDrawerTab("overview");
    setAddingTag(false);
    setNewTagText("");
  };

  const openAddModal = () => {
    setEditingContact(null);
    setForm(EMPTY_FORM());
    setModalOpen(true);
  };

  const openEditModal = (contact) => {
    setEditingContact(contact);
    setForm({
      name: contact.name || "",
      clientName: contact.clientName || "",
      email: contact.email || "",
      phone: contact.phone || "",
      location: contact.location || "",
      column12: contact.column12 || "",
      lifecycleStage: contact.lifecycleStage || "New Lead",
      interest: contact.interest || "",
      service: toServices(contact.service),
      tags: (contact.tags || []).join(", "),
      notes: contact.notes || "",
    });
    setModalOpen(true);
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    if (!form.phone.trim()) {
      toast.error("Phone number is required");
      return;
    }
    setSubmitting(true);
    try {
      const meta = LIFECYCLE_META[form.lifecycleStage] || LIFECYCLE_META["New Lead"];
      const payload = {
        name: form.name.trim(),
        clientName: form.clientName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        location: form.location.trim(),
        column12: form.column12.trim(),
        status: meta.status,
        interest: form.interest.trim(),
        service: form.service,
        tags: form.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        notes: form.notes.trim(),
      };
      if (editingContact) {
        await updateLead(editingContact._id, payload);
        toast.success("Contact updated");
      } else {
        await createLead(payload);
        toast.success("Contact added");
      }
      setModalOpen(false);
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save contact");
    } finally {
      setSubmitting(false);
    }
  };

  // Inline Services edit from the table (saved once when the dropdown closes)
  const handleServicesChange = async (contact, nextServices) => {
    const previous = contact.service;
    const apply = (val) => setContacts((curr) => curr.map((c) => (c._id === contact._id ? { ...c, service: val } : c)));
    apply(nextServices);
    try {
      await updateLead(contact._id, { service: nextServices });
      toast.success(nextServices.length ? `Services updated (${nextServices.length})` : "Services cleared");
      fetchContacts({ silent: true });
    } catch (err) {
      apply(previous);
      toast.error(err.response?.data?.message || "Failed to update services");
    }
  };

  const handleToggleStar = async (contact) => {
    try {
      await updateLead(contact._id, { isStarred: !contact.isStarred });
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update favorite");
    }
  };

  const handleAddTag = async (e) => {
    e.preventDefault();
    const clean = newTagText.trim();
    if (!clean || !selectedContact) return;
    const nextTags = [...new Set([...(selectedContact.tags || []), clean])];
    try {
      await updateLead(selectedContact._id, { tags: nextTags });
      setNewTagText("");
      setAddingTag(false);
      toast.success("Tag added");
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add tag");
    }
  };

  const handleRemoveTag = async (tagToRemove) => {
    if (!selectedContact) return;
    const nextTags = (selectedContact.tags || []).filter((t) => t !== tagToRemove);
    try {
      await updateLead(selectedContact._id, { tags: nextTags });
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove tag");
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedContact) return;
    setSavingNotes(true);
    try {
      await updateLead(selectedContact._id, { notes: drawerNotes.trim() });
      toast.success("Notes saved");
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save notes");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDeleteContact = async (contact) => {
    if (!window.confirm(`Delete "${contact.name || contact.clientName || contact.phone}"?`)) return;
    try {
      await deleteLead(contact._id);
      if (selectedContact?._id === contact._id) setSelectedContact(null);
      toast.success("Contact deleted");
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete contact");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected contact(s)?`)) return;
    try {
      await bulkDeleteLeads(selectedIds);
      if (selectedContact && selectedIds.includes(selectedContact._id)) setSelectedContact(null);
      setSelectedIds([]);
      toast.success("Contacts deleted");
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleExportCsv = () => {
    if (sortedContacts.length === 0) {
      toast.error("No contacts to export");
      return;
    }
    const headers = [
      "Contact Name",
      "Company",
      "Email",
      "Phone",
      "Services",
      "Lifecycle Stage",
      "Last Activity",
      "Owner",
      "Location",
      "Tags",
      "Notes",
    ];
    const rows = sortedContacts.map((c) =>
      [
        c.name,
        c.clientName,
        c.email,
        c.phone,
        toServices(c.service).join(" | "),
        c.lifecycleStage,
        formatDate(c.lastActivityAt),
        c.column12,
        c.location,
        (c.tags || []).join("; "),
        c.notes,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contacts-export-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${sortedContacts.length} contact(s)`);
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSV(String(reader.result || ""));
      if (parsed.length < 2) {
        toast.error("CSV must contain a header and at least one row");
        return;
      }
      const headers = parsed[0].map((h) => h.trim().toLowerCase());
      const idx = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));
      const iName = idx(["contact name", "name", "client name"]);
      const iComp = idx(["company"]);
      const iEmail = idx(["email"]);
      const iPhone = idx(["phone", "contact number", "mobile"]);
      const iStage = idx(["lifecycle", "status"]);
      const iOwner = idx(["owner", "incharge"]);
      const iLoc = idx(["location", "city"]);
      const iNotes = idx(["note", "remark"]);

      const mapped = parsed
        .slice(1)
        .map((r) => ({
          name: iName >= 0 ? r[iName] || "" : "",
          clientName: iComp >= 0 ? r[iComp] || "" : "",
          email: iEmail >= 0 ? r[iEmail] || "" : "",
          phone: iPhone >= 0 ? r[iPhone] || "" : "",
          status: iStage >= 0 ? r[iStage] || "New lead" : "New lead",
          column12: iOwner >= 0 ? r[iOwner] || "" : "",
          location: iLoc >= 0 ? r[iLoc] || "" : "",
          notes: iNotes >= 0 ? r[iNotes] || "" : "",
        }))
        .filter((r) => String(r.phone || "").trim());

      setImportRows(mapped);
      if (mapped.length === 0) toast.error("No rows with valid phone numbers found");
    };
    reader.readAsText(file);
  };

  const submitImport = async () => {
    if (importRows.length === 0) return;
    setSubmitting(true);
    try {
      const res = await importLeads(importRows);
      toast.success(`Imported ${res.insertedCount} contact(s)`);
      setImportOpen(false);
      setImportRows([]);
      setImportFileName("");
      fetchContacts({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelectAll = () => {
    const ids = pagedContacts.map((c) => c._id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allSelected) setSelectedIds((p) => p.filter((id) => !ids.includes(id)));
    else setSelectedIds((p) => [...new Set([...p, ...ids])]);
  };

  const kpiCards = [
    {
      label: "Total Contacts",
      value: kpis.totalContacts.toLocaleString("en-IN"),
      hint: "All CRM contacts",
      icon: FiUsers,
      theme: "slate",
    },
    {
      label: "New This Month",
      value: kpis.newThisMonth.toLocaleString("en-IN"),
      hint: "Added this month",
      icon: FiUserPlus,
      theme: "amber",
    },
    {
      label: "Active Prospects",
      value: kpis.activeProspects.toLocaleString("en-IN"),
      hint: "New & follow-up",
      icon: FiTarget,
      theme: "blue",
    },
    {
      label: "Customers",
      value: kpis.customers.toLocaleString("en-IN"),
      hint: "Won accounts",
      icon: FiCheckCircle,
      theme: "emerald",
    },
  ];

  const lifecycleOptions = [
    { value: "All", label: "Lifecycle: All" },
    { value: "New Lead", label: "New Lead" },
    { value: "Under Followup", label: "Under Followup" },
    { value: "Customer", label: "Customer (Won)" },
    { value: "Not Required", label: "Not Required" },
    { value: "No Response", label: "No Response" },
    { value: "Lost", label: "Lost (Not Required + No Response)" },
  ];

  const companyOptions = useMemo(
    () => [
      { value: "All", label: "Company: All" },
      ...(filterOptions.company || []).map((v) => ({ value: v, label: v })),
    ],
    [filterOptions.company]
  );

  const ownerOptions = useMemo(
    () => [
      { value: "All", label: "Owner: All" },
      ...(filterOptions.incharge || []).map((v) => ({ value: v, label: v })),
    ],
    [filterOptions.incharge]
  );

  const tagOptions = useMemo(
    () => [
      { value: "All", label: "Tags: All" },
      ...availableTags.map((t) => ({ value: t, label: t })),
    ],
    [availableTags]
  );

  const startIndex = sortedContacts.length === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, sortedContacts.length);

  return (
    <div className="p-2 sm:p-3 max-w-[1600px] mx-auto space-y-3">
      {/* Header */}
      <div className="relative rounded-xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#171717] dark:via-[#171717] dark:to-emerald-500/[0.07] px-3 sm:px-4 py-2.5">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
          <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-400/15 blur-3xl" />
        </div>
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-3">
            {setSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden -mr-2 p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30 shrink-0">
              <FiUsers className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white tracking-tight">
                Contacts
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Manage all your business contacts, clients, prospects and stakeholders in one place.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CrmPeriodFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={({ dateFrom: df, dateTo: dt }) => {
                setDateFrom(df);
                setDateTo(dt);
                setPage(1);
              }}
            />
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
              >
                <FiTrash2 className="w-3.5 h-3.5" /> Delete ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-white dark:hover:bg-white/10 cursor-pointer"
            >
              <FiUpload className="w-3.5 h-3.5" /> Import Contacts
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-white dark:hover:bg-white/10 cursor-pointer"
            >
              <FiDownload className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-semibold shadow-md shadow-emerald-600/25 cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" /> Add Contact
            </button>
          </div>
        </div>
      </div>

      {/* Main Content + Right Drawer */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full space-y-3">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {kpiCards.map((c) => (
              <StatCard key={c.label} {...c} loading={loading && contacts.length === 0} />
            ))}
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] p-2.5 shadow-xs">
            <div className="relative flex-1 min-w-[210px]">
              <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search contacts (name, company, email, phone...)"
                className="lead-field w-full h-8 !pl-9 !pr-8 !py-1.5 !text-xs !rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <FiX className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="w-[140px]">
              <CustomSelect
                value={lifecycleFilter}
                onChange={(v) => {
                  setLifecycleFilter(v);
                  setPage(1);
                }}
                options={lifecycleOptions}
                icon={FiLayers}
              />
            </div>

            <div className="w-[140px]">
              <CustomSelect
                value={companyFilter}
                onChange={(v) => {
                  setCompanyFilter(v);
                  setPage(1);
                }}
                options={companyOptions}
                icon={FiBriefcase}
              />
            </div>

            <div className="w-[130px]">
              <CustomSelect
                value={ownerFilter}
                onChange={(v) => {
                  setOwnerFilter(v);
                  setPage(1);
                }}
                options={ownerOptions}
                icon={FiUser}
              />
            </div>

            <div className="w-[125px]">
              <CustomSelect
                value={tagFilter}
                onChange={(v) => {
                  setTagFilter(v);
                  setPage(1);
                }}
                options={tagOptions}
                icon={FiTag}
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 p-0.5 bg-slate-50 dark:bg-white/5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                title="Table View"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === "table"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <FiList className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Card Grid View"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <FiGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Table or Grid */}
          {viewMode === "table" ? (
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-emerald-700 text-white text-[11px]">
                    <tr>
                      <th className="px-3 py-2.5 w-8">
                        <input
                          type="checkbox"
                          checked={
                            pagedContacts.length > 0 &&
                            pagedContacts.every((c) => selectedIds.includes(c._id))
                          }
                          onChange={toggleSelectAll}
                          className="accent-emerald-400 cursor-pointer"
                        />
                      </th>
                      <th
                        onClick={() => toggleSort("name")}
                        className="px-3 py-2.5 font-semibold cursor-pointer select-none whitespace-nowrap"
                      >
                        Contact Name ⇅
                      </th>
                      <th
                        onClick={() => toggleSort("company")}
                        className="px-3 py-2.5 font-semibold cursor-pointer select-none whitespace-nowrap"
                      >
                        Company ⇅
                      </th>
                      <th className="px-3 py-2.5 font-semibold">Email</th>
                      <th className="px-3 py-2.5 font-semibold">Phone</th>
                      <th className="px-3 py-2.5 font-semibold">Services</th>
                      <th className="px-3 py-2.5 font-semibold">Lifecycle Stage</th>
                      <th
                        onClick={() => toggleSort("lastActivity")}
                        className="px-3 py-2.5 font-semibold cursor-pointer select-none whitespace-nowrap"
                      >
                        Last Activity
                      </th>
                      <th className="px-3 py-2.5 font-semibold">Owner</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {loading ? (
                      <TableSkeleton rows={10} cols={10} checkbox avatar />
                    ) : pagedContacts.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                          No contacts found.
                        </td>
                      </tr>
                    ) : (
                      pagedContacts.map((contact) => {
                        const displayName = contact.name || contact.clientName || contact.phone;
                        const meta = LIFECYCLE_META[contact.lifecycleStage] || LIFECYCLE_META["New Lead"];
                        const StageIcon = meta.icon;
                        const isSelected = selectedContact?._id === contact._id;

                        return (
                          <tr
                            key={contact._id}
                            onClick={() => openDrawer(contact)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-emerald-50/70 dark:bg-emerald-500/10"
                                : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                            }`}
                          >
                            <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(contact._id)}
                                onChange={() =>
                                  setSelectedIds((p) =>
                                    p.includes(contact._id)
                                      ? p.filter((id) => id !== contact._id)
                                      : [...p, contact._id]
                                  )
                                }
                                className="accent-emerald-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${toneFromStr(
                                    displayName
                                  )}`}
                                >
                                  {getInitials(displayName)}
                                </span>
                                <span className="truncate max-w-[140px]">{displayName}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 max-w-[150px]">
                              <div className="flex items-center gap-1.5 truncate">
                                <FiBriefcase className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span className="truncate">{contact.clientName || "—"}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 max-w-[170px]">
                              {contact.email ? (
                                <div className="flex items-center gap-1.5 truncate">
                                  <FiMail className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{contact.email}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <FiPhone className="w-3 h-3 text-emerald-500 shrink-0" />
                                <span>{contact.phone}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 min-w-[200px] max-w-[320px]" onClick={(e) => e.stopPropagation()}>
                              <MultiSelect
                                compact
                                commitOnClose
                                icon={FiTag}
                                iconClass="text-teal-500"
                                value={toServices(contact.service)}
                                options={SERVICE_OPTIONS}
                                onChange={(v) => handleServicesChange(contact, v)}
                                placeholder="Select services"
                              />
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.pill}`}
                              >
                                <StageIcon className="w-3 h-3" />
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <FiCalendar className="w-3 h-3 text-slate-400" />
                                {formatDate(contact.lastActivityAt)}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {contact.column12 ? (
                                <span
                                  title={contact.column12}
                                  className={`w-7 h-7 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${toneFromStr(
                                    contact.column12
                                  )}`}
                                >
                                  {getInitials(contact.column12)}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td
                              className="px-3 py-2.5 text-right relative"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId(openMenuId === contact._id ? null : contact._id)
                                }
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <FiMoreHorizontal className="w-4 h-4" />
                              </button>
                              {openMenuId === contact._id && (
                                <div className="absolute right-3 mt-1 w-40 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#242424] shadow-xl py-1 z-40 text-left text-xs">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openDrawer(contact);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    <FiUser className="w-3.5 h-3.5" /> View Profile
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openEditModal(contact);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    <FiEdit2 className="w-3.5 h-3.5" /> Edit Contact
                                  </button>
                                  <a
                                    href={`tel:${contact.phone}`}
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                                  >
                                    <FiPhone className="w-3.5 h-3.5 text-sky-500" /> Call
                                  </a>
                                  <a
                                    href={`https://wa.me/${phoneDigits(contact.phone)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                                  >
                                    <FaWhatsapp className="w-3.5 h-3.5 text-emerald-500" /> WhatsApp
                                  </a>
                                  <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      handleDeleteContact(contact);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer"
                                  >
                                    <FiTrash2 className="w-3.5 h-3.5" /> Delete
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <Pager
                page={page}
                totalPages={totalPages}
                total={sortedContacts.length}
                start={startIndex}
                end={endIndex}
                noun="contacts"
                onPage={setPage}
              />
            </div>
          ) : (
            /* Grid View */
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {pagedContacts.map((contact) => {
                  const displayName = contact.name || contact.clientName || contact.phone;
                  const meta = LIFECYCLE_META[contact.lifecycleStage] || LIFECYCLE_META["New Lead"];
                  return (
                    <div
                      key={contact._id}
                      onClick={() => openDrawer(contact)}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] p-4 shadow-xs hover:shadow-md hover:border-emerald-300/70 transition-all cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${toneFromStr(
                              displayName
                            )}`}
                          >
                            {getInitials(displayName)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {contact.clientName || "No company"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${meta.pill}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <FiPhone className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{contact.phone}</span>
                        </div>
                        {contact.email && (
                          <div className="flex items-center gap-1.5 truncate">
                            <FiMail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{contact.email}</span>
                          </div>
                        )}
                      </div>

                      {contact.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {contact.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${toneFromStr(
                                t,
                                TAG_TONES
                              )}`}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717]">
                <Pager
                  page={page}
                  totalPages={totalPages}
                  total={sortedContacts.length}
                  start={startIndex}
                  end={endIndex}
                  noun="contacts"
                  onPage={setPage}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right-Side Contact Detail Drawer */}
        {selectedContact && (
          <aside className="w-full xl:w-[370px] shrink-0 rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#171717] shadow-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-11 h-11 rounded-full text-sm font-bold flex items-center justify-center shrink-0 ${toneFromStr(
                      selectedContact.name || selectedContact.phone
                    )}`}
                  >
                    {getInitials(selectedContact.name || selectedContact.clientName || selectedContact.phone)}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {selectedContact.name || selectedContact.clientName || selectedContact.phone}
                    </h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {selectedContact.clientName || "—"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleStar(selectedContact)}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      selectedContact.isStarred
                        ? "text-amber-500"
                        : "text-slate-400 hover:text-amber-500"
                    }`}
                    title="Star Contact"
                  >
                    <FiStar className={`w-4 h-4 ${selectedContact.isStarred ? "fill-amber-400" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedContact(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    (LIFECYCLE_META[selectedContact.lifecycleStage] || LIFECYCLE_META["New Lead"]).pill
                  }`}
                >
                  {selectedContact.lifecycleStage}
                </span>
              </div>
            </div>

            {/* Drawer Sub-tabs */}
            <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-white/10 text-[11px] font-semibold">
              {[
                ["overview", "Overview"],
                ["deals", "Deals"],
                ["activities", "Activities"],
                ["notes", "Notes"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDrawerTab(key)}
                  className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                    drawerTab === key
                      ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-4 text-xs space-y-4">
              {drawerTab === "overview" && (
                <>
                  {/* Contact Details */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-slate-800 dark:text-white">Contact Details</span>
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedContact)}
                        className="p-1 rounded text-slate-400 hover:text-emerald-600 cursor-pointer"
                        title="Edit Contact"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-2 text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-2">
                        <FiMail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{selectedContact.email || "No email"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FiPhone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{selectedContact.phone}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FiBriefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{selectedContact.clientName || "No company"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FiMapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{selectedContact.location || "No location"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FiUser className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Owner: {selectedContact.column12 || "Unassigned"}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <FiTag className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        {toServices(selectedContact.service).length ? (
                          <div className="flex flex-wrap gap-1">
                            {toServices(selectedContact.service).map((sv) => (
                              <span
                                key={sv}
                                className="px-1.5 py-px rounded-md text-[10.5px] font-medium bg-teal-50 text-teal-700 ring-1 ring-teal-600/15 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20"
                              >
                                {sv}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span>No services</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Tags */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="font-bold text-slate-800 dark:text-white mb-2">Tags</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(selectedContact.tags || []).map((t) => (
                        <span
                          key={t}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${toneFromStr(
                            t,
                            TAG_TONES
                          )}`}
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(t)}
                            className="hover:opacity-70 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {addingTag ? (
                        <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={newTagText}
                            onChange={(e) => setNewTagText(e.target.value)}
                            placeholder="Tag..."
                            className="w-24 px-2 py-0.5 rounded border border-slate-300 dark:border-white/20 bg-white dark:bg-white/5 text-[11px]"
                          />
                          <button
                            type="submit"
                            className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAddingTag(true)}
                          className="px-2 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-white/20 text-slate-500 hover:text-emerald-600 text-[11px] font-medium cursor-pointer"
                        >
                          + Add Tag
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Recent Activity */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-slate-800 dark:text-white">Recent Activity</span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab("activities")}
                        className="text-[11px] font-semibold text-emerald-600 hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>
                    <div className="space-y-2">
                      {drawerActivities.slice(0, 2).map((act) => (
                        <div key={act._id} className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {act.type}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {act.purpose}
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatShortDate(act.scheduledAt)}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            Lead Created
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Source: {selectedContact.source || "Google"}
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatShortDate(selectedContact.date || selectedContact.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-slate-800 dark:text-white">Notes</span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab("notes")}
                        className="p-1 rounded text-slate-400 hover:text-emerald-600 cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 p-2.5 text-slate-600 dark:text-slate-300">
                      {selectedContact.notes || "No notes added yet."}
                    </div>
                  </div>

                  {/* Linked Deals */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setDrawerTab("deals")}
                      className="w-full flex items-center justify-between font-bold text-slate-800 dark:text-white mb-2 cursor-pointer"
                    >
                      <span>Linked Deals ({linkedDeals.length})</span>
                      <FiChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                    <div
                      onClick={() => navigate(`../deals?deal=${selectedContact._id}`, { relative: "path" })}
                      className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 p-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FaHandshake className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {selectedContact.dealName || selectedContact.interest || selectedContact.clientName || "Deal"}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {formatINR(selectedContact.dealValue)}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 shrink-0">
                        {selectedContact.pipelineStage}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {drawerTab === "deals" && (
                <div className="space-y-2.5">
                  {linkedDeals.map((d) => (
                    <div
                      key={d._id}
                      onClick={() => navigate(`../deals?deal=${d._id}`, { relative: "path" })}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {d.dealName || d.interest || d.clientName || d.phone}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatINR(d.dealValue)} · {d.pipelineStage}
                        </div>
                      </div>
                      <FiChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === "activities" && (
                <div className="space-y-2.5">
                  {loadingActivities ? (
                    <ActivitySkeleton />
                  ) : drawerActivities.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">
                      No follow-up activities recorded yet.
                    </div>
                  ) : (
                    drawerActivities.map((act) => (
                      <div
                        key={act._id}
                        className="rounded-lg border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white">{act.type}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10">
                            {act.status}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{act.purpose}</div>
                        <div className="text-[10px] text-slate-400">{formatDate(act.scheduledAt)}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {drawerTab === "notes" && (
                <div className="space-y-3">
                  <textarea
                    rows={5}
                    value={drawerNotes}
                    onChange={(e) => setDrawerNotes(e.target.value)}
                    placeholder="Write notes for this contact..."
                    className="w-full p-3 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={handleSaveNotes}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <FiSave className="w-3.5 h-3.5" />
                    {savingNotes ? "Saving..." : "Save Notes"}
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add / Edit Contact Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171717] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingContact ? "Edit Contact" : "Add New Contact"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Arjun Kumar"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company
                  </label>
                  <input
                    type="text"
                    value={form.clientName}
                    onChange={(e) => setForm((f) => ({ ...f, clientName: e.target.value }))}
                    placeholder="e.g. Kanni Ayurveda"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="arjun@kanniayurveda.in"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="95003 34908"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lifecycle Stage
                  </label>
                  <select
                    value={form.lifecycleStage}
                    onChange={(e) => setForm((f) => ({ ...f, lifecycleStage: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white"
                  >
                    {LIFECYCLE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Owner
                  </label>
                  <input
                    type="text"
                    value={form.column12}
                    onChange={(e) => setForm((f) => ({ ...f, column12: e.target.value }))}
                    placeholder="e.g. Aswath"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Pondicherry"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Services</label>
                  <MultiSelect
                    icon={FiTag}
                    iconClass="text-teal-500"
                    value={form.service}
                    options={SERVICE_OPTIONS}
                    onChange={(v) => setForm((f) => ({ ...f, service: v }))}
                    placeholder="Select one or more services"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.tags}
                    onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="SEO, Website, Q4 Campaign"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200/80 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Saving..." : editingContact ? "Save Changes" : "Add Contact"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Contacts Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3"
          onClick={() => setImportOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171717] shadow-2xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Import Contacts (CSV)</h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Upload a CSV with columns: Contact Name, Company, Email, Phone, Lifecycle Stage, Owner, Location, Notes.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full py-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
            >
              {importFileName ? `${importFileName} (${importRows.length} valid rows)` : "Click to choose a CSV file"}
            </button>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || importRows.length === 0}
                onClick={submitImport}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Importing..." : `Import (${importRows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
