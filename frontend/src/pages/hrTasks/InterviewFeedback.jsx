import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import { QRCodeSVG, QRCodeCanvas } from "qrcode.react";
import {
  FiStar, FiGrid, FiSearch, FiX, FiDownload, FiChevronLeft, FiChevronRight, FiTrash2, FiMessageSquare, FiExternalLink,
} from "react-icons/fi";
import * as api from "../../services/interviewFeedbackService";
import useHrRealtime from "../../hooks/useHrRealtime";

const BASE_KEY = "interview_feedback_qr_base_url";
const isLocalHost = (u) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(u);
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–";
const errMsg = (e, fb = "Something went wrong") => e?.response?.data?.message || fb;
const initials = (n = "") => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

const inputCls =
  "h-9 w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 text-[12.5px] text-zinc-900 dark:text-zinc-100 outline-none placeholder:text-zinc-400 hover:border-zinc-300 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-600/10";
const btnGhost =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-zinc-50 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 text-[12.5px] font-medium px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[12.5px] font-semibold px-3.5 py-1.5 shadow-sm transition-colors cursor-pointer";

const Stars = ({ value, size = 14 }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <FiStar key={n} size={size} className={n <= Math.round(value) ? "text-amber-400 fill-amber-400" : "text-zinc-300 dark:text-zinc-600"} />
    ))}
  </span>
);

