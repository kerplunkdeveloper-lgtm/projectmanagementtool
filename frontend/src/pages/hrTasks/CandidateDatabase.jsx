import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import { QRCodeSVG, QRCodeCanvas } from "qrcode.react";
import {
  FiUsers, FiCalendar, FiUserCheck, FiAward, FiX, FiSearch, FiEye, FiPlus, FiUpload,
  FiDownload, FiChevronLeft, FiChevronRight, FiChevronDown, FiPhone, FiMail, FiEdit2, FiTrash2,
  FiFileText, FiColumns, FiGrid, FiBookmark, FiPauseCircle, FiXCircle, FiCheckCircle, FiShield, FiFilter, FiMapPin,
} from "react-icons/fi";
import {
  LuShieldCheck, LuTrendingUp, LuClapperboard, LuFilm, LuPalette,
  LuMegaphone, LuCode, LuSmartphone, LuTarget, LuWallet, LuBriefcase,
  LuClock, LuSparkles, LuCalendarClock,
} from "react-icons/lu";
import { FiBriefcase, FiGlobe, FiMoreHorizontal, FiUser } from "react-icons/fi";
import { FaLinkedin, FaInstagram, FaGoogle, FaFacebook } from "react-icons/fa";
import * as api from "../../services/candidateService";
import useHrRealtime from "../../hooks/useHrRealtime";
import DesignationSelect from "./DesignationSelect";

// ---------- constants ----------
const STATUSES = [
  "Applied", "Interview Scheduled", "Interview Attended", "Shortlisted", "Selected", "On Hold", "Rejected",
  "Not Interested", "No Show", "Offer Released", "Offer Accepted", "Offer Declined", "Joined", "Did Not Join",
];
const REASON_STATUSES = ["Rejected", "On Hold"];
const SOURCE_TONE = {
  "QR Scan": "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  Manual: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
  "Walk-in": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  Referral: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  Naukri: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  LinkedIn: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300",
  Indeed: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300",
  Instagram: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300",
  Google: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  "Meta Ads": "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  Website: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
  Other: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300",
};
const SOURCE_ICON = {
  "QR Scan": FiGrid, Manual: FiEdit2, "Walk-in": FiUser, Referral: FiUsers, Naukri: FiBriefcase, LinkedIn: FaLinkedin,
  Indeed: FiSearch, Instagram: FaInstagram, Google: FaGoogle, "Meta Ads": FaFacebook, Website: FiGlobe, Other: FiMoreHorizontal,
};
const SOURCES = ["QR Scan", "Manual", "Walk-in", "Referral", "Naukri", "LinkedIn", "Indeed", "Instagram", "Google", "Meta Ads", "Website", "Other"];

// Status system: soft tinted pill with a dot
const STATUS_TONE = {
  Applied: ["bg-zinc-500", "bg-zinc-100 text-zinc-700 ring-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:ring-white/10"],
  "Interview Scheduled": ["bg-sky-500", "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20"],
  "Interview Attended": ["bg-indigo-500", "bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/20"],
  Shortlisted: ["bg-emerald-500", "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20"],
  Selected: ["bg-teal-500", "bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20"],
  "On Hold": ["bg-amber-500", "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20"],
  Rejected: ["bg-rose-500", "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20"],
  "Not Interested": ["bg-zinc-400", "bg-zinc-100 text-zinc-600 ring-zinc-200 dark:bg-white/[0.06] dark:text-zinc-400 dark:ring-white/10"],
  "No Show": ["bg-orange-500", "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-400/20"],
  "Offer Released": ["bg-violet-500", "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20"],
  "Offer Accepted": ["bg-emerald-600", "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20"],
  "Offer Declined": ["bg-rose-400", "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20"],
  Joined: ["bg-emerald-600", "bg-green-100 text-green-800 ring-green-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-400/30"],
  "Did Not Join": ["bg-zinc-400", "bg-zinc-100 text-zinc-600 ring-zinc-200 dark:bg-white/[0.06] dark:text-zinc-400 dark:ring-white/10"],
};
const tone = (st) => STATUS_TONE[st] || STATUS_TONE.Applied;

const DESIGNATION_RULES = [
  { match: /seo/i, icon: LuTrendingUp, cls: "bg-emerald-50 text-emerald-700 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20" },
  { match: /cinematograph|camera|photo/i, icon: LuClapperboard, cls: "bg-amber-50 text-amber-700 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20" },
  { match: /video|editor/i, icon: LuFilm, cls: "bg-violet-50 text-violet-700 ring-violet-200/80 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20" },
  { match: /design|ui|ux|graphic/i, icon: LuPalette, cls: "bg-pink-50 text-pink-700 ring-pink-200/80 dark:bg-pink-500/10 dark:text-pink-300 dark:ring-pink-400/20" },
  { match: /social|smm/i, icon: LuMegaphone, cls: "bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20" },
  { match: /app\s*dev|mobile/i, icon: LuSmartphone, cls: "bg-indigo-50 text-indigo-700 ring-indigo-200/80 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/20" },
  { match: /dev|engineer|front|back|stack|web/i, icon: LuCode, cls: "bg-indigo-50 text-indigo-700 ring-indigo-200/80 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/20" },
  { match: /market|ads|performance/i, icon: LuTarget, cls: "bg-orange-50 text-orange-700 ring-orange-200/80 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-400/20" },
  { match: /account|finance/i, icon: LuWallet, cls: "bg-teal-50 text-teal-700 ring-teal-200/80 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20" },
];
const DEFAULT_DESIGNATION = { icon: LuBriefcase, cls: "bg-zinc-100 text-zinc-700 ring-zinc-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:ring-white/10" };
const designationMeta = (value) => DESIGNATION_RULES.find((r) => r.match.test(String(value || ""))) || DEFAULT_DESIGNATION;

const AVATAR_TONES = [
  "bg-emerald-100 text-emerald-700 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20",
  "bg-sky-100 text-sky-700 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/20",
  "bg-violet-100 text-violet-700 ring-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/20",
  "bg-amber-100 text-amber-700 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20",
  "bg-rose-100 text-rose-700 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20",
  "bg-teal-100 text-teal-700 ring-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-400/20",
];
const candidateAvatar = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0]?.slice(0, 2) || "?");
  let hash = 0;
  for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return { initials: initials.toUpperCase(), cls: AVATAR_TONES[hash % AVATAR_TONES.length] };
};

