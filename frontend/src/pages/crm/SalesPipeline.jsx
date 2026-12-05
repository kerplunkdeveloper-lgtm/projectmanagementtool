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
  FiMoreVertical,
  FiGrid,
  FiList,
  FiMenu,
  FiBriefcase,
  FiUser,
  FiTrendingUp,
  FiXCircle,
  FiArrowRight,
  FiLayers,
} from "react-icons/fi";
import { FaWhatsapp, FaHandshake, FaRupeeSign } from "react-icons/fa";
import { Link, useOutletContext } from "react-router-dom";
import CustomSelect from "./components/CustomSelect";
import MultiSelect from "./components/MultiSelect";
import { SERVICE_OPTIONS, toServices } from "./components/leadServices";
import CrmPeriodFilter from "./components/CrmPeriodFilter";
import StatCard from "./components/StatCard";
import { BoardSkeleton, TableSkeleton } from "./components/CrmSkeleton";
import { useSocketContext } from "../../context/SocketContext";
import {
  getPipeline,
  getLeadFilterOptions,
  createLead,
  updateLead,
  deleteLead,
} from "../../services/leadService";

const PIPELINE_COLUMNS = [
  {
    key: "New Lead",
    label: "New Lead",
    icon: FiClock,
    defaultProb: 10,
    headerBg: "bg-amber-100/80 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/25",
    colBg: "bg-amber-50/45 dark:bg-amber-950/10 border-amber-200/70 dark:border-amber-500/15",
    iconColor: "text-amber-600 dark:text-amber-400",
    badgeBg: "bg-amber-200 text-slate-900 dark:bg-amber-500/25 dark:text-amber-200",
    pill: "bg-amber-200 text-slate-900 border-amber-300 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/35",
  },
  {
    key: "Contacted",
    label: "Contacted",
    icon: FiPhoneCall,
    defaultProb: 20,
    headerBg: "bg-sky-100/80 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/25",
    colBg: "bg-sky-50/45 dark:bg-sky-950/10 border-sky-200/70 dark:border-sky-500/15",
    iconColor: "text-sky-600 dark:text-sky-400",
    badgeBg: "bg-sky-200 text-blue-700 dark:bg-sky-500/25 dark:text-sky-200",
    pill: "bg-sky-200 text-blue-700 border-sky-300 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/35",
  },
  {
    key: "Qualified",
    label: "Qualified",
    icon: FiAward,
    defaultProb: 40,
    headerBg: "bg-teal-100/80 dark:bg-teal-500/15 border-teal-200 dark:border-teal-500/25",
    colBg: "bg-teal-50/45 dark:bg-teal-950/10 border-teal-200/70 dark:border-teal-500/15",
    iconColor: "text-teal-600 dark:text-teal-400",
    badgeBg: "bg-teal-200 text-teal-900 dark:bg-teal-500/25 dark:text-teal-200",
    pill: "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/35",
  },
  {
    key: "Proposal Sent",
    label: "Proposal Sent",
    icon: FiFileText,
    defaultProb: 60,
    headerBg: "bg-violet-100/80 dark:bg-violet-500/15 border-violet-200 dark:border-violet-500/25",
    colBg: "bg-violet-50/45 dark:bg-violet-950/10 border-violet-200/70 dark:border-violet-500/15",
    iconColor: "text-violet-600 dark:text-violet-400",
    badgeBg: "bg-violet-200 text-violet-900 dark:bg-violet-500/25 dark:text-violet-200",
    pill: "bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-400/15 dark:text-violet-300 dark:border-violet-400/35",
  },
  {
    key: "Negotiation",
    label: "Negotiation",
    icon: FiSliders,
    defaultProb: 75,
    headerBg: "bg-orange-100/80 dark:bg-orange-500/15 border-orange-200 dark:border-orange-500/25",
    colBg: "bg-orange-50/45 dark:bg-orange-950/10 border-orange-200/70 dark:border-orange-500/15",
    iconColor: "text-orange-600 dark:text-orange-400",
    badgeBg: "bg-orange-200 text-orange-900 dark:bg-orange-500/25 dark:text-orange-200",
    pill: "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-400/15 dark:text-orange-300 dark:border-orange-400/35",
  },
  {
    key: "Won",
    label: "Won",
    icon: FiCheckCircle,
    defaultProb: 100,
    headerBg: "bg-emerald-100/80 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/25",
    colBg: "bg-emerald-50/45 dark:bg-emerald-950/10 border-emerald-200/70 dark:border-emerald-500/15",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    badgeBg: "bg-green-600 text-green-100 dark:bg-emerald-500/25 dark:text-emerald-200",
    pill: "bg-green-600 text-green-100 border-green-700 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35",
  },
];

