import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { FiX, FiLock, FiUnlock, FiCheckCircle, FiAlertCircle, FiRefreshCw, FiSend } from "react-icons/fi";
import {
  getMonthPreview,
  submitMonth,
  reopenMonth,
  BUCKET_LABELS,
  COMPENSATION_REASONS,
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

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
    : "—";

const rowKey = (r) => String(r.client || r.clientName);

const inputCls =
  "w-full rounded-lg border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40";

const BucketCell = ({ label, data }) => {
  const done = data.pending === 0;
  return (
    <div className="flex flex-col items-center min-w-[72px]">
      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <span className={`text-sm font-extrabold ${done ? "text-emerald-600 dark:text-emerald-400" : "text-slate-800 dark:text-slate-100"}`}>
        {data.delivered}/{data.committed}
      </span>
      {data.pending > 0 && <span className="text-[10px] font-bold text-rose-500">{data.pending} pending</span>}
      {data.extra > 0 && <span className="text-[10px] font-bold text-sky-500">+{data.extra} extra</span>}
    </div>
  );
};

const ContentCalendarSubmitModal = ({ year, month, branch, onClose, onChanged }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [inputs, setInputs] = useState({}); // { [rowKey]: { posts:{reason,compensated,note}, ..., remarks } }
  const [overallRemarks, setOverallRemarks] = useState("");
  const [onlyPending, setOnlyPending] = useState(true);
  const [saving, setSaving] = useState(false);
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
  const totals = isClosed ? submission.totals : data?.totals;

  const pendingRows = rows.filter((r) => BUCKETS.some((b) => r[b].pending > 0));
  const visibleRows = onlyPending ? pendingRows : rows;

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

  const setField = (key, bucket, field, value) =>
    setInputs((prev) => ({
      ...prev,
      [key]: { ...prev[key], [bucket]: { ...prev[key]?.[bucket], [field]: value } },
    }));

  const setRemarks = (key, value) => setInputs((prev) => ({ ...prev, [key]: { ...prev[key], remarks: value } }));

  const handleSubmit = async () => {
    if (missingCount > 0) {
      setShowErrors(true);
      setOnlyPending(true);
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

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200 dark:border-[#1e2a40] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#1e2a40]">
          <div>
            <span className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">Monthly Content Calendar Submission</span>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {MONTH_NAMES[month - 1]} {year} · {branch}
            </h2>
            {submission && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isClosed ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                    <FiLock size={12} /> Closed by {submission.submittedByName || "—"} on {formatDateTime(submission.submittedAt)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                    <FiUnlock size={12} /> Reopened by {submission.reopenedByName || "—"} on {formatDateTime(submission.reopenedAt)}
                    {submission.reopenReason ? ` — ${submission.reopenReason}` : ""}
                  </span>
                )}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#182338] text-slate-500 cursor-pointer">
            <FiX size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading month summary…</div>
          ) : error ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-rose-500 font-semibold">{error}</p>
              <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 text-white cursor-pointer">
                <FiRefreshCw size={12} /> Retry
              </button>
            </div>
          ) : (
            <>
              {/* Totals */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[...BUCKETS, "overall"].map((b) => {
                  const t = totals?.[b] || {};
                  return (
                    <div key={b} className="rounded-xl border border-slate-200 dark:border-[#1e2a40] bg-slate-50 dark:bg-[#0c1220] p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{b === "overall" ? "Total" : BUCKET_LABELS[b]}</div>
                      <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {t.delivered || 0}<span className="text-slate-400 text-sm">/{t.committed || 0}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-2 text-[10px] font-bold">
                        <span className="text-rose-500">{t.pending || 0} pending</span>
                        {t.extra > 0 && <span className="text-sky-500">+{t.extra} extra</span>}
                        {isClosed && t.compensated > 0 && <span className="text-emerald-500">{t.compensated} compensated</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {rows.length} clients · <b className="text-rose-500">{pendingRows.length}</b> with pending commitments
                  {!isClosed && missingCount > 0 && (
                    <span className="ml-2 font-bold text-amber-600">· {missingCount} reason{missingCount > 1 ? "s" : ""} to fill</span>
                  )}
                </p>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="accent-indigo-600" />
                  Show only pending
                </label>
              </div>

              {visibleRows.length === 0 && (
                <div className="py-10 text-center text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  <FiCheckCircle className="inline mr-1.5" /> All commitments delivered for this month.
                </div>
              )}

              {/* Client rows */}
              <div className="space-y-2.5">
                {visibleRows.map((r) => {
                  const key = rowKey(r);
                  const inp = inputs[key] || {};
                  const pendingBuckets = BUCKETS.filter((b) => r[b].pending > 0);
                  return (
                    <div key={key} className="rounded-xl border border-slate-200 dark:border-[#1e2a40] p-3">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color || "#6366f1" }} />
                          <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{r.clientName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {BUCKETS.map((b) => (
                            <BucketCell key={b} label={BUCKET_LABELS[b]} data={r[b]} />
                          ))}
                        </div>
                      </div>

                      {pendingBuckets.length > 0 && (
                        <div className="mt-3 grid gap-2">
                          {pendingBuckets.map((b) => {
                            if (isClosed) {
                              const x = r[b];
                              return (
                                <div key={b} className="text-xs rounded-lg bg-slate-50 dark:bg-[#0c1220] px-3 py-2">
                                  <b className="text-rose-500">{x.pending} {BUCKET_LABELS[b]} pending</b> — {x.reason || "—"}
                                  {x.compensated > 0 && <span className="text-emerald-600 font-bold"> ({x.compensated} compensated)</span>}
                                  {x.note && <span className="text-slate-500"> · {x.note}</span>}
                                </div>
                              );
                            }
                            const v = inp[b] || {};
                            const needsReason = showErrors && !v.reason;
                            const isComp = COMPENSATION_REASONS.has(v.reason);
                            const compSource = isComp ? COMPENSATION_SOURCE[v.reason] : null;
                            const extraAvailable = compSource ? r[compSource].extra : 0;
                            return (
                              <div key={b} className="grid grid-cols-1 sm:grid-cols-[150px_1fr_110px_1fr] gap-2 items-center">
                                <span className="text-xs font-bold text-rose-500">
                                  {r[b].pending} {BUCKET_LABELS[b]} pending
                                </span>
                                <select
                                  value={v.reason || ""}
                                  onChange={(e) => setField(key, b, "reason", e.target.value)}
                                  className={`${inputCls} ${needsReason ? "!border-rose-500 ring-2 ring-rose-500/30" : ""}`}
                                >
                                  <option value="">Select reason…</option>
                                  {(data?.reasons || []).filter((reason) => COMPENSATION_SOURCE[reason] !== b).map((reason) => (
                                    <option key={reason} value={reason}>{reason}</option>
                                  ))}
                                </select>
                                {isComp ? (
                                  <input
                                    type="number"
                                    min={0}
                                    max={r[b].pending}
                                    value={v.compensated}
                                    placeholder={`Count (≤${r[b].pending})`}
                                    onChange={(e) => setField(key, b, "compensated", e.target.value)}
                                    className={inputCls}
                                    title={`How many of the pending items are covered (${extraAvailable} extra ${BUCKET_LABELS[compSource]} delivered)`}
                                  />
                                ) : (
                                  <span className="hidden sm:block" />
                                )}
                                <input
                                  type="text"
                                  value={v.note || ""}
                                  placeholder={isComp ? "e.g. client agreed 2 extra reels instead of 2 posts" : "Note (optional)"}
                                  onChange={(e) => setField(key, b, "note", e.target.value)}
                                  className={inputCls}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {isClosed ? (
                        r.remarks && <p className="mt-2 text-xs text-slate-500">Remarks: {r.remarks}</p>
                      ) : (
                        pendingBuckets.length > 0 && (
                          <input
                            type="text"
                            value={inp.remarks || ""}
                            placeholder="Client remarks (optional)"
                            onChange={(e) => setRemarks(key, e.target.value)}
                            className={`${inputCls} mt-2`}
                          />
                        )
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Overall remarks</label>
                {isClosed ? (
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{submission.overallRemarks || "—"}</p>
                ) : (
                  <textarea
                    rows={2}
                    value={overallRemarks}
                    onChange={(e) => setOverallRemarks(e.target.value)}
                    placeholder="Anything to note for this month…"
                    className={`${inputCls} mt-1`}
                  />
                )}
              </div>

              {reopenOpen && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                  <p className="text-xs font-bold text-amber-700 dark:text-amber-300">Reopen this month? It can be edited and submitted again.</p>
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reason for reopening (optional)"
                    className={inputCls}
                  />
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setReopenOpen(false)} className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] cursor-pointer">
                      Cancel
                    </button>
                    <button type="button" disabled={saving} onClick={handleReopen} className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white cursor-pointer disabled:opacity-50">
                      Reopen Month
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!loading && !error && (
          <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-200 dark:border-[#1e2a40] bg-slate-50/60 dark:bg-[#0c1220]">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <FiAlertCircle size={12} />
              {isClosed ? "This month is closed. Reopen to make changes." : "Numbers are taken live from the calendar at submit time."}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-[#1e2a40] text-slate-700 dark:text-slate-200 cursor-pointer">
                Close
              </button>
              {isClosed ? (
                !reopenOpen && (
                  <button type="button" onClick={() => setReopenOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white cursor-pointer">
                    <FiUnlock size={13} /> Reopen
                  </button>
                )
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                >
                  <FiSend size={13} /> {saving ? "Submitting…" : "Submit & Close Month"}
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default ContentCalendarSubmitModal;
