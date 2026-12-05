import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiTag,
  FiSearch,
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiPhone,
  FiCalendar,
  FiTarget,
  FiAward,
  FiCheckCircle,
  FiClock,
  FiPhoneCall,
  FiFileText,
  FiSliders,
  FiMoreHorizontal,
  FiMenu,
  FiBriefcase,
  FiUser,
  FiTrendingUp,
  FiXCircle,
  FiColumns,
  FiMail,
  FiLayers,
  FiBarChart2,
  FiList,
  FiArrowRight,
  FiSave,
} from "react-icons/fi";
import { FaWhatsapp, FaRupeeSign } from "react-icons/fa";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import CustomSelect from "./components/CustomSelect";
import MultiSelect from "./components/MultiSelect";
import { SERVICE_OPTIONS, toServices } from "./components/leadServices";
import CrmPeriodFilter from "./components/CrmPeriodFilter";
import StatCard from "./components/StatCard";
import Pager from "./components/Pager";
import { TableSkeleton, ActivitySkeleton } from "./components/CrmSkeleton";
import { LeadFileCell, LeadFileViewer } from "./components/LeadFiles";
import { LEAD_FILE_FIELDS } from "./components/leadFileUtils";
import { useSocketContext } from "../../context/SocketContext";
import {
  getPipeline,
  getLeadFilterOptions,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
} from "../../services/leadService";
import { getFollowUps } from "../../services/followUpService";

const STAGE_META = {
  "New Lead": {
    label: "New Lead",
    icon: FiClock,
    defaultProb: 10,
    pill: "bg-amber-200 text-slate-900 border-amber-300 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/35",
    bar: "bg-amber-500",
  },
  Contacted: {
    label: "Contacted",
    icon: FiPhoneCall,
    defaultProb: 20,
    pill: "bg-sky-200 text-blue-700 border-sky-300 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/35",
    bar: "bg-sky-500",
  },
  Qualified: {
    label: "Qualified",
    icon: FiAward,
    defaultProb: 40,
    pill: "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/35",
    bar: "bg-teal-500",
  },
  "Proposal Sent": {
    label: "Proposal Sent",
    icon: FiFileText,
    defaultProb: 60,
    pill: "bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-400/15 dark:text-violet-300 dark:border-violet-400/35",
    bar: "bg-violet-500",
  },
  Negotiation: {
    label: "Negotiation",
    icon: FiSliders,
    defaultProb: 75,
    pill: "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-400/15 dark:text-orange-300 dark:border-orange-400/35",
    bar: "bg-orange-500",
  },
  Won: {
    label: "Won",
    icon: FiCheckCircle,
    defaultProb: 100,
    pill: "bg-green-600 text-green-100 border-green-700 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35",
    bar: "bg-emerald-500",
  },
  Lost: {
    label: "Lost",
    icon: FiXCircle,
    defaultProb: 0,
    pill: "bg-red-400 text-slate-900 border-red-500 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35",
    bar: "bg-rose-500",
  },
};

const STAGE_KEYS = Object.keys(STAGE_META);
const SOURCE_OPTIONS = ["Google", "Website", "Ads", "Referral", "Social Media", "Walk-in", "Other"];

const SORT_OPTIONS = [
  { value: "expectedClose", label: "Sort: Expected Close" },
  { value: "valueDesc", label: "Sort: Value (High → Low)" },
  { value: "probDesc", label: "Sort: Probability" },
  { value: "newest", label: "Sort: Newest" },
];

const AVATAR_TONES = [
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
];

const todayISO = () => new Date().toISOString().slice(0, 10);

const toInputDate = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
};

const formatDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatINRCompact = (amount) => {
  const n = Number(amount) || 0;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
};

const formatINRFull = (amount) => `₹${(Number(amount) || 0).toLocaleString("en-IN")}`;

const getDealTitle = (deal) => {
  if (deal?.dealName) return deal.dealName;
  if (deal?.clientName && deal?.interest) return `${deal.clientName} – ${deal.interest}`;
  return deal?.clientName || deal?.name || deal?.phone || "Untitled Deal";
};

const getInitials = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "UN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const avatarTone = (str) => {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) hash = (hash * 31 + str.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
};

const phoneDigits = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

