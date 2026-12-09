import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  FiX,
  FiLock,
  FiUnlock,
  FiCheckCircle,
  FiAlertCircle,
  FiRefreshCw,
  FiSend,
  FiSearch,
  FiImage,
  FiFilm,
  FiAperture,
  FiLayers,
  FiCalendar,
  FiMapPin,
  FiMinus,
  FiPlus,
  FiCheck,
  FiMessageSquare,
  FiSave,
} from "react-icons/fi";
import {
  getMonthPreview,
  saveDraft,
  submitMonth,
  reopenMonth,
  BUCKET_LABELS,
  COMPENSATION_REASONS,
  normalizeTotals,
} from "../../services/contentCalendarSubmissionService";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const BUCKETS = ["posts", "reels", "stories"];
const COMPENSATION_SOURCE = {
  "Compensated with extra Posts": "posts",
  "Compensated with extra Reels": "reels",
  "Compensated with extra Stories": "stories",
};

const BUCKET_META = {
  posts: { icon: FiImage, tint: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/10", bar: "bg-indigo-500" },
  reels: { icon: FiFilm, tint: "text-fuchsia-600 dark:text-fuchsia-400", bg: "bg-fuchsia-500/10", bar: "bg-fuchsia-500" },
  stories: { icon: FiAperture, tint: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10", bar: "bg-amber-500" },
  overall: { icon: FiLayers, tint: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10", bar: "bg-emerald-500" },
};

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
    : "—";

const rowKey = (r) => String(r.client || r.clientName);
const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

const inputCls =
  "w-full rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition";

const StatCard = ({ bucket, t }) => {
  const meta = BUCKET_META[bucket];
  const Icon = meta.icon;
  const p = pct(t.delivered, t.committed);
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] p-3.5 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          {bucket === "overall" ? "Total" : BUCKET_LABELS[bucket]}
        </span>
        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${meta.bg} ${meta.tint}`}>
          <Icon size={14} />
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-2xl font-extrabold text-slate-900 dark:text-white">{t.delivered || 0}</span>
        <span className="text-sm font-bold text-slate-400">/ {t.committed || 0}</span>
        <span className="ml-auto text-[11px] font-extrabold text-slate-500">{p}%</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-[#182338] overflow-hidden">
        <div className={`h-full rounded-full ${p === 100 ? "bg-emerald-500" : meta.bar}`} style={{ width: `${p}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
        {t.pending > 0 ? (
          <span className="px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400">{t.pending} pending</span>
        ) : (
          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">On target</span>
        )}
        {t.extra > 0 && <span className="px-1.5 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">+{t.extra} extra</span>}
        {t.compensated > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{t.compensated} compensated</span>
        )}
      </div>
    </div>
  );
};

