import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiPlus, FiX, FiEdit2, FiTrash2, FiDownload, FiUpload, FiFileText,
  FiChevronUp, FiChevronDown, FiChevronLeft, FiChevronRight, FiUsers, FiAlertTriangle,
} from "react-icons/fi";
import { FaInstagram, FaFacebook, FaYoutube, FaTwitter, FaLinkedin, FaTiktok, FaSnapchat } from "react-icons/fa";
import { FiLink } from "react-icons/fi";
import { toCsv, downloadCsv, rowsFromCsv, rowsFromXlsx, templateCsv, toXlsxBlob, downloadBlob, templateRow } from "./influencerCsv";
import ClientBadge from "../../components/common/ClientBadge";
import axiosInstance from "../../services/axiosInstance";

const GREEN = "var(--accent-color)";
const PAGE_SIZE = 25;

const COLUMNS = [
  { key: "influencerName", label: "Influencer Name", sortable: true, w: "min-w-[130px]" },
  { key: "accountName", label: "Account name", sortable: true, w: "min-w-[120px]" },
  { key: "category", label: "Category", sortable: true, w: "min-w-[170px]" },
  { key: "followers", label: "Followers", sortable: true, w: "min-w-[80px]" },
  { key: "charges", label: "Charges", sortable: false, w: "min-w-[110px]" },
  { key: "smInContact", label: "SM in contact", sortable: true, w: "min-w-[140px]" },
  { key: "clientUsed", label: "Client used", sortable: true, w: "min-w-[140px]" },
  { key: "remarks", label: "Remarks", sortable: false, w: "min-w-[160px]" },
  { key: "location", label: "Location", sortable: true, w: "min-w-[130px]" },
];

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
const renderLocation = (l) => <Badge name={l} color={locationColor(l)} />;

const DEFAULT_LOCATIONS = ["Pondicherry", "Chennai", "Cuddalore", "Bangalore", "Coimbatore", "Salem"];

const CATEGORIES = ["Food Influencers", "Travel & Hospitality Influencers", "Fashion & Lifestyle Influencers", "Parenting & Family Influencers", "Fitness & Wellness Influencers", "Technology & Gadget Influencers", "Real Estate Influencers", "Automobile Influencers", "Business & Finance Influencers", "Entertainment & Comedy Influencers", "Education & Career Influencers", "Beauty & Personal Care Influencers"];
const CATEGORY_COLORS = ["#ea580c", "#0284c7", "#c026d3", "#e11d48", "#16a34a", "#4f46e5", "#92400e", "#475569", "#0f766e", "#ca8a04", "#7c3aed", "#db2777"];
const CATEGORY_COLOR_MAP = Object.fromEntries(CATEGORIES.map((c, i) => [c, CATEGORY_COLORS[i]]));

const EMPTY = {
  influencerName: "", accountName: "", category: "", links: [], followers: "", charges: "",
  smInContact: "", clientUsed: "", clientId: "", remarks: "", location: "",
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
  return o ? <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0 text-[10px] font-semibold leading-4 ${o.cls}`}>{value}</span> : "—";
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
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const pick = (v) => { onChange(v); setOpen(false); };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle}
        className={cell
          ? "flex w-full min-w-[100px] items-center justify-between gap-1 rounded-md border border-gray-300 bg-white px-1.5 py-0.5 text-left transition hover:border-[var(--accent-color)] hover:shadow"
          : `${inputCls} flex min-h-[38px] items-center justify-between gap-2 text-left`}>
        {value && value !== "All" ? <ChargePill value={value} /> : <span className="text-gray-400">{cell ? "Select" : allowAll ? "All charges" : "Select charges"}</span>}
        <FiChevronDown size={cell ? 11 : 14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className={`${cell ? "fixed" : "absolute mt-1 w-full min-w-[200px]"} z-[60] max-h-72 overflow-auto rounded-lg border border-gray-200 bg-white p-1 shadow-xl`} style={cell ? pos : undefined}>
          <button type="button" onClick={() => pick(allowAll ? "All" : "")} className="block w-full rounded-md px-1.5 py-0.5.5 text-left text-xs text-gray-500 hover:bg-gray-100">{allowAll ? "All charges" : "— None —"}</button>
          {CHARGE_OPTIONS.map((o) => (
            <button type="button" key={o.value} onClick={() => pick(o.value)} className="block w-full rounded-md px-1.5 py-0.5.5 text-left hover:bg-gray-100">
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
    <span className="mb-1 block text-xs font-semibold text-gray-600">
      {label}{required && <span className="text-red-500"> *</span>}
    </span>
    {children}
  </label>
);
const inputCls =
  "w-full rounded-lg border! border-[color-mix(in_srgb,var(--accent-color)_40%,white)]! bg-[color-mix(in_srgb,var(--accent-color)_7%,white)]! px-2.5 py-2 text-xs text-gray-900 outline-none transition placeholder:text-gray-400 hover:border-[var(--accent-color)]! focus:border-[var(--accent-color)]! focus:bg-white! focus:ring-2 focus:ring-[var(--accent-color)]/25";

// Users have no stored colour, so derive a stable one from the name
const nameColor = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h} 65% 45%)`;
};

