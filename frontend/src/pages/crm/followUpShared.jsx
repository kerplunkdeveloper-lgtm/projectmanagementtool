import React from "react";
import {
  FiPhone,
  FiMail,
  FiUsers,
  FiMoreHorizontal,
  FiX,
  FiAlertCircle,
  FiClock,
  FiAlertTriangle,
  FiCheckCircle,
} from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";

/* ───────────── constants ───────────── */

export const TYPES = [
  { value: "Call", icon: FiPhone, cls: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-300" },
  { value: "WhatsApp", icon: FaWhatsapp, cls: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300" },
  { value: "Email", icon: FiMail, cls: "text-sky-600 bg-sky-50 dark:bg-sky-500/10 dark:text-sky-300" },
  { value: "Meeting", icon: FiUsers, cls: "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300" },
  { value: "Other", icon: FiMoreHorizontal, cls: "text-slate-600 bg-slate-100 dark:bg-white/10 dark:text-slate-300" },
];
export const TYPE_MAP = Object.fromEntries(TYPES.map((t) => [t.value, t]));

export const OUTCOMES = [
  { value: "Interested", dot: "bg-emerald-500", cls: "text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30" },
  { value: "Needs more time", dot: "bg-amber-500", cls: "text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30" },
  { value: "No response", dot: "bg-slate-400", cls: "text-slate-600 bg-slate-100 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/10" },
  { value: "Not interested", dot: "bg-rose-500", cls: "text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30" },
  { value: "Converted", dot: "bg-teal-500", cls: "text-teal-700 bg-teal-50 border-teal-200 dark:bg-teal-500/10 dark:text-teal-300 dark:border-teal-500/30" },
];
export const OUTCOME_MAP = Object.fromEntries(OUTCOMES.map((o) => [o.value, o]));

export const STATUS_STYLE = {
  Scheduled: {
    dot: "bg-blue-500",
    icon: FiClock,
    tint: "text-blue-500",
    cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-400/15 dark:text-blue-300 dark:border-blue-400/35",
  },
  Overdue: {
    dot: "bg-rose-500",
    icon: FiAlertTriangle,
    tint: "text-rose-500",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35",
  },
  Completed: {
    dot: "bg-emerald-500",
    icon: FiCheckCircle,
    tint: "text-emerald-500",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35",
  },
};

export const REMINDERS = [
  { value: "", label: "No reminder" },
  { value: "0", label: "At scheduled time" },
  { value: "15", label: "15 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

const AVATAR_GRADIENTS = [
  "from-emerald-500 to-teal-600",
  "from-blue-500 to-indigo-600",
  "from-violet-500 to-purple-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-cyan-500 to-sky-600",
];

export const inputCls =
  "w-full px-3 py-2.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1f1f1f] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all";

/* ───────────── helpers ───────────── */

export const avatarGradient = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
};

export const initials = (name = "") =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";

const pad = (n) => String(n).padStart(2, "0");

export const toLocalInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

export const defaultSchedule = () => {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalInput(d);
};

export const fmtDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const fmtTime = (d) =>
  new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
export const endOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};
export const startOfWeek = () => {
  const x = startOfDay();
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

export const relativeLabel = (d) => {
  const diff = new Date(d).getTime() - Date.now();
  const mins = Math.round(Math.abs(diff) / 60000);
  let text;
  if (mins < 60) text = `${Math.max(1, mins)}m`;
  else if (mins < 60 * 24) text = `${Math.round(mins / 60)}h`;
  else text = `${Math.round(mins / 1440)}d`;
  return diff < 0 ? `${text} overdue` : `in ${text}`;
};

export const computeStatus = (f) =>
  f.status === "Completed" ? "Completed" : new Date(f.scheduledAt) < new Date() ? "Overdue" : "Scheduled";

export const leadCompany = (lead) => lead?.clientName || "";
export const leadPhone = (lead) => lead?.phone || "";
// 10-digit numbers are assumed Indian (+91) for tel:/wa.me links
export const digits = (lead) => {
  const d = String(lead?.phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export const errMsg = (err, fallback) => err?.response?.data?.message || fallback;

/* ───────────── small UI ───────────── */

export const Field = ({ label, required, error, hint, children }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    {children}
    {error ? (
      <p className="mt-1 text-[11px] text-rose-500 flex items-center gap-1">
        <FiAlertCircle className="w-3 h-3" /> {error}
      </p>
    ) : (
      hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    )}
  </div>
);

export const Modal = ({ title, subtitle, onClose, children, maxW = "max-w-md" }) => (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
    onMouseDown={(e) => e.target === e.currentTarget && onClose()}
  >
    <div className={`w-full ${maxW} max-h-[92vh] flex flex-col bg-white dark:bg-[#181818] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden`}>
      <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10 bg-gradient-to-r from-emerald-50/70 to-transparent dark:from-emerald-500/[0.07]">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
        >
          <FiX className="w-4 h-4" />
        </button>
      </div>
      <div className="overflow-y-auto">{children}</div>
    </div>
  </div>
);

export const Btn = ({ variant = "primary", className = "", ...props }) => {
  const styles = {
    primary:
      "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm disabled:opacity-60",
    ghost:
      "border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-60",
    danger: "bg-rose-600 hover:bg-rose-500 text-white shadow-sm disabled:opacity-60",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed ${styles[variant]} ${className}`}
    />
  );
};

export const IconBtn = ({ title, tone = "emerald", className = "", ...props }) => {
  const tones = {
    emerald: "hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10",
    blue: "hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-500/10",
    amber: "hover:text-amber-600 hover:bg-amber-50 dark:hover:text-amber-400 dark:hover:bg-amber-500/10",
    rose: "hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-500/10",
  };
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      {...props}
      className={`p-1 rounded-md text-slate-500 dark:text-slate-400 transition-colors cursor-pointer ${tones[tone]} ${className}`}
    />
  );
};