const LOST_COLUMN = {
  key: "Lost",
  label: "Lost / Not Required",
  icon: FiXCircle,
  defaultProb: 0,
  headerBg: "bg-rose-100/80 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/25",
  colBg: "bg-rose-50/45 dark:bg-rose-950/10 border-rose-200/70 dark:border-rose-500/15",
  iconColor: "text-rose-600 dark:text-rose-400",
  badgeBg: "bg-red-400 text-slate-900 dark:bg-rose-500/25 dark:text-rose-200",
  pill: "bg-red-400 text-slate-900 border-red-500 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35",
};

const ALL_STAGES = [...PIPELINE_COLUMNS, LOST_COLUMN];

const PRIORITY_STYLES = {
  High: "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  Medium: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  Low: "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
};

const AVATAR_TONES = [
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
];

const SOURCE_OPTIONS = ["Google", "Website", "Ads", "Referral", "Social Media", "Walk-in", "Other"];

const PERIOD_OPTIONS = [
  { value: "all", label: "All Time" },
  { value: "month", label: "This Month" },
  { value: "30d", label: "Last 30 Days" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
];

const DEAL_SIZE_OPTIONS = [
  { value: "all", label: "All Deal Size" },
  { value: "lt1l", label: "Under ₹1 L" },
  { value: "1l-5l", label: "₹1 L – ₹5 L" },
  { value: "5l-20l", label: "₹5 L – ₹20 L" },
  { value: "gt20l", label: "Above ₹20 L" },
];

const todayISO = () => new Date().toISOString().slice(0, 10);

const toInputDate = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
};