const Badge = ({ name, color }) => (
  <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0 text-[10px] font-semibold leading-4"
    style={{ background: `color-mix(in srgb, ${color} 16%, white)`, color: `color-mix(in srgb, ${color} 75%, black)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 35%, white)` }}>
    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
    <span className="truncate">{name}</span>
  </span>
);

// SM people are derived from the client's current team, so they follow client reassignment automatically
const AutoSm = ({ names }) => (
  <span className="inline-flex flex-wrap items-center gap-1" title="Auto from the client's team — changes when the client is reassigned">
    {names.map((n) => <Badge key={n} name={n} color={nameColor(n)} />)}
  </span>
);

const GroupSelect = ({ value, onChange, groups, placeholder, emptyText, cell, colors, allowCustom, renderLabel }) => {
  const label = (n) => (renderLabel ? renderLabel(n) : colors?.[n] ? <Badge name={n} color={colors[n]} /> : n);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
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
      setPos({ left: b.left, width: Math.max(b.width, 220), ...(below ? { top: b.bottom + 4 } : { bottom: window.innerHeight - b.top + 4 }) });
    }
    setOpen((o) => !o);
  };
  const needle = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  const pick = (v) => { onChange(v); setOpen(false); setQ(""); };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle}
        className={cell
          ? "flex w-full min-w-[100px] items-center justify-between gap-1 rounded-md border border-gray-300 bg-white px-1.5 py-0.5 text-left transition hover:border-[var(--accent-color)] hover:shadow"
          : `${inputCls} flex min-h-[34px] items-center justify-between gap-2 text-left`}>
        <span className={`min-w-0 ${value ? "truncate text-gray-800" : "text-gray-400"}`}>{value ? label(value) : placeholder}</span>
        <FiChevronDown size={cell ? 11 : 14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div className={`${cell ? "fixed" : "absolute mt-1 w-full min-w-[200px]"} z-[60] rounded-lg border border-gray-200 bg-white p-1 shadow-xl`} style={cell ? pos : undefined}>
          <div className="relative p-1">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className={`${inputCls}`} />
          </div>
          <div className="max-h-56 overflow-auto">
            {value && <button type="button" onClick={() => pick("")} className="block w-full rounded-md px-1.5 py-0.5.5 text-left text-xs text-gray-500 hover:bg-gray-100">— Clear —</button>}
            {allowCustom && q.trim() && !groups.some((g) => g.items.some((i) => i.toLowerCase() === needle)) && (
              <button type="button" onClick={() => pick(q.trim())} className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5.5 text-left text-xs font-semibold hover:bg-gray-100" style={{ color: "var(--accent-color)" }}>
                <FiPlus size={12} /> Add "{q.trim()}"
              </button>
            )}
            {shown.length === 0 && !allowCustom && <div className="px-2 py-3 text-center text-xs text-gray-400">{emptyText}</div>}
            {shown.map((g) => (
              <div key={g.label}>
                {g.label && <div className="px-2 pb-0.5 pt-2 text-[10px] font-bold uppercase tracking-wide text-gray-400">{g.label}</div>}
                {g.items.map((i) => (
                  <button type="button" key={`${g.label}-${i}`} onClick={() => pick(i)}
                    className={`block w-full truncate rounded-md px-1.5 py-0.5.5 text-left text-xs hover:bg-gray-100 ${i === value ? "bg-gray-100" : "text-gray-800"}`}>{label(i)}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const Influencers = () => {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [locations, setLocations] = useState([]);
  const [clients, setClients] = useState([]); // [{name,color}]
  const [smUsers, setSmUsers] = useState({ managers: [], executives: [] });
  const [stats, setStats] = useState({ totalFollowers: 0, barterCount: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [location, setLocation] = useState("All");
  const [chargesFilter, setChargesFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sort, setSort] = useState({ by: "createdAt", order: "desc" });

  const [form, setForm] = useState(null); // null = closed, {_id?, ...fields}
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const firstInput = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axiosInstance.get("/influencers", {
        params: { search: debounced, location, charges: chargesFilter, category: categoryFilter, page, limit: PAGE_SIZE, sortBy: sort.by, order: sort.order },
      });
      setRows(data.data);
      setTotal(data.total);
      setPages(data.pages);
      setLocations(data.locations || []);
      setStats(data.stats || { totalFollowers: 0, barterCount: 0 });
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load influencers");
    } finally {
      setLoading(false);
    }
  }, [debounced, location, chargesFilter, categoryFilter, page, sort]);

  useEffect(() => { load(); }, [load]);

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

  const openEdit = (r) => setForm({ ...EMPTY, ...r, links: r.links || [], followers: r.followers ?? "", charges: r.charges || "" });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.influencerName.trim()) return toast.error("Influencer name is required");
    if (String(form.followers).trim() && parseFollowers(form.followers) === null) return toast.error("Followers: use a number like 20k, 1.5m or 25000");
    setSaving(true);
    const payload = {
      ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, form[k]])),
      followers: parseFollowers(form.followers) || 0,
      links: (form.links || []).map((l) => l.trim()).filter(Boolean).map(normUrl),
    };
    try {
      if (form._id) {
        await axiosInstance.put(`/influencers/${form._id}`, payload);
        toast.success("Influencer updated");
      } else {
        await axiosInstance.post("/influencers", payload);
        toast.success("Influencer added");
      }
      setForm(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const updateField = async (row, field, value, label) => {
    const prev = row[field];
    setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, [field]: value } : x)));
    try {
      await axiosInstance.put(`/influencers/${row._id}`, { [field]: value });
      toast.success(`${label} updated`);
      if (field === "location" && value) setLocations((l) => (l.includes(value) ? l : [...l, value]));
    } catch (err) {
      setRows((rs) => rs.map((x) => (x._id === row._id ? { ...x, [field]: prev } : x)));
      toast.error(err.response?.data?.message || "Failed to update");
    }
  };

  const updateClient = async (row, name) => {
    const c = clients.find((x) => x.name === name);
    try {
      await axiosInstance.put(`/influencers/${row._id}`, { clientUsed: name, clientId: c?._id || null });
      toast.success("Client updated");
      load(); // SM in contact is re-derived from the new client's team
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update");
    }
  };

  const confirmDelete = async () => {
    try {
      await axiosInstance.delete(`/influencers/${toDelete._id}`);
      toast.success("Influencer deleted");
      setToDelete(null);
      if (rows.length === 1 && page > 1) setPage(page - 1); else load();
    } catch (err) {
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
          params: { search: debounced, location, charges: chargesFilter, category: categoryFilter, page: pg, limit: 200, sortBy: sort.by, order: sort.order },
        });
        all.push(...data.data.map((r) => (r.smAuto?.length ? { ...r, smInContact: r.smAuto.join(", ") } : r)));
        if (pg >= data.pages) break;
      }
      const day = new Date().toISOString().slice(0, 10);
      if (format === "xlsx") downloadBlob(await toXlsxBlob(all), `influencer-data-${day}.xlsx`);
      else downloadCsv(toCsv(all), `influencer-data-${day}.csv`);
      toast.success(`Exported ${all.length} influencers`, { id: t });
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
      const { data } = await axiosInstance.post("/influencers/import", { rows: imp.rows });
      toast.success(`${data.created} added · ${data.duplicates} duplicates · ${data.skipped} skipped`);
      setImp(null);
      setPage(1);
      load();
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
  const colorsFor = (row) => (smColors[row.smInContact] ? smColors : { ...smColors, [row.smInContact]: nameColor(row.smInContact) });
  const allLocations = useMemo(
    () => [...new Set([...DEFAULT_LOCATIONS, ...locations])].sort((a, b) => a.localeCompare(b)),
    [locations]
  );
  const formAutoSm = (form && clients.find((c) => c.name === form.clientUsed)?.sm) || [];
  const clientNames = useMemo(() => clients.map((c) => c.name), [clients]);
  const clientMap = useMemo(() => Object.fromEntries(clients.map((c) => [c.name, c])), [clients]);
  const renderClient = (n) => <ClientBadge size="sm" client={{ ...(clientMap[n] || {}), companyName: n }} />;

  const startNo = (page - 1) * PAGE_SIZE;
  const statCards = useMemo(() => [
    { label: "Influencers", value: total },
    { label: "Total reach", value: fmtFollowers(stats.totalFollowers) },
    { label: "Barter deals", value: stats.barterCount },
  ], [total, stats]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 bg-gray-50 p-3 sm:p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: GREEN }}>
            <FiUsers size={16} />
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900">Influencer Data</h1>
            
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setImp({ fileName: "", rows: [], unknownHeaders: [] })} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-1.5 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
            <FiUpload size={14} /> Import
          </button>
          <div className="relative">
            <button onClick={() => setExportOpen((o) => !o)} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-1.5 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
              <FiDownload size={14} /> Export <FiChevronDown size={12} />
            </button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
                <div className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-gray-200 bg-white p-1 shadow-xl">
                  <button onClick={() => exportData("xlsx")} className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-gray-800 hover:bg-gray-100">Excel (.xlsx)</button>
                  <button onClick={() => exportData("csv")} className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-gray-800 hover:bg-gray-100">CSV (.csv)</button>
                </div>
              </>
            )}
          </div>
          <button onClick={() => setForm({ ...EMPTY })} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-90" style={{ background: GREEN }}>
            <FiPlus size={14} /> Add Influencer
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex flex-wrap gap-2">
        {statCards.map((s) => (
          <div key={s.label} className="flex items-baseline gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5">
            <span className="text-sm font-bold text-gray-900">{s.value}</span>
            <span className="text-[11px] font-medium text-gray-500">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, account, link, client, SM…" className={`${inputCls}`} />
        </div>
        <div className="relative">
          <select value={location} onChange={(e) => { setLocation(e.target.value); setPage(1); }} className={`${inputCls}`}>
            <option value="All">All locations</option>
            {allLocations.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <div className="w-64">
          <GroupSelect colors={CATEGORY_COLOR_MAP} value={categoryFilter === "All" ? "" : categoryFilter} onChange={(v) => { setCategoryFilter(v || "All"); setPage(1); }}
            placeholder="All categories" emptyText="No categories" groups={[{ label: "", items: CATEGORIES }]} />
        </div>
        <div className="w-48"><ChargeSelect allowAll value={chargesFilter} onChange={(v) => { setChargesFilter(v); setPage(1); }} /></div>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 z-10 text-white" style={{ background: GREEN }}>
            <tr>
              <th className="w-10 whitespace-nowrap px-1.5 py-0.5.5 text-left text-[11px] font-semibold">S No</th>
              {COLUMNS.map((c) => (
                <th key={c.key} className={`${c.w} whitespace-nowrap px-2 py-1.5 text-[11px] font-semibold ${c.align === "right" ? "text-right" : "text-left"}`}>
                  {c.sortable ? (
                    <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:opacity-80">
                      {c.label}
                      {sort.by === c.key
                        ? (sort.order === "asc" ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />)
                        : null}
                    </button>
                  ) : c.label}
                </th>
              ))}
              <th className="w-16 px-1.5 py-0.5.5 text-center text-[11px] font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="[&_td]:align-middle">
            {loading && rows.length === 0 &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-100">
                  {Array.from({ length: COLUMNS.length + 2 }).map((__, j) => (
                    <td key={j} className="px-2.5 py-2"><div className="h-3 animate-pulse rounded bg-gray-100" /></td>
                  ))}
                </tr>
              ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 2} className="px-3 py-16 text-center text-gray-500">
                  <FiUsers className="mx-auto mb-2 text-gray-300" size={36} />
                  <div className="font-medium">No influencers found</div>
                  <div className="text-xs">Add one or change the filters.</div>
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={r._id} className="group h-8 border-b border-gray-100 odd:bg-white even:bg-gray-50/60 hover:bg-[color-mix(in_srgb,var(--accent-color)_8%,white)]">
                <td className="px-1.5 py-0.5 text-gray-400">{startNo + i + 1}</td>
                <td className="px-1.5 py-0.5">
                  <span className="font-semibold text-gray-900">{r.influencerName}</span>
                </td>
                <td className="px-1.5 py-0.5 text-gray-700">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {r.accountName ? <span className="font-medium">{r.accountName}</span> : !r.links?.length && "—"}
                    <SocialIcons links={r.links} />
                  </div>
                </td>
                <td className="px-1.5 py-1">
                  <GroupSelect cell colors={CATEGORY_COLOR_MAP} value={r.category} onChange={(v) => updateField(r, "category", v, "Category")} placeholder="Select" emptyText="No categories" groups={[{ label: "", items: CATEGORIES }]} />
                </td>
                <td className="px-1.5 py-0.5 tabular-nums"><span className="font-semibold text-gray-900">{fmtFollowers(r.followers)}</span></td>
                <td className="px-1.5 py-1"><ChargeSelect cell value={r.charges} onChange={(v) => updateField(r, "charges", v, "Charges")} /></td>
                <td className="px-1.5 py-1 text-gray-700">
                  {r.smAuto?.length > 0 ? <div className="px-1"><AutoSm names={r.smAuto} /></div> : <GroupSelect cell colors={colorsFor(r)} value={r.smInContact} onChange={(v) => updateField(r, "smInContact", v, "SM")} placeholder="Select" emptyText="No social media users found"
                    groups={[{ label: "Social Media Managers", items: smUsers.managers }, { label: "Social Media Executives", items: smUsers.executives }]} />}
                </td>
                <td className="px-1.5 py-1 text-gray-700">
                  <GroupSelect cell value={r.clientUsed} onChange={(v) => updateClient(r, v)} placeholder="Select" emptyText="No clients found" renderLabel={renderClient} groups={[{ label: "", items: clientNames }]} />
                </td>
                <td className="max-w-[180px] px-1.5 py-0.5 text-gray-600"><div className="truncate" title={r.remarks}>{r.remarks || <span className="text-gray-400">—</span>}</div></td>
                <td className="px-1.5 py-0.5">
                  <GroupSelect cell allowCustom value={r.location} onChange={(v) => updateField(r, "location", v, "Location")} renderLabel={renderLocation} placeholder="Select" emptyText="No locations" groups={[{ label: "", items: allLocations }]} />
                </td>
                <td className="px-1.5 py-0.5">
                  <div className="flex justify-center gap-1">
                    <button onClick={() => openEdit(r)} title="Edit" className="rounded p-0.5 text-gray-500 hover:bg-white hover:text-[var(--accent-color)]"><FiEdit2 size={13} /></button>
                    <button onClick={() => setToDelete(r)} title="Delete" className="rounded p-0.5 text-gray-500 hover:bg-white hover:text-red-600"><FiTrash2 size={13} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-gray-600">
        <span>{total === 0 ? "0 results" : `${startNo + 1}–${Math.min(startNo + PAGE_SIZE, total)} of ${total}`}</span>
        <div className="flex items-center gap-1">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-gray-300 bg-white p-1.5 disabled:opacity-40"><FiChevronLeft size={16} /></button>
          <span className="px-2">Page {page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-gray-300 bg-white p-1.5 disabled:opacity-40"><FiChevronRight size={16} /></button>
        </div>
      </div>

      {/* Add / Edit drawer */}
      {form && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}>
          <form onSubmit={save} className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 text-white" style={{ background: GREEN }}>
              <h2 className="text-base font-bold">{form._id ? "Edit Influencer" : "Add Influencer"}</h2>
              <button type="button" onClick={() => setForm(null)} className="rounded p-1 hover:bg-white/20"><FiX size={18} /></button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <Field label="Influencer Name" required>
                <input ref={firstInput} className={inputCls} value={form.influencerName} onChange={set("influencerName")} placeholder="e.g. Priya Sharma" />
              </Field>
              <Field label="Account name">
                <input className={inputCls} value={form.accountName} onChange={set("accountName")} placeholder="@handle" />
              </Field>
              <div>
                <span className="mb-1 block text-xs font-semibold text-gray-600">Social media links</span>
                <div className="space-y-2">
                  {form.links.map((l, i) => {
                    const { Icon, color, name } = platformOf(l);
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <span title={l ? name : "Paste a link"} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ color, background: `color-mix(in srgb, ${color} 14%, white)` }}>
                          <Icon size={15} />
                        </span>
                        <input className={inputCls} value={l} placeholder="https://instagram.com/…"
                          onChange={(e) => setForm((f) => ({ ...f, links: f.links.map((x, j) => (j === i ? e.target.value : x)) }))} />
                        <button type="button" title="Remove" onClick={() => setForm((f) => ({ ...f, links: f.links.filter((_, j) => j !== i) }))}
                          className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"><FiX size={14} /></button>
                      </div>
                    );
                  })}
                  <button type="button" disabled={form.links.length >= 10} onClick={() => setForm((f) => ({ ...f, links: [...f.links, ""] }))}
                    className="flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-xs font-semibold hover:bg-gray-50 disabled:opacity-40"
                    style={{ color: "var(--accent-color)" }}>
                    <FiPlus size={13} /> Add link
                  </button>
                </div>
              </div>
              <Field label="Category">
                <GroupSelect colors={CATEGORY_COLOR_MAP} value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))}
                  placeholder="Select category" emptyText="No categories" groups={[{ label: "", items: CATEGORIES }]} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Followers">
                  <input inputMode="text" className={inputCls} value={form.followers} onChange={set("followers")} placeholder="e.g. 20k, 1.5m" />
                  {String(form.followers).trim() && (
                    <span className={`mt-1 block text-[11px] ${parseFollowers(form.followers) === null ? "text-red-500" : "text-gray-500"}`}>
                      {parseFollowers(form.followers) === null ? "Invalid number" : `= ${parseFollowers(form.followers).toLocaleString("en-IN")}`}
                    </span>
                  )}
                </Field>
                <Field label="Charges">
                  <ChargeSelect value={form.charges} onChange={(v) => setForm((f) => ({ ...f, charges: v }))} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="SM in contact">
                  {formAutoSm.length > 0 ? (
                    <div className="flex min-h-[34px] flex-col justify-center gap-1 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-2 py-1">
                      <AutoSm names={formAutoSm} />
                      <span className="text-[10px] text-gray-400">Auto from client team</span>
                    </div>
                  ) : (
                  <GroupSelect
                    value={form.smInContact}
                    onChange={(v) => setForm((f) => ({ ...f, smInContact: v }))}
                    placeholder="Select SM"
                    colors={form.smInContact && !smColors[form.smInContact] ? { ...smColors, [form.smInContact]: nameColor(form.smInContact) } : smColors}
                    emptyText="No social media users found"
                    groups={[
                      { label: "Social Media Managers", items: smUsers.managers },
                      { label: "Social Media Executives", items: smUsers.executives },
                    ]}
                  />
                  )}
                </Field>
                <Field label="Client used">
                  <GroupSelect
                    value={form.clientUsed}
                    onChange={(v) => setForm((f) => ({ ...f, clientUsed: v, clientId: clients.find((c) => c.name === v)?._id || "" }))}
                    placeholder="Select client"
                    emptyText="No clients found"
                    renderLabel={renderClient} groups={[{ label: "", items: clientNames }]}
                  />
                </Field>
              </div>
              <Field label="Location">
                <GroupSelect
                  allowCustom
                  value={form.location}
                  onChange={(v) => setForm((f) => ({ ...f, location: v }))}
                  renderLabel={renderLocation} placeholder="Select or add location"
                  emptyText="No locations"
                  groups={[{ label: "", items: allLocations }]}
                />
              </Field>
              <Field label="Remarks">
                <textarea rows={4} className={inputCls} value={form.remarks} onChange={set("remarks")} placeholder="Response time, content quality, notes…" />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" style={{ background: GREEN }}>
                {saving ? "Saving…" : form._id ? "Save changes" : "Add influencer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import modal */}
      {imp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && !importing && setImp(null)}>
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-xl px-5 py-3 text-white" style={{ background: GREEN }}>
              <h2 className="text-sm font-bold">Import Influencers</h2>
              <button onClick={() => setImp(null)} disabled={importing} className="rounded p-1 hover:bg-white/20"><FiX size={16} /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
              <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => { readFile(e.target.files[0]); e.target.value = ""; }} />
              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); readFile(e.dataTransfer.files[0]); }}
                className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-gray-300 px-4 py-6 text-center hover:border-[var(--accent-color)] hover:bg-gray-50">
                <FiFileText size={26} className="text-gray-400" />
                <span className="font-semibold text-gray-800">{imp.fileName || "Click to choose an Excel (.xlsx) or CSV file, or drop it here"}</span>
                <span className="text-gray-500">Columns: Influencer Name, Account name, Social Links, Followers, Charges, SM in contact, Client used, Remarks, Location</span>
              </div>
              <div className="flex gap-4 font-semibold" style={{ color: "var(--accent-color)" }}>
                <button onClick={async () => downloadBlob(await toXlsxBlob([templateRow]), "influencer-import-template.xlsx")} className="flex items-center gap-1.5">
                  <FiDownload size={13} /> Sample template (.xlsx)
                </button>
                <button onClick={() => downloadCsv(templateCsv(), "influencer-import-template.csv")} className="flex items-center gap-1.5">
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
                    <div className="overflow-auto rounded-lg border border-gray-200">
                      <table className="w-full text-[11px]">
                        <thead className="bg-gray-100 text-left text-gray-600">
                          <tr>{["Influencer", "Account", "Category", "Followers", "Charges", "SM", "Client", "Location"].map((h) => <th key={h} className="px-1.5 py-0.5.5 font-semibold">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                          {imp.rows.slice(0, 8).map((r, i) => (
                            <tr key={i} className={`border-t border-gray-100 ${r.influencerName ? "" : "bg-red-50"}`}>
                              <td className="px-1.5 py-0.5">{r.influencerName || <em className="text-red-500">missing</em>}</td>
                              <td className="px-1.5 py-0.5">{r.accountName}</td>
                              <td className="px-1.5 py-0.5">{r.category}</td>
                              <td className="px-1.5 py-0.5">{r.followers}</td>
                              <td className="px-1.5 py-0.5">{r.charges}</td>
                              <td className="px-1.5 py-0.5">{r.smInContact}</td>
                              <td className="px-1.5 py-0.5">{r.clientUsed}</td>
                              <td className="px-1.5 py-0.5">{r.location}</td>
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
            <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
              <button onClick={() => setImp(null)} disabled={importing} className="rounded-lg border border-gray-300 px-4 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
              <button onClick={runImport} disabled={importing || !imp.rows.some((r) => r.influencerName)} className="rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ background: GREEN }}>
                {importing ? "Importing…" : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {toDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && setToDelete(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600"><FiAlertTriangle size={20} /></div>
            <h3 className="text-base font-bold text-gray-900">Delete influencer?</h3>
            <p className="mt-1 text-sm text-gray-600"><b>{toDelete.influencerName}</b> will be removed permanently.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
              <button onClick={confirmDelete} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Influencers;
