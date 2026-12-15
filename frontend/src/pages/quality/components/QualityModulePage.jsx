import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiInbox,
  FiSliders,
  FiExternalLink,
  FiBriefcase,
  FiCalendar,
  FiUser,
  FiFileText,
  FiTag,
  FiActivity,
  FiUsers,
  FiStar,
  FiCheckCircle,
  FiMessageSquare,
  FiLayers,
  FiChevronDown,
  FiCheck,
} from "react-icons/fi";
import useQualitySync from "./useQualitySync";
import SearchInput from "./SearchInput";
import {
  listQualityRecords,
  createQualityRecord,
  updateQualityRecord,
  deleteQualityRecord,
  getQualityMeta,
} from "../../../services/qualityService";
import { Avatar, Badge, TONES, cardCls, formatDate, toInputDate, toneOf } from "./qualityUi";

const PAGE_SIZE = 24;

const inputCls =
  "q-input w-full h-8 px-3 rounded-xl text-xs transition";

const csvEscape = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const SECTION_ICONS = {
  Details: FiFileText,
  Classification: FiTag,
  Analysis: FiActivity,
  Ownership: FiUsers,
  "Complaint & Resolution": FiMessageSquare,
  Scorecard: FiStar,
  Verdict: FiCheckCircle,
};

const ownerName = (row) => row.createdBy?.name || "—";

const SPAN_CLS = {
  3: "sm:col-span-3", 4: "sm:col-span-4", 5: "sm:col-span-5", 6: "sm:col-span-6",
  7: "sm:col-span-7", 8: "sm:col-span-8", 12: "sm:col-span-12",
};