const EMPTY_FORM = () => ({
  date: todayISO(),
  dealName: "",
  clientName: "",
  name: "",
  email: "",
  phone: "",
  industry: "",
  location: "",
  interest: "",
  service: [],
  source: "Google",
  column12: "",
  pipelineStage: "New Lead",
  dealValue: "",
  probability: "10",
  expectedCloseDate: "",
  priority: "Medium",
  notes: "",
});

export default function Deals() {
  const navigate = useNavigate();
  const { socket } = useSocketContext();
  const { setSidebarOpen } = useOutletContext() || {};
  const fetchSeq = useRef(0);

  const [deals, setDeals] = useState([]);
  const [kpis, setKpis] = useState({
    totalDeals: 0,
    openDeals: 0,
    pipelineValue: 0,
    wonValue: 0,
    wonCount: 0,
    wonThisMonthCount: 0,
    wonThisMonthValue: 0,
    winRate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterOptions, setFilterOptions] = useState({ incharge: [], industry: [] });

  // Tabs & filters
  const [activeTab, setActiveTab] = useState("deals"); // "deals" | "forecast"
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("All");
  const [ownerFilter, setOwnerFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("expectedClose");
  const [page, setPage] = useState(1);
  const limit = 10;

  // Columns visibility
  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    company: true,
    contact: true,
    services: true,
    probability: true,
    expectedClose: true,
    owner: true,
  });

  // Selection, row menu, drawer
  const [selectedIds, setSelectedIds] = useState([]);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [selectedDeal, setSelectedDeal] = useState(null);
  const selectedDealIdRef = useRef(null);
  useEffect(() => {
    selectedDealIdRef.current = selectedDeal?._id || null;
  }, [selectedDeal]);
  const [drawerTab, setDrawerTab] = useState("overview"); // "overview" | "activities" | "notes" | "files"
  const [drawerActivities, setDrawerActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [viewer, setViewer] = useState(null);

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const [form, setForm] = useState(() => EMPTY_FORM());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const close = () => {
      setOpenMenuId(null);
      setColsOpen(false);
    };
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

  const fetchDeals = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++fetchSeq.current;
      if (silent) loadFilterOptions();
      if (!silent) setLoading(true);
      try {
        const res = await getPipeline({
          search: debouncedSearch,
          owner: ownerFilter,
          dateFrom,
          dateTo,
          includeLost: 1, // Show Lost in Deals table & allow filtering by Lost
        });
        if (reqId !== fetchSeq.current) return;
        const list = res.data || [];
        setDeals(list);
        if (res.kpis) setKpis(res.kpis);
        // Refresh the open drawer (read via ref so this callback doesn't change on every selection)
        const openId = selectedDealIdRef.current;
        if (openId) {
          const updated = list.find((d) => d._id === openId);
          if (updated) {
            setSelectedDeal(updated);
            setDrawerNotes(updated.notes || "");
          }
        }
      } catch (err) {
        if (!silent && reqId === fetchSeq.current) {
          toast.error(err.response?.data?.message || "Failed to load deals");
        }
      } finally {
        if (!silent && reqId === fetchSeq.current) setLoading(false);
      }
    },
    [debouncedSearch, ownerFilter, dateFrom, dateTo, loadFilterOptions]
  );

  useEffect(() => {
    fetchDeals();
  }, [debouncedSearch, ownerFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (!socket) return;
    let timer;
    const onLeadUpdated = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchDeals({ silent: true }), 250);
    };
    socket.on("lead_updated", onLeadUpdated);
    return () => {
      clearTimeout(timer);
      socket.off("lead_updated", onLeadUpdated);
    };
  }, [socket, fetchDeals]);

  // Load follow-up activities when drawer opens on a deal
  useEffect(() => {
    if (!selectedDeal?._id) return;
    let cancelled = false;
    setLoadingActivities(true);
    getFollowUps({ leadId: selectedDeal._id, limit: 25 })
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
  }, [selectedDeal?._id]);

  const filteredDeals = useMemo(() => {
    let list = deals;
    if (stageFilter !== "All") {
      list = list.filter((d) => d.pipelineStage === stageFilter);
    }
    const sorted = [...list];
    if (sortBy === "valueDesc") {
      sorted.sort((a, b) => (Number(b.dealValue) || 0) - (Number(a.dealValue) || 0));
    } else if (sortBy === "probDesc") {
      sorted.sort((a, b) => (Number(b.probability) || 0) - (Number(a.probability) || 0));
    } else if (sortBy === "expectedClose") {
      sorted.sort((a, b) => {
        const ta = a.expectedCloseDate ? new Date(a.expectedCloseDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.expectedCloseDate ? new Date(b.expectedCloseDate).getTime() : Number.MAX_SAFE_INTEGER;
        if (ta !== tb) return ta - tb;
        return new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt);
      });
    } else {
      sorted.sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
    }
    return sorted;
  }, [deals, stageFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / limit));
  const pagedDeals = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredDeals.slice(start, start + limit);
  }, [filteredDeals, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const stageOptions = useMemo(
    () => [
      { value: "All", label: "Stage: All" },
      ...STAGE_KEYS.map((s) => ({ value: s, label: s })),
    ],
    []
  );

  const ownerOptions = useMemo(
    () => [
      { value: "All", label: "Owner: All" },
      ...(filterOptions.incharge || []).map((v) => ({ value: v, label: v })),
    ],
    [filterOptions.incharge]
  );

  // Forecast breakdown by stage
  const forecastByStage = useMemo(() => {
    return STAGE_KEYS.filter((s) => s !== "Lost").map((stage) => {
      const list = deals.filter((d) => d.pipelineStage === stage);
      const totalVal = list.reduce((s, d) => s + (Number(d.dealValue) || 0), 0);
      const weightedVal = list.reduce(
        (s, d) => s + ((Number(d.dealValue) || 0) * (Number(d.probability) || 0)) / 100,
        0
      );
      const avgProb =
        list.length > 0
          ? Math.round(list.reduce((s, d) => s + (Number(d.probability) || 0), 0) / list.length)
          : STAGE_META[stage].defaultProb;
      return { stage, count: list.length, totalVal, weightedVal, avgProb };
    });
  }, [deals]);

  const totalWeightedForecast = useMemo(
    () => forecastByStage.reduce((s, r) => s + r.weightedVal, 0),
    [forecastByStage]
  );

  const openDrawer = (deal) => {
    setSelectedDeal(deal);
    setDrawerNotes(deal.notes || "");
    setDrawerTab("overview");
  };

  // Deep link from Contacts / Leads: /crm/deals?deal=<leadId> opens that deal's drawer
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedDealId = searchParams.get("deal");
  useEffect(() => {
    if (!linkedDealId || loading) return;
    const match = deals.find((d) => d._id === linkedDealId);
    if (match) openDrawer(match);
    else toast.error("That deal is outside the current filters");
    setSearchParams((p) => {
      p.delete("deal");
      return p;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedDealId, loading, deals]);

  const openAddDeal = () => {
    setEditingDeal(null);
    setForm(EMPTY_FORM());
    setModalOpen(true);
  };

  const openEditDeal = (deal) => {
    setEditingDeal(deal);
    setForm({
      date: toInputDate(deal.date || deal.createdAt) || todayISO(),
      dealName: deal.dealName || "",
      clientName: deal.clientName || "",
      name: deal.name || "",
      email: deal.email || "",
      phone: deal.phone || "",
      industry: deal.industry || "",
      location: deal.location || "",
      interest: deal.interest || "",
      service: toServices(deal.service),
      source: deal.source || "Google",
      column12: deal.column12 || "",
      pipelineStage: deal.pipelineStage || "New Lead",
      dealValue: deal.dealValue ? String(deal.dealValue) : "",
      probability:
        deal.probability !== null && deal.probability !== undefined ? String(deal.probability) : "",
      expectedCloseDate: toInputDate(deal.expectedCloseDate),
      priority: deal.priority || "Medium",
      notes: deal.notes || "",
    });
    setModalOpen(true);
  };

  const handleSaveDeal = async (e) => {
    e.preventDefault();
    if (!form.phone.trim()) {
      toast.error("Contact number is required");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        date: form.date || todayISO(),
        dealName: form.dealName.trim(),
        clientName: form.clientName.trim(),
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        industry: form.industry.trim(),
        location: form.location.trim(),
        interest: form.interest.trim(),
        service: form.service,
        source: form.source || "Google",
        column12: form.column12.trim(),
        pipelineStage: form.pipelineStage,
        dealValue: form.dealValue === "" ? 0 : Math.max(0, Number(form.dealValue) || 0),
        probability:
          form.probability === "" ? null : Math.min(100, Math.max(0, Number(form.probability) || 0)),
        expectedCloseDate: form.expectedCloseDate || null,
        priority: form.priority || "Medium",
        notes: form.notes.trim(),
      };
      if (editingDeal) {
        await updateLead(editingDeal._id, payload);
        toast.success("Deal updated");
      } else {
        await createLead(payload);
        toast.success("Deal created");
      }
      setModalOpen(false);
      fetchDeals({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save deal");
    } finally {
      setSubmitting(false);
    }
  };

  // Inline Services edit from the table (saved once when the dropdown closes)
  const handleServicesChange = async (deal, nextServices) => {
    const previous = deal.service;
    setDeals((curr) => curr.map((d) => (d._id === deal._id ? { ...d, service: nextServices } : d)));
    try {
      await updateLead(deal._id, { service: nextServices });
      toast.success(nextServices.length ? `Services updated (${nextServices.length})` : "Services cleared");
      fetchDeals({ silent: true });
    } catch (err) {
      setDeals((curr) => curr.map((d) => (d._id === deal._id ? { ...d, service: previous } : d)));
      toast.error(err.response?.data?.message || "Failed to update services");
    }
  };

  const handleMoveStage = async (deal, nextStage) => {
    if (deal.pipelineStage === nextStage) return;
    try {
      await updateLead(deal._id, {
        pipelineStage: nextStage,
        ...(nextStage === "Won" ? { probability: 100 } : {}),
      });
      toast.success(`Stage updated to ${nextStage}`);
      fetchDeals({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update stage");
    }
  };

  const handleDeleteDeal = async (deal) => {
    if (!window.confirm(`Delete "${getDealTitle(deal)}"? This also removes it from Leads.`)) return;
    try {
      await deleteLead(deal._id);
      if (selectedDeal?._id === deal._id) setSelectedDeal(null);
      toast.success("Deal deleted");
      fetchDeals({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete deal");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected deal(s)?`)) return;
    try {
      await bulkDeleteLeads(selectedIds);
      if (selectedDeal && selectedIds.includes(selectedDeal._id)) setSelectedDeal(null);
      setSelectedIds([]);
      toast.success("Selected deals deleted");
      fetchDeals({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedDeal) return;
    setSavingNotes(true);
    try {
      await updateLead(selectedDeal._id, { notes: drawerNotes.trim() });
      toast.success("Notes saved");
      fetchDeals({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save notes");
    } finally {
      setSavingNotes(false);
    }
  };

  const toggleSelectAll = () => {
    const ids = pagedDeals.map((d) => d._id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...ids])]);
    }
  };

  const kpiCards = [
    {
      label: "Total Pipeline Value",
      value: formatINRCompact((kpis.pipelineValue || 0) + (kpis.wonValue || 0)),
      hint: `${formatINRCompact(kpis.pipelineValue)} active`,
      icon: FaRupeeSign,
      theme: "slate",
    },
    {
      label: "Open Deals",
      value: kpis.openDeals ?? 0,
      hint: `${formatINRCompact(kpis.pipelineValue)} in pipeline`,
      icon: FiBriefcase,
      theme: "blue",
    },
    {
      label: "Won This Month",
      value: kpis.wonThisMonthCount ?? 0,
      hint: formatINRCompact(kpis.wonThisMonthValue),
      icon: FiAward,
      theme: "emerald",
    },
    {
      label: "Win Rate",
      value: `${kpis.winRate ?? 0}%`,
      hint: `${kpis.wonCount ?? 0} won overall`,
      icon: FiTarget,
      theme: "amber",
    },
  ];

  const startIndex = filteredDeals.length === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, filteredDeals.length);
  const nextPendingActivity = drawerActivities.find((a) => a.status !== "Completed");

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
                className="lg:hidden -mr-2 p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer shrink-0"
                title="Open Sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30 shrink-0">
              <FiBriefcase className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white tracking-tight">
                Deals
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Manage your sales pipeline, track deal value and close more business.
              </p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <CrmPeriodFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={({ dateFrom: df, dateTo: dt }) => {
                setDateFrom(df);
                setDateTo(dt);
                setPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {kpiCards.map((c) => (
          <StatCard key={c.label} {...c} loading={loading && deals.length === 0} />
        ))}
      </div>

      {/* Tabs + Add Deal */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("deals")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "deals"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
            }`}
          >
            <FiList className="w-3.5 h-3.5" /> Deals
          </button>
          <button
            type="button"
            onClick={() => navigate("../sales-pipeline", { relative: "path" })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <FiLayers className="w-3.5 h-3.5" /> Pipeline View
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("forecast")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "forecast"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
            }`}
          >
            <FiBarChart2 className="w-3.5 h-3.5" /> Forecast
          </button>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 text-xs font-semibold cursor-pointer"
            >
              <FiTrash2 className="w-3.5 h-3.5" /> Delete ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={openAddDeal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-sm shadow-emerald-600/25 cursor-pointer"
          >
            <FiPlus className="w-3.5 h-3.5" /> Add Deal
          </button>
        </div>
      </div>

      {/* Main Layout: Table/Forecast + Optional Right Drawer */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full space-y-3">
          {activeTab === "deals" ? (
            <>
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] p-2.5 shadow-xs">
                <div className="relative flex-1 min-w-[200px]">
                  <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search deals, company or contact..."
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
                    value={stageFilter}
                    onChange={(v) => {
                      setStageFilter(v);
                      setPage(1);
                    }}
                    options={stageOptions}
                    icon={FiLayers}
                  />
                </div>

                <div className="w-[140px]">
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

                <div className="w-[175px]">
                  <CustomSelect
                    value={sortBy}
                    onChange={setSortBy}
                    options={SORT_OPTIONS}
                    icon={FiTrendingUp}
                  />
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setColsOpen((o) => !o);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <FiColumns className="w-3.5 h-3.5" /> Columns
                  </button>
                  {colsOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] shadow-xl p-2 z-30 space-y-1 text-xs"
                    >
                      {[
                        ["company", "Company"],
                        ["contact", "Contact"],
                        ["services", "Services"],
                        ["probability", "Probability"],
                        ["expectedClose", "Expected Close"],
                        ["owner", "Owner"],
                      ].map(([k, label]) => (
                        <label
                          key={k}
                          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer text-slate-700 dark:text-slate-200"
                        >
                          <input
                            type="checkbox"
                            checked={visibleCols[k]}
                            onChange={() =>
                              setVisibleCols((c) => ({ ...c, [k]: !c[k] }))
                            }
                            className="accent-emerald-600"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Deals Table */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2.5 w-8">
                          <input
                            type="checkbox"
                            checked={
                              pagedDeals.length > 0 &&
                              pagedDeals.every((d) => selectedIds.includes(d._id))
                            }
                            onChange={toggleSelectAll}
                            className="accent-emerald-600 cursor-pointer"
                          />
                        </th>
                        <th className="px-3 py-2.5 font-semibold">Deal Name</th>
                        {visibleCols.company && <th className="px-3 py-2.5 font-semibold">Company</th>}
                        {visibleCols.contact && <th className="px-3 py-2.5 font-semibold">Contact</th>}
                        {visibleCols.services && <th className="px-3 py-2.5 font-semibold">Services</th>}
                        <th className="px-3 py-2.5 font-semibold">Stage</th>
                        <th className="px-3 py-2.5 font-semibold">Value</th>
                        {visibleCols.probability && (
                          <th className="px-3 py-2.5 font-semibold">Probability</th>
                        )}
                        {visibleCols.expectedClose && (
                          <th className="px-3 py-2.5 font-semibold">Expected Close</th>
                        )}
                        {visibleCols.owner && <th className="px-3 py-2.5 font-semibold">Owner</th>}
                        <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {loading ? (
                        <TableSkeleton
                          rows={10}
                          checkbox
                          cols={
                            5 +
                            ["company", "contact", "services", "probability", "expectedClose", "owner"].filter((k) => visibleCols[k]).length
                          }
                        />
                      ) : pagedDeals.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                            No deals found. Click "+ Add Deal" to create one.
                          </td>
                        </tr>
                      ) : (
                        pagedDeals.map((deal) => {
                          const meta = STAGE_META[deal.pipelineStage] || STAGE_META["New Lead"];
                          const StageIcon = meta.icon;
                          const isSelected = selectedDeal?._id === deal._id;
                          const prob = deal.probability ?? meta.defaultProb;

                          return (
                            <tr
                              key={deal._id}
                              onClick={() => openDrawer(deal)}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-emerald-50/70 dark:bg-emerald-500/10"
                                  : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                              }`}
                            >
                              <td
                                className="px-3 py-2.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(deal._id)}
                                  onChange={() =>
                                    setSelectedIds((prev) =>
                                      prev.includes(deal._id)
                                        ? prev.filter((id) => id !== deal._id)
                                        : [...prev, deal._id]
                                    )
                                  }
                                  className="accent-emerald-600 cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white max-w-[210px]">
                                <div className="truncate">{getDealTitle(deal)}</div>
                              </td>
                              {visibleCols.company && (
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 max-w-[160px]">
                                  <div className="flex items-center gap-1.5 truncate">
                                    <FiBriefcase className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                                    <span className="truncate">{deal.clientName || "—"}</span>
                                  </div>
                                </td>
                              )}
                              {visibleCols.contact && (
                                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <FiPhone className="w-3 h-3 text-emerald-500 shrink-0" />
                                    <span>{deal.phone}</span>
                                  </div>
                                </td>
                              )}
                              {visibleCols.services && (
                                <td className="px-3 py-2 min-w-[200px] max-w-[320px]" onClick={(e) => e.stopPropagation()}>
                                  <MultiSelect
                                    compact
                                    commitOnClose
                                    icon={FiTag}
                                    iconClass="text-teal-500"
                                    value={toServices(deal.service)}
                                    options={SERVICE_OPTIONS}
                                    onChange={(v) => handleServicesChange(deal, v)}
                                    placeholder="Select services"
                                  />
                                </td>
                              )}
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.pill}`}
                                >
                                  <StageIcon className="w-3 h-3" />
                                  {meta.label}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 font-bold whitespace-nowrap ${
                                  deal.pipelineStage === "Won"
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {formatINRFull(deal.dealValue)}
                              </td>
                              {visibleCols.probability && (
                                <td className="px-3 py-2.5 min-w-[100px]">
                                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    {prob}%
                                  </div>
                                  <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${meta.bar}`}
                                      style={{ width: `${Math.min(100, Math.max(0, prob))}%` }}
                                    />
                                  </div>
                                </td>
                              )}
                              {visibleCols.expectedClose && (
                                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5">
                                    <FiCalendar className="w-3 h-3 text-slate-400" />
                                    {deal.pipelineStage === "Won"
                                      ? formatDate(deal.closedAt || deal.updatedAt)
                                      : formatDate(deal.expectedCloseDate)}
                                  </span>
                                </td>
                              )}
                              {visibleCols.owner && (
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {deal.column12 ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <span
                                        className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center ${avatarTone(
                                          deal.column12
                                        )}`}
                                      >
                                        {getInitials(deal.column12)}
                                      </span>
                                      <span className="text-slate-700 dark:text-slate-200 font-medium">
                                        {deal.column12}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              )}
                              <td
                                className="px-3 py-2.5 text-right relative"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMenuId(openMenuId === deal._id ? null : deal._id)
                                  }
                                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <FiMoreHorizontal className="w-4 h-4" />
                                </button>

                                {openMenuId === deal._id && (
                                  <div className="absolute right-3 mt-1 w-44 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#242424] shadow-xl py-1 z-40 text-left text-xs">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        openDrawer(deal);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                    >
                                      <FiFileText className="w-3.5 h-3.5" /> View Details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        openEditDeal(deal);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                    >
                                      <FiEdit2 className="w-3.5 h-3.5" /> Edit Deal
                                    </button>
                                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                    {STAGE_KEYS.filter((s) => s !== deal.pipelineStage).map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          handleMoveStage(deal, s);
                                        }}
                                        className="w-full flex items-center gap-1.5 px-3 py-1 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                      >
                                        <FiArrowRight className="w-3 h-3 text-slate-400" /> Move to {s}
                                      </button>
                                    ))}
                                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleDeleteDeal(deal);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer"
                                    >
                                      <FiTrash2 className="w-3.5 h-3.5" /> Delete Deal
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

                {/* Pagination Footer */}
                <Pager
                  page={page}
                  totalPages={totalPages}
                  total={filteredDeals.length}
                  start={startIndex}
                  end={endIndex}
                  noun="deals"
                  onPage={setPage}
                />
              </div>
            </>
          ) : (
            /* Forecast Tab */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/20 bg-gradient-to-r from-emerald-50 to-teal-50/60 dark:from-emerald-500/10 dark:to-teal-500/5 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Total Weighted Revenue Forecast
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatINRFull(Math.round(totalWeightedForecast))}
                  </div>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Calculated as <span className="font-semibold">Deal Value × Win Probability %</span> across all open & won stages.
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Stage</th>
                      <th className="px-4 py-3 font-semibold">Deals</th>
                      <th className="px-4 py-3 font-semibold">Avg. Probability</th>
                      <th className="px-4 py-3 font-semibold">Total Value</th>
                      <th className="px-4 py-3 font-semibold">Weighted Forecast</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {forecastByStage.map((row) => {
                      const meta = STAGE_META[row.stage];
                      return (
                        <tr key={row.stage} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.pill}`}
                            >
                              {row.stage}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            {row.count}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {row.avgProb}%
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">
                            {formatINRFull(row.totalVal)}
                          </td>
                          <td className="px-4 py-3 font-bold text-emerald-600 dark:text-emerald-400">
                            {formatINRFull(Math.round(row.weightedVal))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right-Side Deal Detail Drawer */}
        {selectedDeal && (
          <aside className="w-full xl:w-[370px] shrink-0 rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#171717] shadow-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {getDealTitle(selectedDeal)}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedDeal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    (STAGE_META[selectedDeal.pipelineStage] || STAGE_META["New Lead"]).pill
                  }`}
                >
                  {selectedDeal.pipelineStage}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Deal ID: DL-{selectedDeal._id.slice(-4).toUpperCase()}
                </span>
              </div>
            </div>

            {/* Drawer Sub-tabs */}
            <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-white/10 text-[11px] font-semibold">
              {[
                ["overview", "Overview"],
                ["activities", "Activities"],
                ["notes", "Notes"],
                ["files", "Files"],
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
                  <div className="space-y-2.5">
                    {[
                      ["Company", selectedDeal.clientName || "—", FiBriefcase],
                      ["Contact Person", selectedDeal.name || "—", FiUser],
                      ["Phone", selectedDeal.phone || "—", FiPhone],
                      ["Email", selectedDeal.email || "—", FiMail],
                      ["Service", selectedDeal.interest || "—", FiLayers],
                      ["Deal Value", formatINRFull(selectedDeal.dealValue), FaRupeeSign],
                      [
                        selectedDeal.pipelineStage === "Won" ? "Closed On" : "Expected Close",
                        selectedDeal.pipelineStage === "Won"
                          ? formatDate(selectedDeal.closedAt || selectedDeal.updatedAt)
                          : formatDate(selectedDeal.expectedCloseDate),
                        FiCalendar,
                      ],
                      ["Owner", selectedDeal.column12 || "Unassigned", FiUser],
                    ].map(([label, val, Icon]) => (
                      <div key={label} className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                          <Icon className="w-3.5 h-3.5" /> {label}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white text-right truncate">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Deal Progress */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="flex items-center justify-between font-semibold mb-1.5">
                      <span className="text-slate-800 dark:text-slate-200">Deal Progress</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {selectedDeal.probability ?? 10}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          (STAGE_META[selectedDeal.pipelineStage] || STAGE_META["New Lead"]).bar
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, selectedDeal.probability ?? 10))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Next Action */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Next Action
                    </div>
                    {selectedDeal.pipelineStage === "Won" ? (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                        <FiCheckCircle className="w-4 h-4 shrink-0" />
                        <span>Deal closed — Onboarding ready</span>
                      </div>
                    ) : nextPendingActivity ? (
                      <div className="rounded-lg border border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 px-3 py-2 text-sky-800 dark:text-sky-300">
                        <div className="font-semibold">{nextPendingActivity.type}: {nextPendingActivity.purpose}</div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          Scheduled: {formatDate(nextPendingActivity.scheduledAt)}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-3 py-2 text-slate-600 dark:text-slate-300">
                        No upcoming follow-up scheduled.
                      </div>
                    )}
                  </div>

                  {/* Remarks */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Remarks
                    </div>
                    <div className="rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 p-3 text-slate-600 dark:text-slate-300">
                      {selectedDeal.notes || "No remarks added yet."}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditDeal(selectedDeal)}
                      className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                    >
                      Edit Deal
                    </button>
                    {selectedDeal.phone && (
                      <a
                        href={`https://wa.me/${phoneDigits(selectedDeal.phone)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                        title="WhatsApp"
                      >
                        <FaWhatsapp className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </>
              )}

              {drawerTab === "activities" && (
                <div className="space-y-2.5">
                  {loadingActivities ? (
                    <ActivitySkeleton />
                  ) : drawerActivities.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">
                      No follow-up activities logged for this deal yet.
                    </div>
                  ) : (
                    drawerActivities.map((act) => (
                      <div
                        key={act._id}
                        className="rounded-lg border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {act.type}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                            {act.status}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{act.purpose}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatDate(act.scheduledAt)}
                          {act.outcome ? ` · Outcome: ${act.outcome}` : ""}
                        </div>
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
                    placeholder="Write deal notes or remarks..."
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

              {drawerTab === "files" && (
                <div className="space-y-3">
                  {LEAD_FILE_FIELDS.map((field) => (
                    <div
                      key={field}
                      className="rounded-lg border border-slate-200/80 dark:border-white/10 p-3 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                        {field}
                      </span>
                      <LeadFileCell
                        lead={selectedDeal}
                        field={field}
                        onView={() => setViewer({ lead: selectedDeal, field })}
                        onUploaded={() => fetchDeals({ silent: true })}
                        onDeleted={() => fetchDeals({ silent: true })}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add / Edit Deal Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171717] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingDeal ? "Edit Deal" : "Add New Deal"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDeal} className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Deal Name
                  </label>
                  <input
                    type="text"
                    value={form.dealName}
                    onChange={(e) => setForm((f) => ({ ...f, dealName: e.target.value }))}
                    placeholder="e.g. Black Thunder – SEO & Digital Mandate"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={form.clientName}
                    onChange={(e) => setForm((f) => ({ ...f, clientName: e.target.value }))}
                    placeholder="e.g. Black Thunder Theme Park"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Mr. Prakash"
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
                    placeholder="+91 98401 22334"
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
                    placeholder="contact@company.in"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stage
                  </label>
                  <select
                    value={form.pipelineStage}
                    onChange={(e) => {
                      const s = e.target.value;
                      setForm((f) => ({
                        ...f,
                        pipelineStage: s,
                        probability: String(STAGE_META[s]?.defaultProb ?? 10),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white"
                  >
                    {STAGE_KEYS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Deal Value (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.dealValue}
                    onChange={(e) => setForm((f) => ({ ...f, dealValue: e.target.value }))}
                    placeholder="e.g. 3600000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Probability (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.probability}
                    onChange={(e) => setForm((f) => ({ ...f, probability: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Expected Close Date
                  </label>
                  <input
                    type="date"
                    value={form.expectedCloseDate}
                    onChange={(e) => setForm((f) => ({ ...f, expectedCloseDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Owner
                  </label>
                  <input
                    type="text"
                    value={form.column12}
                    onChange={(e) => setForm((f) => ({ ...f, column12: e.target.value }))}
                    placeholder="e.g. Ragul"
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
                    Requirements
                  </label>
                  <input
                    type="text"
                    value={form.interest}
                    onChange={(e) => setForm((f) => ({ ...f, interest: e.target.value }))}
                    placeholder="e.g. SEO + Digital Marketing"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lead Source
                  </label>
                  <select
                    value={form.source}
                    onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white"
                  >
                    {SOURCE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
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
                  {submitting ? "Saving..." : editingDeal ? "Save Changes" : "Create Deal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewer && (
        <LeadFileViewer
          lead={viewer.lead}
          field={viewer.field}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}