const formatNotice = (val) => {
  const raw = String(val ?? "").trim();
  if (!raw) return null;
  if (raw === "0" || /^immediate/i.test(raw) || /^0\s*days?$/i.test(raw)) {
    return { label: "Immediate", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20" };
  }
  const num = /^\d+$/.test(raw) ? Number(raw) : null;
  const label = num !== null ? `${num} day${num === 1 ? "" : "s"}` : raw;
  const days = num ?? (raw.match(/(\d+)\s*month/i) ? Number(raw.match(/(\d+)\s*month/i)[1]) * 30 : Number(raw.match(/\d+/)?.[0] ?? 99));
  const cls =
    days <= 15
      ? "bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20"
      : days <= 30
        ? "bg-amber-50 text-amber-700 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20"
        : "bg-rose-50 text-rose-700 ring-rose-200/80 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20";
  return { label, cls };
};

const CARDS = [
  { label: "Total Candidates", key: null, icon: FiUsers, bg: "bg-emerald-100 border-emerald-300 dark:bg-emerald-500/[0.08] dark:border-emerald-400/15", iconCls: "bg-white text-emerald-700 shadow-sm dark:bg-emerald-500/15 dark:text-emerald-300" },
  { label: "Interview Scheduled", key: "Interview Scheduled", icon: FiCalendar, bg: "bg-sky-100 border-sky-300 dark:bg-sky-500/[0.08] dark:border-sky-400/15", iconCls: "bg-white text-sky-700 shadow-sm dark:bg-sky-500/15 dark:text-sky-300" },
  { label: "Interview Attended", key: "Interview Attended", icon: FiUserCheck, bg: "bg-violet-100 border-violet-300 dark:bg-violet-500/[0.08] dark:border-violet-400/15", iconCls: "bg-white text-violet-700 shadow-sm dark:bg-violet-500/15 dark:text-violet-300" },
  { label: "Shortlisted", key: "Shortlisted", icon: FiShield, bg: "bg-green-100 border-green-300 dark:bg-green-500/[0.08] dark:border-green-400/15", iconCls: "bg-white text-green-700 shadow-sm dark:bg-green-500/15 dark:text-green-300" },
  { label: "Selected", key: "Selected", icon: FiAward, bg: "bg-blue-100 border-blue-300 dark:bg-blue-500/[0.08] dark:border-blue-400/15", iconCls: "bg-white text-blue-700 shadow-sm dark:bg-blue-500/15 dark:text-blue-300" },
  { label: "On Hold", key: "On Hold", icon: FiPauseCircle, bg: "bg-amber-100 border-amber-300 dark:bg-amber-500/[0.08] dark:border-amber-400/15", iconCls: "bg-white text-amber-700 shadow-sm dark:bg-amber-500/15 dark:text-amber-300" },
  { label: "Rejected", key: "Rejected", icon: FiXCircle, bg: "bg-rose-100 border-rose-300 dark:bg-rose-500/[0.08] dark:border-rose-400/15", iconCls: "bg-white text-rose-700 shadow-sm dark:bg-rose-500/15 dark:text-rose-300" },
  { label: "Joined", key: "Joined", icon: FiCheckCircle, bg: "bg-emerald-100 border-emerald-300 dark:bg-emerald-500/[0.08] dark:border-emerald-400/15", iconCls: "bg-white text-emerald-700 shadow-sm dark:bg-emerald-500/15 dark:text-emerald-300" },
];

const QUICK_TABS = [
  { id: "", label: "All Candidates", icon: FiUsers },
  { id: "shortlisted", label: "Shortlisted", icon: LuShieldCheck },
  { id: "followups", label: "Follow-ups", icon: FiCalendar },
  { id: "future", label: "Future Hiring", icon: FiBookmark },
  { id: "joined", label: "Joined", icon: FiUserCheck },
];

const QUICK_FILTERS = [
  { id: "today", label: "Today's Follow-ups" },
  { id: "upcoming", label: "Upcoming Follow-ups" },
  { id: "overdue", label: "Overdue Follow-ups" },
  { id: "interviews", label: "Upcoming Interviews" },
  { id: "awaiting", label: "Awaiting Joining" },
];

const ALL_COLUMNS = [
  { id: "createdAt", label: "Created Date", sort: "createdAt", always: true },
  { id: "candidate", label: "Candidate", sort: "fullName", always: true },
  { id: "designation", label: "Designation", sort: "designation" },
  { id: "experience", label: "Experience", sort: "experienceYears" },
  { id: "location", label: "Location", sort: "location" },
  { id: "source", label: "Source" },
  { id: "currentSalary", label: "Current Salary", sort: "currentSalary" },
  { id: "salary", label: "Expected Salary", sort: "expectedSalary" },
  { id: "noticePeriod", label: "Notice Period" },
  { id: "assessment", label: "Assessment", sort: "assessment" },
  { id: "interviewDate", label: "Interview Date", sort: "interviewDate" },
  { id: "rating", label: "Rating", sort: "interviewRating" },
  { id: "status", label: "Status", sort: "status", always: true },
  { id: "assignedHr", label: "Assigned HR" },
  { id: "updated", label: "Last Updated", sort: "updatedAt" },
];
const DEFAULT_COLS = ["candidate", "designation", "assessment", "location", "source", "experience", "currentSalary", "salary", "noticePeriod", "interviewDate", "status"];
const COL_KEY = "candidate_db_columns_v5";

// ---------- helpers ----------
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "–");
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–";
const localDate = (d) => { const x = new Date(d); const p = (n) => String(n).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const toInputDateTime = (d) => {
  if (!d) return "";
  const x = new Date(d);
  const off = x.getTimezoneOffset() * 60000;
  return new Date(x.getTime() - off).toISOString().slice(0, 16);
};
const money = (n) => (n || n === 0 ? `₹${Number(n).toLocaleString("en-IN")} / month` : "–");
const errMsg = (e, fb = "Something went wrong") => e?.response?.data?.message || fb;
const dayDiff = (d) => Math.round((new Date(new Date(d).toDateString()) - new Date(new Date().toDateString())) / 86400000);
const followLabel = (d) => {
  if (!d) return null;
  const n = dayDiff(d);
  if (n === 0) return { text: "Today", cls: "text-amber-600 dark:text-amber-400 font-semibold" };
  if (n === 1) return { text: "Tomorrow", cls: "text-sky-600 dark:text-sky-400" };
  if (n < 0) return { text: `${-n}d overdue`, cls: "text-rose-600 dark:text-rose-400 font-semibold" };
  return { text: fmtDate(d), cls: "text-zinc-500 dark:text-zinc-400" };
};
const isOverdue = (d) => d && new Date(d) < new Date(new Date().toDateString());

const useDebounced = (value, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

const inputCls =
  "cdb-f w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-2.5 py-1.5 text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none transition-colors hover:border-zinc-300 dark:hover:border-white/20 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10";
const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[12.5px] font-semibold px-3.5 py-1.5 shadow-sm transition-colors active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer";
const btnGhost =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.03] hover:bg-zinc-50 dark:hover:bg-white/[0.07] text-zinc-700 dark:text-zinc-200 text-[12.5px] font-medium px-2.5 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer";

const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone(status)[1]}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${tone(status)[0]}`} />
    {status}
  </span>
);

const Field = ({ label, required, children, span, className = "" }) => (
  <label className={`block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 ${span ? "col-span-full" : ""} ${className}`}>
    {label}
    {required && <span className="text-red-500"> *</span>}
    <div className="mt-1 font-normal">{children}</div>
  </label>
);

const CloseBtn = ({ onClick }) => (
  <button type="button" onClick={onClick} aria-label="Close" className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"><FiX size={15} /></button>
);

const Drawer = ({ open, onClose, width = "max-w-[460px]", children }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="cdb-fade absolute inset-0 bg-zinc-950/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className={`cdb-slide relative w-full ${width} h-full bg-white dark:bg-[#0b0b0d] border-l border-zinc-200 dark:border-white/10 shadow-[-24px_0_60px_-20px_rgba(0,0,0,0.35)] flex flex-col text-[12.5px]`}>{children}</div>
    </div>
  );
};

const Modal = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="cdb-fade absolute inset-0 bg-zinc-950/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="cdb-pop relative w-full max-w-sm rounded-2xl bg-white dark:bg-[#131316] border border-zinc-200 dark:border-white/10 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.4)] p-5 text-[12.5px]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[14px] font-semibold tracking-tight text-zinc-900 dark:text-white">{title}</h3>
          <CloseBtn onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
};

