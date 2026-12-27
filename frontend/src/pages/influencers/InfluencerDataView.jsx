import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiPlus, FiX, FiEdit2, FiTrash2, FiDownload, FiUpload, FiFileText,
  FiChevronDown, FiChevronLeft, FiChevronRight, FiUsers, FiAlertTriangle, FiColumns, FiMapPin, FiCheck, FiAlertCircle, FiFilter, FiArrowUp, FiArrowDown, FiRotateCcw,
} from "react-icons/fi";
import { FaInstagram, FaFacebook, FaYoutube, FaTwitter, FaLinkedin, FaTiktok, FaSnapchat } from "react-icons/fa";
import { FiLink } from "react-icons/fi";
import { toCsv, downloadCsv, rowsFromCsv, rowsFromXlsx, templateCsv, toXlsxBlob, downloadBlob, templateRow } from "./influencerCsv";
import ClientBadge from "../../components/common/ClientBadge";
import { LeadRemarksModal, RemarkCell } from "../crm/components/LeadRemarks";
import axiosInstance from "../../services/axiosInstance";

const GREEN = "var(--accent-color)";
const PAGE_SIZE = 25;

const COLUMNS = [
  { key: "onboardingDate", label: "Onboarding date", sortable: true, w: "min-w-[150px]" },
  { key: "influencerName", label: "Influencer name", sortable: true, w: "min-w-[170px]" },
  { key: "accountName", label: "Account name", sortable: true, w: "min-w-[117px]" },
  { key: "contactNumber", label: "Contact number", sortable: true, w: "min-w-[117px]" },
  { key: "portfolioLink", label: "Portfolio link", sortable: true, w: "min-w-[120px]" },
  { key: "links", label: "Social links", sortable: false, w: "min-w-[120px]" },
  { key: "category", label: "Category", sortable: true, w: "min-w-[166px]" },
  { key: "followers", label: "Followers", sortable: true, w: "min-w-[78px]" },
  { key: "charges", label: "Charges", sortable: false, w: "min-w-[108px]" },
  { key: "smInContact", label: "SM in contact", sortable: true, w: "min-w-[200px]" },
  { key: "clientUsed", label: "Client used", sortable: true, w: "min-w-[200px]" },
  { key: "location", label: "Location", sortable: true, w: "min-w-[126px]" },
  { key: "updatedAt", label: "Last updated", sortable: true, w: "min-w-[150px]" },
  { key: "remarks", label: "Remarks", sortable: false, w: "min-w-[220px]" },
];
const COL_STORAGE = "influencerTableColumns.v7";
const loadCols = (keys, storageKey) => {
  const defaults = keys.map((key) => ({ key, visible: true }));
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!Array.isArray(saved)) return defaults;
    const known = saved.filter((c) => keys.includes(c.key));
    const missing = defaults.filter((d) => !known.some((c) => c.key === d.key));
    return [...known, ...missing];
  } catch { return defaults; }
};
const toInputDate = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (isNaN(x)) return "";
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
// a picked day is stored at local noon so it never slips to the previous/next day across timezones
const toNoonIso = (v) => (v ? new Date(`${v}T12:00:00`).toISOString() : null);
// Remarks history API (same shape the Leads remarks modal expects)
const remarksApi = {
  get: async (id) => (await axiosInstance.get(`/influencers/${id}/remarks`)).data,
  add: async (id, text) => (await axiosInstance.post(`/influencers/${id}/remarks`, { text })).data,
  remove: async (id, remarkId) => (await axiosInstance.delete(`/influencers/${id}/remarks/${remarkId}`)).data,
};
const FROZEN_CELL = "sticky z-[5] bg-white group-even:bg-gray-50 group-hover:bg-[color-mix(in_srgb,var(--accent-color)_8%,white)] dark:group-even:bg-[#0b1220] dark:group-hover:bg-[#1e293b]";
const SHADOW = " shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]";

const PLATFORMS = [
  { re: /instagram\.com|instagr\.am/i, name: "Instagram", Icon: FaInstagram, color: "#E1306C" },
  { re: /facebook\.com|fb\.com|fb\.watch/i, name: "Facebook", Icon: FaFacebook, color: "#1877F2" },
  { re: /youtube\.com|youtu\.be/i, name: "YouTube", Icon: FaYoutube, color: "#FF0000" },
  { re: /twitter\.com|x\.com/i, name: "X", Icon: FaTwitter, color: "#1DA1F2" },
  { re: /linkedin\.com/i, name: "LinkedIn", Icon: FaLinkedin, color: "#0A66C2" },
  { re: /tiktok\.com/i, name: "TikTok", Icon: FaTiktok, color: "#111827" },
  { re: /snapchat\.com/i, name: "Snapchat", Icon: FaSnapchat, color: "#E6B800" },
];
const platformOf = (url = "") => PLATFORMS.find((p) => p.re.test(url)) || { name: "Link", Icon: FiLink, color: "#6b7280" };
const normUrl = (u) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`);

const SocialIcons = ({ links = [] }) =>
  links.length ? (
    <span className="inline-flex flex-wrap items-center gap-1">
      {links.map((l, i) => {
        const { Icon, color, name } = platformOf(l);
        return (
          <a key={i} href={normUrl(l)} target="_blank" rel="noopener noreferrer" title={`${name}: ${l}`}
            className="flex h-[18px] w-[18px] items-center justify-center rounded transition hover:scale-110"
            style={{ color, background: `color-mix(in srgb, ${color} 12%, white)` }}>
            <Icon size={11} />
          </a>
        );
      })}
    </span>
  ) : null;

const LOCATION_COLORS = { pondicherry: "#0891b2", puducherry: "#0891b2", chennai: "#2563eb", cuddalore: "#d97706", bangalore: "#7c3aed", bengaluru: "#7c3aed", coimbatore: "#16a34a", salem: "#e11d48" };
const locationColor = (l = "") => LOCATION_COLORS[l.trim().toLowerCase()] || nameColor(l);
const renderLocation = (l) => <Badge name={l} color={locationColor(l)} icon={<FiMapPin size={10} className="shrink-0" />} />;

const DEFAULT_LOCATIONS = ["Pondicherry", "Chennai", "Cuddalore", "Bangalore", "Coimbatore", "Salem"];

const CATEGORIES = ["Food Influencers", "Travel & Hospitality Influencers", "Fashion & Lifestyle Influencers", "Parenting & Family Influencers", "Fitness & Wellness Influencers", "Technology & Gadget Influencers", "Real Estate Influencers", "Automobile Influencers", "Business & Finance Influencers", "Entertainment & Comedy Influencers", "Education & Career Influencers", "Beauty & Personal Care Influencers"];
const CATEGORY_COLORS = ["#ea580c", "#0284c7", "#c026d3", "#e11d48", "#16a34a", "#4f46e5", "#92400e", "#475569", "#0f766e", "#ca8a04", "#7c3aed", "#db2777"];
const CATEGORY_COLOR_MAP = Object.fromEntries(CATEGORIES.map((c, i) => [c, CATEGORY_COLORS[i]]));

const EMPTY = {
  influencerName: "", accountName: "", contactNumber: "", portfolioLink: "", chargeAmount: "", category: "", links: [], followers: "", charges: "",
  smInContact: [], clientUsed: [], clientId: [], remarks: "", location: "", onboardingDate: "",
};

// "20k" -> 20000, "1.5m" -> 1500000, "2 lakh" -> 200000, "1cr" -> 10000000
const parseFollowers = (v) => {
  const m = String(v ?? "").trim().toLowerCase().replace(/,/g, "").match(/^(\d*\.?\d+)\s*(k|m|l|lac|lakh|lakhs|cr|crore)?$/);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7 }[m[2]] || 1;
  return Math.round(parseFloat(m[1]) * mult);
};

const fmtFollowers = (n) => {
  n = Number(n) || 0;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}K`;
  return String(n);
};
const CHARGE_OPTIONS = [
  { value: "Barter", cls: "bg-green-200 text-green-800" },
  { value: "Barter with TA", cls: "bg-sky-200 text-sky-900" },
  { value: "less than 10k", cls: "bg-red-100 text-red-700" },
  { value: "10k - 15k", cls: "bg-purple-200 text-purple-900" },
  { value: "15k - 20k", cls: "bg-purple-200 text-purple-900" },
  { value: "20k - 25k", cls: "bg-purple-200 text-purple-900" },
  { value: "25k & above", cls: "bg-purple-200 text-purple-900" },
];
const ChargePill = ({ value }) => {
  const o = CHARGE_OPTIONS.find((c) => c.value === value);
  return o ? <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${o.cls}`}>{value}</span> : "—";
};
const ChargeSelect = ({ value, onChange, allowAll, cell }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!cell || !open) return;
    // ignore scrolling inside the open list itself; only close when the page/table scrolls
    const close = (e) => { if (e?.type === "scroll" && ref.current?.contains(e.target)) return; setOpen(false); };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [cell, open]);
  const toggle = (e) => {
    if (cell && !open) {
      const b = e.currentTarget.getBoundingClientRect();
      const below = window.innerHeight - b.bottom > 300;
      setPos({ left: b.left, width: Math.max(b.width, 190), ...(below ? { top: b.bottom + 4 } : { bottom: window.innerHeight - b.top + 4 }) });
    }
    setOpen((o) => !o);
  };
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return; // only listen while the list is open (25 rows x several dropdowns would otherwise add 100+ listeners)
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const pick = (v) => { onChange(v); setOpen(false); };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle}
        className={cell
          ? "flex h-[34px] w-full min-w-[100px] items-center justify-between gap-1 rounded-md border border-gray-300 bg-white px-2 py-0 text-left text-[11px] dark:border-[rgba(255,255,255,0.16)] dark:bg-[#1e293b] dark:text-[#f1f5f9] dark:hover:border-[var(--accent-color)] transition hover:border-[var(--accent-color)] hover:shadow"
          : `${inputCls} flex min-h-[38px] items-center justify-between gap-2 text-left`}>
        {value && value !== "All" ? <ChargePill value={value} /> : <span className="text-gray-400">{cell ? "Select" : allowAll ? "All charges" : "Select charges"}</span>}
        <FiChevronDown size={cell ? 11 : 14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className={`${cell ? "fixed" : "absolute mt-1 w-full min-w-[200px]"} z-[60] max-h-72 overflow-auto rounded-lg border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white p-1 shadow-xl`} style={cell ? pos : undefined}>
          <button type="button" onClick={() => pick(allowAll ? "All" : "")} className="block w-full rounded-md px-1.5 py-0.5 text-left text-[11px] text-gray-500 hover:bg-gray-100">{allowAll ? "All charges" : "— None —"}</button>
          {CHARGE_OPTIONS.map((o) => (
            <button type="button" key={o.value} onClick={() => pick(o.value)} className="block w-full rounded-md px-1.5 py-0.5 text-left hover:bg-gray-100">
              <ChargePill value={o.value} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const Field = ({ label, required, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-[11px] font-semibold text-gray-600">
      {label}{required && <span className="text-red-500"> *</span>}
    </span>
    {children}
  </label>
);
const inputCls =
  "w-full rounded-lg border! border-[color-mix(in_srgb,var(--accent-color)_40%,white)]! bg-[color-mix(in_srgb,var(--accent-color)_7%,white)]! px-2.5 py-2 text-[11px]! text-gray-900 dark:text-[#f8fafc] outline-none transition placeholder:text-gray-400 hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:bg-white! focus:ring-2 focus:ring-[var(--accent-color)]/25 dark:bg-[#0f172a]! dark:text-[#f8fafc]! dark:border-[rgba(255,255,255,0.3)]! dark:placeholder:text-[#94a3b8] dark:focus:bg-[#1e293b]!";

// Users have no stored colour, so derive a stable one from the name
const nameColor = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h} 65% 45%)`;
};

