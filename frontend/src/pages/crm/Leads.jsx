import { createPortal } from "react-dom";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiSearch,
  FiUpload,
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiPhone,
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
  FiUser,
  FiMapPin,
  FiCalendar,
  FiLayers,
  FiMessageSquare,
  FiTag,
  FiArrowUp,
  FiArrowDown,
  FiChevronDown,
} from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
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

const DEFAULT_STATUS = "Need to followup";

const STATUS_TABS = [
  { key: "All", label: "All Leads" },
  { key: "Need to followup", label: "Need to followup" },
  { key: "Under followup", label: "Under followup" },
  { key: "Not required", label: "Not required" },
  { key: "Converted", label: "Converted" },
  { key: "No Response", label: "No Response" },
];

const STATUS_STYLES = {
  "Need to followup":
    "bg-amber-200 text-slate-900 border-amber-300 dark:bg-amber-400/80 dark:text-slate-900 dark:border-amber-300",
  "Under followup":
    "bg-sky-200 text-blue-700 border-sky-300 dark:bg-sky-300/80 dark:text-blue-800 dark:border-sky-200",
  "Not required":
    "bg-red-400 text-slate-900 border-red-500 dark:bg-red-400/90 dark:text-slate-900 dark:border-red-300",
  Converted:
    "bg-green-600 text-green-100 border-green-700 dark:bg-green-600 dark:text-green-100 dark:border-green-500",
  "No Response":
    "bg-neutral-700 text-neutral-100 border-neutral-800 dark:bg-neutral-700 dark:text-neutral-100 dark:border-neutral-500",
};

const STATUS_DOT = {
  "Need to followup": "bg-amber-400",
  "Under followup": "bg-sky-400",
  "Not required": "bg-red-500",
  Converted: "bg-green-600",
  "No Response": "bg-neutral-700",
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

const SOURCE_OPTIONS = ["Google", "Website", "BNI", "Client", "Friends", "Ads", "Staff"];
const DEFAULT_SOURCE = "Google";

const SOURCE_STYLES = {
  Google: "bg-sky-200 text-blue-800",
  Website: "bg-green-200 text-green-800",
  BNI: "bg-amber-200 text-slate-900",
  Client: "bg-purple-200 text-purple-900",
  Friends: "bg-red-200 text-red-700",
  Ads: "bg-slate-300 text-slate-800",
  Staff: "bg-purple-900 text-white",
};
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
  source: DEFAULT_SOURCE,
  status: DEFAULT_STATUS,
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
    source: get(cols, "source") || DEFAULT_SOURCE,
    status: get(cols, "status") || DEFAULT_STATUS,
    column12: get(cols, "column12"),
    notes: get(cols, "notes"),
  }));
};

const Field = ({ label, icon: Icon, required, className = "", children }) => (
  <div className={className}>
    <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
      {label}
      {required && <span className="text-rose-500">*</span>}
    </label>
    <div className="relative">
      {Icon && (
        <Icon className="pointer-events-none absolute left-3 top-[13px] w-4 h-4 text-slate-400 dark:text-slate-500 z-10" />
      )}
      {children}
    </div>
  </div>
);

const inputCls =
  "lead-field w-full px-3 py-2.5 text-[13px] rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all";

const Dash = () => <span className="text-slate-300 dark:text-slate-600">—</span>;

// Compact page list: 1 … 4 5 6 … 23
const pageList = (page, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, page - 1, page, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
};

const toYmd = (d) => {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

const DATE_PRESETS = [
  { key: "today", label: "Today", range: () => { const t = new Date(); return [toYmd(t), toYmd(t)]; } },
  { key: "yesterday", label: "Yesterday", range: () => { const t = new Date(); t.setDate(t.getDate() - 1); return [toYmd(t), toYmd(t)]; } },
  { key: "7d", label: "Last 7 days", range: () => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 6); return [toYmd(f), toYmd(t)]; } },
  { key: "30d", label: "Last 30 days", range: () => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 29); return [toYmd(f), toYmd(t)]; } },
  { key: "thisMonth", label: "This month", range: () => { const t = new Date(); return [toYmd(new Date(t.getFullYear(), t.getMonth(), 1)), toYmd(t)]; } },
  { key: "lastMonth", label: "Last month", range: () => { const t = new Date(); return [toYmd(new Date(t.getFullYear(), t.getMonth() - 1, 1)), toYmd(new Date(t.getFullYear(), t.getMonth(), 0))]; } },
];