// ---------- status change (reason required for Rejected / On Hold) ----------
const useStatusChange = (onDone) => {
  const [pending, setPending] = useState(null); // { candidate, status }
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = async (candidate, status, why = "") => {
    setBusy(true);
    try {
      await api.updateCandidateStatus(candidate._id, status, why);
      toast.success(`Status updated to ${status}`);
      setPending(null);
      setReason("");
      onDone?.();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const request = (candidate, status) => {
    if (status === candidate.status) return;
    if (REASON_STATUSES.includes(status)) {
      setReason("");
      setPending({ candidate, status });
    } else apply(candidate, status);
  };
  const modal = (
    <Modal open={!!pending} onClose={() => setPending(null)} title={`Reason for ${pending?.status}`}>
      <textarea
        autoFocus
        rows={3}
        className={inputCls}
        placeholder="Enter a reason (required)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="mt-3 flex justify-end gap-2">
        <button className={btnGhost} onClick={() => setPending(null)}>Cancel</button>
        <button
          className={btnPrimary}
          disabled={busy || reason.trim().length < 3}
          onClick={() => apply(pending.candidate, pending.status, reason.trim())}
        >
          Confirm
        </button>
      </div>
    </Modal>
  );
  return { request, modal };
};

// ---------- QR modal ----------
const QR_BASE_KEY = "candidate_qr_base_url";
const isLocalHost = (u) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(u);

const QrModal = ({ open, onClose }) => {
  const defaultBase = (import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, "");
  const [base, setBase] = useState(() => localStorage.getItem(QR_BASE_KEY) || defaultBase);
  const cleanBase = base.trim().replace(/\/+$/, "") || defaultBase;
  const url = `${cleanBase}/candidate-apply`;
  const local = isLocalHost(cleanBase);

  const changeBase = (v) => {
    setBase(v);
    try { localStorage.setItem(QR_BASE_KEY, v.trim()); } catch { /* ignore */ }
  };
  const download = () => {
    const canvas = document.getElementById("candidate-qr-canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "candidate-registration-qr.png";
    a.click();
  };
  return (
    <Modal open={open} onClose={onClose} title="Candidate QR Registration">
      <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
        Candidates scan this code and fill Name, Email, Phone, Experience and Expected Salary. They appear in the table as “QR Scan”.
      </p>
      <div className="mt-4 flex justify-center rounded-xl bg-white p-4 border border-slate-200">
        <QRCodeSVG value={url} size={200} level="M" />
      </div>
      <div className="hidden"><QRCodeCanvas id="candidate-qr-canvas" value={url} size={600} level="M" marginSize={4} /></div>

      <label className="mt-3 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
        Base URL (change for testing)
        <input className={`${inputCls} mt-1 font-normal`} value={base} onChange={(e) => changeBase(e.target.value)} placeholder="http://192.168.1.10:5173" />
      </label>
      {local && (
        <p className="mt-2 rounded-lg bg-amber-100 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 px-2.5 py-1.5 text-[11.5px] text-amber-800 dark:text-amber-200">
          “localhost” works only on this PC. To test with a phone, put your PC&apos;s Wi-Fi IP above (run <b>ipconfig</b> → IPv4, e.g. http://192.168.1.10:5173). Phone and PC must be on the same Wi-Fi.
        </p>
      )}
      <p className="mt-2 break-all text-center text-[11px] text-slate-400">{url}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button className={btnGhost} onClick={() => { navigator.clipboard?.writeText(url); toast.success("Link copied"); }}>Copy link</button>
        <a className={btnGhost} href={url} target="_blank" rel="noreferrer">Open form</a>
        <button className={btnPrimary} onClick={download}><FiDownload /> Download QR</button>
        {base !== defaultBase && <button className={btnGhost} onClick={() => changeBase(defaultBase)}>Reset</button>}
      </div>
    </Modal>
  );
};

// ---------- add / edit drawer ----------
const EMPTY_FORM = {
  fullName: "", mobile: "", email: "", location: "", designation: "", experienceType: "Fresher",
  experienceYears: "", currentCompany: "", currentSalary: "", expectedSalary: "", noticePeriod: "", portfolioLink: "", resumeLink: "",
  source: "Manual", interviewDate: "", interviewedBy: "", interviewRating: "", interviewFeedback: "", status: "Applied",
  followUpDate: "", expectedJoiningDate: "", futureHiring: false, hrRemarks: "", skills: "", assessment: "", createdAt: "", statusReason: "",
};

const Section = ({ n, title, hint, wide, children }) => (
  <section className={`${wide ? "lg:col-span-2" : ""} rounded-xl border border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/60 dark:bg-white/[0.02] p-4`}>
    <div className="mb-3 flex items-center gap-2">
      <span className="w-[18px] h-[18px] rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-[10px] font-semibold flex items-center justify-center">{n}</span>
      <h3 className="text-[12.5px] font-semibold text-zinc-900 dark:text-white leading-none">{title}</h3>
      {hint && <span className="text-[11px] text-zinc-400">· {hint}</span>}
    </div>
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${wide ? "md:grid-cols-3" : ""}`}>{children}</div>
  </section>
);

const CandidateFormDrawer = ({ open, onClose, editing, onSaved, onOpenExisting }) => {
  const [f, setF] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [dup, setDup] = useState(null);

  useEffect(() => {
    if (!open) return;
    setDup(null);
    if (editing) {
      setF({
        ...EMPTY_FORM, ...editing,
        email: editing.email || "",
        skills: (editing.skills || []).join(", "),
        interviewDate: toInputDateTime(editing.interviewDate),
        followUpDate: toInputDate(editing.followUpDate),
        expectedJoiningDate: toInputDate(editing.expectedJoiningDate),
        experienceYears: editing.experienceYears ?? "",
        currentSalary: editing.currentSalary ?? "",
        expectedSalary: editing.expectedSalary ?? "",
        interviewRating: editing.interviewRating ?? "",
        createdAt: editing.createdAt ? localDate(editing.createdAt) : "",
      });
    } else setF({ ...EMPTY_FORM, createdAt: localDate(new Date()) });
  }, [open, editing]);

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const checkDup = async () => {
    if (editing || (f.mobile.replace(/\D/g, "").length < 10 && !f.email)) return;
    try {
      const r = await api.checkDuplicate({ mobile: f.mobile, email: f.email });
      setDup(r.data);
    } catch { /* non-blocking */ }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const body = { ...f };
      if (body.interviewDate) body.interviewDate = new Date(body.interviewDate).toISOString();
      // send the created date only when it was changed (keeps the original time otherwise)
      const origDay = editing ? (editing.createdAt ? localDate(editing.createdAt) : "") : localDate(new Date());
      if (!body.createdAt || body.createdAt === origDay) delete body.createdAt;
      else { const [y, m, d] = body.createdAt.split("-").map(Number); body.createdAt = new Date(y, m - 1, d, 12).toISOString(); }
      const statusChanged = !!editing && body.status !== editing.status;
      if (statusChanged && REASON_STATUSES.includes(body.status) && String(body.statusReason || "").trim().length < 3) {
        setBusy(false);
        return toast.error(`Enter a reason for ${body.status}`);
      }
      if (editing) {
        await api.updateCandidate(editing._id, body);
        if (statusChanged) await api.updateCandidateStatus(editing._id, body.status, String(body.statusReason || "").trim());
      }
      else await api.createCandidate(body);
      toast.success(editing ? "Candidate updated" : "Candidate added");
      onSaved();
      onClose();
    } catch (er) {
      if (er.response?.status === 409 && er.response.data?.duplicate) setDup(er.response.data.duplicate);
      toast.error(errMsg(er));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} width="max-w-[1020px]">
      <form onSubmit={submit} className="flex flex-col h-full">
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-zinc-200 dark:border-white/10 bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.08),transparent_60%)]">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-zinc-900 dark:text-white">{editing ? "Edit candidate" : "New candidate"}</h2>
            <p className="mt-0.5 text-[11.5px] text-zinc-500">{editing ? editing.candidateId : "Only name and mobile are required."}</p>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 grid grid-cols-1 lg:grid-cols-2 gap-3 content-start">
          {dup && (
            <div className="lg:col-span-2 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-400/20 p-3 text-[12px] text-amber-900 dark:text-amber-200">
              <b>{dup.fullName}</b> already exists ({dup.candidateId}).
              <button type="button" className="ml-2 font-semibold underline underline-offset-2 cursor-pointer" onClick={() => { onClose(); onOpenExisting(dup._id); }}>Open profile</button>
            </div>
          )}

          <Section n="1" title="Basic details" wide>
            <Field label="Created date"><input className={inputCls} type="date" max={localDate(new Date())} value={f.createdAt} onChange={set("createdAt")} /></Field>
            <Field label="Full name" required><input className={inputCls} required value={f.fullName} onChange={set("fullName")} /></Field>
            <Field label="Mobile number" required><input className={inputCls} required value={f.mobile} onChange={set("mobile")} onBlur={checkDup} inputMode="tel" /></Field>
            <Field label="Email"><input className={inputCls} type="email" value={f.email} onChange={set("email")} onBlur={checkDup} /></Field>
            <Field label="Applied designation"><DesignationSelect className={inputCls} value={f.designation} onChange={set("designation")} /></Field>
            <Field label="Current location"><input className={inputCls} value={f.location} onChange={set("location")} /></Field>
            <Field label="Source"><select className={inputCls} value={f.source} onChange={set("source")}>{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Skills (comma separated)" className="sm:col-span-2"><input className={inputCls} value={f.skills} onChange={set("skills")} /></Field>
            <fieldset className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              <legend>Assessment</legend>
              <div className="mt-1 flex gap-5 text-[12.5px] text-zinc-900 dark:text-zinc-100">
                {["Yes", "No"].map((v) => (
                  <label key={v} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" className="accent-emerald-600 w-3.5 h-3.5" checked={f.assessment === v} onChange={() => setF((p) => ({ ...p, assessment: p.assessment === v ? "" : v }))} /> {v}
                  </label>
                ))}
              </div>
            </fieldset>
          </Section>

          <Section n="2" title="Experience & salary">
            <Field label="Fresher / Experienced"><select className={inputCls} value={f.experienceType} onChange={set("experienceType")}><option>Fresher</option><option>Experienced</option></select></Field>
            <Field label="Years of experience"><input className={inputCls} type="number" min="0" step="any" value={f.experienceYears} onChange={set("experienceYears")} /></Field>
            <Field label="Current company"><input className={inputCls} value={f.currentCompany} onChange={set("currentCompany")} /></Field>
            <Field label="Notice period"><input className={inputCls} placeholder="e.g. 30 days" value={f.noticePeriod} onChange={set("noticePeriod")} /></Field>
            <Field label="Current salary (₹/month)"><input className={inputCls} type="number" min="0" value={f.currentSalary} onChange={set("currentSalary")} /></Field>
            <Field label="Expected salary (₹/month)"><input className={inputCls} type="number" min="0" value={f.expectedSalary} onChange={set("expectedSalary")} /></Field>
          </Section>

          <Section n="3" title="Links & documents">
            <Field label="Portfolio link"><input className={inputCls} placeholder="https://" value={f.portfolioLink} onChange={set("portfolioLink")} /></Field>
            <Field label="Résumé Drive link"><input className={inputCls} placeholder="https://drive.google.com/..." value={f.resumeLink} onChange={set("resumeLink")} /></Field>
          </Section>

          <Section n="4" title="Interview & hiring" hint="optional" wide>
            <Field label="Interview date & time"><input className={inputCls} type="datetime-local" value={f.interviewDate} onChange={set("interviewDate")} /></Field>
            <Field label="Interviewed by"><input className={inputCls} value={f.interviewedBy} onChange={set("interviewedBy")} /></Field>
            <Field label="Rating (out of 10)"><input className={inputCls} type="number" min="0" max="10" step="0.5" value={f.interviewRating} onChange={set("interviewRating")} /></Field>
            <Field label="Status"><select className={inputCls} value={f.status} onChange={set("status")}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></Field>
            {editing && f.status !== editing.status && REASON_STATUSES.includes(f.status) && (
              <Field label={`Reason for ${f.status}`} required span><textarea rows={2} className={inputCls} placeholder="Enter a reason (required)" value={f.statusReason} onChange={set("statusReason")} /></Field>
            )}
            <Field label="Next follow-up"><input className={inputCls} type="date" value={f.followUpDate} onChange={set("followUpDate")} /></Field>
            <Field label="Expected joining"><input className={inputCls} type="date" value={f.expectedJoiningDate} onChange={set("expectedJoiningDate")} /></Field>
            {!editing && <Field label="Interview feedback" span><textarea rows={2} className={inputCls} value={f.interviewFeedback} onChange={set("interviewFeedback")} /></Field>}
            <label className="col-span-full flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-3 py-2 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer">
              <input type="checkbox" checked={!!f.futureHiring} onChange={set("futureHiring")} className="accent-emerald-600 w-3.5 h-3.5" /> Consider for future hiring
            </label>
            <Field label="HR remarks (confidential)" span><textarea rows={2} className={inputCls} value={f.hrRemarks} onChange={set("hrRemarks")} /></Field>
          </Section>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-[#0b0b0d]/90 backdrop-blur">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add candidate"}</button>
        </div>
      </form>
    </Drawer>
  );
};

// ---------- profile drawer ----------
const Card = ({ title, children, action, className = "" }) => (
  <div className={`${className} rounded-xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]`}>
    <div className="flex items-center justify-between mb-2.5">
      <h4 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-500 dark:text-zinc-400">{title}</h4>
      {action}
    </div>
    {children}
  </div>
);

const KV = ({ label, children, span }) => (
  <div className={span ? "col-span-full" : ""}>
    <dt className="text-[11px] text-zinc-500 dark:text-zinc-400">{label}</dt>
    <dd className="mt-0.5 text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 break-words">{children || <span className="text-zinc-400 font-normal">–</span>}</dd>
  </div>
);

const RatingBar = ({ value }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-16 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
      <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (Number(value) || 0) * 10)}%` }} />
    </div>
    <span className="text-[12px] font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">{value ?? "–"}<span className="text-zinc-400 font-normal">/10</span></span>
  </div>
);

const ACT_DOT = { created: "bg-emerald-500", status: "bg-sky-500", note: "bg-zinc-400", followup: "bg-amber-500", interview: "bg-violet-500", document: "bg-indigo-500", application: "bg-teal-500", convert: "bg-emerald-600", update: "bg-zinc-400" };

const ProfileDrawer = ({ id, onClose, onChanged, onEdit, canDelete }) => {
  const [c, setC] = useState(null);
  const [tab, setTab] = useState("Overview");
  const [loading, setLoading] = useState(false);
  const [statusMenu, setStatusMenu] = useState(false);
  const [note, setNote] = useState("");
  const [iv, setIv] = useState({ date: "", interviewedBy: "", rating: "", feedback: "", designation: "" });
  const [showIv, setShowIv] = useState(false);
  const [convert, setConvert] = useState(null);
  const [newApp, setNewApp] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const r = await api.getCandidate(id);
      setC(r.data);
    } catch (e) {
      toast.error(errMsg(e, "Could not load candidate"));
      onClose();
    } finally {
      setLoading(false);
    }
  }, [id, onClose]);

  useEffect(() => {
    setC(null);
    setTab("Overview");
    setShowIv(false);
    load();
  }, [load]);

  const refresh = () => { load(); onChanged(); };
  const { request, modal } = useStatusChange(refresh);

  const run = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast.success(ok);
      refresh();
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    }
  };

  const latest = c?.interviews?.[c.interviews.length - 1];

  const tabs = [
    ["Overview", null],
    ["Interviews", c?.interviews?.length || 0],
    ["Documents", (c?.documents?.length || 0) + (c?.resumeLink ? 1 : 0)],
    ["Activity", c?.activities?.length || 0],
  ];
  const iconBtn = "w-8 h-8 rounded-full border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-white/10 transition-colors";

  return (
    <Drawer open={!!id} onClose={onClose} width="max-w-[955px]">
      {modal}
      {!c ? (
        <div className="p-10 text-center text-[12.5px] text-zinc-500">{loading ? "Loading…" : ""}</div>
      ) : (
        <>
          {/* Header */}
          <div className="px-5 pt-4 bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.10),transparent_60%)] border-b border-zinc-200 dark:border-white/10">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-semibold tracking-tight text-zinc-900 dark:text-white truncate">{c.fullName}</h2>
                <p className="mt-0.5 text-[12px] text-zinc-500 truncate">{c.designation || "No designation"} <span className="text-zinc-300 dark:text-zinc-600">·</span> <span className="tabular-nums">{c.candidateId}</span></p>
                <div className="relative mt-2 inline-block">
                  <button onClick={() => setStatusMenu((v) => !v)} className="inline-flex items-center gap-1 cursor-pointer">
                    <StatusBadge status={c.status} /><FiChevronDown size={12} className="text-zinc-400" />
                  </button>
                  {statusMenu && (
                    <div className="absolute z-10 mt-1.5 w-48 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#131316] shadow-xl p-1">
                      {STATUSES.map((st) => (
                        <button key={st} onClick={() => { setStatusMenu(false); request(c, st); }} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-zinc-50 dark:hover:bg-white/5 cursor-pointer ${st === c.status ? "font-semibold" : ""}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${tone(st)[0]}`} />{st}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {c.statusReason && <p className="mt-1.5 text-[11.5px] text-zinc-500">Reason: {c.statusReason}</p>}
              </div>
              <CloseBtn onClick={onClose} />
            </div>

            <div className="mt-3 flex items-center gap-2">
              {c.mobile && <a className={iconBtn} href={`tel:${c.mobile}`} title="Call"><FiPhone size={13} /></a>}
              {c.email && <a className={iconBtn} href={`mailto:${c.email}`} title="Email"><FiMail size={13} /></a>}
              <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-white/10" />
              <span className="text-[12px] text-zinc-500 tabular-nums">{c.mobile}</span>
            </div>

            <div className="mt-2.5 -mb-px flex gap-4">
              {tabs.map(([t, n]) => (
                <button key={t} onClick={() => setTab(t)} className={`relative pb-2.5 pt-1 text-[12.5px] cursor-pointer transition-colors ${tab === t ? "font-semibold text-zinc-900 dark:text-white" : "font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"}`}>
                  {t}{n ? <span className="ml-1.5 rounded-full bg-zinc-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-500">{n}</span> : null}
                  {tab === t && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-emerald-500" />}
                </button>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-zinc-50/50 dark:bg-transparent">
            {tab === "Overview" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <div className={`md:col-span-2 rounded-xl border p-3 flex items-center gap-3 ${isOverdue(c.followUpDate) ? "border-rose-200 bg-rose-50 dark:border-rose-400/20 dark:bg-rose-500/10" : "border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/20 dark:bg-emerald-500/10"}`}>
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center bg-white dark:bg-white/10 ${isOverdue(c.followUpDate) ? "text-rose-600" : "text-emerald-600"}`}><FiCalendar size={14} /></span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-500">Next action</p>
                    <p className="text-[12.5px] font-medium text-zinc-900 dark:text-white">
                      {c.followUpDate ? `Follow up on ${fmtDate(c.followUpDate)}${isOverdue(c.followUpDate) ? " · overdue" : ""}` : "No follow-up scheduled"}
                    </p>
                    {c.expectedJoiningDate && <p className="text-[11.5px] text-zinc-500">Expected joining {fmtDate(c.expectedJoiningDate)}</p>}
                  </div>
                </div>

                <Card title="Profile" className="md:col-span-2">
                  <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3.5">
                    <KV label="Mobile">{c.mobile}</KV>
                    <KV label="Email">{c.email}</KV>
                    <KV label="Location">{c.location}</KV>
                    <KV label="Source">{c.source}</KV>
                    <KV label="Assessment">{c.assessment}</KV>
                    <KV label="Experience">{c.experienceType} · {c.experienceYears ?? 0} yrs</KV>
                    <KV label="Current company">{c.currentCompany}</KV>
                    <KV label="Expected salary">{c.expectedSalary ? money(c.expectedSalary) : ""}</KV>
                    <KV label="Current salary">{c.currentSalary ? money(c.currentSalary) : ""}</KV>
                    <KV label="Notice period">{c.noticePeriod}</KV>
                    <KV label="Assigned HR">{c.assignedHr?.name}</KV>
                    {c.skills?.length > 0 && (
                      <KV label="Skills" span><div className="mt-1 flex flex-wrap gap-1">{c.skills.map((x) => <span key={x} className="rounded-md bg-zinc-100 dark:bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200">{x}</span>)}</div></KV>
                    )}
                  </dl>
                  {c.futureHiring && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 px-2.5 py-1 text-[11px] font-semibold"><FiBookmark size={11} /> Marked for future hiring</p>}
                </Card>

                {latest && (
                  <Card title="Latest interview">
                    <div className="flex items-center justify-between">
                      <p className="text-[12.5px] font-medium text-zinc-900 dark:text-white">{latest.designation || "Interview"} <span className="text-zinc-400 font-normal">· {fmtDate(latest.date)}</span></p>
                      <RatingBar value={latest.rating} />
                    </div>
                    <p className="mt-1 text-[11.5px] text-zinc-500">by {latest.interviewedBy || "Unknown interviewer"}</p>
                    {latest.feedback && <p className="mt-2 rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-2.5 text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300">{latest.feedback}</p>}
                  </Card>
                )}

                {c.hrRemarks && <Card title="HR remarks · confidential"><p className="text-[12px] leading-relaxed whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{c.hrRemarks}</p></Card>}

                {c.applications?.length > 1 && (
                  <Card title={`Applications · ${c.applications.length}`}>
                    <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                      {c.applications.map((a) => (
                        <div key={a._id} className="flex items-center justify-between py-1.5 text-[12px]">
                          <span className="font-medium text-zinc-800 dark:text-zinc-100">{a.designation || "–"} <span className="text-zinc-400 font-normal">· {fmtDate(a.appliedAt)}</span></span>
                          <span className="text-zinc-500">{a.outcome}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
                {c.employee && <p className="rounded-lg border border-emerald-200 dark:border-emerald-400/20 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[12px] font-medium text-emerald-800 dark:text-emerald-300">Linked employee: {c.employee.name} ({c.employee.email})</p>}
              </div>
            )}

            {tab === "Interviews" && (
              <>
                <div className="flex gap-2">
                  <button className={btnPrimary} onClick={() => { setShowIv((v) => !v); setIv((pv) => ({ ...pv, designation: c.designation })); }}><FiPlus size={13} /> Add interview</button>
                  <button className={btnGhost} onClick={() => setNewApp({ designation: "" })}>New application</button>
                </div>
                {showIv && (
                  <Card title="New interview record">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Date & time"><input type="datetime-local" className={inputCls} value={iv.date} onChange={(e) => setIv({ ...iv, date: e.target.value })} /></Field>
                      <Field label="Interviewed by"><input className={inputCls} value={iv.interviewedBy} onChange={(e) => setIv({ ...iv, interviewedBy: e.target.value })} /></Field>
                      <Field label="Designation"><DesignationSelect className={inputCls} value={iv.designation} onChange={(e) => setIv({ ...iv, designation: e.target.value })} /></Field>
                      <Field label="Rating /10"><input type="number" min="0" max="10" step="0.5" className={inputCls} value={iv.rating} onChange={(e) => setIv({ ...iv, rating: e.target.value })} /></Field>
                      <Field label="Feedback" span><textarea rows={3} className={inputCls} value={iv.feedback} onChange={(e) => setIv({ ...iv, feedback: e.target.value })} /></Field>
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button className={btnGhost} onClick={() => setShowIv(false)}>Cancel</button>
                      <button className={btnPrimary} onClick={async () => {
                        const ok = await run(() => api.addInterview(c._id, { ...iv, date: iv.date ? new Date(iv.date).toISOString() : undefined }), "Interview added");
                        if (ok) { setShowIv(false); setIv({ date: "", interviewedBy: "", rating: "", feedback: "", designation: "" }); }
                      }}>Save interview</button>
                    </div>
                  </Card>
                )}
                {!c.interviews?.length && !showIv && (
                  <div className="py-12 text-center"><p className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100">No interviews yet</p><p className="mt-1 text-[12px] text-zinc-500">Record the first interview to build the history.</p></div>
                )}
                {[...(c.interviews || [])].reverse().map((i) => (
                  <Card key={i._id} title={fmtDate(i.date)} action={<RatingBar value={i.rating} />}>
                    <p className="text-[13px] font-medium text-zinc-900 dark:text-white">{i.designation || "Interview"}</p>
                    <p className="text-[11.5px] text-zinc-500">by {i.interviewedBy || "Unknown interviewer"}</p>
                    {i.feedback && <p className="mt-2 text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300">{i.feedback}</p>}
                  </Card>
                ))}
                <Modal open={!!newApp} onClose={() => setNewApp(null)} title="New application">
                  <p className="text-[12px] text-zinc-500 mb-3">Keeps the same profile and all history. Status resets to Applied.</p>
                  <Field label="Designation" required><DesignationSelect className={inputCls} value={newApp?.designation || ""} onChange={(e) => setNewApp({ ...newApp, designation: e.target.value })} /></Field>
                  <div className="mt-4 flex justify-end gap-2">
                    <button className={btnGhost} onClick={() => setNewApp(null)}>Cancel</button>
                    <button className={btnPrimary} disabled={!newApp?.designation?.trim()} onClick={async () => { if (await run(() => api.addApplication(c._id, newApp), "Application added")) setNewApp(null); }}>Add application</button>
                  </div>
                </Modal>
              </>
            )}

            {tab === "Documents" && (
              <>
                <input ref={fileRef} type="file" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) await run(() => api.uploadDocument(c._id, file, "Resume"), "Document uploaded");
                }} />
                <button className={btnPrimary} onClick={() => fileRef.current?.click()}><FiUpload size={13} /> Upload document</button>
                {[["Résumé (Drive)", c.resumeLink], ["Portfolio", c.portfolioLink]].filter(([, u]) => u).map(([label, u]) => (
                  <a key={label} href={u} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-3 hover:border-emerald-300 dark:hover:border-emerald-400/40 transition-colors">
                    <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><FiFileText size={14} /></span>
                    <span className="min-w-0"><span className="block text-[12.5px] font-medium text-zinc-900 dark:text-white">{label}</span><span className="block truncate text-[11.5px] text-zinc-500">{u}</span></span>
                  </a>
                ))}
                {!c.documents?.length && !c.resumeLink && !c.portfolioLink && (
                  <div className="py-12 text-center"><p className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100">No documents</p><p className="mt-1 text-[12px] text-zinc-500">Upload a résumé or attach a Drive link.</p></div>
                )}
                {c.documents?.map((d) => (
                  <div key={d._id} className="flex items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-3">
                    <span className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 flex items-center justify-center"><FiFileText size={14} /></span>
                    <div className="min-w-0 flex-1">
                      <a href={d.url} target="_blank" rel="noreferrer" className="block truncate text-[12.5px] font-medium text-zinc-900 dark:text-white hover:underline">{d.name}</a>
                      <p className="text-[11.5px] text-zinc-500">{d.kind} · {fmtDate(d.uploadedAt)}</p>
                    </div>
                    <button className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer" aria-label="Remove document" onClick={() => window.confirm("Remove this document?") && run(() => api.deleteDocument(c._id, d._id), "Document removed")}><FiTrash2 size={14} /></button>
                  </div>
                ))}
              </>
            )}

            {tab === "Activity" && (
              <>
                <div className="flex gap-2">
                  <input className={inputCls} placeholder="Add a communication note…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && note.trim()) { run(() => api.addNote(c._id, note.trim())).then((ok) => ok && setNote("")); } }} />
                  <button className={btnPrimary} disabled={!note.trim()} onClick={async () => { if (await run(() => api.addNote(c._id, note.trim()))) setNote(""); }}>Add</button>
                </div>
                <ol className="relative mt-2 ml-1.5 border-l border-zinc-200 dark:border-white/10 space-y-4">
                  {c.activities?.map((a) => (
                    <li key={a._id} className="relative pl-4">
                      <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-zinc-50 dark:ring-[#0b0b0d] ${ACT_DOT[a.type] || "bg-zinc-400"}`} />
                      <p className="text-[12.5px] text-zinc-900 dark:text-zinc-100">{a.message}</p>
                      {a.reason && <p className="mt-0.5 text-[11.5px] text-zinc-500">Reason: {a.reason}</p>}
                      <p className="mt-0.5 text-[11px] text-zinc-400">{a.by?.name || a.byName || "System"} · {fmtDateTime(a.at)}</p>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center gap-2 px-5 py-3 border-t border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-[#0b0b0d]/90 backdrop-blur">
            <button className={`${btnGhost} flex-1`} onClick={() => onEdit(c)}><FiEdit2 size={13} /> Edit details</button>
            {!c.employee && ["Selected", "Offer Accepted", "Joined"].includes(c.status) && (
              <button className={`${btnPrimary} flex-1`} onClick={() => setConvert({ email: c.email || "", password: "", role: "team", department: c.department || "", salary: c.expectedSalary ?? "" })}>Convert to employee</button>
            )}
            {canDelete && (
              <button className={`${btnGhost} !px-2.5`} title="Delete candidate" aria-label="Delete candidate" onClick={async () => { if (window.confirm("Delete this candidate permanently?")) { try { await api.deleteCandidate(c._id); toast.success("Deleted"); onChanged(); onClose(); } catch (e) { toast.error(errMsg(e)); } } }}><FiTrash2 size={14} className="text-rose-600" /></button>
            )}
          </div>

          <Modal open={!!convert} onClose={() => setConvert(null)} title="Convert to employee">
            <p className="text-[12px] text-zinc-500 mb-3">Creates a login in Employee Master and links it to this candidate.</p>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Email" required span><input className={inputCls} type="email" value={convert?.email || ""} onChange={(e) => setConvert({ ...convert, email: e.target.value })} /></Field>
              <Field label="Temporary password" required><input className={inputCls} type="text" minLength={6} value={convert?.password || ""} onChange={(e) => setConvert({ ...convert, password: e.target.value })} /></Field>
              <Field label="Role"><select className={inputCls} value={convert?.role || "team"} onChange={(e) => setConvert({ ...convert, role: e.target.value })}><option value="team">Team</option><option value="humanresource">HR</option><option value="socialmediamanager">Social Media Manager</option></select></Field>
              <Field label="Department"><input className={inputCls} value={convert?.department || ""} onChange={(e) => setConvert({ ...convert, department: e.target.value })} /></Field>
              <Field label="Salary"><input className={inputCls} type="number" value={convert?.salary ?? ""} onChange={(e) => setConvert({ ...convert, salary: e.target.value })} /></Field>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className={btnGhost} onClick={() => setConvert(null)}>Cancel</button>
              <button className={btnPrimary} disabled={!convert?.email || (convert?.password || "").length < 6} onClick={async () => { if (await run(() => api.convertToEmployee(c._id, convert), "Employee created")) setConvert(null); }}>Create employee</button>
            </div>
          </Modal>
        </>
      )}
    </Drawer>
  );
};

// ---------- follow-up picker ----------
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const QUICK_DATES = [["Today", 0], ["Tomorrow", 1], ["In 3 days", 3], ["In 1 week", 7]];

const FollowUpModal = ({ candidate, onClose, onSave }) => {
  const [value, setValue] = useState(() => toInputDate(candidate.followUpDate));
  return (
    <Modal open onClose={onClose} title="Next follow-up">
      <p className="mb-3 text-[12px] text-zinc-500">{candidate.fullName} · {candidate.mobile}</p>
      <div className="mb-2.5 flex flex-wrap gap-1.5">
        {QUICK_DATES.map(([label, n]) => (
          <button key={label} type="button" onClick={() => setValue(inDays(n))}
            className={`${btnGhost} !py-1 !text-[11.5px] ${value === inDays(n) ? "!border-emerald-600 !text-emerald-700 dark:!text-emerald-300" : ""}`}>{label}</button>
        ))}
      </div>
      <input type="date" className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Follow-up date" />
      <div className="mt-4 flex items-center gap-2">
        {candidate.followUpDate && <button type="button" className="text-[12px] font-medium text-rose-600 hover:underline cursor-pointer" onClick={() => onSave("")}>Remove follow-up</button>}
        <button type="button" className={`${btnGhost} ml-auto`} onClick={onClose}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={!value} onClick={() => onSave(value)}>Save</button>
      </div>
    </Modal>
  );
};

// ---------- main page ----------
const CandidateDatabase = () => {
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [pg, setPg] = useState({ page: 1, pages: 1, total: 0, limit: 8 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: "", status: "", source: "", designation: "", quick: "", minRating: "", minExp: "", maxExp: "", maxSalary: "", skill: "", assessment: "" });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(8);
  const [sort, setSort] = useState({ sortBy: "updatedAt", order: "desc" });
  const [showAdv, setShowAdv] = useState(false);
  const [colMenu, setColMenu] = useState(false);
  const [cols, setCols] = useState(() => {
    try { const s = JSON.parse(localStorage.getItem(COL_KEY)); if (Array.isArray(s) && s.length) return s; } catch { /* ignore */ }
    return DEFAULT_COLS;
  });
  const [qr, setQr] = useState(false);
  const [selected, setSelected] = useState([]);
  const [followFor, setFollowFor] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [profileId, setProfileId] = useState(null);
  const importRef = useRef(null);
  const reqId = useRef(0);

  const user = useSelector((state) => state.auth?.user);
  const canDelete = ["admin", "operationmanager"].includes((user?.role || "").toLowerCase());

  const debouncedSearch = useDebounced(filters.search);
  const debDesignation = useDebounced(filters.designation);
  const debSkill = useDebounced(filters.skill);

  const params = useMemo(() => {
    const p = { page, limit, ...sort };
    Object.entries({ ...filters, search: debouncedSearch, designation: debDesignation, skill: debSkill }).forEach(([k, v]) => { if (v !== "") p[k] = v; });
    return p;
  }, [filters, debouncedSearch, debDesignation, debSkill, page, limit, sort]);

  const loadSummary = useCallback(async () => {
    try { setSummary((await api.getCandidateSummary()).data); } catch { /* shown via table errors */ }
  }, []);

  const loadRows = useCallback(async () => {
    const my = ++reqId.current;
    setLoading(true);
    try {
      const r = await api.getCandidates(params);
      if (my !== reqId.current) return;
      setRows(r.data);
      setPg(r.pagination);
    } catch (e) {
      if (my === reqId.current) toast.error(errMsg(e, "Could not load candidates"));
    } finally {
      if (my === reqId.current) setLoading(false);
    }
  }, [params]);

  useEffect(() => { loadRows(); }, [loadRows]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  useEffect(() => {
    if (!colMenu) return undefined;
    const close = () => setColMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [colMenu]);

  const reload = () => { loadRows(); loadSummary(); };

  // Live updates: another HR user / a QR registration changed the data
  const [freshIds, setFreshIds] = useState([]);
  useHrRealtime((e) => {
    if (e?.kind !== "candidate" || e.actor === String(user?._id)) return;
    loadRows();
    loadSummary();
    if (e.action === "created" && e.id) {
      setFreshIds((l) => [...l, e.id]);
      setTimeout(() => setFreshIds((l) => l.filter((x) => x !== e.id)), 8000);
      toast.success(`New candidate: ${e.name || "registered via QR"}`, { icon: "🆕" });
    }
  });
  const { request, modal } = useStatusChange(reload);
  // Inline table edits: show the new value at once, reload if the save fails
  const patchRow = async (r, patch, message) => {
    const apply = (values) => setRows((list) => list.map((x) => (x._id === r._id ? { ...x, ...values } : x)));
    apply(patch);
    try {
      await api.updateCandidate(r._id, patch);
      toast.success(message);
    } catch (e) {
      toast.error(errMsg(e));
      loadRows();
    }
  };

  const removeRow = async (r) => {
    if (!window.confirm(`Delete ${r.fullName} permanently?`)) return;
    try {
      await api.deleteCandidate(r._id);
      toast.success("Candidate deleted");
      setSelected((l) => l.filter((x) => x !== r._id));
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const setFilter = (patch) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const clearAll = () => { setFilters({ search: "", status: "", source: "", designation: "", quick: "", minRating: "", minExp: "", maxExp: "", maxSalary: "", skill: "", assessment: "" }); setPage(1); };
  const toggleCol = (id) => setCols((c) => { const n = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]; localStorage.setItem(COL_KEY, JSON.stringify(n)); return n; });
  const visible = ALL_COLUMNS.filter((c) => c.always || cols.includes(c.id));
  const doSort = (col) => { if (!col.sort) return; setSort((s) => ({ sortBy: col.sort, order: s.sortBy === col.sort && s.order === "asc" ? "desc" : "asc" })); setPage(1); };
  const hasFilters = Object.values(filters).some(Boolean);
  const advCount = ["minRating", "minExp", "maxExp", "maxSalary", "skill"].filter((k) => filters[k]).length;

  const onExport = async () => {
    try {
      const rest = { ...params };
      ["page", "limit", "sortBy", "order"].forEach((k) => delete rest[k]);
      const blob = await api.exportCandidates(rest);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "candidates.csv";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { toast.error(errMsg(e, "Export failed")); }
  };

  const parseCsv = (text) => {
    const out = []; let row = []; let cell = ""; let q = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i += 1; row.push(cell); cell = ""; if (row.some((x) => x.trim())) out.push(row); row = []; }
      else cell += ch;
    }
    row.push(cell); if (row.some((x) => x.trim())) out.push(row);
    return out;
  };
  const HEAD_MAP = { name: "fullName", "full name": "fullName", mobile: "mobile", phone: "mobile", "mobile number": "mobile", email: "email", designation: "designation", "experience (yrs)": "experienceYears", experience: "experienceYears", "expected salary": "expectedSalary", "current salary": "currentSalary", "notice period": "noticePeriod", source: "source", status: "status", location: "location", skills: "skills", assessment: "assessment" };
  const onImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const [head, ...body] = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
      const keys = head.map((h) => HEAD_MAP[h.trim().toLowerCase()]);
      const data = body.map((r) => Object.fromEntries(r.map((v, i) => [keys[i], v.trim()]).filter(([k]) => k)));
      const res = await api.importCandidates(data);
      const { created, skipped } = res.data;
      toast.success(`${created} imported${skipped.length ? `, ${skipped.length} skipped` : ""}`);
      if (skipped.length) toast(`Skipped rows: ${skipped.slice(0, 5).map((s) => `${s.row} (${s.reason})`).join(", ")}`, { duration: 6000 });
      reload();
    } catch (er) { toast.error(errMsg(er, "Import failed. Use a CSV with a header row (Name, Mobile, Email ...)")); }
  };

  const cardValue = (c) => (c.key === null ? summary?.total : summary?.counts?.[c.key]) ?? "–";
  const cardActive = (c) => (c.key === null ? !filters.status && !filters.quick : filters.status === c.key && !filters.quick);

  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r._id));
  const toggleAll = () => setSelected(allOnPage ? [] : rows.map((r) => r._id));
  const toggleOne = (id) => setSelected((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const sel = "cdb-f cdb-sel h-8 rounded-md border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] pl-2.5 pr-7 text-[12px] text-zinc-800 dark:text-zinc-100 outline-none hover:border-zinc-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 cursor-pointer";

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 antialiased">
    <div className="px-3 sm:px-4 lg:px-5 py-3 max-w-[1780px] mx-auto" style={{ zoom: 0.9 }}>
      <style>{`
        @keyframes cdbSlide{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
        @keyframes cdbFade{from{opacity:0}to{opacity:1}}
        @keyframes cdbPop{from{transform:scale(.97) translateY(4px);opacity:0}to{transform:none;opacity:1}}
        .cdb-slide{animation:cdbSlide .24s cubic-bezier(.22,1,.36,1)}
        .cdb-fade{animation:cdbFade .18s ease-out}
        .cdb-pop{animation:cdbPop .18s cubic-bezier(.22,1,.36,1)}
        @media (prefers-reduced-motion:reduce){.cdb-slide,.cdb-fade,.cdb-pop{animation:none}}
      `}</style>
      {modal}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pr-12 lg:pr-14">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 shrink-0 rounded-lg bg-emerald-600 text-white flex items-center justify-center"><FiUsers size={15} /></span>
          <h1 className="text-[16px] leading-tight font-bold tracking-tight text-zinc-900 dark:text-white">Candidate Database</h1>
          {summary?.total !== undefined && (
            <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-2 py-px text-[10.5px] font-semibold tabular-nums">{summary.total}</span>
          )}
          <span className="hidden lg:inline text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">· Candidates, interviews and hiring status</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button className={`${btnGhost} !text-[12px] !py-1`} onClick={() => setQr(true)}><FiGrid size={13} /> QR</button>
          <button className={`${btnGhost} !text-[12px] !py-1`} onClick={() => importRef.current?.click()}><FiUpload size={13} /> Import</button>
          <input ref={importRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onImport} />
          <button className={`${btnGhost} !text-[12px] !py-1`} onClick={onExport}><FiDownload size={13} /> Export</button>
          <button className={`${btnPrimary} !text-[12px] !py-1`} onClick={() => { setEditing(null); setFormOpen(true); }}><FiPlus size={13} /> Add Candidate</button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {CARDS.map((c) => {
          const active = cardActive(c);
          return (
            <button key={c.label} onClick={() => setFilter({ status: c.key || "", quick: "" })}
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-all cursor-pointer hover:shadow-sm ${c.bg} ${active ? "ring-2 ring-emerald-600/60" : ""}`}>
              <span className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center ${c.iconCls}`}><c.icon size={12} /></span>
              <span className="min-w-0">
                <span className="block text-[15px] leading-none font-bold tabular-nums text-zinc-900 dark:text-white">{cardValue(c)}</span>
                <span className="mt-0.5 block truncate text-[10px] font-medium leading-tight text-zinc-700 dark:text-zinc-400">{c.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* View tabs */}
      <div className="mt-5 flex flex-wrap items-center gap-x-2 border-b border-zinc-200 dark:border-white/10">
        {QUICK_TABS.map((t) => {
          const count = t.id === "" ? summary?.total : t.id === "shortlisted" ? summary?.counts?.Shortlisted : t.id === "followups" ? summary?.followups : t.id === "future" ? summary?.future : summary?.counts?.Joined;
          const active = filters.quick === t.id && !filters.status;
          return (
            <button key={t.id} onClick={() => setFilter({ quick: t.id, status: "" })}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors ${active ? "border-emerald-600 text-emerald-700 dark:text-emerald-300" : "border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"}`}>
              <t.icon size={13} />{t.label}
              {count !== undefined ? <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${active ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400"}`}>{count}</span> : null}
            </button>
          );
        })}
      </div>

      {/* Filter row (single line) */}
      <div className="mt-4 flex flex-wrap lg:flex-nowrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" size={13} />
          <input className="cdb-f cdb-search h-8 w-full rounded-md border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] pl-8 pr-2.5 text-[12px] outline-none placeholder:text-zinc-400 hover:border-zinc-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            placeholder="Search name, mobile, designation…" value={filters.search} onChange={(e) => setFilter({ search: e.target.value })} />
        </div>
        <select className={`${sel} w-[120px] shrink-0`} value={filters.source} onChange={(e) => setFilter({ source: e.target.value })} aria-label="Source">
          <option value="">Source: All</option>{SOURCES.map((x) => <option key={x}>{x}</option>)}
        </select>
        <DesignationSelect className={`${sel} w-[150px] shrink-0`} placeholder="Designation: All" allowCustom={false} value={filters.designation} onChange={(e) => setFilter({ designation: e.target.value })} aria-label="Designation" />
        <select className={`${sel} w-[140px] shrink-0`} value={filters.status} onChange={(e) => setFilter({ status: e.target.value, quick: "" })} aria-label="Status">
          <option value="">Status: All</option>{STATUSES.map((st) => <option key={st}>{st}</option>)}
        </select>
        <select className={`${sel} w-[140px] shrink-0`} value={filters.assessment} onChange={(e) => setFilter({ assessment: e.target.value })} aria-label="Assessment">
          <option value="">Assessment: All</option>
          <option value="Yes">Assessment: Yes</option>
          <option value="No">Assessment: No</option>
        </select>
        <select className={`${sel} w-[150px] shrink-0 ${QUICK_FILTERS.some((q) => q.id === filters.quick) ? "!border-emerald-600 !text-emerald-700 dark:!text-emerald-300" : ""}`}
          value={QUICK_FILTERS.some((q) => q.id === filters.quick) ? filters.quick : ""} onChange={(e) => setFilter({ quick: e.target.value, status: "" })} aria-label="Quick filter">
          <option value="">Quick: Any</option>
          {QUICK_FILTERS.map((q) => {
            const n = q.id === "overdue" ? summary?.overdue : q.id === "today" ? summary?.today : 0;
            return <option key={q.id} value={q.id}>{q.label}{n ? ` (${n})` : ""}</option>;
          })}
        </select>
        <button className={`h-8 px-2.5 shrink-0 rounded-md border inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-colors ${showAdv || advCount ? "border-emerald-600 text-emerald-700 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300" : "border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50"}`}
          onClick={() => setShowAdv((v) => !v)} title="More filters" aria-expanded={showAdv}>
          <FiFilter size={13} />More{advCount ? <span className="rounded-full bg-emerald-600 text-white px-1.5 text-[10px]">{advCount}</span> : null}
        </button>
        <div className="relative shrink-0">
          <button className="h-8 w-8 rounded-md border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 flex items-center justify-center cursor-pointer" onClick={() => setColMenu((v) => !v)} title="Columns"><FiColumns size={13} /></button>
          {colMenu && (
            <div className="absolute right-0 z-20 mt-1.5 w-48 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#131316] shadow-xl p-1">
              {ALL_COLUMNS.filter((c) => !c.always).map((c) => (
                <label key={c.id} className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12px] hover:bg-zinc-50 dark:hover:bg-white/5 cursor-pointer"><input type="checkbox" className="accent-emerald-700" checked={cols.includes(c.id)} onChange={() => toggleCol(c.id)} />{c.label}</label>
              ))}
            </div>
          )}
        </div>
        {hasFilters && <button className="inline-flex shrink-0 items-center gap-1 h-8 px-1.5 text-[12px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-600 cursor-pointer" onClick={clearAll}><FiXCircle size={13} /> Clear</button>}
      </div>

      {showAdv && (
        <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-2.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3">
          <Field label="Min rating (0–10)"><input type="number" min="0" max="10" className={inputCls} value={filters.minRating} onChange={(e) => setFilter({ minRating: e.target.value })} /></Field>
          <Field label="Min experience (yrs)"><input type="number" min="0" className={inputCls} value={filters.minExp} onChange={(e) => setFilter({ minExp: e.target.value })} /></Field>
          <Field label="Max experience (yrs)"><input type="number" min="0" className={inputCls} value={filters.maxExp} onChange={(e) => setFilter({ maxExp: e.target.value })} /></Field>
          <Field label="Max expected salary (₹)"><input type="number" min="0" className={inputCls} value={filters.maxSalary} onChange={(e) => setFilter({ maxSalary: e.target.value })} /></Field>
          <Field label="Skill"><input className={inputCls} placeholder="e.g. Photoshop" value={filters.skill} onChange={(e) => setFilter({ skill: e.target.value })} /></Field>
        </div>
      )}

      {/* Table */}
      <div className="mt-4 rounded-lg border border-zinc-200/80 dark:border-white/10 bg-white dark:bg-white/[0.02] shadow-sm overflow-auto max-h-[calc(111vh-250px)] min-h-[280px]">
        <table className="w-full border-separate border-spacing-0 text-[12.5px]">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <th className="sticky top-0 left-0 z-30 w-9 min-w-[36px] max-w-[36px] bg-zinc-50 dark:bg-[#101013] border-b border-zinc-200 dark:border-white/10 pl-3 pr-1 py-2">
                <input type="checkbox" className="accent-emerald-700 w-3 h-3 cursor-pointer" checked={allOnPage} onChange={toggleAll} aria-label="Select all" />
              </th>
              {visible.map((c) => {
                const stickyCls =
                  c.id === "createdAt"
                    ? "sticky left-[36px] z-30 w-[122px] min-w-[122px] max-w-[122px]"
                    : c.id === "candidate"
                      ? "sticky left-[158px] z-30 w-[240px] min-w-[240px] max-w-[240px] border-r border-zinc-200/90 dark:border-white/10 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.45)]"
                      : "z-20";
                return (
                  <th key={c.id} onClick={() => doSort(c)} className={`sticky top-0 bg-zinc-50 dark:bg-[#101013] border-b border-zinc-200 dark:border-white/10 px-2 py-2 whitespace-nowrap ${stickyCls} ${c.sort ? "cursor-pointer select-none hover:text-zinc-900 dark:hover:text-white" : ""} ${c.id === "assessment" ? "!text-center w-[1%]" : ""}`}>
                    {c.label}{sort.sortBy === c.sort ? (sort.order === "asc" ? " ↑" : " ↓") : ""}
                  </th>
                );
              })}
              <th className="sticky top-0 z-20 bg-zinc-50 dark:bg-[#101013] border-b border-zinc-200 dark:border-white/10 px-2 py-2 !text-center w-[1%] whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-b [&_td]:border-zinc-100 dark:[&_td]:border-white/[0.05]">
            {loading && !rows.length && Array.from({ length: 6 }).map((_, i) => (
              <tr key={i}><td colSpan={visible.length + 2} className="px-4 py-3"><div className="skel h-7 rounded-md" /></td></tr>
            ))}
            {!loading && !rows.length && (
              <tr><td colSpan={visible.length + 2} className="px-4 py-16 text-center">
                <p className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">{hasFilters ? "No matching candidates" : "No candidates yet"}</p>
                <p className="mt-1 text-[12.5px] text-zinc-500">{hasFilters ? "Try changing or clearing the filters." : "Add one manually or share the QR code so candidates can register."}</p>
                <div className="mt-4 flex justify-center gap-2">
                  {hasFilters ? <button className={btnGhost} onClick={clearAll}>Clear filters</button> : (<><button className={btnPrimary} onClick={() => { setEditing(null); setFormOpen(true); }}><FiPlus size={14} /> Add Candidate</button><button className={btnGhost} onClick={() => setQr(true)}><FiGrid size={14} /> Show QR</button></>)}
                </div>
              </td></tr>
            )}
            {rows.map((r) => {
              const isFresh = freshIds.includes(r._id);
              const isSel = selected.includes(r._id);
              const stickyBg = isFresh
                ? "bg-emerald-100 dark:bg-[#142b21]"
                : isSel
                  ? "bg-emerald-50 dark:bg-[#13221c]"
                  : "bg-white dark:bg-[#121215] group-hover:bg-emerald-50/95 dark:group-hover:bg-[#191d1c]";
              const tdBase = "border-b border-zinc-100 dark:border-white/[0.05]";
              return (
              <tr key={r._id} onClick={() => setProfileId(r._id)} className={`group cursor-pointer transition-colors hover:bg-emerald-50/50 dark:hover:bg-white/[0.03] ${isFresh ? "bg-emerald-100/70 dark:bg-emerald-500/15 animate-pulse" : isSel ? "bg-emerald-50/60 dark:bg-emerald-500/[0.06]" : ""} ${loading ? "opacity-60" : ""}`}>
                <td className={`sticky left-0 z-10 w-9 min-w-[36px] max-w-[36px] pl-3 pr-1 py-1.5 transition-colors ${stickyBg} ${tdBase}`} onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" className="accent-emerald-700 w-3 h-3 cursor-pointer" checked={isSel} onChange={() => toggleOne(r._id)} aria-label={`Select ${r.fullName}`} />
                </td>
                {visible.map((c) => {
                  switch (c.id) {
                    case "createdAt": return (
                      <td key={c.id} className={`sticky left-[36px] z-10 w-[122px] min-w-[122px] max-w-[122px] px-2 py-1.5 whitespace-nowrap text-zinc-600 dark:text-zinc-300 transition-colors ${stickyBg} ${tdBase}`}>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <FiCalendar size={12} className="shrink-0 text-emerald-600/80 dark:text-emerald-400/80" />
                          <span>{fmtDate(r.createdAt)}</span>
                        </span>
                      </td>);
                    case "candidate": {
                      const av = candidateAvatar(r.fullName);
                      return (
                        <td key={c.id} className={`sticky left-[158px] z-10 w-[240px] min-w-[240px] max-w-[240px] px-2 py-1.5 border-r border-zinc-200/90 dark:border-white/10 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.45)] transition-colors ${stickyBg} ${tdBase}`}>
                          <div className="flex items-center gap-2.5">
                            <span className={`w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center text-[10.5px] font-bold tracking-tight ring-1 ring-inset ${av.cls}`}>
                              {av.initials}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-zinc-900 dark:text-white truncate">
                                {r.fullName}
                                {isFresh && <span className="ml-1.5 rounded bg-emerald-600 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-white align-middle">New</span>}
                              </div>
                              {r.mobile && (
                                <div className="flex items-center gap-1 text-[11.5px] leading-tight text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  <FiPhone size={10} className="shrink-0 text-zinc-400" />
                                  <span className="truncate">{r.mobile}</span>
                                </div>
                              )}
                              {r.email && (
                                <div className="flex items-center gap-1 text-[11px] leading-tight text-zinc-500 dark:text-zinc-400" title={r.email}>
                                  <FiMail size={10} className="shrink-0 text-zinc-400" />
                                  <span className="truncate">{r.email}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>);
                    }
                    case "designation": {
                      if (!r.designation) return <td key={c.id} className="px-2 py-1.5 text-zinc-400">–</td>;
                      const meta = designationMeta(r.designation);
                      const DIcon = meta.icon;
                      return (
                        <td key={c.id} className="px-2 py-1.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${meta.cls}`}>
                            <DIcon size={12} className="shrink-0 opacity-90" />
                            <span>{r.designation}</span>
                          </span>
                        </td>);
                    }
                    case "assessment": return (
                      <td key={c.id} className="px-2 py-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1" role="group" aria-label={`Assessment for ${r.fullName}`}>
                          {[["Yes", "has-checked:border-emerald-600 has-checked:bg-emerald-50 has-checked:text-emerald-700 dark:has-checked:bg-emerald-500/15 dark:has-checked:text-emerald-300", "accent-emerald-600"], ["No", "has-checked:border-rose-500 has-checked:bg-rose-50 has-checked:text-rose-700 dark:has-checked:bg-rose-500/15 dark:has-checked:text-rose-300", "accent-rose-600"]].map(([v, on, accent]) => (
                            <label key={v} className={`inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-white/10 px-1 py-0.5 font-medium text-zinc-500 dark:text-zinc-400 cursor-pointer transition-colors hover:border-zinc-400 ${on}`}>
                              <input type="checkbox" className={`w-3 h-3 cursor-pointer ${accent}`} checked={r.assessment === v}
                                onChange={(e) => patchRow(r, { assessment: e.target.checked ? v : "" }, e.target.checked ? `Assessment: ${v}` : "Assessment cleared")} /> {v}
                            </label>
                          ))}
                        </div>
                      </td>);
                    case "location": return <td key={c.id} className="px-2 py-1 max-w-[160px] text-zinc-700 dark:text-zinc-300" title={r.location}>{r.location ? <span className="inline-flex items-center gap-1 max-w-full"><FiMapPin size={11} className="shrink-0 text-rose-500" /><span className="truncate">{r.location}</span></span> : <span className="text-zinc-400">–</span>}</td>;
                    case "source": return (
                      <td key={c.id} className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                        <span className={`cdb-pill-wrap has-icon relative inline-flex items-center rounded-full ${SOURCE_TONE[r.source] || SOURCE_TONE.Other}`}>{(() => { const SI = SOURCE_ICON[r.source] || FiMoreHorizontal; return <SI size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />; })()}<select value={SOURCES.includes(r.source) ? r.source : ""} onChange={(e) => patchRow(r, { source: e.target.value }, "Source updated")} className="cdb-pill rounded-full outline-none">
                          {!SOURCES.includes(r.source) && <option value="">{r.source || "Select"}</option>}
                          {SOURCES.map((x) => <option key={x} value={x} className="text-zinc-900 bg-white">{x}</option>)}
                        </select><FiChevronDown size={11} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 opacity-70" /></span>
                      </td>);
                    case "experience": {
                      if (!r.experienceYears && r.experienceType !== "Fresher") {
                        return <td key={c.id} className="px-2 py-1.5 whitespace-nowrap text-zinc-300 dark:text-zinc-600">—</td>;
                      }
                      const yrs = Number(r.experienceYears || 0);
                      const isFresher = !yrs && r.experienceType === "Fresher";
                      const label = isFresher ? "Fresher" : `${yrs} year${yrs === 1 ? "" : "s"}`;
                      const cls = isFresher
                        ? "bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20"
                        : yrs >= 3
                          ? "bg-violet-50 text-violet-700 ring-violet-200/80 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20"
                          : "bg-indigo-50 text-indigo-700 ring-indigo-200/80 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/20";
                      const EIcon = isFresher ? LuSparkles : LuBriefcase;
                      return (
                        <td key={c.id} className="px-2 py-1.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${cls}`}>
                            <EIcon size={11.5} className="shrink-0 opacity-90" />
                            <span>{label}</span>
                          </span>
                        </td>);
                    }
                    case "currentSalary": return (
                      <td key={c.id} className="px-2 py-1.5 whitespace-nowrap tabular-nums">
                        {r.currentSalary ? (
                          <span className="inline-flex items-baseline gap-0.5">
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">₹{Number(r.currentSalary).toLocaleString("en-IN")}</span>
                            <span className="text-[10.5px] text-zinc-400">/mo</span>
                          </span>
                        ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                      </td>);
                    case "noticePeriod": {
                      const np = formatNotice(r.noticePeriod);
                      return (
                        <td key={c.id} className="px-2 py-1.5 whitespace-nowrap">
                          {np ? (
                            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${np.cls}`}>
                              <LuClock size={11} className="shrink-0 opacity-85" />
                              <span>{np.label}</span>
                            </span>
                          ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                        </td>);
                    }
                    case "salary": {
                      const cur = Number(r.currentSalary || 0);
                      const exp = Number(r.expectedSalary || 0);
                      const hike = cur > 0 && exp > 0 ? Math.round(((exp - cur) / cur) * 100) : null;
                      return (
                        <td key={c.id} className="px-2 py-1.5 whitespace-nowrap tabular-nums">
                          {exp ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="inline-flex items-baseline gap-0.5 rounded-md bg-emerald-50/80 dark:bg-emerald-500/10 px-2 py-0.5 ring-1 ring-inset ring-emerald-200/70 dark:ring-emerald-400/20">
                                <span className="font-semibold text-emerald-800 dark:text-emerald-300">₹{exp.toLocaleString("en-IN")}</span>
                                <span className="text-[10.5px] text-emerald-600/80 dark:text-emerald-400/75">/mo</span>
                              </span>
                              {hike !== null && (
                                <span className={`text-[10.5px] font-semibold ${hike > 35 ? "text-amber-600 dark:text-amber-400" : hike >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-sky-600 dark:text-sky-400"}`} title="Expected change from current salary">
                                  {hike > 0 ? `+${hike}%` : `${hike}%`}
                                </span>
                              )}
                            </span>
                          ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                        </td>);
                    }
                    case "interviewDate": {
                      if (!r.interviewDate) return <td key={c.id} className="px-2 py-1.5 whitespace-nowrap text-zinc-300 dark:text-zinc-600">—</td>;
                      const d = new Date(r.interviewDate);
                      const todayStart = new Date();
                      todayStart.setHours(0, 0, 0, 0);
                      const isUpcoming = d >= todayStart;
                      return (
                        <td key={c.id} className="px-2 py-1.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset tabular-nums ${isUpcoming ? "bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20" : "bg-zinc-100 text-zinc-600 ring-zinc-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:ring-white/10"}`}>
                            <LuCalendarClock size={11.5} className="shrink-0 opacity-85" />
                            <span>{fmtDate(r.interviewDate)}</span>
                          </span>
                        </td>);
                    }
                    case "rating": return <td key={c.id} className="px-2 py-1 tabular-nums text-zinc-700 dark:text-zinc-300">{r.interviewRating != null ? <>{r.interviewRating}<span className="text-zinc-400">/10</span></> : <span className="text-zinc-400">–</span>}</td>;
                    case "status": return (
                      <td key={c.id} className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                        <span className={`cdb-pill-wrap relative inline-flex items-center rounded-full ring-1 ring-inset ${tone(r.status)[1]}`}><select value={r.status} onChange={(e) => request(r, e.target.value)}
                          className="cdb-pill appearance-none rounded-full outline-none text-center">
                          {STATUSES.map((st) => <option key={st} value={st} className="text-zinc-900 bg-white">{st}</option>)}
                        </select><FiChevronDown size={11} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 opacity-70" /></span>
                      </td>);
                    case "assignedHr": return <td key={c.id} className="px-2 py-1 text-zinc-700 dark:text-zinc-300">{r.assignedHr?.name || <span className="text-zinc-400">–</span>}</td>;
                    case "updated": return <td key={c.id} className="px-2 py-1 whitespace-nowrap text-zinc-500">{fmtDate(r.updatedAt)}</td>;
                    default: return null;
                  }
                })}
                <td className="px-2 py-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const closed = ["Joined", "Rejected", "Not Interested", "Did Not Join"].includes(r.status);
                    const fl = closed ? null : followLabel(r.followUpDate);
                    const title = r.followUpDate ? `Follow-up: ${fmtDate(r.followUpDate)}` : "Set follow-up";
                    const act = "w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer";
                    return (
                      <div className="flex items-center justify-end gap-1">
                        {fl && <span className={`mr-1 text-[10.5px] ${fl.cls}`}>{fl.text}</span>}
                        {r.mobile && <a className={`${act} bg-green-50 text-green-600 hover:bg-green-600 hover:text-white dark:bg-green-500/10 dark:text-green-400`} href={`tel:${r.mobile}`} title={`Call ${r.mobile}`} aria-label={`Call ${r.fullName}`}><FiPhone size={14} /></a>}
                        <button type="button" className={`${act} bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white dark:bg-amber-500/10 dark:text-amber-400 ${r.followUpDate ? "ring-1 ring-inset ring-amber-400" : ""}`} title={title} aria-label={title} onClick={() => setFollowFor(r)}><FiCalendar size={14} /></button>
                        <button type="button" className={`${act} bg-sky-50 text-sky-600 hover:bg-sky-600 hover:text-white dark:bg-sky-500/10 dark:text-sky-400`} title="View" aria-label="View" onClick={() => setProfileId(r._id)}><FiEye size={14} /></button>
                        <button type="button" className={`${act} bg-violet-50 text-violet-600 hover:bg-violet-600 hover:text-white dark:bg-violet-500/10 dark:text-violet-400`} title="Edit" aria-label="Edit" onClick={() => { setEditing(r); setFormOpen(true); }}><FiEdit2 size={14} /></button>
                        {canDelete && <button type="button" className={`${act} bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white dark:bg-rose-500/10 dark:text-rose-400`} title="Delete" aria-label="Delete" onClick={() => removeRow(r)}><FiTrash2 size={14} /></button>}
                      </div>
                    );
                  })()}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer: count / pagination / page size */}
      <div className="mt-2 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2 text-[12px] text-zinc-600 dark:text-zinc-300">
        <span className="tabular-nums">
          Showing {pg.total ? (pg.page - 1) * pg.limit + 1 : 0} – {Math.min(pg.page * pg.limit, pg.total)} of {pg.total} candidates
          {selected.length > 0 && <span className="ml-3 text-emerald-700 dark:text-emerald-300 font-medium">{selected.length} selected · <button className="underline cursor-pointer" onClick={() => setSelected([])}>clear</button></span>}
        </span>
        <div className="flex items-center justify-center gap-1.5">
          <button className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer" disabled={page <= 1} onClick={() => setPage((n) => n - 1)} aria-label="Previous page"><FiChevronLeft size={14} /></button>
          {Array.from({ length: pg.pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pg.pages || Math.abs(n - page) <= 1).map((n, i, arr) => (
            <span key={n} className="flex items-center gap-1.5">
              {i > 0 && n - arr[i - 1] > 1 && <span className="px-0.5 text-zinc-400">…</span>}
              <button onClick={() => setPage(n)} className={`min-w-8 h-8 rounded-lg border text-[12.5px] font-semibold tabular-nums cursor-pointer ${n === page ? "bg-emerald-700 border-emerald-700 text-white" : "border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-zinc-50 dark:hover:bg-white/10"}`}>{n}</button>
            </span>
          ))}
          <button className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.04] flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer" disabled={page >= pg.pages} onClick={() => setPage((n) => n + 1)} aria-label="Next page"><FiChevronRight size={14} /></button>
        </div>
        <div className="flex md:justify-end">
          <select className={`${sel} w-[130px]`} value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} aria-label="Rows per page">
            {[8, 20, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>
        </div>
      </div>

      {followFor && (
        <FollowUpModal candidate={followFor} onClose={() => setFollowFor(null)}
          onSave={(followUpDate) => { patchRow(followFor, { followUpDate }, followUpDate ? "Follow-up saved" : "Follow-up removed"); setFollowFor(null); }} />
      )}
      <QrModal open={qr} onClose={() => setQr(false)} />
      <CandidateFormDrawer open={formOpen} onClose={() => setFormOpen(false)} editing={editing} onSaved={reload} onOpenExisting={setProfileId} />
      <ProfileDrawer id={profileId} onClose={() => setProfileId(null)} onChanged={reload} canDelete={canDelete} onEdit={(c) => { setProfileId(null); setEditing(c); setFormOpen(true); }} />
    </div>
    </div>
  );
};

export default CandidateDatabase;