const formatDate = (d) => {
  if (!d) return "No date";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "No date";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatINR = (amount) => {
  const n = Number(amount) || 0;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
};

const getInitials = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LD";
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

const EMPTY_DEAL_FORM = (stage = "New Lead") => {
  const col = ALL_STAGES.find((c) => c.key === stage) || PIPELINE_COLUMNS[0];
  return {
    date: todayISO(),
    clientName: "",
    name: "",
    phone: "",
    industry: "",
    location: "",
    interest: "",
    service: [],
    source: "Google",
    column12: "",
    pipelineStage: col.key,
    dealValue: "",
    probability: String(col.defaultProb),
    expectedCloseDate: "",
    priority: "Medium",
    notes: "",
  };
};

export default function SalesPipeline() {
  const { socket } = useSocketContext();
  const { setSidebarOpen } = useOutletContext() || {};
  const fetchSeq = useRef(0);

  const [deals, setDeals] = useState([]);
  const [kpis, setKpis] = useState({
    totalDeals: 0,
    pipelineValue: 0,
    wonValue: 0,
    wonCount: 0,
    lostCount: 0,
    winRate: 0,
    avgSalesCycleDays: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterOptions, setFilterOptions] = useState({ industry: [], incharge: [] });

  // Filters & view
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [period, setPeriod] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("All");
  const [industryFilter, setIndustryFilter] = useState("All");
  const [serviceFilter, setServiceFilter] = useState("All");
  const [dealSize, setDealSize] = useState("all");
  const [includeLost, setIncludeLost] = useState(false);
  const [viewMode, setViewMode] = useState("board"); // "board" | "list"
  const [columnSort, setColumnSort] = useState({}); // { [stage]: "value" | "date" }

  // Drag & drop + menus
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [openColMenu, setOpenColMenu] = useState(null);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const [form, setForm] = useState(() => EMPTY_DEAL_FORM());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const closeMenus = () => {
      setOpenMenuId(null);
      setOpenColMenu(null);
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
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

  const fetchPipeline = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++fetchSeq.current;
      if (silent) loadFilterOptions();
      if (!silent) setLoading(true);
      try {
        const res = await getPipeline({
          search: debouncedSearch,
          period,
          dateFrom,
          dateTo,
          owner: ownerFilter,
          industry: industryFilter,
          service: serviceFilter,
          dealSize,
          includeLost: includeLost ? 1 : 0,
        });
        if (reqId !== fetchSeq.current) return;
        setDeals(res.data || []);
        if (res.kpis) setKpis(res.kpis);
      } catch (err) {
        if (!silent && reqId === fetchSeq.current) {
          toast.error(err.response?.data?.message || "Failed to load sales pipeline");
        }
      } finally {
        if (!silent && reqId === fetchSeq.current) setLoading(false);
      }
    },
    [debouncedSearch, period, dateFrom, dateTo, ownerFilter, industryFilter, serviceFilter, dealSize, includeLost, loadFilterOptions]
  );

  useEffect(() => {
    fetchPipeline();
  }, [fetchPipeline]);

  useEffect(() => {
    if (!socket) return;
    let timer;
    const onLeadUpdated = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchPipeline({ silent: true }), 250);
    };
    socket.on("lead_updated", onLeadUpdated);
    return () => {
      clearTimeout(timer);
      socket.off("lead_updated", onLeadUpdated);
    };
  }, [socket, fetchPipeline]);

  const columns = useMemo(
    () => (includeLost ? ALL_STAGES : PIPELINE_COLUMNS),
    [includeLost]
  );

  const groupedDeals = useMemo(() => {
    const map = {};
    ALL_STAGES.forEach((c) => (map[c.key] = []));
    deals.forEach((d) => {
      const key = map[d.pipelineStage] ? d.pipelineStage : "New Lead";
      map[key].push(d);
    });
    Object.keys(map).forEach((stage) => {
      const mode = columnSort[stage];
      if (mode === "value") {
        map[stage].sort((a, b) => (Number(b.dealValue) || 0) - (Number(a.dealValue) || 0));
      } else if (mode === "date") {
        map[stage].sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
      }
    });
    return map;
  }, [deals, columnSort]);

  const ownerOptions = useMemo(
    () => [
      { value: "All", label: "All Owners" },
      ...(filterOptions.incharge || []).map((v) => ({ value: v, label: v })),
    ],
    [filterOptions.incharge]
  );

  const industryOptions = useMemo(
    () => [
      { value: "All", label: "All Industries" },
      ...(filterOptions.industry || []).map((v) => ({ value: v, label: v })),
    ],
    [filterOptions.industry]
  );

  const serviceOptions = useMemo(
    () => [
      { value: "All", label: "All Services" },
      ...SERVICE_OPTIONS.map((v) => ({ value: v, label: v, icon: FiTag, iconClass: "text-teal-500" })),
    ],
    []
  );

  // Inline Services edit from the list view (saved once when the dropdown closes)
  const handleServicesChange = async (deal, nextServices) => {
    const previous = deal.service;
    setDeals((curr) => curr.map((d) => (d._id === deal._id ? { ...d, service: nextServices } : d)));
    try {
      await updateLead(deal._id, { service: nextServices });
      toast.success(nextServices.length ? `Services updated (${nextServices.length})` : "Services cleared");
      fetchPipeline({ silent: true });
    } catch (err) {
      setDeals((curr) => curr.map((d) => (d._id === deal._id ? { ...d, service: previous } : d)));
      toast.error(err.response?.data?.message || "Failed to update services");
    }
  };

  const handleMoveStage = async (deal, nextStage) => {
    if (!deal || deal.pipelineStage === nextStage) return;
    const prevDeals = deals;
    const nextCol = ALL_STAGES.find((c) => c.key === nextStage);
    // Server resets probability to the new stage's default on a move
    const nextProb = nextStage === "Won" ? 100 : nextCol?.defaultProb ?? 10;

    setDeals((curr) =>
      curr.map((d) =>
        d._id === deal._id
          ? {
              ...d,
              pipelineStage: nextStage,
              probability: nextProb,
              closedAt: nextStage === "Won" || nextStage === "Lost" ? new Date().toISOString() : null,
            }
          : d
      )
    );

    try {
      await updateLead(deal._id, {
        pipelineStage: nextStage,
        ...(nextStage === "Won" ? { probability: 100 } : {}),
      });
      toast.success(`Moved to ${nextStage}`);
      fetchPipeline({ silent: true });
    } catch (err) {
      setDeals(prevDeals);
      toast.error(err.response?.data?.message || "Failed to update stage");
    }
  };

  const handleDropOnColumn = (e, targetStage) => {
    e.preventDefault();
    setDragOverStage(null);
    const id = draggingId || e.dataTransfer.getData("text/plain");
    setDraggingId(null);
    if (!id) return;
    const deal = deals.find((d) => d._id === id);
    if (deal) handleMoveStage(deal, targetStage);
  };

  const openAddDeal = (stage = "New Lead") => {
    setEditingDeal(null);
    setForm(EMPTY_DEAL_FORM(stage));
    setModalOpen(true);
  };

  const openEditDeal = (deal) => {
    setEditingDeal(deal);
    setForm({
      date: toInputDate(deal.date || deal.createdAt) || todayISO(),
      clientName: deal.clientName || "",
      name: deal.name || "",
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

  const handleStageSelectInForm = (stage) => {
    const col = ALL_STAGES.find((c) => c.key === stage);
    setForm((f) => ({
      ...f,
      pipelineStage: stage,
      probability: col ? String(col.defaultProb) : f.probability,
    }));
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
        clientName: form.clientName.trim(),
        name: form.name.trim(),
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
        toast.success("Deal added to pipeline");
      }
      setModalOpen(false);
      fetchPipeline({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save deal");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDeal = async (deal) => {
    if (!window.confirm(`Delete "${deal.clientName || deal.name || deal.phone}"? This also removes it from Leads.`)) {
      return;
    }
    try {
      await deleteLead(deal._id);
      toast.success("Deal deleted");
      fetchPipeline({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete deal");
    }
  };

  const kpiCards = [
    { label: "Total Deals", value: kpis.totalDeals, hint: "Active & won", icon: FaHandshake, theme: "slate" },
    { label: "Pipeline Value", value: formatINR(kpis.pipelineValue), hint: "Open stages", icon: FaRupeeSign, theme: "blue" },
    { label: "Won Value", value: formatINR(kpis.wonValue), hint: `${kpis.wonCount} closed deals`, icon: FiAward, theme: "emerald" },
    { label: "Win Rate", value: `${kpis.winRate}%`, hint: "Conversion rate", icon: FiTarget, theme: "amber" },
    { label: "Avg. Sales Cycle", value: `${kpis.avgSalesCycleDays} Days`, hint: "Lead to Won", icon: FiCalendar, theme: "violet" },
  ];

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
                className="lg:hidden -mr-2 p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                title="Open Sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30 shrink-0">
              <FiTrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white tracking-tight">
                Sales Pipeline
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Track and move deals across every stage, from first contact to closure. Synced live with Leads.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <CrmPeriodFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={({ dateFrom: df, dateTo: dt }) => {
                setDateFrom(df);
                setDateTo(dt);
              }}
            />
            <Link
              to="../leads"
              relative="path"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-white dark:hover:bg-white/10 transition-colors"
            >
              <FiLayers className="w-3.5 h-3.5 text-emerald-500" />
              Leads Sheet
            </Link>
          </div>
        </div>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {kpiCards.map((card) => (
          <StatCard key={card.label} {...card} loading={loading && deals.length === 0} />
        ))}
      </div>

      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] p-2.5 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search deals, company, contact..."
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
            value={period}
            onChange={setPeriod}
            options={PERIOD_OPTIONS}
            icon={FiCalendar}
          />
        </div>

        <div className="w-[150px]">
          <CustomSelect
            value={ownerFilter}
            onChange={setOwnerFilter}
            options={ownerOptions}
            icon={FiUser}
          />
        </div>

        <div className="w-[150px]">
          <CustomSelect
            value={industryFilter}
            onChange={setIndustryFilter}
            options={industryOptions}
            icon={FiBriefcase}
          />
        </div>

        <div className="w-[170px]">
          <CustomSelect
            value={serviceFilter}
            onChange={setServiceFilter}
            options={serviceOptions}
            icon={FiTag}
          />
        </div>

        <div className="w-[150px]">
          <CustomSelect
            value={dealSize}
            onChange={setDealSize}
            options={DEAL_SIZE_OPTIONS}
            icon={FiTrendingUp}
          />
        </div>

        <button
          type="button"
          onClick={() => setIncludeLost((v) => !v)}
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
            includeLost
              ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
              : "border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10"
          }`}
          title="Toggle Lost / Not Required deals"
        >
          {includeLost ? "Showing Lost" : "Show Lost"}
        </button>

        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 p-0.5 bg-slate-50 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setViewMode("board")}
            title="Kanban Board View"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              viewMode === "board"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
            }`}
          >
            <FiGrid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            title="List View"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              viewMode === "list"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
            }`}
          >
            <FiList className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => openAddDeal("New Lead")}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-sm shadow-emerald-600/25 transition-all cursor-pointer"
        >
          <FiPlus className="w-3.5 h-3.5" />
          Add Deal
        </button>
      </div>

      {/* Main Content: Board or List */}
      {loading ? (
        viewMode === "board" ? (
          <BoardSkeleton columns={columns.length} />
        ) : (
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#181818] overflow-hidden">
            <table className="w-full">
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <TableSkeleton rows={8} cols={10} />
              </tbody>
            </table>
          </div>
        )
      ) : viewMode === "board" ? (
        <div className="overflow-x-auto pb-2">
          <div
            className={`grid gap-3 min-w-[1140px] ${
              columns.length === 7 ? "grid-cols-7" : "grid-cols-6"
            }`}
          >
            {columns.map((col) => {
              const Icon = col.icon;
              const colDeals = groupedDeals[col.key] || [];
              const colTotal = colDeals.reduce((sum, d) => sum + (Number(d.dealValue) || 0), 0);
              const isDropTarget = dragOverStage === col.key;

              return (
                <div
                  key={col.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverStage !== col.key) setDragOverStage(col.key);
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === col.key) setDragOverStage(null);
                  }}
                  onDrop={(e) => handleDropOnColumn(e, col.key)}
                  className={`flex flex-col rounded-xl border transition-all min-h-[460px] ${
                    col.colBg
                  } ${isDropTarget ? "ring-2 ring-emerald-500/60 scale-[1.005]" : ""}`}
                >
                  {/* Column Header */}
                  <div className={`px-3 py-2.5 rounded-t-xl border-b ${col.headerBg}`}>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${col.iconColor}`} />
                        <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                          {col.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${col.badgeBg}`}
                        >
                          {colDeals.length}
                        </span>
                      </div>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenColMenu(openColMenu === col.key ? null : col.key);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <FiMoreVertical className="w-3.5 h-3.5" />
                        </button>
                        {openColMenu === col.key && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 mt-1 w-40 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] shadow-lg py-1 z-30 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setColumnSort((s) => ({ ...s, [col.key]: "value" }));
                                setOpenColMenu(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Sort by Deal Value
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setColumnSort((s) => ({ ...s, [col.key]: "date" }));
                                setOpenColMenu(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Sort by Newest
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenColMenu(null);
                                openAddDeal(col.key);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 font-medium cursor-pointer"
                            >
                              + Add Deal Here
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {formatINR(colTotal)}
                    </div>
                  </div>

                  {/* Cards */}
                  <div className="flex-1 p-2 space-y-2 overflow-y-auto max-h-[620px]">
                    {colDeals.map((deal) => {
                      const title = deal.clientName || deal.name || deal.phone;
                      const contact = deal.name || deal.phone || "No contact";
                      const isWon = deal.pipelineStage === "Won";
                      const isLost = deal.pipelineStage === "Lost";

                      return (
                        <div
                          key={deal._id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(deal._id);
                            e.dataTransfer.setData("text/plain", deal._id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => openEditDeal(deal)}
                          className={`group relative rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#1c1c1c] p-3 shadow-xs hover:shadow-md hover:border-emerald-300/70 dark:hover:border-emerald-500/35 transition-all cursor-pointer ${
                            draggingId === deal._id ? "opacity-50" : ""
                          }`}
                        >
                          {/* Title + Menu */}
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FiBriefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {title}
                              </h3>
                            </div>
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(openMenuId === deal._id ? null : deal._id);
                                }}
                                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <FiMoreVertical className="w-3.5 h-3.5" />
                              </button>

                              {openMenuId === deal._id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 mt-1 w-44 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#242424] shadow-xl py-1 z-40 text-xs"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openEditDeal(deal);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    <FiEdit2 className="w-3 h-3" /> Edit Deal
                                  </button>
                                  {deal.phone && (
                                    <>
                                      <a
                                        href={`tel:${deal.phone}`}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                                      >
                                        <FiPhone className="w-3 h-3 text-sky-500" /> Call {deal.phone}
                                      </a>
                                      <a
                                        href={`https://wa.me/${phoneDigits(deal.phone)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                                      >
                                        <FaWhatsapp className="w-3 h-3 text-emerald-500" /> WhatsApp
                                      </a>
                                    </>
                                  )}
                                  <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                    Move Stage
                                  </div>
                                  {ALL_STAGES.filter((s) => s.key !== deal.pipelineStage).map((s) => (
                                    <button
                                      key={s.key}
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleMoveStage(deal, s.key);
                                      }}
                                      className="w-full flex items-center gap-1.5 px-3 py-1 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                                    >
                                      <FiArrowRight className="w-3 h-3 text-slate-400" /> {s.label}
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
                                    <FiTrash2 className="w-3 h-3" /> Delete Deal
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Contact Avatar + Name */}
                          <div className="mt-2 flex items-center gap-2">
                            <span
                              className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${avatarTone(
                                contact
                              )}`}
                            >
                              {getInitials(contact)}
                            </span>
                            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                              {contact}
                            </span>
                          </div>

                          {/* Services */}
                          {toServices(deal.service).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {toServices(deal.service).map((sv) => (
                                <span
                                  key={sv}
                                  className="inline-flex items-center gap-1 px-1.5 py-px rounded-md text-[9.5px] font-medium bg-teal-50 text-teal-700 ring-1 ring-teal-600/15 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20"
                                >
                                  <FiTag className="w-2.5 h-2.5" />
                                  {sv}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Value + Probability / Won badge */}
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {formatINR(deal.dealValue)}
                            </span>
                            {isWon ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <FiCheckCircle className="w-2.5 h-2.5" /> Won
                              </span>
                            ) : isLost ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                Lost
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300">
                                {deal.probability ?? col.defaultProb}%
                              </span>
                            )}
                          </div>

                          {/* Date + Priority */}
                          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              <FiCalendar className="w-3 h-3 shrink-0" />
                              {isWon
                                ? `Closed ${formatDate(deal.closedAt || deal.updatedAt)}`
                                : deal.expectedCloseDate
                                  ? `Exp. ${formatDate(deal.expectedCloseDate)}`
                                  : formatDate(deal.date || deal.createdAt)}
                            </span>
                            {!isWon && !isLost && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                                  PRIORITY_STYLES[deal.priority] || PRIORITY_STYLES.Medium
                                }`}
                              >
                                {deal.priority || "Medium"}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {colDeals.length === 0 && (
                      <div className="py-10 text-center text-[11px] text-slate-400 dark:text-slate-500">
                        Drop deals here
                      </div>
                    )}
                  </div>

                  {/* Column Footer Add Deal */}
                  <div className="p-2 pt-0">
                    <button
                      type="button"
                      onClick={() => openAddDeal(col.key)}
                      className="w-full py-1.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <FiPlus className="w-3.5 h-3.5" /> Add Deal
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* List View */
        <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#171717] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Deal / Company</th>
                  <th className="px-3.5 py-2.5 font-semibold">Contact</th>
                  <th className="px-3.5 py-2.5 font-semibold">Services</th>
                  <th className="px-3.5 py-2.5 font-semibold">Stage</th>
                  <th className="px-3.5 py-2.5 font-semibold">Value</th>
                  <th className="px-3.5 py-2.5 font-semibold">Prob.</th>
                  <th className="px-3.5 py-2.5 font-semibold">Priority</th>
                  <th className="px-3.5 py-2.5 font-semibold">Expected Close</th>
                  <th className="px-3.5 py-2.5 font-semibold">Owner</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {deals.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                      No deals match your filters.
                    </td>
                  </tr>
                ) : (
                  deals.map((deal) => (
                    <tr
                      key={deal._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                        <button
                          type="button"
                          onClick={() => openEditDeal(deal)}
                          className="hover:text-emerald-600 dark:hover:text-emerald-400 text-left cursor-pointer"
                        >
                          {deal.clientName || deal.name || deal.phone}
                        </button>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        <div>{deal.name || "—"}</div>
                        <div className="text-[10px] text-slate-400">{deal.phone}</div>
                      </td>
                      <td className="px-3.5 py-2 min-w-[200px] max-w-[320px] normal-case">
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
                      <td className="px-3.5 py-2.5">
                        <select
                          value={deal.pipelineStage}
                          onChange={(e) => handleMoveStage(deal, e.target.value)}
                          className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {ALL_STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3.5 py-2.5 font-bold text-slate-900 dark:text-white">
                        {formatINR(deal.dealValue)}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        {deal.probability ?? 10}%
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            PRIORITY_STYLES[deal.priority] || PRIORITY_STYLES.Medium
                          }`}
                        >
                          {deal.priority || "Medium"}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
                        {deal.pipelineStage === "Won"
                          ? formatDate(deal.closedAt || deal.updatedAt)
                          : formatDate(deal.expectedCloseDate)}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        {deal.column12 || "—"}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDeal(deal)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 cursor-pointer"
                            title="Edit"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDeal(deal)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                            title="Delete"
                          >
                            <FiTrash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300 flex items-center justify-center">
                  {editingDeal ? <FiEdit2 className="w-4 h-4" /> : <FiPlus className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingDeal ? "Edit Deal" : "Add New Deal"}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Changes sync automatically with the Leads sheet.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDeal} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company / Deal Name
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
                    Client / Contact Name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Anandabaskar"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="e.g. 9876543210"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={form.pipelineStage}
                    onChange={(e) => handleStageSelectInForm(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white"
                  >
                    {ALL_STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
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
                    step="1000"
                    value={form.dealValue}
                    onChange={(e) => setForm((f) => ({ ...f, dealValue: e.target.value }))}
                    placeholder="e.g. 1200000 for ₹12.00 L"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Win Probability (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.probability}
                    onChange={(e) => setForm((f) => ({ ...f, probability: e.target.value }))}
                    placeholder="0 - 100"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222] text-slate-900 dark:text-white"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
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
                    Deal Owner / Incharge
                  </label>
                  <input
                    type="text"
                    value={form.column12}
                    onChange={(e) => setForm((f) => ({ ...f, column12: e.target.value }))}
                    placeholder="Owner name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Industry Type
                  </label>
                  <input
                    type="text"
                    value={form.industry}
                    onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                    placeholder="e.g. Healthcare, Retail"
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
                    {SOURCE_OPTIONS.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Chennai"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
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
                  placeholder="e.g. Social media marketing, Website"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Notes about this deal..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200/80 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Saving..." : editingDeal ? "Save Changes" : "Add Deal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