const Badge = ({ name, color, icon }) => (
  <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4"
    style={{ background: `color-mix(in srgb, ${color} 16%, white)`, color: `color-mix(in srgb, ${color} 75%, black)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 35%, white)` }}>
    {icon || <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />}
    <span className="truncate">{name}</span>
  </span>
);

/** Multi-select dropdown. In a table cell the choice is committed when the list closes (one save, not one per click). */
const MultiGroupSelect = ({ value, onChange, groups, placeholder, emptyText, cell, colors, allowCustom, renderLabel }) => {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState(list);
  const ref = useRef(null);
  const sel = cell ? draft : list;
  const label = (n) => (renderLabel ? renderLabel(n) : <Badge name={n} color={colors?.[n] || nameColor(n)} />);
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  useEffect(() => { if (!open) setDraft(list); }, [value, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    setOpen(false);
    setQ("");
    if (cell && !same(draft, list)) onChange(draft);
  };
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }); // re-bound each render so `close` always sees the latest draft
  useEffect(() => {
    if (!cell || !open) return;
    const h = (e) => { if (e?.type === "scroll" && ref.current?.contains(e.target)) return; close(); };
    window.addEventListener("scroll", h, true);
    window.addEventListener("resize", h);
    return () => { window.removeEventListener("scroll", h, true); window.removeEventListener("resize", h); };
  });
  const toggleOpen = (e) => {
    if (open) return close();
    if (cell) {
      const b = e.currentTarget.getBoundingClientRect();
      const below = window.innerHeight - b.bottom > 320;
      setPos({ left: b.left, width: Math.max(b.width, 280), ...(below ? { top: b.bottom + 4 } : { bottom: window.innerHeight - b.top + 4 }) });
    }
    setOpen(true);
  };
  const apply = (next) => (cell ? setDraft(next) : onChange(next));
  const toggleItem = (i) => apply(sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]);
  const needle = q.trim().toLowerCase();
  const shown = !open ? [] : groups.map((g) => ({ ...g, items: g.items.filter((i) => i.toLowerCase().includes(needle)) })).filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  const extra = sel.filter((x) => !all.includes(x)); // custom / since-removed entries stay visible and removable
  const MAX = 99; // show every selected item
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggleOpen}
        className={cell
          ? "flex h-[34px] w-full min-w-[120px] items-center justify-between gap-2 rounded-md border border-gray-300 bg-white px-2 py-0 text-left text-[11px] dark:border-[rgba(255,255,255,0.16)] dark:bg-[#1e293b] dark:text-[#f1f5f9] dark:hover:border-[var(--accent-color)] transition hover:border-[var(--accent-color)] hover:shadow"
          : `${inputCls} flex min-h-[34px] items-center justify-between gap-2 text-left`}>
        <span className={`flex min-w-0 items-center gap-1 ${cell ? "flex-nowrap whitespace-nowrap" : "flex-wrap"}`}>
          {sel.length === 0 && <span className="text-gray-400">{placeholder}</span>}
          {sel.slice(0, MAX).map((n) => <span key={n} className={cell ? "shrink-0" : "max-w-[130px]"}>{label(n)}</span>)}
          {sel.length > MAX && <span className="rounded-full bg-gray-200 px-1.5 text-[10px] font-semibold text-gray-700 dark:bg-[rgba(255,255,255,0.15)] dark:text-[#e2e8f0]">+{sel.length - MAX}</span>}
        </span>
        <FiChevronDown size={cell ? 11 : 14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className={`${cell ? "fixed" : "absolute mt-1 w-full min-w-[280px]"} z-[60] rounded-xl border border-gray-200 bg-white p-2 shadow-2xl ring-1 ring-black/5 dark:border-[rgba(255,255,255,0.12)] dark:bg-[#1e293b]`} style={cell ? pos : undefined}>
          <div className="pb-2">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} className={inputCls}
              placeholder={allowCustom ? "Search or type a new name…" : "Search…"}
              onKeyDown={(e) => {
                if (e.key === "Escape") return close();
                if (e.key !== "Enter") return;
                e.preventDefault();
                const exact = all.find((i) => i.toLowerCase() === needle);
                if (exact) toggleItem(exact);
                else if (allowCustom && q.trim()) { toggleItem(q.trim()); setQ(""); }
                else if (shown[0]?.items[0]) toggleItem(shown[0].items[0]);
              }} />
          </div>
          <div className="flex items-center justify-between px-2 pb-1 text-[9px] text-gray-400">
            <span>{sel.length} selected</span>
            <span className="flex gap-2">
              {sel.length > 0 && <button type="button" onClick={() => apply([])} className="font-semibold hover:text-red-500">Clear all</button>}
              {cell && <button type="button" onClick={close} className="font-semibold" style={{ color: "var(--accent-color)" }}>Done</button>}
            </span>
          </div>
          <div className="max-h-56 overflow-auto">
            {allowCustom && q.trim() && !all.some((i) => i.toLowerCase() === needle) && (
              <button type="button" onClick={() => { toggleItem(q.trim()); setQ(""); }} className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] font-semibold hover:bg-gray-100" style={{ color: "var(--accent-color)" }}>
                <FiPlus size={12} /> Add "{q.trim()}"
              </button>
            )}
            {extra.map((i) => (
              <button type="button" key={`x-${i}`} onClick={() => toggleItem(i)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[11px] hover:bg-gray-100">
                <FiCheck size={13} className="shrink-0 text-green-600" />{label(i)}
              </button>
            ))}
            {shown.length === 0 && !allowCustom && <div className="px-2 py-3 text-center text-[11px] text-gray-400">{emptyText}</div>}
            {shown.map((g) => (
              <div key={g.label}>
                {g.label && <div className="px-2 pb-0.5 pt-2 text-[9px] font-bold uppercase tracking-wide text-gray-400">{g.label}</div>}
                {g.items.map((i) => {
                  const on = sel.includes(i);
                  return (
                    <button type="button" key={`${g.label}-${i}`} onClick={() => toggleItem(i)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition hover:bg-gray-100 ${on ? "bg-gray-100 dark:bg-[rgba(255,255,255,0.08)]" : ""}`}>
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-green-600 bg-green-600 text-[#fff]" : "border-gray-300"}`}>{on && <FiCheck size={11} />}</span>
                      <span className="min-w-0 truncate">{label(i)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const GroupSelect = ({ value, onChange, groups, placeholder, emptyText, cell, colors, allowCustom, renderLabel }) => {
  const label = (n) => (renderLabel ? renderLabel(n) : colors?.[n] ? <Badge name={n} color={colors[n]} /> : n);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  useEffect(() => {
    if (!cell || !open) return;
    // ignore scrolling inside the open list itself; only close when the page/table scrolls
    const close = (e) => { if (e?.type === "scroll" && ref.current?.contains(e.target)) return; setOpen(false); };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [cell, open]);
  const toggle = (e) => {
    if (cell && !open) {
      const b = e.currentTarget.getBoundingClientRect();
      const below = window.innerHeight - b.bottom > 300;
      setPos({ left: b.left, width: Math.max(b.width, 280), ...(below ? { top: b.bottom + 4 } : { bottom: window.innerHeight - b.top + 4 }) });
    }
    setOpen((o) => !o);
  };
  const needle = q.trim().toLowerCase();
  const shown = !open ? [] : groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  const pick = (v) => { onChange(v); setOpen(false); setQ(""); };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle}
        className={cell
          ? "flex h-[34px] w-full min-w-[100px] items-center justify-between gap-1 rounded-md border border-gray-300 bg-white px-2 py-0 text-left text-[11px] dark:border-[rgba(255,255,255,0.16)] dark:bg-[#1e293b] dark:text-[#f1f5f9] dark:hover:border-[var(--accent-color)] transition hover:border-[var(--accent-color)] hover:shadow"
          : `${inputCls} flex min-h-[34px] items-center justify-between gap-2 text-left`}>
        <span className={`min-w-0 ${value ? "truncate text-gray-800 dark:text-[#f1f5f9]" : "text-gray-400"}`}>{value ? label(value) : placeholder}</span>
        <FiChevronDown size={cell ? 11 : 14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className={`${cell ? "fixed" : "absolute mt-1 w-full min-w-[280px]"} z-[60] rounded-xl border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white p-2 shadow-2xl ring-1 ring-black/5 dark:bg-[#1e293b]`} style={cell ? pos : undefined}>
          <div className="relative pb-2">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls}`}
              placeholder={allowCustom ? "Search or type a new location…" : "Search…"}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const exact = groups.flatMap((g) => g.items).find((i) => i.toLowerCase() === needle);
                if (exact) pick(exact);
                else if (allowCustom && q.trim()) pick(q.trim());
                else if (shown[0]?.items[0]) pick(shown[0].items[0]);
              }} />
          </div>
          <div className="max-h-72 space-y-0.5 overflow-auto pr-0.5">
            {value && <button type="button" onClick={() => pick("")} className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] text-gray-500 hover:bg-gray-100">✕ Clear selection</button>}
            {allowCustom && q.trim() && !groups.some((g) => g.items.some((i) => i.toLowerCase() === needle)) && (
              <button type="button" onClick={() => pick(q.trim())} className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold hover:bg-gray-100" style={{ color: "var(--accent-color)" }}>
                <FiPlus size={12} /> Add "{q.trim()}"
              </button>
            )}
            {allowCustom && !q.trim() && <div className="px-2 pb-1 pt-1 text-[9px] text-gray-400">Not in the list? Type the name and press Enter to add it.</div>}
            {shown.length === 0 && !allowCustom && <div className="px-2 py-3 text-center text-[11px] text-gray-400">{emptyText}</div>}
            {shown.map((g) => (
              <div key={g.label}>
                {g.label && <div className="px-2.5 pb-1 pt-3 text-[9px] font-bold uppercase tracking-wide text-gray-400">{g.label}</div>}
                {g.items.map((i) => (
                  <button type="button" key={`${g.label}-${i}`} onClick={() => pick(i)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition hover:bg-gray-100 ${i === value ? "bg-gray-100 dark:bg-[rgba(255,255,255,0.08)]" : "text-gray-800 dark:text-[#f1f5f9]"}`}>
                    <span className="min-w-0">{label(i)}</span>
                    {i === value && <FiCheck size={14} className="shrink-0 text-green-600" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Indian mobile: 10 digits, "+91" prefix optional
const cleanPhone = (v) => String(v ?? "").replace(/[\s\-()]/g, "");
const phoneOk = (v) => /^(\+?91)?\d{10}$/.test(cleanPhone(v));
const normPhone = (v) => {
  const m = cleanPhone(v).match(/^(\+?91)?(\d{10})$/);
  return m ? (m[1] ? `+91 ${m[2]}` : m[2]) : "";
};

// Contact number cell: validates while typing, shows a tick when valid and auto-saves
const ContactCell = ({ stored, onSave }) => {
  const [v, setV] = useState(stored);
  const [saving, setSaving] = useState(false);
  const clean = cleanPhone(v);
  const valid = phoneOk(v);
  const invalid = !!clean && !valid;
  const target = valid ? normPhone(v) : "";
  useEffect(() => { setV(stored); }, [stored]);
  useEffect(() => {
    if (invalid || target === stored) return;
    const t = setTimeout(async () => {
      setSaving(true);
      const ok = await onSave(target);
      setSaving(false);
      if (ok) setV(target);
    }, 700);
    return () => clearTimeout(t);
  }, [v, stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = valid && target === stored && !saving;
  return (
    <div className="relative w-[160px]">
      <input value={v} onChange={(e) => setV(e.target.value)} inputMode="tel" placeholder="Add number…"
        title={invalid ? "Enter a 10 digit number (+91 optional)" : "Contact number — saves automatically"}
        className={`h-[34px]! w-full rounded-md! border! bg-white! py-0! pl-2! pr-7! text-[11px]! shadow-none! dark:bg-[#1e293b]! dark:text-[#f1f5f9]! dark:placeholder:text-[#94a3b8] transition focus:outline-none focus:ring-2 ${
          invalid ? "border-red-400! focus:border-red-500! focus:ring-red-200" : valid ? "border-green-500/60! focus:border-green-500! focus:ring-green-200" : "border-gray-300! hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:ring-[var(--accent-color)]/20 dark:bg-[#1e293b]! dark:border-[rgba(255,255,255,0.16)]! dark:text-[#f1f5f9]! dark:placeholder:text-[#94a3b8]"
        }`} />
      <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2">
        {invalid ? <FiAlertCircle size={13} className="text-red-500" />
          : saving ? <span className="block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-[var(--accent-color)]" />
          : saved ? <FiCheck size={14} className="text-green-600" /> : null}
      </span>
    </div>
  );
};

// Indian digit grouping: 100 -> 100, 10000 -> 10,000, 100000 -> 1,00,000
const digitsOnly = (v) => String(v ?? "").replace(/[^0-9]/g, "");
const formatINR = (v) => (digitsOnly(v) === "" ? "" : new Intl.NumberFormat("en-IN").format(Number(digitsOnly(v))));

// Charges as a manual INR amount: formats as you type, tick when saved, auto-saves
const ChargeAmountCell = ({ stored, onSave }) => {
  const toStr = (x) => (x == null ? "" : String(x));
  const [v, setV] = useState(toStr(stored));
  const [saving, setSaving] = useState(false);
  const target = v === "" ? null : Number(v);
  useEffect(() => { setV(toStr(stored)); }, [stored]);
  useEffect(() => {
    if (target === (stored ?? null)) return;
    const t = setTimeout(async () => { setSaving(true); await onSave(target); setSaving(false); }, 700);
    return () => clearTimeout(t);
  }, [v, stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = v !== "" && !saving && target === (stored ?? null);
  return (
    <div className="relative w-[150px]">
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-500">₹</span>
      <input value={formatINR(v)} onChange={(e) => setV(digitsOnly(e.target.value).slice(0, 10))} inputMode="numeric" placeholder="Add amount"
        title="Amount in INR — saves automatically"
        className="h-[34px]! w-full rounded-md! border! border-gray-300! bg-white! py-0! pl-5! pr-7! text-[11px]! tabular-nums shadow-none! dark:bg-[#1e293b]! dark:border-[rgba(255,255,255,0.16)]! dark:text-[#f1f5f9]! dark:placeholder:text-[#94a3b8] transition hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]/20" />
      <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2">
        {saving ? <span className="block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-[var(--accent-color)]" /> : saved ? <FiCheck size={14} className="text-green-600" /> : null}
      </span>
    </div>
  );
};

const AVATAR_COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#0d9488", "#4f46e5", "#16a34a", "#c026d3", "#0891b2", "#b45309"];
const avatarColor = (name) => {
  let h = 0;
  for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

const urlOk = (v) => /^(https?:\/\/)?[^\s./]+(\.[^\s./]+)+(\/\S*)?$/i.test(String(v || "").trim());

// Portfolio link cell: read-only, shows just the platform icon; click opens the link in a new tab
const PortfolioCell = ({ stored }) => {
  if (!stored) return <span className="text-gray-300">—</span>;
  const { Icon, color, name } = platformOf(stored);
  return (
    <a href={normUrl(stored)} target="_blank" rel="noopener noreferrer" title={`Open ${name}: ${stored}`}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md transition hover:scale-110"
      style={{ color, background: `color-mix(in srgb, ${color} 14%, white)` }}>
      <Icon size={15} />
    </a>
  );
};

const freezeCell = (el, key, frozenKeys, lastFrozen, offsets) => {
  const label = COLUMNS.find((c) => c.key === key)?.label;
  return frozenKeys.includes(key)
    ? React.cloneElement(el, { "data-label": label, className: `${el.props.className} ${FROZEN_CELL}${key === lastFrozen ? SHADOW : ""}`, style: { left: offsets[key] ?? 0 } })
    : React.cloneElement(el, { "data-label": label });
};

// Memoised: typing in the search box / opening a drawer no longer re-renders every row
const InfluencerRow = React.memo(function InfluencerRow({ r, no, shownCols, frozenKeys, lastFrozen, offsets, onField, onClient, onEdit, onDelete, onRemarks, amountCharges, smGroups, smColors, clientGroups, renderClient, locationGroups }) {
  const freeze = (el, key) => freezeCell(el, key, frozenKeys, lastFrozen, offsets);
  return (
    <tr className="inf-row group h-10 border-b border-gray-100 odd:bg-white even:bg-gray-50/60 hover:bg-[color-mix(in_srgb,var(--accent-color)_8%,white)] dark:hover:bg-[rgba(255,255,255,0.08)]">
                <td data-sno="1" style={{ left: 0 }} className={`px-1.5 py-0.5 text-gray-400 ${FROZEN_CELL}${lastFrozen === "sno" ? SHADOW : ""}`}>{no}</td>
                {shownCols.map((c) => freeze(({
                  influencerName: (
                <td key="influencerName" className="px-1.5 py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold uppercase text-[#fff]" style={{ background: avatarColor(r.influencerName) }}>
                      {(r.influencerName || "?").trim().charAt(0) || "?"}
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-[#f8fafc]">{r.influencerName}</span>
                  </div>
                </td>
                  ),
                  accountName: (
                <td key="accountName" className="px-1.5 py-0.5 text-gray-700">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {r.accountName ? <span className="font-medium">{r.accountName}</span> : !r.links?.length && "—"}
                    <SocialIcons links={r.links} />
                  </div>
                </td>
                  ),
                  category: (
                <td key="category" className="px-1.5 py-1">
                  <GroupSelect cell colors={CATEGORY_COLOR_MAP} value={r.category} onChange={(v) => onField(r, "category", v, "Category")} placeholder="Select" emptyText="No categories" groups={CATEGORY_GROUPS} />
                </td>
                  ),
                  followers: (
                <td key="followers" className="px-1.5 py-0.5 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-gray-900 dark:text-[#f8fafc]" title={`${Number(r.followers || 0).toLocaleString("en-IN")} followers`}>
                      <FiUsers size={13} className="shrink-0 text-[var(--accent-color)]" />
                      {fmtFollowers(r.followers)}
                    </span>
                  </td>
                  ),
                  charges: (
                <td key="charges" className="px-1.5 py-1">
                    {amountCharges
                      ? <ChargeAmountCell stored={r.chargeAmount ?? null} onSave={(v) => onField(r, "chargeAmount", v, "Charges")} />
                      : <ChargeSelect cell value={r.charges} onChange={(v) => onField(r, "charges", v, "Charges")} />}
                  </td>
                  ),
                  smInContact: (
                <td key="smInContact" className="px-1.5 py-1 text-gray-700">
                  <MultiGroupSelect cell allowCustom colors={smColors} value={r.smInContact} onChange={(v) => onField(r, "smInContact", v, "SM")} placeholder="Select" emptyText="No social media users found"
                    groups={smGroups} />
                </td>
                  ),
                  clientUsed: (
                <td key="clientUsed" className="px-1.5 py-1 text-gray-700">
                  <MultiGroupSelect cell value={r.clientUsed} onChange={(v) => onClient(r, v)} placeholder="Select" emptyText="No clients found" renderLabel={renderClient} groups={clientGroups} />
                </td>
                  ),
                  remarks: (
                <td key="remarks" className="px-1.5 py-1 text-[11px] text-gray-600">
                    <div className="min-w-[200px] max-w-[260px]">
                      <RemarkCell lead={{ notes: r.remarks, notesUpdatedAt: r.remarksUpdatedAt, remarksCount: r.remarksCount }} onOpen={() => onRemarks(r)} />
                    </div>
                  </td>
                  ),
                  location: (
                <td key="location" className="px-1.5 py-0.5">
                  <GroupSelect cell allowCustom value={r.location} onChange={(v) => onField(r, "location", v, "Location")} renderLabel={renderLocation} placeholder="Select" emptyText="No locations" groups={locationGroups} />
                </td>
                  ),
                  links: <td key="links" className="px-1.5 py-0.5 text-gray-700">{r.links?.length ? <SocialIcons links={r.links} /> : <span className="text-gray-400">—</span>}</td>,
                  portfolioLink: <td key="portfolioLink" className="px-1.5 py-1 text-gray-700"><PortfolioCell stored={r.portfolioLink || ""} /></td>,
                  contactNumber: <td key="contactNumber" className="px-1.5 py-1 text-gray-700"><ContactCell stored={r.contactNumber || ""} onSave={(v) => onField(r, "contactNumber", v, "Contact number")} /></td>,
                  onboardingDate: <td key="onboardingDate" className="whitespace-nowrap px-1.5 py-1 text-gray-700">
                    <input type="date" value={toInputDate(r.onboardingDate || r.createdAt)} title="Click to edit onboarding date"
                      onChange={(e) => e.target.value && onField(r, "onboardingDate", toNoonIso(e.target.value), "Onboarding date")}
                      className="h-[34px]! w-[132px] rounded-md! border! border-gray-300! bg-white! px-2! py-0! text-[11px]! leading-5! shadow-none! dark:bg-[#1e293b]! dark:border-[rgba(255,255,255,0.16)]! dark:text-[#f1f5f9]! dark:[color-scheme:dark] transition hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]/20" />
                  </td>,
                  updatedAt: <td key="updatedAt" className="whitespace-nowrap px-1.5 py-1 text-gray-700">
                    <input type="date" value={toInputDate(r.updatedAt)} title="Last updated — click to edit"
                      onChange={(e) => e.target.value && onField(r, "updatedAt", toNoonIso(e.target.value), "Last updated date")}
                      className="h-[34px]! w-[132px] rounded-md! border! border-gray-300! bg-white! px-2! py-0! text-[11px]! leading-5! shadow-none! dark:bg-[#1e293b]! dark:border-[rgba(255,255,255,0.16)]! dark:text-[#f1f5f9]! dark:[color-scheme:dark] transition hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]/20" />
                  </td>,
                }[c.key]), c.key))}
                <td data-label="Actions" className="px-1.5 py-0.5">
                  <div className="flex justify-center gap-1">
                    <button onClick={() => onEdit(r)} title="Edit" className="rounded p-0.5 text-gray-500 hover:bg-white hover:text-[var(--accent-color)]"><FiEdit2 size={13} /></button>
                    <button onClick={() => onDelete(r)} title="Delete" className="rounded p-0.5 text-gray-500 hover:bg-white hover:text-red-600"><FiTrash2 size={13} /></button>
                  </div>
                </td>
              </tr>
  );
});

const CATEGORY_GROUPS = [{ label: "", items: CATEGORIES }];

/**
 * Shared table / CRUD view used by the Influencer tab and the Modal Artist tab.
 * `config` (from each tab's own component): { type, noun, plural, statLabel, importTitle, exportName, title, subtitle }
 * `tabs` is the tab bar rendered under the heading.
 */
const InfluencerDataView = ({ config, tabs, onChanged }) => {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [locations, setLocations] = useState([]);
  const [clients, setClients] = useState([]); // [{name,color}]
  const [smUsers, setSmUsers] = useState({ managers: [], executives: [] });
  const [, setStats] = useState({ totalFollowers: 0, barterCount: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const { type: tab, noun, plural, importTitle, exportName, title, subtitle } = config;
  const has = (k) => config.columns.includes(k); // which fields this tab uses
  const isModel = tab === "model";
  const showLinks = has("accountName"); // social media links block in the form (Influencer tab only)
  const labelOf = (c) => (c.key === "influencerName" ? nameLabel : config.labels?.[c.key] ?? c.label);
  const nameLabel = config.labels?.influencerName ?? `${noun} name`;
  const storageKey = isModel ? `${COL_STORAGE}.model` : COL_STORAGE;
  const defaultCols = useMemo(() => config.columns.map((key) => ({ key, visible: true })), [config.columns]);
  const [location, setLocation] = useState("All");
  const [chargesFilter, setChargesFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [smFilter, setSmFilter] = useState("All");
  const [clientFilter, setClientFilter] = useState("All");
  const [cols, setCols] = useState(() => loadCols(config.columns, storageKey));
  const [colsOpen, setColsOpen] = useState(false);
  // only persist when the user actually customises columns (not on every render / hot reload)
  const saveCols = (next) => { localStorage.setItem(storageKey, JSON.stringify(next)); return next; };
  const shownCols = useMemo(() => cols.filter((c) => c.visible).map((c) => COLUMNS.find((x) => x.key === c.key)), [cols]);
  const toggleCol = (key) => setCols((cs) => saveCols(cs.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c))));
  const moveCol = (i, d) => setCols((cs) => { const n = [...cs]; const j = i + d; if (j < 0 || j >= n.length) return cs; [n[i], n[j]] = [n[j], n[i]]; return saveCols(n); });
  const [sort, setSort] = useState({ by: "createdAt", order: "desc" });

  const [form, setForm] = useState(null); // null = closed, {_id?, ...fields}
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [remarksRow, setRemarksRow] = useState(null); // influencer whose remark history is open
  const firstInput = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const reqId = useRef(0);
  const load = useCallback(async (silent = false) => {
    const id = ++reqId.current; // ignore out-of-order responses (fast typing / quick filter changes)
    if (!silent) setLoading(true);
    try {
      const { data } = await axiosInstance.get("/influencers", {
        params: { search: debounced, location, charges: chargesFilter, category: categoryFilter, sm: smFilter, client: clientFilter, type: tab, page, limit: PAGE_SIZE, sortBy: sort.by, order: sort.order },
      });
      if (id !== reqId.current) return;
      setRows(data.data);
      setTotal(data.total);
      setPages(data.pages);
      setLocations(data.locations || []);
      setStats(data.stats || { totalFollowers: 0, barterCount: 0 });
    } catch (e) {
      if (id === reqId.current) toast.error(e.response?.data?.message || `Failed to load ${plural}`);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [debounced, location, chargesFilter, categoryFilter, smFilter, clientFilter, tab, plural, page, sort]);

  useEffect(() => { load(); }, [load]);
  const reload = useCallback(() => load(true), [load]);

  useEffect(() => {
    axiosInstance.get("/influencers/clients").then(({ data }) => setClients(data.data || [])).catch(() => {});
    axiosInstance.get("/influencers/sm-users").then(({ data }) => setSmUsers(data.data)).catch(() => {});
  }, []);

  const formOpen = !!form;
  useEffect(() => {
    if (formOpen) setTimeout(() => firstInput.current?.focus(), 50);
  }, [formOpen]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { setForm(null); setToDelete(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleSort = (key) => {
    setPage(1);
    setSort((s) => (s.by === key ? { by: key, order: s.order === "asc" ? "desc" : "asc" } : { by: key, order: "asc" }));
  };

  const openEdit = useCallback((r) => setForm({ ...EMPTY, ...r, remarks: "", chargeAmount: String(r.chargeAmount ?? ""), latestRemark: r.remarks || "", remarksCount: r.remarksCount || 0, links: r.links || [], followers: r.followers ?? "", charges: r.charges || "", onboardingDate: toInputDate(r.onboardingDate) }), []);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.influencerName.trim()) return toast.error(`${noun} name is required`);
    if (cleanPhone(form.contactNumber) && !phoneOk(form.contactNumber)) return toast.error("Contact number must be 10 digits (+91 optional)");
    if (has("portfolioLink") && form.portfolioLink.trim() && !urlOk(form.portfolioLink)) return toast.error("Enter a valid portfolio link");
    if (String(form.followers).trim() && parseFollowers(form.followers) === null) return toast.error("Followers: use a number like 20k, 1.5m or 25000");
    setSaving(true);
    const payload = {
      ...Object.fromEntries(Object.keys(EMPTY).filter((k) => !(form._id && k === "remarks")).map((k) => [k, form[k]])),
      dataType: tab,
      ...(form._id ? { newRemark: String(form.remarks || "").trim() } : {}),
      followers: parseFollowers(form.followers) || 0,
      contactNumber: normPhone(form.contactNumber),
      portfolioLink: form.portfolioLink.trim() ? normUrl(form.portfolioLink) : "",
      chargeAmount: digitsOnly(form.chargeAmount) === "" ? null : Number(digitsOnly(form.chargeAmount)),
      links: (form.links || []).map((l) => l.trim()).filter(Boolean).map(normUrl),
      onboardingDate: toNoonIso(form.onboardingDate),
    };
    try {
      if (form._id) {
        const { data } = await axiosInstance.put(`/influencers/${form._id}`, payload);
        toast.success(`${noun} updated`);
        // patch the row in place — no list reload
        setRows((rs) => rs.map((x) => (x._id === form._id ? { ...x, ...data.data } : x)));
        if (payload.location) setLocations((l) => (l.includes(payload.location) ? l : [...l, payload.location]));
        setForm(null);
      } else {
        await axiosInstance.post("/influencers", payload);
        toast.success(`${noun} added`);
        onChanged?.();
        setForm(null);
        setPage(1);
        reload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const updateField = useCallback(async (row, field, value, label) => {
    const prev = row[field];
    setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, [field]: value } : x)));
    try {
      const { data } = await axiosInstance.put(`/influencers/${row._id}`, { [field]: value });
      toast.success(`${label} updated`, { id: `${row._id}-${field}` });
      // keep "Last Updated" in sync without reloading
      if (data?.data?.updatedAt) setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, updatedAt: data.data.updatedAt } : x)));
      if (field === "location" && value) setLocations((l) => (l.includes(value) ? l : [...l, value]));
      return true;
    } catch (err) {
      setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, [field]: prev } : x)));
      toast.error(err.response?.data?.message || "Failed to update");
      return false;
    }
  }, []);

  const updateClient = useCallback(async (row, names) => {
    const list = Array.isArray(names) ? names : [];
    const ids = list.map((n) => clients.find((x) => x.name === n)?._id).filter(Boolean);
    const prev = { clientUsed: row.clientUsed, clientId: row.clientId };
    setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, clientUsed: list, clientId: ids } : x)));
    try {
      const { data } = await axiosInstance.put(`/influencers/${row._id}`, { clientUsed: list, clientId: ids });
      toast.success("Client updated", { id: `${row._id}-client` });
      if (data?.data?.updatedAt) setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, updatedAt: data.data.updatedAt } : x)));
    } catch (err) {
      setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, ...prev } : x)));
      toast.error(err.response?.data?.message || "Failed to update");
    }
  }, [clients]);

  const confirmDelete = async () => {
    const row = toDelete;
    const snapshot = rows;
    setToDelete(null);
    // instant removal, rolled back if the server refuses
    setRows((rs) => rs.filter((x) => x._id !== row._id));
    setTotal((t) => Math.max(0, t - 1));
    try {
      await axiosInstance.delete(`/influencers/${row._id}`);
      toast.success(`${noun} deleted`);
      onChanged?.();
      if (snapshot.length === 1 && page > 1) setPage(page - 1); else reload(); // refill the page + refresh stats
    } catch (err) {
      setRows(snapshot);
      setTotal((t) => t + 1);
      toast.error(err.response?.data?.message || "Failed to delete");
    }
  };

  const [exportOpen, setExportOpen] = useState(false);
  const exportData = async (format) => {
    setExportOpen(false);
    const t = toast.loading("Preparing export…");
    try {
      const all = [];
      for (let pg = 1; pg <= 50; pg++) {
        const { data } = await axiosInstance.get("/influencers", {
          params: { search: debounced, location, charges: chargesFilter, category: categoryFilter, sm: smFilter, client: clientFilter, type: tab, page: pg, limit: 200, sortBy: sort.by, order: sort.order },
        });
        all.push(...data.data);
        if (pg >= data.pages) break;
      }
      const day = new Date().toISOString().slice(0, 10);
      if (format === "xlsx") downloadBlob(await toXlsxBlob(all, true, isModel), `${exportName}-${day}.xlsx`);
      else downloadCsv(toCsv(all, true, isModel), `${exportName}-${day}.csv`);
      toast.success(`Exported ${all.length} ${plural}`, { id: t });
    } catch {
      toast.error("Export failed", { id: t });
    }
  };

  // ---- Import ----
  const [imp, setImp] = useState(null); // { fileName, rows, unknownHeaders }
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const readFile = async (file) => {
    if (!file) return;
    const isXlsx = /\.xlsx$/i.test(file.name);
    if (!isXlsx && !/\.csv$/i.test(file.name)) return toast.error("Please choose a .xlsx or .csv file");
    let parsed;
    try {
      parsed = isXlsx ? await rowsFromXlsx(file) : rowsFromCsv(await file.text());
    } catch {
      return toast.error("Could not read this file. Is it a valid .xlsx / .csv?");
    }
    const { rows, unknownHeaders } = parsed;
    if (!rows.length) return toast.error("No data rows found in the file");
    setImp({ fileName: file.name, rows, unknownHeaders });
  };

  const runImport = async () => {
    setImporting(true);
    try {
      const { data } = await axiosInstance.post("/influencers/import", { rows: imp.rows, type: tab });
      toast.success(`${data.created} added · ${data.duplicates} duplicates · ${data.skipped} skipped`);
      setImp(null);
      setPage(1);
      onChanged?.();
      reload();
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const smColors = useMemo(
    () => Object.fromEntries([...smUsers.managers, ...smUsers.executives].map((n) => [n, nameColor(n)])),
    [smUsers]
  );
  const smGroups = useMemo(() => [{ label: "Social Media Managers", items: smUsers.managers }, { label: "Social Media Executives", items: smUsers.executives }], [smUsers]);
  const allLocations = useMemo(
    () => [...new Set([...DEFAULT_LOCATIONS, ...locations])].sort((a, b) => a.localeCompare(b)),
    [locations]
  );
  const clientNames = useMemo(() => clients.map((c) => c.name), [clients]);
  const clientMap = useMemo(() => Object.fromEntries(clients.map((c) => [c.name, c])), [clients]);
  const renderClient = useCallback((n) => <ClientBadge size="sm" client={{ ...(clientMap[n] || {}), companyName: n }} />, [clientMap]);
  const clientGroups = useMemo(() => [{ label: "", items: clientNames }], [clientNames]);
  const locationGroups = useMemo(() => [{ label: "", items: allLocations }], [allLocations]);

  const activeFilters = [search.trim(), location !== "All", chargesFilter !== "All", categoryFilter !== "All", smFilter !== "All", clientFilter !== "All"].filter(Boolean).length;
  const clearFilters = () => {
    setSearch(""); setDebounced(""); setLocation("All"); setChargesFilter("All");
    setCategoryFilter("All"); setSmFilter("All"); setClientFilter("All"); setPage(1);
  };
  // Freeze "S No" and every column up to (and including) Influencer Name while scrolling sideways
  const frozenKeys = useMemo(() => {
    const i = shownCols.findIndex((c) => c.key === "influencerName");
    return i < 0 ? [] : shownCols.slice(0, i + 1).map((c) => c.key);
  }, [shownCols]);
  const lastFrozen = frozenKeys[frozenKeys.length - 1] || "sno";
  const thRefs = useRef({});
  const [offsets, setOffsets] = useState({});
  useLayoutEffect(() => {
    let left = thRefs.current.sno?.offsetWidth || 0;
    const o = { sno: 0 };
    frozenKeys.forEach((k) => { o[k] = left; left += thRefs.current[k]?.offsetWidth || 0; });
    setOffsets((prev) => (JSON.stringify(prev) === JSON.stringify(o) ? prev : o));
  }, [frozenKeys, rows, loading]);
  const startNo = (page - 1) * PAGE_SIZE;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 bg-gray-50 p-3 sm:p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: GREEN }}>
            <FiUsers size={16} />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight text-gray-900 dark:text-[#f8fafc]">{title}</h1>
            <p className="text-[10px] text-gray-500">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 max-md:w-full max-md:grid max-md:grid-cols-3 max-md:[&>div>button]:w-full max-md:[&_button]:py-2.5 max-md:[&_button]:justify-center">
          <div className="relative">
            <button onClick={() => setColsOpen((o) => !o)} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100">
              <FiColumns size={14} /> Columns
            </button>
            {colsOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setColsOpen(false)} />
                <div className="absolute right-0 z-40 mt-1 w-60 rounded-lg border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white p-2 shadow-xl">
                  <div className="mb-1 flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Show / reorder columns</span>
                    <button onClick={() => setCols(saveCols(defaultCols))} title="Reset to default order" className="rounded p-1 text-gray-500 hover:bg-gray-100"><FiRotateCcw size={12} /></button>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {cols.map((c, i) => (
                      <div key={c.key} className="flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-gray-50">
                        <label className="flex flex-1 cursor-pointer items-center gap-2 text-[11px] text-gray-800 dark:text-[#f1f5f9]">
                          <input type="checkbox" checked={c.visible} onChange={() => toggleCol(c.key)} />
                          {labelOf(COLUMNS.find((x) => x.key === c.key))}
                        </label>
                        <button disabled={i === 0} onClick={() => moveCol(i, -1)} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><FiArrowUp size={12} /></button>
                        <button disabled={i === cols.length - 1} onClick={() => moveCol(i, 1)} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><FiArrowDown size={12} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <button onClick={() => setImp({ fileName: "", rows: [], unknownHeaders: [] })} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100">
            <FiUpload size={14} /> Import
          </button>
          <div className="relative">
            <button onClick={() => setExportOpen((o) => !o)} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100">
              <FiDownload size={14} /> Export <FiChevronDown size={12} />
            </button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
                <div className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white p-1 shadow-xl">
                  <button onClick={() => exportData("xlsx")} className="block w-full rounded-md px-3 py-2 text-left text-[11px] font-medium text-gray-800 dark:text-[#f1f5f9] hover:bg-gray-100">Excel (.xlsx)</button>
                  <button onClick={() => exportData("csv")} className="block w-full rounded-md px-3 py-2 text-left text-[11px] font-medium text-gray-800 dark:text-[#f1f5f9] hover:bg-gray-100">CSV (.csv)</button>
                </div>
              </>
            )}
          </div>
          <button onClick={() => setForm({ ...EMPTY, onboardingDate: toInputDate(new Date()) })} className="max-md:col-span-3 max-md:order-first flex items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm hover:opacity-90" style={{ background: GREEN }}>
            <FiPlus size={14} /> Add {noun}
          </button>
        </div>
      </div>

      {tabs}

      {/* Filters */}
      <div className="flex flex-wrap max-md:grid max-md:grid-cols-2 items-center gap-2.5 max-md:gap-2 rounded-xl border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white p-2.5 shadow-sm max-md:[&_.w-64]:w-full max-md:[&_.w-48]:w-full">
        <div className="relative min-w-[240px] max-md:min-w-0 max-md:col-span-2 flex-1 sm:max-w-sm">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, account, contact, link, client, SM…" className={`${inputCls}`} />
        </div>
        <div className="relative max-md:[&>select]:w-full">
          <select value={location} onChange={(e) => { setLocation(e.target.value); setPage(1); }} className={`${inputCls}`}>
            <option value="All">All locations</option>
            {allLocations.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        {has("category") && (
        <div className="w-64">
          <GroupSelect colors={CATEGORY_COLOR_MAP} value={categoryFilter === "All" ? "" : categoryFilter} onChange={(v) => { setCategoryFilter(v || "All"); setPage(1); }}
            placeholder="All categories" emptyText="No categories" groups={[{ label: "", items: CATEGORIES }]} />
        </div>
        )}
        {!config.amountCharges && <div className="w-48"><ChargeSelect allowAll value={chargesFilter} onChange={(v) => { setChargesFilter(v); setPage(1); }} /></div>}
        <div className="w-48">
          <GroupSelect colors={smColors} value={smFilter === "All" ? "" : smFilter} onChange={(v) => { setSmFilter(v || "All"); setPage(1); }}
            placeholder="All SM in contact" emptyText="No social media users found"
            groups={[{ label: "Social Media Managers", items: smUsers.managers }, { label: "Social Media Executives", items: smUsers.executives }]} />
        </div>
        <div className="w-48">
          <GroupSelect value={clientFilter === "All" ? "" : clientFilter} onChange={(v) => { setClientFilter(v || "All"); setPage(1); }}
            placeholder="All clients" emptyText="No clients found" renderLabel={renderClient} groups={[{ label: "", items: clientNames }]} />
        </div>
        {activeFilters > 0 && (
          <button onClick={clearFilters} className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-100">
            <FiFilter size={12} /> Clear {activeFilters} filter{activeFilters > 1 ? "s" : ""}
          </button>
        )}
      </div>

      {/* Table */}
      <div className={`min-h-0 flex-1 overflow-auto rounded-xl border border-gray-200 dark:border-[rgba(255,255,255,0.12)] bg-white shadow-sm max-md:border-0 max-md:bg-transparent max-md:shadow-none transition-opacity ${loading && rows.length ? "opacity-60" : ""}`}>
        <table className="inf-table w-full border-collapse text-[11px]">
          <thead className="sticky top-0 z-10 text-white" style={{ background: GREEN }}>
            <tr>
              <th ref={(el) => { thRefs.current.sno = el; }} style={{ position: "sticky", left: 0, zIndex: 20, background: GREEN }} className={`w-10 whitespace-nowrap px-2 py-0.5 text-left text-[11px] font-semibold${lastFrozen === "sno" ? SHADOW : ""}`}>S no</th>
              {shownCols.map((c) => (
                <th key={c.key} ref={(el) => { thRefs.current[c.key] = el; }} style={frozenKeys.includes(c.key) ? { position: "sticky", left: offsets[c.key] ?? 0, zIndex: 20, background: GREEN } : undefined} className={`${c.w}${c.key === lastFrozen ? SHADOW : ""} whitespace-nowrap px-2.5 py-2.5 text-[11px] font-semibold ${c.align === "right" ? "text-right" : "text-left"}`}>
                  {c.sortable ? (
                    <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:opacity-80">
                      {c.key === "followers" && <FiUsers size={13} />}
                      {c.key === "location" && <FiMapPin size={13} />}
                      {labelOf(c)}
                    </button>
                  ) : c.label}
                </th>
              ))}
              <th className="w-16 px-1.5 py-0.5 text-center text-[11px] font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="[&_td]:align-middle">
            {loading && rows.length === 0 &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-100">
                  {Array.from({ length: shownCols.length + 2 }).map((__, j) => (
                    <td key={j} className="px-2.5 py-2"><div className="h-3 animate-pulse rounded bg-gray-100" /></td>
                  ))}
                </tr>
              ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={shownCols.length + 2} className="px-3 py-16 text-center text-gray-500">
                  <FiUsers className="mx-auto mb-2 text-gray-300" size={36} />
                  <div className="font-medium">No {plural} found</div>
                  <div className="text-[11px]">Add one or change the filters.</div>
                  {activeFilters > 0 && <button onClick={clearFilters} className="mt-3 rounded-lg border border-gray-300 bg-white px-3 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-100">Clear filters</button>}
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <InfluencerRow key={r._id} r={r} no={startNo + i + 1} shownCols={shownCols} frozenKeys={frozenKeys} lastFrozen={lastFrozen} offsets={offsets}
                onField={updateField} onClient={updateClient} onEdit={openEdit} onDelete={setToDelete} onRemarks={setRemarksRow} amountCharges={!!config.amountCharges}
                smGroups={smGroups} smColors={smColors} clientGroups={clientGroups} renderClient={renderClient} locationGroups={locationGroups} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[11px] text-gray-600">
        <span>{total === 0 ? "0 results" : `${startNo + 1}–${Math.min(startNo + PAGE_SIZE, total)} of ${total}`}</span>
        <div className="flex items-center gap-1">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-gray-300 bg-white p-1.5 disabled:opacity-40"><FiChevronLeft size={16} /></button>
          <span className="px-2">Page {page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-gray-300 bg-white p-1.5 disabled:opacity-40"><FiChevronRight size={16} /></button>
        </div>
      </div>

      {/* Add / Edit drawer */}
      {form && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}>
          <style>{"@keyframes infDrawerIn{from{transform:translateX(32px);opacity:.4}to{transform:none;opacity:1}}"}</style>
          <form onSubmit={save} className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl" style={{ animation: "infDrawerIn .22s ease-out" }}>
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-6 max-md:px-4 py-4 text-[#fff]" style={{ background: GREEN }}>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                  {(form.influencerName || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || <FiUsers size={18} />}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold leading-tight">{form._id ? `Edit ${noun}` : `Add ${noun}`}</h2>
                  <p className="truncate text-[10px] opacity-85">{form._id ? form.influencerName || "—" : `Fill in the details below — only the name is required`}</p>
                </div>
              </div>
              <button type="button" onClick={() => setForm(null)} title="Close (Esc)" className="rounded-lg p-1.5 hover:bg-white/20"><FiX size={20} /></button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto bg-gray-50/60 p-6 max-md:p-3">
              <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-[rgba(255,255,255,0.12)]">
                <h3 className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500"><FiUsers size={13} /> Basic details</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label={nameLabel} required>
                    <input ref={firstInput} className={inputCls} value={form.influencerName} onChange={set("influencerName")} placeholder="e.g. Priya Sharma" />
                  </Field>
                  {has("accountName") && (
                    <Field label="Account name">
                      <input className={inputCls} value={form.accountName} onChange={set("accountName")} placeholder="@handle" />
                    </Field>
                  )}
                  <Field label="Contact Number">
                    <div className="relative">
                      <input inputMode="tel" className={`${inputCls} pr-8`} value={form.contactNumber} onChange={set("contactNumber")} placeholder="10 digits, +91 optional" />
                      {cleanPhone(form.contactNumber) && (
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                          {phoneOk(form.contactNumber) ? <FiCheck size={15} className="text-green-600" /> : <FiAlertCircle size={15} className="text-red-500" />}
                        </span>
                      )}
                    </div>
                  </Field>
                  {has("portfolioLink") && (
                    <Field label="Portfolio link (optional)">
                      <input className={inputCls} value={form.portfolioLink} onChange={set("portfolioLink")} placeholder="https://…" />
                    </Field>
                  )}
                  <Field label="Onboarding Date">
                    <input type="date" className={inputCls} value={form.onboardingDate || ""} onChange={set("onboardingDate")} />
                  </Field>
                </div>
              </section>

              {showLinks && (
                <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-[rgba(255,255,255,0.12)]">
                  <h3 className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500"><FiLink size={13} /> Social media links</h3>
                  <div className="space-y-2">
                    {form.links.length === 0 && <p className="text-[11px] text-gray-400">No links yet — add Instagram, YouTube, Facebook…</p>}
                    {form.links.map((l, i) => {
                      const { Icon, color, name } = platformOf(l);
                      return (
                        <div key={i} className="flex items-center gap-2">
                          <span title={l ? name : "Paste a link"} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ color, background: `color-mix(in srgb, ${color} 14%, white)` }}>
                            <Icon size={16} />
                          </span>
                          <input className={inputCls} value={l} placeholder="https://instagram.com/…"
                            onChange={(e) => setForm((f) => ({ ...f, links: f.links.map((x, j) => (j === i ? e.target.value : x)) }))} />
                          <button type="button" title="Remove" onClick={() => setForm((f) => ({ ...f, links: f.links.filter((_, j) => j !== i) }))}
                            className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"><FiX size={15} /></button>
                        </div>
                      );
                    })}
                    <button type="button" disabled={form.links.length >= 10} onClick={() => setForm((f) => ({ ...f, links: [...f.links, ""] }))}
                      className="flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-[11px] font-semibold hover:bg-gray-50 disabled:opacity-40 dark:hover:bg-[rgba(255,255,255,0.06)]"
                      style={{ color: "var(--accent-color)" }}>
                      <FiPlus size={13} /> Add link
                    </button>
                  </div>
                </section>
              )}

              <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-[rgba(255,255,255,0.12)]">
                <h3 className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500"><FiMapPin size={13} /> Business details</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {has("category") && (
                    <Field label="Category">
                      <GroupSelect colors={CATEGORY_COLOR_MAP} value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))}
                        placeholder="Select category" emptyText="No categories" groups={CATEGORY_GROUPS} />
                    </Field>
                  )}
                  {has("followers") && (
                    <Field label="Followers">
                      <input inputMode="text" className={inputCls} value={form.followers} onChange={set("followers")} placeholder="e.g. 20k, 1.5m" />
                      {String(form.followers).trim() && (
                        <span className={`mt-1 block text-[10px] ${parseFollowers(form.followers) === null ? "text-red-500" : "text-gray-500"}`}>
                          {parseFollowers(form.followers) === null ? "Invalid number" : `= ${parseFollowers(form.followers).toLocaleString("en-IN")}`}
                        </span>
                      )}
                    </Field>
                  )}
                  <Field label={config.amountCharges ? "Charges (₹)" : "Charges"}>
                    {config.amountCharges ? (
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-500">₹</span>
                        <input inputMode="numeric" className={`${inputCls} pl-6`} value={formatINR(form.chargeAmount)} placeholder="e.g. 10,000"
                          onChange={(e) => setForm((f) => ({ ...f, chargeAmount: digitsOnly(e.target.value).slice(0, 10) }))} />
                      </div>
                    ) : (
                      <ChargeSelect value={form.charges} onChange={(v) => setForm((f) => ({ ...f, charges: v }))} />
                    )}
                  </Field>
                  <Field label="Location">
                    <GroupSelect allowCustom value={form.location} onChange={(v) => setForm((f) => ({ ...f, location: v }))}
                      renderLabel={renderLocation} placeholder="Select or add location" emptyText="No locations" groups={locationGroups} />
                  </Field>
                  <Field label="SM in contact">
                    <MultiGroupSelect allowCustom value={form.smInContact} onChange={(v) => setForm((f) => ({ ...f, smInContact: v }))}
                      placeholder="Select one or more" colors={smColors}
                      emptyText="No social media users found" groups={smGroups} />
                  </Field>
                  <Field label="Client used">
                    <MultiGroupSelect value={form.clientUsed}
                      onChange={(v) => setForm((f) => ({ ...f, clientUsed: v, clientId: v.map((n) => clients.find((c) => c.name === n)?._id).filter(Boolean) }))}
                      placeholder="Select one or more" emptyText="No clients found" renderLabel={renderClient} groups={clientGroups} />
                  </Field>
                </div>
              </section>

              <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-[rgba(255,255,255,0.12)]">
                <h3 className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-500"><FiFileText size={13} /> {form._id ? "Add remark" : "Remarks"}</h3>
                {form._id && form.latestRemark && (
                  <div className="mb-3 flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] text-gray-600 dark:border-[rgba(255,255,255,0.12)]">
                    <div className="min-w-0"><span className="font-semibold">Latest: </span>{form.latestRemark}</div>
                    <button type="button" onClick={() => setRemarksRow(rows.find((x) => x._id === form._id) || form)} className="shrink-0 font-semibold" style={{ color: "var(--accent-color)" }}>
                      View all ({form.remarksCount || 1})
                    </button>
                  </div>
                )}
                <textarea rows={4} className={inputCls} value={form.remarks} onChange={set("remarks")}
                  placeholder={form._id ? "New follow-up remark (saved with date & time)" : "Response time, content quality, notes…"} />
              </section>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-gray-200 bg-white px-6 py-3 dark:border-[rgba(255,255,255,0.12)]">
              <span className="hidden text-[10px] text-gray-400 sm:block">Press Esc to close</span>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:hover:bg-[rgba(255,255,255,0.08)]">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg px-6 py-2 text-xs font-semibold text-[#fff] shadow-sm hover:opacity-90 disabled:opacity-60" style={{ background: GREEN }}>
                  {saving ? "Saving…" : form._id ? "Save changes" : `Add ${noun.toLowerCase()}`}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Import modal */}
      {imp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && !importing && setImp(null)}>
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-xl px-5 py-3 text-white" style={{ background: GREEN }}>
              <h2 className="text-xs font-bold">Import {importTitle}</h2>
              <button onClick={() => setImp(null)} disabled={importing} className="rounded p-1 hover:bg-white/20"><FiX size={16} /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-[11px]">
              <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => { readFile(e.target.files[0]); e.target.value = ""; }} />
              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); readFile(e.dataTransfer.files[0]); }}
                className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-gray-300 px-4 py-6 text-center hover:border-[var(--accent-color)] hover:bg-gray-50">
                <FiFileText size={26} className="text-gray-400" />
                <span className="font-semibold text-gray-800 dark:text-[#f1f5f9]">{imp.fileName || "Click to choose an Excel (.xlsx) or CSV file, or drop it here"}</span>
                <span className="text-gray-500">Columns: {config.importColumns}</span>
              </div>
              <div className="flex gap-4 font-semibold" style={{ color: "var(--accent-color)" }}>
                <button onClick={async () => downloadBlob(await toXlsxBlob([{ ...templateRow, chargeAmount: 25000 }], false, isModel), "influencer-import-template.xlsx")} className="flex items-center gap-1.5">
                  <FiDownload size={13} /> Sample template (.xlsx)
                </button>
                <button onClick={() => downloadCsv(templateCsv(isModel), "influencer-import-template.csv")} className="flex items-center gap-1.5">
                  <FiDownload size={13} /> Sample (.csv)
                </button>
              </div>

              {imp.rows.length > 0 && (() => {
                const valid = imp.rows.filter((r) => r.influencerName).length;
                return (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-green-100 px-2.5 py-0.5 font-semibold text-green-800">{valid} ready to import</span>
                      {imp.rows.length - valid > 0 && <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-semibold text-red-700">{imp.rows.length - valid} without name (skipped)</span>}
                      {imp.unknownHeaders.length > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">Ignored columns: {imp.unknownHeaders.join(", ")}</span>}
                    </div>
                    <div className="overflow-auto rounded-lg border border-gray-200 dark:border-[rgba(255,255,255,0.12)]">
                      <table className="w-full text-[10px]">
                        <thead className="bg-gray-100 text-left text-gray-600">
                          <tr>{config.importPreview.map(([h]) => <th key={h} className="px-1.5 py-0.5 font-semibold">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                          {imp.rows.slice(0, 8).map((r, i) => (
                            <tr key={i} className={`border-t border-gray-100 ${r.influencerName ? "" : "bg-red-50"}`}>
                              {config.importPreview.map(([h, k], ci) => <td key={h} className="px-1.5 py-0.5">{ci === 0 ? r.influencerName || <em className="text-red-500">missing</em> : r[k]}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {imp.rows.length > 8 && <div className="text-gray-500">…and {imp.rows.length - 8} more rows</div>}
                    <p className="text-gray-500">Same Influencer Name + Account name already in the list is skipped. Followers accept 20k / 1.5m. Charges must match a dropdown option (e.g. "10k - 15k", "Barter").</p>
                  </>
                );
              })()}
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 dark:border-[rgba(255,255,255,0.12)] px-5 py-3">
              <button onClick={() => setImp(null)} disabled={importing} className="rounded-lg border border-gray-300 px-4 py-1.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
              <button onClick={runImport} disabled={importing || !imp.rows.some((r) => r.influencerName)} className="rounded-lg px-4 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>
                {importing ? "Importing…" : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remarks history */}
      {remarksRow && (
        <LeadRemarksModal
          key={remarksRow._id}
          lead={remarksRow}
          api={remarksApi}
          subtitle={[remarksRow.influencerName, remarksRow.accountName, remarksRow.contactNumber].filter(Boolean).join(" · ") || "Follow-up history"}
          onClose={() => setRemarksRow(null)}
          onChanged={(sum) => {
            const id = remarksRow._id;
            setRows((rs) => rs.map((x) => (x._id === id ? { ...x, remarks: sum.notes, remarksUpdatedAt: sum.notesUpdatedAt, remarksCount: sum.remarksCount } : x)));
            setForm((f) => (f && f._id === id ? { ...f, latestRemark: sum.notes, remarksCount: sum.remarksCount } : f));
          }}
        />
      )}

      {/* Delete confirm */}
      {toDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && setToDelete(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600"><FiAlertTriangle size={20} /></div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-[#f8fafc]">Delete {noun.toLowerCase()}?</h3>
            <p className="mt-1 text-xs text-gray-600"><b>{toDelete.influencerName}</b> will be removed permanently.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
              <button onClick={confirmDelete} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InfluencerDataView;