const TypePill = ({ bucket, data }) => {
  const meta = BUCKET_META[bucket];
  const Icon = meta.icon;
  const pending = data.pending > 0;
  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold ${
        pending
          ? "border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400"
          : "border-slate-200 dark:border-[#1e2a40] bg-slate-50 dark:bg-[#0c1220] text-slate-600 dark:text-slate-300"
      }`}
      title={`${BUCKET_LABELS[bucket]}: ${data.delivered} delivered of ${data.committed}`}
    >
      <Icon size={11} className={pending ? "" : meta.tint} />
      <span>
        {data.delivered}/{data.committed}
      </span>
      {data.extra > 0 && <span className="text-sky-500">+{data.extra}</span>}
    </div>
  );
};

const ContentCalendarSubmitModal = ({ year, month, branch, onClose, onChanged }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [inputs, setInputs] = useState({}); // { [rowKey]: { posts:{reason,compensated,note}, ..., remarks } }
  const [overallRemarks, setOverallRemarks] = useState("");
  const [filter, setFilter] = useState("pending"); // pending | done | all
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getMonthPreview({ year, month, branch });
      setData(res);
      // Prefill from an earlier submission (e.g. after reopen)
      const prev = new Map((res.submission?.clients || []).map((c) => [rowKey(c), c]));
      const next = {};
      res.rows.forEach((r) => {
        const p = prev.get(rowKey(r)) || {};
        next[rowKey(r)] = { remarks: p.remarks || "" };
        BUCKETS.forEach((b) => {
          next[rowKey(r)][b] = {
            reason: p[b]?.reason || "",
            compensated: p[b]?.compensated ? String(p[b].compensated) : "",
            note: p[b]?.note || "",
          };
        });
      });
      setInputs(next);
      setOverallRemarks(res.submission?.overallRemarks || "");
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, branch]);

  const submission = data?.submission;
  const isClosed = submission?.status === "Closed";
  // When closed, show the saved snapshot; otherwise the live numbers
  const rows = useMemo(() => (isClosed ? submission.clients : data?.rows) || [], [isClosed, submission, data]);
  const totals = normalizeTotals(isClosed ? submission.totals : data?.totals);

  const isPendingRow = (r) => BUCKETS.some((b) => r[b].pending > 0);
  const pendingRows = rows.filter(isPendingRow);
  const doneCount = rows.length - pendingRows.length;
  const visibleRows = rows.filter((r) => {
    if (filter === "pending" && !isPendingRow(r)) return false;
    if (filter === "done" && isPendingRow(r)) return false;
    const q = search.trim().toLowerCase();
    return !q || (r.clientName || "").toLowerCase().includes(q);
  });
  const totalReasons = pendingRows.reduce((n, r) => n + BUCKETS.filter((b) => r[b].pending > 0).length, 0);

  const missingCount = useMemo(() => {
    if (isClosed) return 0;
    let n = 0;
    rows.forEach((r) =>
      BUCKETS.forEach((b) => {
        if (r[b].pending > 0 && !inputs[rowKey(r)]?.[b]?.reason) n += 1;
      })
    );
    return n;
  }, [rows, inputs, isClosed]);

  const filledReasons = totalReasons - missingCount;
  const reasonPct = pct(filledReasons, totalReasons);

  const setField = (key, bucket, field, value) =>
    setInputs((prev) => ({
      ...prev,
      [key]: { ...prev[key], [bucket]: { ...prev[key]?.[bucket], [field]: value } },
    }));

  const setRemarks = (key, value) => setInputs((prev) => ({ ...prev, [key]: { ...prev[key], remarks: value } }));

  const handleSaveDraft = async () => {
    setDrafting(true);
    try {
      const saved = await saveDraft({
        year,
        month,
        branch,
        overallRemarks,
        clients: rows.map((r) => ({ client: r.client, clientName: r.clientName, ...inputs[rowKey(r)] })),
      });
      setData((prev) => (prev ? { ...prev, submission: saved } : prev));
      toast.success("Draft saved");
      onChanged?.();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to save draft");
    } finally {
      setDrafting(false);
    }
  };

  const handleSubmit = async () => {
    if (missingCount > 0) {
      setShowErrors(true);
      setFilter("pending");
      setSearch("");
      toast.error(`Select a pending reason for ${missingCount} item${missingCount > 1 ? "s" : ""}`);
      return;
    }
    setSaving(true);
    try {
      await submitMonth({
        year,
        month,
        branch,
        overallRemarks,
        clients: rows.map((r) => ({ client: r.client, clientName: r.clientName, ...inputs[rowKey(r)] })),
      });
      toast.success(`${MONTH_NAMES[month - 1]} ${year} submitted & closed`);
      onChanged?.();
      onClose();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Submit failed");
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    setSaving(true);
    try {
      await reopenMonth({ year, month, branch, reason: reopenReason });
      toast.success("Month reopened");
      setReopenOpen(false);
      setReopenReason("");
      onChanged?.();
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Reopen failed");
    } finally {
      setSaving(false);
    }
  };

  const FILTERS = [
    { id: "pending", label: "Pending", count: pendingRows.length },
    { id: "done", label: "Delivered", count: doneCount },
    { id: "all", label: "All", count: rows.length },
  ];

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        className="w-full max-w-5xl h-[96vh] sm:h-auto sm:max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-[#080c15] border border-slate-200 dark:border-[#1e2a40] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="relative px-5 sm:px-6 pt-5 pb-4 bg-white dark:bg-[#0b111d] border-b border-slate-200 dark:border-[#1e2a40]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
                {isClosed ? <FiLock size={20} /> : <FiCalendar size={20} />}
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">Monthly Content Calendar Submission</span>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                  {MONTH_NAMES[month - 1]} {year}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-[#182338] text-slate-600 dark:text-slate-300">
                    <FiMapPin size={10} /> {branch}
                  </span>
                  {isClosed ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <FiLock size={10} /> Closed
                    </span>
                  ) : submission?.status === "Reopened" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <FiUnlock size={10} /> Reopened
                    </span>
                  ) : submission?.status === "Draft" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400">
                      <FiSave size={10} /> Draft saved
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      <FiSend size={10} /> Not submitted
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#182338] transition-colors cursor-pointer"
              title="Close"
            >
              <FiX size={18} />
            </button>
          </div>

          {submission && (
            <div
              className={`mt-3 flex items-start gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold ${
                isClosed
                  ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                  : submission.status === "Draft"
                  ? "bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300"
                  : "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300"
              }`}
            >
              {isClosed ? (
                <FiCheckCircle size={13} className="mt-px shrink-0" />
              ) : submission.status === "Draft" ? (
                <FiSave size={13} className="mt-px shrink-0" />
              ) : (
                <FiUnlock size={13} className="mt-px shrink-0" />
              )}
              <span>
                {isClosed
                  ? `Submitted by ${submission.submittedByName || "—"} on ${formatDateTime(submission.submittedAt)}`
                  : submission.status === "Draft"
                  ? `Draft saved by ${submission.draftSavedByName || "—"} on ${formatDateTime(submission.draftSavedAt)}`
                  : `Reopened by ${submission.reopenedByName || "—"} on ${formatDateTime(submission.reopenedAt)}${
                      submission.reopenReason ? ` — "${submission.reopenReason}"` : ""
                    }`}
              </span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-5 sm:p-6 space-y-4 animate-pulse">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-[#141c2c]" />
                ))}
              </div>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-[#141c2c]" />
              ))}
            </div>
          ) : error ? (
            <div className="py-16 flex flex-col items-center gap-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <FiAlertCircle size={22} />
              </div>
              <p className="text-sm text-rose-500 font-semibold">{error}</p>
              <button
                type="button"
                onClick={load}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                <FiRefreshCw size={12} /> Retry
              </button>
            </div>
          ) : (
            <div className="p-4 sm:p-6 space-y-5">
              {/* Totals */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[...BUCKETS, "overall"].map((b) => (
                  <StatCard key={b} bucket={b} t={totals?.[b] || {}} />
                ))}
              </div>

              {/* Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex items-center p-1 rounded-xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-[#1e2a40] shadow-2xs self-start">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        filter === f.id ? "bg-indigo-600 text-white shadow-xs" : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {f.label}
                      <span className={`px-1.5 rounded-md text-[10px] ${filter === f.id ? "bg-white/20" : "bg-slate-100 dark:bg-[#182338]"}`}>
                        {f.count}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="relative flex-1 md:max-w-xs">
                  <FiSearch size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search client…"
                    className={`${inputCls} pl-8`}
                  />
                </div>
                {!isClosed && totalReasons > 0 && (
                  <div className="md:ml-auto md:w-52">
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1">
                      <span>Reasons filled</span>
                      <span className={missingCount ? "text-amber-600" : "text-emerald-600"}>
                        {filledReasons}/{totalReasons}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#182338] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${missingCount ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${reasonPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Empty state */}
              {visibleRows.length === 0 && (
                <div className="py-12 flex flex-col items-center gap-2 text-center rounded-2xl border border-dashed border-slate-300 dark:border-[#1e2a40]">
                  {filter === "pending" && !search ? (
                    <>
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                        <FiCheckCircle size={22} />
                      </div>
                      <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">All commitments delivered for this month</p>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-slate-500">No clients match.</p>
                  )}
                </div>
              )}

              {/* Client cards */}
              <div className="space-y-3">
                {visibleRows.map((r) => {
                  const key = rowKey(r);
                  const inp = inputs[key] || {};
                  const pendingBuckets = BUCKETS.filter((b) => r[b].pending > 0);
                  const rowMissing = !isClosed && pendingBuckets.some((b) => !inp[b]?.reason);
                  const color = r.color || "#6366f1";
                  return (
                    <div
                      key={key}
                      className={`relative rounded-2xl bg-white dark:bg-[#0b111d] border shadow-2xs overflow-hidden transition-colors ${
                        showErrors && rowMissing ? "border-rose-300 dark:border-rose-800" : "border-slate-200/80 dark:border-[#1e2a40]"
                      }`}
                    >
                      <div className="absolute left-0 inset-y-0 w-1" style={{ background: color }} />

                      {/* Card header */}
                      <div className="flex items-center justify-between gap-3 flex-wrap pl-5 pr-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-extrabold text-white"
                            style={{ background: color }}
                          >
                            {initials(r.clientName)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 dark:text-white truncate">{r.clientName}</div>
                            {pendingBuckets.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <FiCheckCircle size={10} /> All delivered
                              </span>
                            ) : rowMissing ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                <FiAlertCircle size={10} /> Reason needed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                <FiCheck size={10} /> {isClosed ? "Reason recorded" : "Ready"}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {BUCKETS.map((b) => (
                            <TypePill key={b} bucket={b} data={r[b]} />
                          ))}
                        </div>
                      </div>

                      {/* Pending items */}
                      {pendingBuckets.length > 0 && (
                        <div className="pl-5 pr-4 pb-4 space-y-2">
                          {pendingBuckets.map((b) => {
                            const Icon = BUCKET_META[b].icon;
                            if (isClosed) {
                              const x = r[b];
                              return (
                                <div
                                  key={b}
                                  className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-[#0c1220] border border-slate-100 dark:border-[#182338] px-3 py-2.5 text-xs"
                                >
                                  <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                                    <Icon size={11} /> {x.pending} {BUCKET_LABELS[b]}
                                  </span>
                                  <div className="min-w-0 text-slate-700 dark:text-slate-300">
                                    <span className="font-semibold">{x.reason || "—"}</span>
                                    {x.compensated > 0 && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">
                                        {x.compensated} compensated
                                      </span>
                                    )}
                                    {x.note && <p className="text-slate-500 mt-0.5">{x.note}</p>}
                                  </div>
                                </div>
                              );
                            }

                            const v = inp[b] || {};
                            const needsReason = showErrors && !v.reason;
                            const isComp = COMPENSATION_REASONS.has(v.reason);
                            const compSource = isComp ? COMPENSATION_SOURCE[v.reason] : null;
                            const extraAvailable = compSource ? r[compSource].extra : 0;
                            const compVal =
                              v.compensated === "" || v.compensated === undefined ? r[b].pending : Number(v.compensated) || 0;
                            const setComp = (n) => setField(key, b, "compensated", String(Math.max(0, Math.min(r[b].pending, n))));
                            return (
                              <div
                                key={b}
                                className={`rounded-xl border px-3 py-2.5 transition-colors ${
                                  needsReason
                                    ? "border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/20"
                                    : v.reason
                                    ? "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/10"
                                    : "border-slate-200 dark:border-[#1e2a40] bg-slate-50/70 dark:bg-[#0c1220]"
                                }`}
                              >
                                <div className="grid grid-cols-1 md:grid-cols-[150px_minmax(0,1fr)] gap-2 md:gap-3 items-start">
                                  <div className="flex items-center gap-2 md:pt-1.5">
                                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${BUCKET_META[b].bg} ${BUCKET_META[b].tint}`}>
                                      <Icon size={12} />
                                    </span>
                                    <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                                      {r[b].pending} {BUCKET_LABELS[b]} pending
                                    </span>
                                    {v.reason && <FiCheckCircle size={13} className="text-emerald-500" />}
                                  </div>
                                  <div className="space-y-2">
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <select
                                        value={v.reason || ""}
                                        onChange={(e) => setField(key, b, "reason", e.target.value)}
                                        className={`${inputCls} flex-1 cursor-pointer ${
                                          needsReason ? "!border-rose-400 ring-2 ring-rose-500/20" : ""
                                        } ${v.reason ? "font-semibold" : ""}`}
                                      >
                                        <option value="">Select pending reason…</option>
                                        {(data?.reasons || [])
                                          .filter((reason) => COMPENSATION_SOURCE[reason] !== b)
                                          .map((reason) => (
                                            <option key={reason} value={reason}>
                                              {reason}
                                            </option>
                                          ))}
                                      </select>
                                      {isComp && (
                                        <div
                                          className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] shrink-0"
                                          title={`How many of the ${r[b].pending} pending are covered`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => setComp(compVal - 1)}
                                            className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                          >
                                            <FiMinus size={12} />
                                          </button>
                                          <span className="min-w-[64px] text-center text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                            {compVal}/{r[b].pending} <span className="text-[10px] text-slate-400 font-bold">covered</span>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setComp(compVal + 1)}
                                            className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                          >
                                            <FiPlus size={12} />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                    {needsReason && (
                                      <p className="text-[10px] font-bold text-rose-500">
                                        Please select a reason for the pending {BUCKET_LABELS[b].toLowerCase()}.
                                      </p>
                                    )}
                                    {isComp && (
                                      <p
                                        className={`text-[10px] font-semibold ${
                                          extraAvailable >= compVal ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                                        }`}
                                      >
                                        {extraAvailable} extra {BUCKET_LABELS[compSource].toLowerCase()} delivered for this client this month
                                        {extraAvailable < compVal ? " — less than the covered count" : ""}
                                      </p>
                                    )}
                                    {v.reason && (
                                      <input
                                        type="text"
                                        value={v.note || ""}
                                        placeholder={isComp ? "Note — e.g. client agreed extra reels instead of posts" : "Add a note (optional)"}
                                        onChange={(e) => setField(key, b, "note", e.target.value)}
                                        className={inputCls}
                                      />
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {isClosed ? (
                            r.remarks && (
                              <p className="flex items-start gap-1.5 text-xs text-slate-500 px-1">
                                <FiMessageSquare size={12} className="mt-0.5 shrink-0" /> {r.remarks}
                              </p>
                            )
                          ) : (
                            <div className="relative">
                              <FiMessageSquare size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={inp.remarks || ""}
                                placeholder="Client remarks (optional)"
                                onChange={(e) => setRemarks(key, e.target.value)}
                                className={`${inputCls} pl-8`}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Overall remarks */}
              <div className="rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200/80 dark:border-[#1e2a40] p-4">
                <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <FiMessageSquare size={11} /> Overall remarks
                </label>
                {isClosed ? (
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{submission.overallRemarks || "—"}</p>
                ) : (
                  <textarea
                    rows={2}
                    value={overallRemarks}
                    onChange={(e) => setOverallRemarks(e.target.value)}
                    placeholder="Anything to note for this month…"
                    className={`${inputCls} mt-2 resize-none`}
                  />
                )}
              </div>

              {/* Reopen confirm */}
              {reopenOpen && (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <FiUnlock size={16} className="text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-amber-800 dark:text-amber-200">
                        Reopen {MONTH_NAMES[month - 1]} {year}?
                      </p>
                      <p className="text-xs text-amber-700/80 dark:text-amber-300/80">The month can be edited and submitted again.</p>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reason for reopening (optional)"
                    className={inputCls}
                    autoFocus
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setReopenOpen(false)}
                      className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleReopen}
                      className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white cursor-pointer disabled:opacity-50"
                    >
                      {saving ? "Reopening…" : "Reopen Month"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {!loading && !error && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-3.5 bg-white dark:bg-[#0b111d] border-t border-slate-200 dark:border-[#1e2a40]">
            <span
              className={`text-[11px] inline-flex items-center gap-1.5 font-semibold ${
                !isClosed && missingCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <FiAlertCircle size={12} className="shrink-0" />
              {isClosed
                ? "This month is closed. Reopen to make changes."
                : missingCount > 0
                ? `${missingCount} pending reason${missingCount > 1 ? "s" : ""} left to fill`
                : "Numbers are taken live from the calendar at submit time."}
            </span>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182338] cursor-pointer"
              >
                Close
              </button>
              {isClosed ? (
                !reopenOpen && (
                  <button
                    type="button"
                    onClick={() => setReopenOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-sm shadow-amber-500/20 cursor-pointer"
                  >
                    <FiUnlock size={13} /> Reopen
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving || drafting}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 cursor-pointer disabled:opacity-50"
                  >
                    <FiSave size={13} /> {drafting ? "Saving…" : "Save Draft"}
                  </button>
                  <button
                    type="button"
                    disabled={saving || drafting}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-sm shadow-emerald-500/30 cursor-pointer disabled:opacity-50"
                  >
                    <FiSend size={13} /> {saving ? "Submitting…" : "Submit & Close Month"}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default ContentCalendarSubmitModal;