// Multi-select people picker: selected members as removable chips + a searchable checklist
const MemberPicker = ({ members, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  const selected = Array.isArray(value) ? value.map(String) : [];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const byId = new Map(members.map((m) => [String(m._id), m]));
  const term = q.trim().toLowerCase();
  const list = members.filter((m) => !term || `${m.name} ${m.department || ""}`.toLowerCase().includes(term));

  return (
    <div ref={ref} className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${inputCls} flex items-center justify-between gap-2 text-left cursor-pointer`}
      >
        <span className={`truncate ${selected.length ? "" : "q-muted"}`}>
          {selected.length ? `${selected.length} member${selected.length > 1 ? "s" : ""} selected` : "— Select team members —"}
        </span>
        <FiChevronDown className={`w-3.5 h-3.5 shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selected.map((id) => (
            <span key={id} className="q-chip inline-flex items-center gap-1 h-6 pl-2 pr-0.5 rounded-md text-[11px] font-medium">
              {byId.get(id)?.name || "Unknown"}
              <button type="button" onClick={() => toggle(id)} className="q-chip-x w-5 h-5 inline-flex items-center justify-center rounded cursor-pointer" title="Remove">
                <FiX className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="q-section rounded-xl p-1.5 space-y-1">
          <input type="text" autoFocus className={inputCls} placeholder="Search team member…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-40 overflow-y-auto">
            {list.length === 0 && <p className="px-2 py-2 text-[11px] q-muted">No members found</p>}
            {list.map((m) => {
              const on = selected.includes(String(m._id));
              return (
                <button
                  key={m._id}
                  type="button"
                  onClick={() => toggle(String(m._id))}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left cursor-pointer ${on ? "q-btn-active" : "hover:bg-slate-100 dark:hover:bg-white/5"}`}
                >
                  <span className={`w-4 h-4 shrink-0 rounded border inline-flex items-center justify-center ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 dark:border-white/20"}`}>
                    {on && <FiCheck className="w-3 h-3" />}
                  </span>
                  <span className="truncate font-medium">{m.name}</span>
                  {m.department && <span className="ml-auto truncate q-muted text-[10.5px]">{m.department}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Config-driven list + form page used by Error Log, Client Escalations and QC Review.
 *
 * config = {
 *   type, metaKey, title, subtitle, addLabel, singular, emptyForm,
 *   icon, accent: "red" | "amber" | "green" ...,
 *   columns: [{ key, label, render?(row), csv?(row), csvOnly? }],   // table + CSV
 *   fields:  [{ name, label, type, optionsKey?, required?, full?, placeholder?, section? }],
 * }
 */
const QualityModulePage = ({ config }) => {
  const accent = TONES[config.accent] || TONES.green;
  const HeaderIcon = config.icon;

  const [meta, setMeta] = useState({ clients: [], users: [], options: {} });
  const options = meta.options?.[config.metaKey] || {};
  const statusTabs = useMemo(() => ["All", ...(options.statuses || [])], [options.statuses]);

  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ all: 0 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [activeStatus, setActiveStatus] = useState("All");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchKey, setSearchKey] = useState(0); // remounts SearchInput to clear it
  const [clientFilter, setClientFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(config.emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    getQualityMeta()
      .then((res) => res?.success && setMeta(res.data))
      .catch(() => toast.error("Failed to load clients / team list"));
  }, []);

  // Esc closes the top-most overlay
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (confirmDelete) setConfirmDelete(null);
      else if (modalOpen) setModalOpen(false);
      else setDetailId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmDelete, modalOpen]);

  const clearSearch = useCallback(() => {
    setDebouncedSearch("");
    setSearchKey((k) => k + 1);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [activeStatus, debouncedSearch, clientFilter, employeeFilter, ownerFilter, from, to]);

  const abortRef = useRef(null);
  const fetchRows = useCallback(
    async ({ silent = false } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!silent) setLoading(true);
      try {
        const res = await listQualityRecords(config.type, {
          status: activeStatus,
          search: debouncedSearch,
          client: clientFilter,
          employee: employeeFilter,
          owner: ownerFilter,
          from,
          to,
          page,
          limit: PAGE_SIZE,
        }, controller.signal);
        if (res?.success) {
          setRows(res.data || []);
          setCounts(res.counts || { all: 0 });
          setTotal(res.pagination?.total || 0);
        }
      } catch (err) {
        if (err?.code === "ERR_CANCELED") return; // superseded by a newer request
        if (!silent) toast.error(err.response?.data?.message || "Failed to load records");
      } finally {
        if (!silent && abortRef.current === controller) setLoading(false);
      }
    },
    [config.type, activeStatus, debouncedSearch, clientFilter, employeeFilter, ownerFilter, from, to, page]
  );

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const syncTypes = useMemo(() => [config.type === "qc-reviews" ? "qc" : config.type], [config.type]);
  const silentRefresh = useCallback(() => fetchRows({ silent: true }), [fetchRows]);
  useQualitySync(syncTypes, silentRefresh);

  const tableColumns = useMemo(() => config.columns.filter((c) => !c.csvOnly), [config.columns]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(debouncedSearch || clientFilter || employeeFilter || ownerFilter || from || to);
  const canFilterOwner = Boolean(meta.canFilterOwner);

  const clearFilters = () => {
    clearSearch();
    setClientFilter("");
    setEmployeeFilter("");
    setOwnerFilter("");
    setFrom("");
    setTo("");
  };

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...config.emptyForm, date: toInputDate(new Date()) });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    const next = { ...config.emptyForm };
    Object.keys(next).forEach((k) => {
      if (row[k] !== undefined && row[k] !== null) next[k] = row[k];
    });
    next.date = toInputDate(row.date);
    if ("employees" in config.emptyForm) {
      next.employees = (row.employees?.length ? row.employees : row.employee ? [row.employee] : []).map(String);
    }
    if (row.scores) next.scores = { ...config.emptyForm.scores, ...row.scores };
    setEditingId(row._id);
    setForm(next);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  const setField = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const missing = config.fields.find((f) => f.required && !String(form[f.name] ?? "").trim());
    if (missing) {
      toast.error(`${missing.label} is required`);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, client: form.client || null, employee: form.employee || null };
      if (editingId) {
        await updateQualityRecord(config.type, editingId, payload);
        toast.success("Updated successfully");
      } else {
        await createQualityRecord(config.type, payload);
        toast.success("Added successfully");
      }
      setModalOpen(false);
      fetchRows({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await deleteQualityRecord(config.type, confirmDelete._id);
      toast.success("Deleted");
      if (detailId === confirmDelete._id) setDetailId(null);
      setConfirmDelete(null);
      fetchRows({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Delete failed");
    }
  };

  const handleQuickStatus = async (row, status) => {
    try {
      await updateQualityRecord(config.type, row._id, { status });
      setRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, status } : r)));
      fetchRows({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Status update failed");
    }
  };

  const exportCsv = async () => {
    try {
      const res = await listQualityRecords(config.type, {
        status: activeStatus,
        search: debouncedSearch,
        client: clientFilter,
        employee: employeeFilter,
        owner: ownerFilter,
        from,
        to,
        page: 1,
        limit: 200,
      });
      const data = res?.data || [];
      if (!data.length) {
        toast("Nothing to export");
        return;
      }
      const header = [...config.columns.map((c) => c.label), "Owner"];
      const lines = data.map((row) =>
        [...config.columns.map((c) => csvEscape(c.csv ? c.csv(row) : row[c.key])), csvEscape(ownerName(row))].join(",")
      );
      const blob = new Blob(["﻿" + [header.join(","), ...lines].join("\n")], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${config.type}-${toInputDate(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Export failed");
    }
  };

  // ---------- Form fields ----------
  const renderField = (field) => {
    const value = form[field.name] ?? "";
    switch (field.type) {
      case "textarea":
        return (
          <textarea
            rows={3}
            className={inputCls + " q-textarea resize-none"}
            value={value}
            placeholder={field.placeholder}
            onChange={(e) => setField(field.name, e.target.value)}
          />
        );
      case "date":
        return <input type="date" className={inputCls} value={value} onChange={(e) => setField(field.name, e.target.value)} />;
      case "select": {
        const opts = options[field.optionsKey] || [];
        // Short option lists render as a segmented pill picker
        if (field.pills && opts.length <= 5) {
          return (
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(opts.length, 4)}, minmax(0, 1fr))` }}>
              {opts.map((o) => {
                const active = value === o;
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setField(field.name, o)}
                    className={`q-pill h-7 px-1.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${active ? "is-active" : ""}`}
                    style={{ "--q-tone": toneOf(o).hex }}
                  >
                    <span className="q-pill-dot w-1 h-1 rounded-full shrink-0" />
                    <span className="truncate">{o}</span>
                  </button>
                );
              })}
            </div>
          );
        }
        return (
          <select className={inputCls} value={value} onChange={(e) => setField(field.name, e.target.value)}>
            {opts.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        );
      }
      case "client":
        return (
          <select className={inputCls} value={value} onChange={(e) => setField("client", e.target.value)}>
            <option value="">— Select client —</option>
            {meta.clients.map((c) => (
              <option key={c._id} value={c._id}>
                {c.companyName}
              </option>
            ))}
          </select>
        );
      case "employee":
        return (
          <select className={inputCls} value={value} onChange={(e) => setField("employee", e.target.value)}>
            <option value="">— Select team member —</option>
            {(meta.members || []).map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
                {u.department ? ` · ${u.department}` : ""}
              </option>
            ))}
          </select>
        );
      case "employees":
        return <MemberPicker members={meta.members || []} value={form.employees} onChange={(ids) => setField("employees", ids)} />;
      case "scores": {
        const scores = form.scores || {};
        const criteria = options.criteria || Object.keys(scores);
        const pct = Math.round(
          (criteria.reduce((s, k) => s + (Number(scores[k]) || 0), 0) / (criteria.length * 5 || 1)) * 100
        );
        const pctTone = pct >= 85 ? TONES.green : pct >= 65 ? TONES.amber : TONES.red;
        return (
          <div className="q-scores rounded-xl p-3.5 space-y-2.5">
            {criteria.map((k) => (
              <div key={k} className="flex items-center justify-between gap-2.5">
                <span className="text-xs font-medium capitalize text-slate-700 dark:text-slate-200">{k}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const filled = n <= Number(scores[k]);
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setField("scores", { ...scores, [k]: n })}
                        className={`w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                          filled
                            ? "bg-emerald-500 text-white shadow-sm shadow-emerald-500/30"
                            : "q-score-btn"
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="pt-3 border-t border-slate-200/70 dark:border-white/10">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Overall score</span>
                <span className={`font-extrabold ${pctTone.text}`}>{pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pctTone.hex }} />
              </div>
            </div>
          </div>
        );
      }
      default:
        return (
          <input
            type="text"
            className={inputCls}
            value={value}
            placeholder={field.placeholder}
            onChange={(e) => setField(field.name, e.target.value)}
          />
        );
    }
  };

  // Group form fields into sections for a calmer modal
  const formSections = useMemo(() => {
    const out = [];
    config.fields.forEach((f) => {
      const name = f.section || "Details";
      let sec = out.find((s) => s.name === name);
      if (!sec) {
        sec = { name, fields: [] };
        out.push(sec);
      }
      sec.fields.push(f);
    });
    return out;
  }, [config.fields]);

  // ---------- Inline status picker ----------
  const renderStatus = (row) => (
    <select
      value={row.status}
      onChange={(e) => handleQuickStatus(row, e.target.value)}
      onClick={(e) => e.stopPropagation()}
      className="q-status-select cursor-pointer"
      style={{ "--q-tone": toneOf(row.status).hex }}
      title="Change status"
    >
      {(options.statuses || [row.status]).map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );

  const statusCountOf = (s) => (s === "All" ? counts.all || 0 : counts[s] || 0);

  // Active filter chips (removable)
  const filterChips = [
    debouncedSearch && { key: "search", label: `"${debouncedSearch}"`, clear: clearSearch },
    clientFilter && {
      key: "client",
      label: `Client: ${meta.clients.find((c) => c._id === clientFilter)?.companyName || "—"}`,
      clear: () => setClientFilter(""),
    },
    employeeFilter && {
      key: "employee",
      label: `Member: ${(meta.members || []).find((u) => u._id === employeeFilter)?.name || "—"}`,
      clear: () => setEmployeeFilter(""),
    },
    ownerFilter && {
      key: "owner",
      label: `Owner: ${(meta.owners || []).find((u) => u._id === ownerFilter)?.name || "—"}`,
      clear: () => setOwnerFilter(""),
    },
    (from || to) && {
      key: "date",
      label: `${from ? formatDate(from) : "Start"} → ${to ? formatDate(to) : "Today"}`,
      clear: () => {
        setFrom("");
        setTo("");
      },
    },
  ].filter(Boolean);
  const panelFilterCount = filterChips.filter((c) => c.key !== "search").length;

  const detailRow = rows.find((r) => r._id === detailId) || null;

  // Human readable value of a form field for the detail drawer
  const renderDetailValue = (field, row) => {
    switch (field.type) {
      case "client":
        return row.clientName || "—";
      case "employee":
        return row.employeeName ? (
          <span className="inline-flex items-center gap-2">
            <Avatar name={row.employeeName} size="w-6 h-6 text-[9px]" />
            {row.employeeName}
            {row.department && <span className="q-muted text-xs">· {row.department}</span>}
          </span>
        ) : (
          "—"
        );
      case "employees": {
        const names = row.employeeNames?.length ? row.employeeNames : row.employeeName ? [row.employeeName] : [];
        if (!names.length) return "—";
        return (
          <span className="flex flex-wrap gap-1.5">
            {names.map((n) => (
              <span key={n} className="inline-flex items-center gap-1.5">
                <Avatar name={n} size="w-6 h-6 text-[9px]" />
                {n}
              </span>
            ))}
          </span>
        );
      }
      case "date":
        return formatDate(row[field.name]);
      case "select":
        return <Badge value={row[field.name]} dot />;
      case "scores": {
        const criteria = options.criteria || Object.keys(row.scores || {});
        return (
          <div className="space-y-2.5">
            {criteria.map((k) => {
              const v = Number(row.scores?.[k]) || 0;
              const tone = v >= 4 ? TONES.green : v >= 3 ? TONES.amber : TONES.red;
              return (
                <div key={k} className="flex items-center gap-2.5">
                  <span className="w-24 text-xs font-medium capitalize q-subtle">{k}</span>
                  <div className="flex-1 h-2 rounded-full q-track overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(v / 5) * 100}%`, background: tone.hex }} />
                  </div>
                  <span className="w-8 text-right text-xs font-bold q-strong tabular-nums">{v}/5</span>
                </div>
              );
            })}
          </div>
        );
      }
      default: {
        const v = row[field.name];
        if (!v) return <span className="q-muted">—</span>;
        if (/^https?:\/\//i.test(v)) {
          return (
            <a href={v} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline break-all">
              <FiExternalLink className="w-3.5 h-3.5 shrink-0" />
              Open link
            </a>
          );
        }
        return <span className="whitespace-pre-wrap">{v}</span>;
      }
    }
  };

  const iconBtn = "w-6 h-6 inline-flex items-center justify-center rounded-lg q-muted transition cursor-pointer";
  const headers = [
    ...tableColumns.map((c) => ({ key: c.key, label: c.label })),
    { key: "_owner", label: "Owner" },
    { key: "_status", label: "Status" },
    { key: "_actions", label: "" },
  ];

  return (
    <div className="quality-ui p-3.5 sm:p-4 max-w-[1440px] mx-auto space-y-3" style={{ "--q-accent": accent.hex }}>
      {/* Header */}
      <section className={`${cardCls} q-hero relative overflow-hidden`}>
        <div className="pointer-events-none absolute -top-28 -right-20 w-80 h-80 rounded-full blur-3xl q-glow" style={{ background: accent.hex }} />
        <div className="relative px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {HeaderIcon && (
              <span
                className="w-8 h-8 shrink-0 rounded-xl flex items-center justify-center text-white"
                style={{ background: `linear-gradient(135deg, ${accent.hex}, ${accent.hex}bb)`, boxShadow: `0 8px 16px -10px ${accent.hex}` }}
              >
                <HeaderIcon className="w-4 h-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-semibold q-muted flex items-center gap-1">
                Quality <FiChevronRight className="w-3 h-3" /> <span className={accent.text}>{config.title}</span>
              </p>
              <h1 className="text-sm sm:text-base font-extrabold q-strong tracking-tight leading-tight">{config.title}</h1>
              <p className="text-[11px] q-subtle">{config.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={exportCsv} className="q-btn-ghost inline-flex items-center gap-2 h-7 px-3 rounded-lg text-[11px] font-semibold transition cursor-pointer">
              <FiDownload className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white text-[11px] font-semibold shadow-md shadow-emerald-600/25 transition cursor-pointer"
            >
              <FiPlus className="w-4 h-4" />
              {config.addLabel}
            </button>
          </div>
        </div>

        {/* Status overview strip */}
        <div className="relative q-divider border-t px-3.5 pt-2 pb-2.5">
          <div className="flex h-1 rounded-full overflow-hidden q-track mb-2">
            {(options.statuses || []).map((s) => {
              const share = counts.all ? (statusCountOf(s) / counts.all) * 100 : 0;
              return share > 0 ? (
                <div key={s} title={`${s}: ${statusCountOf(s)}`} className="h-full transition-all duration-500" style={{ width: `${share}%`, background: toneOf(s).hex }} />
              ) : null;
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {statusTabs.map((s) => {
              const tone = toneOf(s);
              const isActive = activeStatus === s;
              const count = statusCountOf(s);
              const share = counts.all ? Math.round((count / counts.all) * 100) : 0;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setActiveStatus(s)}
                  className={`q-stat text-left rounded-xl px-3 py-1.5 cursor-pointer ${isActive ? "is-active" : ""}`}
                  style={{ "--q-tone": tone.hex }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="q-stat-label flex items-center gap-1.5 text-[11px] font-semibold">
                      <span className="q-stat-dot w-1.5 h-1.5 rounded-full" />
                      {s === "All" ? `All ${config.pluralLabel || ""}`.trim() : s}
                    </span>
                    <span className="q-stat-share text-[9px] font-bold tabular-nums px-1 rounded">{s === "All" ? "100" : share}%</span>
                  </span>
                  <span className="q-stat-count block mt-1 text-[15px] leading-none font-extrabold tabular-nums">{count}</span>
                  <span className="q-stat-bar block mt-1.5 h-0.5 rounded-full overflow-hidden">
                    <span className="block h-full rounded-full" style={{ width: `${s === "All" ? 100 : share}%` }} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Records card: toolbar + table + pagination */}
      <section className={`${cardCls} overflow-hidden`}>
        {/* Toolbar */}
        <div className="q-toolbar p-3 sm:p-4 q-divider border-b space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <SearchInput key={searchKey} className={inputCls} placeholder={`Search ${config.title.toLowerCase()}…`} onSearch={setDebouncedSearch} />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`h-8 px-4 inline-flex items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                showFilters || panelFilterCount > 0 ? "q-btn-active" : "q-btn-ghost"
              }`}
            >
              <FiSliders className="w-4 h-4" />
              Filters
              {panelFilterCount > 0 && (
                <span className="min-w-5 h-5 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center justify-center">
                  {panelFilterCount}
                </span>
              )}
            </button>
          </div>

          {showFilters && (
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${canFilterOwner ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
              <label className="block">
                <span className="block text-[11px] font-semibold q-subtle mb-1">Client</span>
                <select className={inputCls} value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
                  <option value="">All Clients</option>
                  {meta.clients.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.companyName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold q-subtle mb-1">Team Member</span>
                <select className={inputCls} value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)}>
                  <option value="">All Team Members</option>
                  {(meta.members || []).map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              {canFilterOwner && (
                <label className="block">
                  <span className="block text-[11px] font-semibold q-subtle mb-1">Owner (entered by)</span>
                  <select className={inputCls} value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
                    <option value="">All Owners</option>
                    {(meta.owners || []).map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block">
                <span className="block text-[11px] font-semibold q-subtle mb-1">From</span>
                <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold q-subtle mb-1">To</span>
                <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
          )}

          {filterChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {filterChips.map((chip) => (
                <span key={chip.key} className="q-chip inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-lg text-xs font-medium">
                  {chip.label}
                  <button type="button" onClick={chip.clear} className="q-chip-x w-5 h-5 inline-flex items-center justify-center rounded-md cursor-pointer" title="Remove">
                    <FiX className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <button type="button" onClick={clearFilters} className="h-7 px-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">
                Clear all
              </button>
            </div>
          )}
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-3.5 space-y-2.5">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="h-9 rounded-xl q-track animate-pulse" style={{ opacity: 1 - i * 0.1 }} />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <span className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center ${accent.soft}`}>
              <FiInbox className={`w-8 h-8 ${accent.text}`} />
            </span>
            <p className="mt-4 text-[13px] font-bold q-strong">No records found</p>
            <p className="text-xs q-subtle mt-1">
              {hasFilters || activeStatus !== "All" ? "Try changing or clearing the filters." : `Start by adding the first ${config.singular.toLowerCase()}.`}
            </p>
            {hasFilters || activeStatus !== "All" ? (
              <button
                type="button"
                onClick={() => {
                  clearFilters();
                  setActiveStatus("All");
                }}
                className="q-btn-ghost mt-5 h-8 px-4 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openAdd}
                className="mt-5 inline-flex items-center gap-2 h-8 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <FiPlus className="w-4 h-4" />
                {config.addLabel}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[calc(100vh-260px)] overflow-y-auto">
            <table className="q-table w-full text-[10.5px] border-separate border-spacing-0">
              <thead className="sticky top-0 z-10">
                <tr className="text-left text-[9.5px] uppercase tracking-wider">
                  {headers.map((h, i) => (
                    <th key={h.key} className={`px-2.5 py-1 font-semibold whitespace-nowrap ${i === 0 ? "pl-5" : ""} ${h.key === "_actions" ? "w-24" : ""}`}>
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const tone = toneOf(row.status);
                  return (
                    <tr key={row._id} onClick={() => setDetailId(row._id)} className={`group cursor-pointer transition-colors ${detailId === row._id ? "q-row-active" : ""}`}>
                      {tableColumns.map((c, i) => (
                        <td key={c.key} className={`relative px-2.5 py-1 align-middle ${i === 0 ? "pl-5" : ""}`}>
                          {i === 0 && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full" style={{ background: tone.hex }} />}
                          {c.render ? c.render(row) : row[c.key] || <span className="q-muted">—</span>}
                        </td>
                      ))}
                      <td className="px-2.5 py-1 align-middle">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Avatar name={ownerName(row)} size="w-5 h-5 text-[8px]" />
                          <span className="min-w-0">
                            <span className="block font-medium">{ownerName(row)}</span>
                            {row._canEdit === false && (
                              <span className="q-shared-tag inline-block mt-0.5 px-1.5 rounded text-[9.5px] font-bold uppercase tracking-wide" title="Logged by a manager for your client — you can update the status">
                                Shared with you
                              </span>
                            )}
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1 align-middle">{renderStatus(row)}</td>
                      <td className="px-2.5 py-1 align-middle">
                        <div className="flex items-center gap-0.5 justify-end opacity-60 group-hover:opacity-100 transition-opacity">
                          {row._canEdit !== false && (
                          <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEdit(row);
                            }}
                            className={`${iconBtn} hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10`}
                            title="Edit"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDelete(row);
                            }}
                            className={`${iconBtn} hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10`}
                            title="Delete"
                          >
                            <FiTrash2 className="w-4 h-4" />
                          </button>
                          </>
                          )}
                          <FiChevronRight className="w-4 h-4 q-muted ml-1" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 0 && !loading && (
          <div className="q-footer flex items-center justify-between gap-2.5 px-4 sm:px-4 py-2 border-t text-xs q-subtle">
            <span>
              Showing <b className="q-strong">{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)}</b> of <b className="q-strong">{total}</b>{" "}
              {(config.pluralLabel || "records").toLowerCase()}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="q-btn-ghost w-8 h-8 inline-flex items-center justify-center rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
                <FiChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-semibold tabular-nums q-strong">
                {page} / {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="q-btn-ghost w-8 h-8 inline-flex items-center justify-center rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
                <FiChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Detail drawer */}
      {detailRow && (
        <div className="fixed inset-0 z-[999] flex justify-end bg-slate-950/40 backdrop-blur-[2px]" onClick={() => setDetailId(null)}>
          <aside onClick={(e) => e.stopPropagation()} className="q-surface q-drawer h-full w-full max-w-md border-l shadow-2xl flex flex-col">
            <div className="relative px-4 pt-3 pb-3 q-divider border-b overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: toneOf(detailRow.status).hex }} />
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className={`text-[11px] font-bold uppercase tracking-wider ${accent.text}`}>{config.singular}</p>
                  <h2 className="mt-1 text-sm font-extrabold q-strong leading-snug">{detailRow.title || detailRow.subject}</h2>
                </div>
                <button type="button" onClick={() => setDetailId(null)} className="q-icon-btn p-2 -mr-2 rounded-xl cursor-pointer" title="Close (Esc)">
                  <FiX className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {renderStatus(detailRow)}
                {detailRow.overallScore !== undefined && <Badge value={`Score ${detailRow.overallScore}%`} />}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
                {[
                  { icon: FiBriefcase, label: "Client", value: detailRow.clientName || "—" },
                  { icon: FiCalendar, label: "Date", value: formatDate(detailRow.date) },
                  { icon: FiUser, label: "Owner", value: ownerName(detailRow) },
                ].map((m) => (
                  <div key={m.label} className="q-tile-soft rounded-xl px-3 py-2 min-w-0">
                    <p className="flex items-center gap-1 q-muted font-semibold">
                      <m.icon className="w-3 h-3" />
                      {m.label}
                    </p>
                    <p className="mt-0.5 font-semibold q-strong truncate">{m.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
              {formSections.map((sec) => {
                const fields = sec.fields.filter((f) => !["title", "subject", "status", "client", "date"].includes(f.name));
                if (!fields.length) return null;
                return (
                  <div key={sec.name}>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] q-muted mb-2.5">{sec.name}</p>
                    <dl className="space-y-3.5">
                      {fields.map((f) => (
                        <div key={f.name}>
                          <dt className="text-xs font-semibold q-subtle mb-1">{f.label}</dt>
                          <dd className="text-xs q-body leading-relaxed">{renderDetailValue(f, detailRow)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}
              <p className="text-[11px] q-muted">
                Created {formatDate(detailRow.createdAt)} · Updated {formatDate(detailRow.updatedAt)}
                {detailRow.resolvedAt && <> · Resolved {formatDate(detailRow.resolvedAt)}</>}
              </p>
            </div>

            {detailRow._canEdit === false ? (
              <div className="q-footer px-4 py-3 border-t text-[11px] q-subtle">
                <span className="q-shared-tag inline-block mr-1.5 px-1.5 rounded text-[9.5px] font-bold uppercase tracking-wide">Shared with you</span>
                Logged by {ownerName(detailRow)} for your client. You can update the status above; only the owner can edit or delete it.
              </div>
            ) : (
            <div className="q-footer flex gap-2 px-4 py-3 border-t">
              <button
                type="button"
                onClick={() => setConfirmDelete(detailRow)}
                className="h-8 px-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
              >
                <FiTrash2 className="w-4 h-4" />
                Delete
              </button>
              <button
                type="button"
                onClick={() => openEdit(detailRow)}
                className="flex-1 h-8 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white text-xs font-semibold shadow-lg shadow-emerald-600/25 cursor-pointer"
              >
                <FiEdit2 className="w-4 h-4" />
                Edit {config.singular}
              </button>
            </div>
            )}
          </aside>
        </div>
      )}

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-sm" onClick={closeModal}>
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="q-modal w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden"
            style={{ "--q-accent": accent.hex }}
          >
            {/* Header */}
            <div className="q-modal-head relative px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {HeaderIcon && (
                  <span
                    className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-white"
                    style={{ background: `linear-gradient(135deg, ${accent.hex}, ${accent.hex}bb)`, boxShadow: `0 8px 18px -8px ${accent.hex}` }}
                  >
                    <HeaderIcon className="w-4 h-4" />
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="text-sm font-bold q-strong truncate">{editingId ? `Edit ${config.singular}` : config.addLabel}</h2>
                  <p className="text-[11px] q-subtle">
                    {config.title} · fields marked <span className="text-rose-500">*</span> are required
                  </p>
                </div>
              </div>
              <button type="button" onClick={closeModal} className="q-icon-btn w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer" title="Close (Esc)">
                <FiX className="w-4 h-4" />
              </button>
            </div>

            {/* Body: one card per section, fields on a 2-column grid */}
            <div className="q-modal-body flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
              {formSections.map((sec, idx) => {
                const SecIcon = SECTION_ICONS[sec.name] || FiLayers;
                return (
                  <section key={sec.name} className="q-section rounded-xl">
                    <header className="q-section-head flex items-center gap-2 px-3.5 py-2">
                      <span className="q-section-icon w-6 h-6 rounded-md inline-flex items-center justify-center">
                        <SecIcon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] q-subtle">{sec.name}</span>
                      <span className="ml-auto text-[10px] font-semibold q-muted tabular-nums">
                        {idx + 1}/{formSections.length}
                      </span>
                    </header>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-3 gap-y-2.5 p-3.5">
                      {sec.fields.map((field) => (
                        <div key={field.name} className={`min-w-0 ${SPAN_CLS[field.span || (field.full ? 12 : 6)]}`}>
                          <label className="q-label block text-[11px] font-semibold mb-1">
                            {field.label}
                            {field.required && <span className="text-rose-500"> *</span>}
                          </label>
                          {renderField(field)}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Footer */}
            <div className="q-footer flex items-center justify-end gap-2 px-5 py-3 border-t">
              <button type="button" onClick={closeModal} className="q-btn-ghost h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 disabled:opacity-60 text-white text-xs font-semibold shadow-lg shadow-emerald-600/25 cursor-pointer"
              >
                {saving ? "Saving…" : editingId ? "Save Changes" : `Save ${config.singular}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm" onClick={() => setConfirmDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="q-modal w-full max-w-sm rounded-2xl shadow-2xl p-5 text-center">
            <span className="mx-auto w-11 h-11 rounded-xl flex items-center justify-center bg-rose-50 dark:bg-rose-500/10">
              <FiTrash2 className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </span>
            <h3 className="mt-3 text-sm font-bold q-strong">Delete this {config.singular.toLowerCase()}?</h3>
            <p className="text-xs q-subtle mt-1 break-words">"{confirmDelete.title || confirmDelete.subject}" will be removed permanently.</p>
            <div className="grid grid-cols-2 gap-2 mt-5">
              <button type="button" onClick={() => setConfirmDelete(null)} className="q-btn-ghost h-9 rounded-lg text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleDelete} className="h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QualityModulePage;