const fmtShort = (ymd) =>
  ymd ? new Date(`${ymd}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "";

const DateFilter = ({ from, to, sort, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const popRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, maxHeight: 480 });

  // Popover is portaled to <body> with fixed coords so the table card's overflow-hidden can't clip it.
  const place = useCallback(() => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const W = 320;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - W - 8);
    const top = r.bottom + 8;
    setPos({ top, left, maxHeight: Math.max(240, window.innerHeight - top - 12) });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  const activePreset = DATE_PRESETS.find((p) => {
    const [f, t] = p.range();
    return f === from && t === to;
  });
  const hasRange = Boolean(from || to);
  const label = !hasRange
    ? "All dates"
    : activePreset
      ? activePreset.label
      : from && to
        ? from === to ? fmtShort(from) : `${fmtShort(from)} – ${fmtShort(to)}`
        : from ? `From ${fmtShort(from)}` : `Until ${fmtShort(to)}`;

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => { place(); setOpen((o) => !o); }}
        className={`inline-flex items-center gap-1.5 h-6 pl-2 pr-1.5 rounded-full border text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
          hasRange
            ? "border-emerald-500/60 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-[#222] dark:text-slate-200"
        }`}
      >
        <FiCalendar className="w-3 h-3" />
        <span>{label}</span>
        {sort === "asc" ? <FiArrowUp className="w-3 h-3 opacity-70" /> : <FiArrowDown className="w-3 h-3 opacity-70" />}
        <FiChevronDown className={`w-3 h-3 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        createPortal(
        <div
          ref={popRef}
          style={{ position: "fixed", top: pos.top, left: pos.left, maxHeight: pos.maxHeight }}
          className="lead-modal-card z-[60] w-[320px] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181818] shadow-2xl p-4 space-y-4"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Sort by date</p>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
              {[
                { key: "desc", label: "Newest first", icon: FiArrowDown },
                { key: "asc", label: "Oldest first", icon: FiArrowUp },
              ].map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => onChange({ sort: o.key })}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    sort === o.key
                      ? "bg-white text-emerald-700 shadow-sm dark:bg-white/15 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <o.icon className="w-3.5 h-3.5" />
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Quick range</p>
            <div className="flex flex-wrap gap-1.5">
              {DATE_PRESETS.map((p) => {
                const on = activePreset?.key === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      const [f, t] = p.range();
                      onChange({ from: f, to: t });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      on
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Custom range</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => onChange({ from: e.target.value })}
                  className="lead-field w-full px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => onChange({ to: e.target.value })}
                  className="lead-field w-full px-2.5 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={!hasRange}
              onClick={() => onChange({ from: "", to: "" })}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40 disabled:hover:text-slate-500 cursor-pointer"
            >
              Clear dates
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

const LeadRow = React.memo(function LeadRow({ lead, isChecked, onToggle, onStatusChange, onEdit, onDelete }) {
  const wa = phoneDigits(lead.phone);
  const textCell = "py-2 px-3 text-slate-600 dark:text-slate-400";
  return (
        <tr
                    className={`group transition-colors ${
            isChecked
              ? "bg-emerald-50/60 dark:bg-emerald-500/[0.07]"
              : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
          }`}
        >
          <td className="py-2 pl-4 pr-2">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggle(lead._id)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
          </td>
          <td className={`${textCell} whitespace-nowrap tabular-nums`}>
            <span className="inline-flex items-center gap-1.5"><FiCalendar className="w-3 h-3 text-indigo-500 shrink-0" />{formatDate(lead.date || lead.createdAt)}</span>
          </td>
          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {lead.clientName ? (
              <span className="inline-flex items-center gap-1.5"><FiBriefcase className="w-3 h-3 text-amber-500 shrink-0" />{lead.clientName}</span>
            ) : (
              <Dash />
            )}
          </td>
          <td className={`${textCell} whitespace-nowrap`}>{lead.name ? (
            <span className="inline-flex items-center gap-1.5"><FiUser className="w-3 h-3 text-sky-500 shrink-0" />{lead.name}</span>
          ) : (
            <Dash />
          )}
          </td>
          <td className={`${textCell} whitespace-nowrap`}>{lead.industry ? (
            <span className="inline-flex items-center gap-1.5"><FiLayers className="w-3 h-3 text-violet-500 shrink-0" />{lead.industry}</span>
          ) : (
            <Dash />
          )}
          </td>
          <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium tabular-nums">
            <span className="inline-flex items-center gap-1.5"><FiPhone className="w-3 h-3 text-emerald-500 shrink-0" />{lead.phone}</span>
          </td>
          <td className={`${textCell} whitespace-nowrap`}>
        {lead.location ? (
          <span className="inline-flex items-center gap-1.5">
            <FiMapPin className="w-3 h-3 text-rose-500 shrink-0" />
            {lead.location}
          </span>
        ) : (
          <Dash />
        )}
      </td>
          <td className={`${textCell} max-w-[200px] truncate`} title={lead.interest}>
            {lead.interest || <Dash />}
          </td>
          <td className="py-2 px-3">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${SOURCE_STYLES[lead.source] || "bg-slate-200 text-slate-700"}`}>{lead.source || DEFAULT_SOURCE}</span>
          </td>
          <td className="py-2 px-3">
            <CustomSelect
              pill
              value={lead.status || DEFAULT_STATUS}
              onChange={(v) => onStatusChange(lead, v)}
              options={STATUS_SELECT}
              className={STATUS_STYLES[lead.status] || STATUS_STYLES[DEFAULT_STATUS]}
            />
          </td>
          <td className={`${textCell} whitespace-nowrap`}>{lead.column12 || <Dash />}</td>
          <td className={`${textCell} max-w-[220px] truncate`} title={lead.notes}>
            {lead.notes || <Dash />}
          </td>
          <td className="py-2 pr-4 pl-3 text-right whitespace-nowrap">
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
                onClick={() => onEdit(lead)}
                title="Edit lead"
                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
              >
                <FiEdit2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(lead._id)}
                title="Delete lead"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <FiTrash2 className="w-4 h-4" />
              </button>
            </div>
          </td>
        </tr>
  );
});

const Leads = () => {
  const { socket } = useSocketContext() || {};
  const fileInputRef = useRef(null);
  const fetchSeq = useRef(0);
  const countsKeyRef = useRef(null);

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    all: 0,
    "Need to followup": 0,
    "Under followup": 0,
    "Not required": 0,
    Converted: 0,
    "No Response": 0,
  });
  const [loading, setLoading] = useState(true);

  const [activeStatus, setActiveStatus] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortDir, setSortDir] = useState("desc");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 10;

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
      const reqId = ++fetchSeq.current;
      // Counts only change with source/search/date; skip the aggregation when merely paging or switching status tab.
      const countsKey = `${sourceFilter}|${debouncedSearch}|${dateFrom}|${dateTo}`;
      const withCounts = silent || countsKeyRef.current !== countsKey;
      if (!silent) setLoading(true);
      try {
        const res = await getLeads({
          status: activeStatus,
          source: sourceFilter,
          dateFrom,
          dateTo,
          sort: sortDir,
          search: debouncedSearch,
          page,
          limit,
          withCounts: withCounts ? 1 : 0,
        });
        if (reqId !== fetchSeq.current) return; // a newer request superseded this one
        // Page vanished (e.g. last row on the last page deleted) -> step back
        if ((res.data || []).length === 0 && res.total > 0 && page > 1) {
          setPage(Math.max(1, res.totalPages || 1));
          return;
        }
        setLeads(res.data || []);
        setTotal(res.total || 0);
        if (res.counts) {
          setCounts(res.counts);
          countsKeyRef.current = countsKey;
        }
      } catch (err) {
        if (!silent && reqId === fetchSeq.current) toast.error(err.response?.data?.message || "Failed to load leads");
      } finally {
        if (!silent && reqId === fetchSeq.current) setLoading(false);
      }
    },
    [activeStatus, sourceFilter, dateFrom, dateTo, sortDir, debouncedSearch, page]
  );

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    if (!socket) return;
    let timer;
    const onLeadUpdated = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchLeads({ silent: true }), 400);
    };
    socket.on("lead_updated", onLeadUpdated);
    return () => {
      clearTimeout(timer);
      socket.off("lead_updated", onLeadUpdated);
    };
  }, [socket, fetchLeads]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = useMemo(
    () => leads.length > 0 && leads.every((l) => selectedSet.has(l._id)),
    [leads, selectedSet]
  );

  const toggleSelectAll = () =>
    setSelectedIds(allVisibleSelected ? [] : leads.map((l) => l._id));

  const toggleSelectOne = useCallback((id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id])), []);

  const openAddModal = (tab = "manual") => {
    setEditingLead(null);
    setForm(EMPTY_FORM());
    setImportRows([]);
    setImportFileName("");
    setModalTab(tab);
    setModalOpen(true);
  };

  const openEditModal = useCallback((lead) => {
    setEditingLead(lead);
    setForm({
      date: toInputDate(lead.date || lead.createdAt),
      clientName: lead.clientName || "",
      name: lead.name || "",
      industry: lead.industry || "",
      phone: lead.phone || "",
      location: lead.location || "",
      interest: lead.interest || "",
      source: lead.source || DEFAULT_SOURCE,
      status: lead.status || DEFAULT_STATUS,
      column12: lead.column12 || "",
      notes: lead.notes || "",
    });
    setModalTab("manual");
    setModalOpen(true);
  }, []);

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingLead(null);
  };

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, submitting]);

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

  const handleInlineStatusChange = useCallback(async (lead, nextStatus) => {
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
  }, [fetchLeads]);

  const handleDeleteLead = useCallback(async (id) => {
    try {
      await deleteLead(id);
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      toast.success("Lead deleted");
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete lead");
    }
  }, [fetchLeads]);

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
      "2026-01-15,Sri Textiles,Arjun Kumar,Retail,9876543210,Chennai,Social media marketing,Ads,Need to followup,,Interested in monthly retainer",
      "2026-01-16,Bright Academy,Priya S,Education,9840111223,Coimbatore,Website development,Website,Under followup,,Requested quotation",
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
    { label: "Need to followup", value: counts["Need to followup"] || 0, icon: FiStar, theme: "amber", hint: "Awaiting follow-up" },
    { label: "Under followup", value: counts["Under followup"] || 0, icon: FiMessageCircle, theme: "blue", hint: "Follow-up in progress" },
    { label: "Not required", value: counts["Not required"] || 0, icon: FiXCircle, theme: "rose", hint: "No longer needed" },
    { label: "Converted", value: counts.Converted || 0, icon: FiCheckCircle, theme: "emerald", hint: "Closed deals" },
    { label: "No Response", value: counts["No Response"] || 0, icon: FiHelpCircle, theme: "slate", hint: "Not responding" },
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
        <div className="p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center gap-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-1.5 overflow-x-auto xl:flex-1 min-w-0 [scrollbar-width:none]">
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
                  className={`inline-flex items-center gap-1 h-6 px-2 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  {tab.key !== "All" && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[tab.key]}`} />}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1 min-w-[14px] text-center rounded-full text-[8px] font-bold ${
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

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:flex-none">
              <div className="relative flex-1 xl:w-48 min-w-[180px]">
                <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search leads…"
                  className={`${inputCls} !pl-7 !h-6 !text-[10px] !py-0 !rounded-full`}
                />
              </div>

              <div className="w-28 shrink-0">
                <CustomSelect
                  compact
                  dense
                  icon={FiFilter}
                  value={sourceFilter}
                  onChange={(v) => {
                    setSourceFilter(v);
                    setPage(1);
                  }}
                  options={[{ value: "All", label: "All Sources" }, ...SOURCE_SELECT]}
                />
              </div>

              <DateFilter
                from={dateFrom}
                to={dateTo}
                sort={sortDir}
                onChange={(patch) => {
                  if ("from" in patch) setDateFrom(patch.from);
                  if ("to" in patch) setDateTo(patch.to);
                  if ("sort" in patch) setSortDir(patch.sort);
                  setPage(1);
                  setSelectedIds([]);
                }}
              />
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
            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-[11px]">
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
                leads.map((lead) => (
                  <LeadRow
                    key={lead._id}
                    lead={lead}
                    isChecked={selectedSet.has(lead._id)}
                    onToggle={toggleSelectOne}
                    onStatusChange={handleInlineStatusChange}
                    onEdit={openEditModal}
                    onDelete={handleDeleteLead}
                  />
                ))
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
              <span className="sm:hidden px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {page} / {totalPages}
              </span>
              <div className="hidden sm:flex items-center gap-1">
                {pageList(page, totalPages).map((n, i) =>
                  n === "…" ? (
                    <span key={`e${i}`} className="px-1 text-slate-400">…</span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPage(n)}
                      className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        n === page
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                      }`}
                    >
                      {n}
                    </button>
                  )
                )}
              </div>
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
        <div
          className="lead-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="lead-modal-card w-full max-w-2xl max-h-[92vh] flex flex-col bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center shrink-0">
                    {modalTab === "import" ? <FiUpload className="w-5 h-5" /> : editingLead ? <FiEdit2 className="w-5 h-5" /> : <FiPlus className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white">
                      {editingLead ? "Edit Lead" : modalTab === "import" ? "Import Leads" : "Add New Lead"}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {editingLead
                        ? editingLead.clientName || editingLead.name || editingLead.phone
                        : modalTab === "import"
                          ? "Bulk upload leads from a CSV file"
                          : "Only Contact Number is required"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close"
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {!editingLead && (
                <div className="mt-4 inline-flex p-1 rounded-xl bg-slate-100 dark:bg-white/5">
                  {[
                    { key: "manual", label: "Add manually", icon: FiEdit2 },
                    { key: "import", label: "Import CSV", icon: FiUpload },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setModalTab(t.key)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        modalTab === t.key
                          ? "bg-white text-emerald-700 shadow-sm dark:bg-white/15 dark:text-white"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      <t.icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {modalTab === "manual" ? (
              <form onSubmit={handleSaveLead} className="flex flex-col min-h-0">
                <div className="p-5 sm:p-6 space-y-6 overflow-y-auto">
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiBriefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Company Details</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Company Name" icon={FiBriefcase}>
                        <input type="text" autoFocus value={form.clientName} onChange={setField("clientName")} placeholder="Enter company name" className={`${inputCls} !pl-9`} />
                      </Field>
                      <Field label="Client Name" icon={FiUser}>
                        <input type="text" value={form.name} onChange={setField("name")} placeholder="Enter client name" className={`${inputCls} !pl-9`} />
                      </Field>
                      <Field label="Industry Type" icon={FiLayers}>
                        <input type="text" value={form.industry} onChange={setField("industry")} placeholder="e.g. Retail, Education" className={`${inputCls} !pl-9`} />
                      </Field>
                      <Field label="Location" icon={FiMapPin}>
                        <input type="text" value={form.location} onChange={setField("location")} placeholder="City / area" className={`${inputCls} !pl-9`} />
                      </Field>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiPhone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Contact &amp; Lead Info</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Contact Number" icon={FiPhone} required>
                        <input type="tel" required value={form.phone} onChange={setField("phone")} placeholder="Enter contact number" className={`${inputCls} !pl-9`} />
                      </Field>
                      <Field label="Date" icon={FiCalendar}>
                        <input type="date" value={form.date} onChange={setField("date")} className={`${inputCls} !pl-9`} />
                      </Field>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Status</label>
                        <div className="flex flex-wrap gap-2">
                          {Object.keys(STATUS_STYLES).map((st) => {
                            const on = form.status === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setForm({ ...form, status: st })}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${STATUS_STYLES[st]} ${
                                  on
                                    ? "ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-[#181818] scale-[1.03]"
                                    : "opacity-60 hover:opacity-100"
                                }`}
                              >
                                {on && <FiCheck className="w-3.5 h-3.5" />}
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Lead Source</label>
                        <div className="flex flex-wrap gap-2">
                          {SOURCE_OPTIONS.map((src) => {
                            const on = form.source === src;
                            return (
                              <button
                                key={src}
                                type="button"
                                onClick={() => setForm({ ...form, source: src })}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${SOURCE_STYLES[src]} ${
                                  on
                                    ? "ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-[#181818] scale-[1.03]"
                                    : "opacity-60 hover:opacity-100"
                                }`}
                              >
                                {on && <FiCheck className="w-3.5 h-3.5" />}
                                {src}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Field label="Column 12" icon={FiTag} className="sm:col-span-2">
                        <input type="text" value={form.column12} onChange={setField("column12")} className={`${inputCls} !pl-9`} />
                      </Field>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <FiFileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Requirements &amp; Remarks</h3>
                      <div className="flex-1 h-px bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="space-y-4">
                      <Field label="Requirements" icon={FiFileText}>
                        <textarea rows={2} value={form.interest} onChange={setField("interest")} placeholder="What does the client need?" className={`${inputCls} !pl-9 resize-none`} />
                      </Field>
                      <Field label="Remarks" icon={FiMessageSquare}>
                        <textarea rows={3} value={form.notes} onChange={setField("notes")} placeholder="Add remarks (optional)" className={`${inputCls} !pl-9 resize-none`} />
                      </Field>
                    </div>
                  </section>
                </div>

                <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
                  <p className="text-[11px] text-slate-400 hidden sm:block">
                    <span className="text-rose-500">*</span> Required · Press <kbd className="px-1 rounded bg-slate-200/70 dark:bg-white/10 text-[10px]">Esc</kbd> to close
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