// ---------- QR popup ----------
const FeedbackQrModal = ({ open, onClose }) => {
  const defaultBase = (import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, "");
  const [base, setBase] = useState(() => localStorage.getItem(BASE_KEY) || defaultBase);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;

  const cleanBase = base.trim().replace(/\/+$/, "") || defaultBase;
  const url = `${cleanBase}/interview-feedback`;
  const changeBase = (v) => {
    setBase(v);
    try { localStorage.setItem(BASE_KEY, v.trim()); } catch { /* ignore */ }
  };
  const download = () => {
    const canvas = document.getElementById("interview-feedback-qr-canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "interview-feedback-qr.png";
    a.click();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-zinc-950/55 backdrop-blur-[3px]" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-[#131316] border border-zinc-200 dark:border-white/10 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.4)] p-5">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-zinc-900 dark:text-white">Interview Feedback QR</h3>
            <p className="mt-0.5 text-[12px] text-zinc-500">Candidate scans this and submits Name, Phone, 5-star rating and experience.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 cursor-pointer"><FiX size={15} /></button>
        </div>

        <div className="mt-4 flex justify-center rounded-xl bg-white p-4 border border-zinc-200">
          <QRCodeSVG value={url} size={200} level="M" />
        </div>
        <div className="hidden"><QRCodeCanvas id="interview-feedback-qr-canvas" value={url} size={600} level="M" marginSize={4} /></div>

        <label className="mt-3 block text-[11.5px] font-medium text-zinc-500">
          Base URL (change for testing)
          <input className={`${inputCls} mt-1 font-normal`} value={base} onChange={(e) => changeBase(e.target.value)} placeholder="http://192.168.1.10:5173" />
        </label>
        {isLocalHost(cleanBase) && (
          <p className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/20 px-2.5 py-1.5 text-[11.5px] text-amber-800 dark:text-amber-200">
            “localhost” works only on this PC. For phone testing use your PC&apos;s Wi-Fi IP (ipconfig → IPv4), e.g. http://192.168.1.10:5173.
          </p>
        )}
        <p className="mt-2 break-all text-center text-[11px] text-zinc-400">{url}</p>

        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button className={btnGhost} onClick={() => { navigator.clipboard?.writeText(url); toast.success("Link copied"); }}>Copy link</button>
          <a className={btnGhost} href={url} target="_blank" rel="noreferrer"><FiExternalLink size={13} /> Open form</a>
          <button className={btnPrimary} onClick={download}><FiDownload size={13} /> Download QR</button>
          {base !== defaultBase && <button className={btnGhost} onClick={() => changeBase(defaultBase)}>Reset</button>}
        </div>
      </div>
    </div>
  );
};

// ---------- tab page ----------
const InterviewFeedback = () => {
  const user = useSelector((state) => state.auth?.user);
  const canDelete = ["admin", "operationmanager"].includes((user?.role || "").toLowerCase());

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, average: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  const [pg, setPg] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [qr, setQr] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const reqId = useRef(0);

  const [debSearch, setDebSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const my = ++reqId.current;
    setLoading(true);
    try {
      const params = { page, limit };
      if (debSearch) params.search = debSearch;
      if (rating) params.rating = rating;
      const r = await api.getInterviewFeedback(params);
      if (my !== reqId.current) return;
      // Current page no longer exists (e.g. last row on the last page was deleted) -> go to the new last page
      if (r.pagination.pages < page) { setPage(r.pagination.pages); return; }
      setRows(r.data);
      setPg(r.pagination);
      setSummary(r.summary);
    } catch (e) {
      if (my === reqId.current) toast.error(errMsg(e, "Could not load feedback"));
    } finally {
      if (my === reqId.current) setLoading(false);
    }
  }, [page, limit, debSearch, rating]);

  useEffect(() => { load(); }, [load]);

  // Live updates: new feedback arrives while this tab is open
  const [freshIds, setFreshIds] = useState([]);
  useHrRealtime((e) => {
    if (e?.kind !== "feedback" || e.actor === String(user?._id)) return;
    load();
    if (e.action === "created" && e.id) {
      setFreshIds((l) => [...l, e.id]);
      setTimeout(() => setFreshIds((l) => l.filter((x) => x !== e.id)), 8000);
      toast.success(`New feedback from ${e.name || "a candidate"}${e.rating ? ` (${e.rating}/5)` : ""}`, { icon: "⭐" });
    }
  });

  const remove = async (row) => {
    if (!window.confirm(`Delete feedback from ${row.name}?`)) return;
    try {
      await api.deleteInterviewFeedback(row._id);
      toast.success("Feedback deleted");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const max = Math.max(1, ...Object.values(summary.distribution));
  const hasFilters = Boolean(search || rating);

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 antialiased">
      <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-[1440px] mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center"><FiMessageSquare size={20} /></span>
            <div>
              <h1 className="text-[19px] leading-tight font-bold tracking-tight text-zinc-900 dark:text-white">Interview Feedback</h1>
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400">Feedback shared by candidates after their interview.</p>
            </div>
          </div>
          <button className={btnPrimary} onClick={() => setQr(true)}><FiGrid size={14} /> Feedback QR</button>
        </div>

        {/* Summary */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-[220px_1fr_1fr] gap-2.5">
          <div className="rounded-xl border border-indigo-100 dark:border-indigo-400/15 bg-indigo-50 dark:bg-indigo-500/[0.08] px-4 py-3">
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">Total responses</p>
            <p className="mt-1 text-[26px] leading-none font-bold tabular-nums">{summary.total}</p>
          </div>
          <div className="rounded-xl border border-amber-100 dark:border-amber-400/15 bg-amber-50 dark:bg-amber-500/[0.08] px-4 py-3">
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">Average rating</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-[26px] leading-none font-bold tabular-nums">{summary.average || "–"}</span>
              <Stars value={summary.average} size={16} />
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mb-1.5">Rating breakdown</p>
            {[5, 4, 3, 2, 1].map((n) => (
              <button key={n} onClick={() => { setRating(rating === String(n) ? "" : String(n)); setPage(1); }}
                className={`flex w-full items-center gap-2 py-[1.5px] text-[11px] cursor-pointer ${rating === String(n) ? "font-semibold text-indigo-700 dark:text-indigo-300" : "text-zinc-600 dark:text-zinc-400"}`}>
                <span className="w-3 tabular-nums">{n}</span><FiStar size={10} className="text-amber-400 fill-amber-400" />
                <span className="flex-1 h-1.5 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(summary.distribution[n] / max) * 100}%` }} /></span>
                <span className="w-6 text-right tabular-nums">{summary.distribution[n]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Filter row */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px] max-w-[420px]">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input className={`${inputCls} pl-9`} placeholder="Search by name, phone or feedback..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className={`${inputCls} !w-[150px]`} value={rating} onChange={(e) => { setRating(e.target.value); setPage(1); }} aria-label="Rating">
            <option value="">Rating: All</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
          </select>
          {hasFilters && (
            <button className="inline-flex items-center gap-1.5 h-9 px-2 text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-600 cursor-pointer" onClick={() => { setSearch(""); setRating(""); setPage(1); }}>
              <FiX size={14} /> Clear
            </button>
          )}
        </div>

        {/* Table */}
        <div className="mt-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] shadow-sm overflow-auto max-h-[calc(100vh-430px)] min-h-[260px]">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="sticky top-0 z-10 bg-zinc-50 dark:bg-[#101013] text-left text-[12px] font-semibold text-zinc-700 dark:text-zinc-300 border-b border-zinc-200 dark:border-white/10">
                <th className="px-4 py-3">Candidate</th>
                <th className="px-3 py-3 whitespace-nowrap">Rating</th>
                <th className="px-3 py-3">Interview Experience</th>
                <th className="px-3 py-3 whitespace-nowrap">Submitted</th>
                {canDelete && <th className="px-3 py-3 w-12" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.05]">
              {loading && !rows.length && Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}><td colSpan={canDelete ? 5 : 4} className="px-4 py-3"><div className="skel h-8 rounded-md" /></td></tr>
              ))}
              {!loading && !rows.length && (
                <tr><td colSpan={canDelete ? 5 : 4} className="px-4 py-16 text-center">
                  <p className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">{hasFilters ? "No matching feedback" : "No feedback yet"}</p>
                  <p className="mt-1 text-[12.5px] text-zinc-500">{hasFilters ? "Try changing or clearing the filters." : "Show the Feedback QR to candidates after their interview."}</p>
                  {!hasFilters && <button className={`${btnPrimary} mt-4`} onClick={() => setQr(true)}><FiGrid size={14} /> Feedback QR</button>}
                </td></tr>
              )}
              {rows.map((r) => {
                const open = expanded === r._id;
                const long = r.feedback.length > 140;
                return (
                  <tr key={r._id} className={`align-top transition-colors ${freshIds.includes(r._id) ? "bg-indigo-100/70 dark:bg-indigo-500/15 animate-pulse" : "hover:bg-indigo-50/40 dark:hover:bg-white/[0.03]"} ${loading ? "opacity-60" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11.5px] font-bold flex items-center justify-center">{initials(r.name)}</span>
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-900 dark:text-white truncate">{r.name}{freshIds.includes(r._id) && <span className="ml-1.5 rounded bg-indigo-600 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-white align-middle">New</span>}</div>
                          <div className="text-[11.5px] text-zinc-500 tabular-nums">{r.phone}</div>
                          {r.candidateId && <span className="mt-0.5 inline-block rounded bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-px text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">{r.candidateId}{r.designation ? ` · ${r.designation}` : ""}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Stars value={r.rating} />
                      <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">{r.rating}/5</div>
                    </td>
                    <td className="px-3 py-3 max-w-[560px]">
                      <p className={`text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words ${open ? "" : "line-clamp-2"}`}>{r.feedback}</p>
                      {long && <button className="mt-0.5 text-[11.5px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer" onClick={() => setExpanded(open ? null : r._id)}>{open ? "Show less" : "Read more"}</button>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-zinc-500">{fmtDateTime(r.createdAt)}</td>
                    {canDelete && (
                      <td className="px-3 py-3 text-right">
                        <button className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer" aria-label="Delete feedback" onClick={() => remove(r)}><FiTrash2 size={15} /></button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3 text-[12.5px] text-zinc-600 dark:text-zinc-300">
          <span className="tabular-nums">Showing {pg.total ? (pg.page - 1) * pg.limit + 1 : 0} – {Math.min(pg.page * pg.limit, pg.total)} of {pg.total} responses</span>
          <div className="flex items-center justify-center gap-1.5">
            <button className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer" disabled={page <= 1} onClick={() => setPage((n) => n - 1)} aria-label="Previous page"><FiChevronLeft size={14} /></button>
            <span className="px-2 tabular-nums">Page {pg.page} / {pg.pages}</span>
            <button className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer" disabled={page >= pg.pages} onClick={() => setPage((n) => n + 1)} aria-label="Next page"><FiChevronRight size={14} /></button>
          </div>
          <div className="flex md:justify-end">
            <select className={`${inputCls} !w-[130px]`} value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} aria-label="Rows per page">
              {[10, 20, 50].map((n) => <option key={n} value={n}>{n} per page</option>)}
            </select>
          </div>
        </div>
      </div>

      <FeedbackQrModal open={qr} onClose={() => setQr(false)} />
    </div>
  );
};

export default InterviewFeedback;
