import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { FiClock, FiEye, FiMessageSquare, FiSend, FiTrash2, FiX } from "react-icons/fi";
import { FaRegStickyNote } from "react-icons/fa";
import { addLeadRemark, deleteLeadRemark, getLeadRemarks } from "../../../services/leadService";
import { formatDateTime, remarkCount, toDate } from "./leadRemarkUtils";

const MAX_LEN = 2000;
const ADMIN_ROLES = ["admin", "operationmanager", "operation manager"];

const formatTime = (d) => toDate(d)?.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) || "";

const timeAgo = (d) => {
  const dt = toDate(d);
  if (!dt) return "";
  const s = Math.round((Date.now() - dt.getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
};

// "Today" / "Yesterday" / "Mon, 05 Dec 2026"
const dayLabel = (d) => {
  const dt = toDate(d);
  if (!dt) return "Earlier";
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(dt)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return dt.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
};

const initials = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";

// Stable avatar tint per author
const AVATAR_TINTS = [
  "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
];
const avatarTint = (name) => {
  const s = String(name || "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
};

/** Remarks table cell: latest remark, when it was added, and a view button with the remark count. */
export const RemarkCell = ({ lead, onOpen }) => {
  const count = remarkCount(lead);
  const at = lead.notesUpdatedAt;
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className="min-w-0 flex-1">
        {lead.notes ? (
          <>
            <p className="truncate text-slate-700 dark:text-slate-300" title={lead.notes}>
              {lead.notes}
            </p>
            {at && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500 tabular-nums" title={formatDateTime(at)}>
                <FiClock className="w-2.5 h-2.5 shrink-0" />
                {formatDateTime(at)}
              </p>
            )}
          </>
        ) : (
          <span className="text-slate-300 dark:text-slate-600">—</span>
        )}
      </div>
      <button
        type="button"
        onClick={onOpen}
        title={count ? `View all remarks (${count})` : "Add a remark"}
        className="relative shrink-0 p-1.5 rounded-md text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:text-slate-400 dark:hover:text-amber-400 dark:hover:bg-amber-500/10 transition-colors cursor-pointer"
      >
        <FiEye className="w-3.5 h-3.5" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold leading-4 text-center tabular-nums ring-2 ring-white dark:ring-[#161616]">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
    </div>
  );
};

/**
 * Remarks history modal: add a follow-up remark, see every earlier remark with date & time.
 * onChanged({ notes, notesUpdatedAt, remarksCount }) keeps the table row in sync.
 */
export const LeadRemarksModal = ({ lead, onClose, onChanged, api, subtitle: subtitleProp }) => {
  // `api` lets other screens (e.g. Influencer Data) reuse this modal: { get, add, remove }
  const svc = api || { get: getLeadRemarks, add: addLeadRemark, remove: deleteLeadRemark };
  const authUser = useSelector((s) => s.auth?.user);
  const myId = String(authUser?._id || authUser?.id || "");
  const isAdmin = ADMIN_ROLES.includes(String(authUser?.role || "").toLowerCase());

  const [remarks, setRemarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const inputRef = useRef(null);

  const leadId = lead?._id;

  useEffect(() => {
    let alive = true;
    svc.get(leadId)
      .then((res) => alive && setRemarks(res?.data?.remarks || []))
      .catch((err) => alive && toast.error(err.response?.data?.message || "Failed to load remarks"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [leadId]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const apply = (data) => {
    setRemarks(data?.remarks || []);
    onChanged?.({
      notes: data?.notes || "",
      notesUpdatedAt: data?.notesUpdatedAt || null,
      remarksCount: data?.remarksCount || 0,
    });
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || saving) return;
    setSaving(true);
    try {
      const res = await svc.add(leadId, value);
      apply(res?.data);
      setText("");
      toast.success("Remark added");
      inputRef.current?.focus();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add remark");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (remarkId) => {
    setDeletingId(remarkId);
    try {
      const res = await svc.remove(leadId, remarkId);
      apply(res?.data);
      toast.success("Remark deleted");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete remark");
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  };

  // Newest first, grouped by day
  const groups = useMemo(() => {
    const out = [];
    remarks.forEach((r, i) => {
      const label = dayLabel(r.createdAt);
      const last = out[out.length - 1];
      const item = { ...r, isLatest: i === 0 };
      if (last && last.label === label) last.items.push(item);
      else out.push({ label, items: [item] });
    });
    return out;
  }, [remarks]);

  const subtitle = subtitleProp ?? [lead?.clientName, lead?.name, lead?.phone].filter(Boolean).join(" · ");

  return createPortal(
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-[fadeIn_.12s_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col bg-white dark:bg-[#161616] rounded-xl border border-slate-200/80 dark:border-white/10 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-600/15 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20 flex items-center justify-center shrink-0">
              <FaRegStickyNote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight leading-5 text-slate-900 dark:text-white">
                Remarks
                {!loading && remarks.length > 0 && (
                  <span className="px-1.5 py-px rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 tabular-nums">
                    {remarks.length}
                  </span>
                )}
              </h2>
              <p className="text-[12px] leading-4 text-slate-500 dark:text-slate-400 truncate">
                {subtitle || "Follow-up history"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 -mr-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        {/* Composer */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/2">
          <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1f1f1f] focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10 transition-all">
            <textarea
              ref={inputRef}
              autoFocus
              rows={3}
              maxLength={MAX_LEN}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Add a follow-up remark… e.g. Called, asked to share proposal by Friday"
              className="lead-field block w-full resize-none border-0! bg-transparent! px-3! py-2.5! text-[12.5px]! text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-0! shadow-none!"
            />
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 dark:border-white/5">
              <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                <kbd className="px-1 py-px rounded border border-slate-200 dark:border-white/10 font-sans">Ctrl</kbd> +{" "}
                <kbd className="px-1 py-px rounded border border-slate-200 dark:border-white/10 font-sans">Enter</kbd> to save
                {text.length > MAX_LEN - 200 && <span className="ml-2 tabular-nums">{text.length}/{MAX_LEN}</span>}
              </span>
              <button
                type="button"
                onClick={submit}
                disabled={!text.trim() || saving}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <FiSend className="w-3 h-3" />
                {saving ? "Saving…" : "Add Remark"}
              </button>
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3 animate-pulse">
                  <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-white/10" />
                    <div className="h-12 rounded-lg bg-slate-100 dark:bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : remarks.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10">
              <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-3">
                <FiMessageSquare className="w-5 h-5 text-amber-500" />
              </div>
              <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">No remarks yet</p>
              <p className="text-[11.5px] text-slate-400 mt-0.5">Add the first follow-up note above. Every remark is saved with its date and time.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{g.label}</span>
                    <span className="flex-1 h-px bg-slate-100 dark:bg-white/5" />
                  </div>
                  <ol className="relative space-y-3 before:absolute before:left-3.5 before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-white/10">
                    {g.items.map((r) => {
                      const author = r.legacy ? "Earlier remark" : r.byName || "Unknown";
                      const canDelete = isAdmin || (!r.legacy && r.by && String(r.by) === myId);
                      const confirming = confirmId === r._id;
                      return (
                        <li key={r._id} className="relative flex gap-3 group">
                          <div
                            className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ring-4 ring-white dark:ring-[#161616] ${
                              r.legacy ? "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400" : avatarTint(author)
                            }`}
                          >
                            {r.legacy ? <FaRegStickyNote className="w-3 h-3" /> : initials(author)}
                          </div>
                          <div
                            className={`flex-1 min-w-0 rounded-lg border px-3 py-2.5 transition-colors ${
                              r.isLatest
                                ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/25 dark:bg-emerald-500/6"
                                : "border-slate-200/80 bg-white dark:border-white/10 dark:bg-white/2"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">{author}</span>
                                {r.isLatest && (
                                  <span className="px-1.5 py-px rounded-full text-[9px] font-bold uppercase tracking-wide bg-emerald-600 text-white">
                                    Latest
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 dark:text-slate-500 tabular-nums"
                                  title={formatDateTime(r.createdAt)}
                                >
                                  <FiClock className="w-2.5 h-2.5" />
                                  {formatTime(r.createdAt)}
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  {timeAgo(r.createdAt)}
                                </span>
                                {canDelete &&
                                  (confirming ? (
                                    <span className="inline-flex items-center gap-1 ml-1">
                                      <button
                                        type="button"
                                        onClick={() => remove(r._id)}
                                        disabled={deletingId === r._id}
                                        className="h-5 px-1.5 rounded text-[10px] font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                                      >
                                        {deletingId === r._id ? "…" : "Delete"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmId(null)}
                                        className="h-5 px-1.5 rounded text-[10px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmId(r._id)}
                                      title="Delete remark"
                                      className="ml-0.5 p-1 rounded text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all cursor-pointer"
                                    >
                                      <FiTrash2 className="w-3 h-3" />
                                    </button>
                                  ))}
                              </div>
                            </div>
                            <p className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap wrap-break-word">
                              {r.text}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
