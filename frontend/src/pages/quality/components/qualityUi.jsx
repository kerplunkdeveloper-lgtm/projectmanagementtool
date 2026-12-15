// Shared visual tokens for the Quality module
import "../quality.css";
import "../quality-forms.css";

export const TONES = {
  red: {
    badge: "bg-rose-50 text-rose-600 border-rose-200/70 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
    dot: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
    soft: "bg-rose-50 dark:bg-rose-500/10",
    ring: "ring-rose-500/40",
    hex: "#f43f5e",
  },
  orange: {
    badge: "bg-orange-50 text-orange-700 border-orange-200/70 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
    dot: "bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
    soft: "bg-orange-50 dark:bg-orange-500/10",
    ring: "ring-orange-500/40",
    hex: "#f97316",
  },
  amber: {
    badge: "bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
    soft: "bg-amber-50 dark:bg-amber-500/10",
    ring: "ring-amber-500/40",
    hex: "#f59e0b",
  },
  blue: {
    badge: "bg-blue-50 text-blue-600 border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30",
    dot: "bg-blue-500",
    text: "text-blue-600 dark:text-blue-400",
    soft: "bg-blue-50 dark:bg-blue-500/10",
    ring: "ring-blue-500/40",
    hex: "#3b82f6",
  },
  green: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
    dot: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
    soft: "bg-emerald-50 dark:bg-emerald-500/10",
    ring: "ring-emerald-500/40",
    hex: "#10b981",
  },
  violet: {
    badge: "bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-500/15 dark:text-violet-400 dark:border-violet-500/30",
    dot: "bg-violet-500",
    text: "text-violet-600 dark:text-violet-400",
    soft: "bg-violet-50 dark:bg-violet-500/10",
    ring: "ring-violet-500/40",
    hex: "#8b5cf6",
  },
  slate: {
    badge: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15",
    dot: "bg-slate-400",
    text: "text-slate-600 dark:text-slate-300",
    soft: "bg-slate-100 dark:bg-white/5",
    ring: "ring-slate-400/40",
    hex: "#94a3b8",
  },
};

const VALUE_TONE = {
  All: "violet",
  // statuses
  Open: "red",
  "In Progress": "amber",
  Investigating: "amber",
  Resolved: "green",
  Closed: "slate",
  Pass: "green",
  Rework: "amber",
  Fail: "red",
  // severity / priority
  Low: "slate",
  Medium: "amber",
  High: "orange",
  Critical: "red",
  // caught by
  Client: "red",
  Internal: "blue",
};

export const toneOf = (value) => TONES[VALUE_TONE[value] || "slate"];

export const badgeClass = (value) =>
  `inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${toneOf(value).badge}`;

export const Badge = ({ value, dot = false }) =>
  value ? (
    <span className={badgeClass(value)}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${toneOf(value).dot}`} />}
      {value}
    </span>
  ) : null;

export const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date)) return "—";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

// YYYY-MM-DD in local time (for <input type="date">)
export const toInputDate = (d) => {
  if (!d) return "";
  const date = new Date(d);
  if (isNaN(date)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// Two-line cell: primary text + muted secondary
export const Stack = ({ primary, secondary }) => (
  <div className="min-w-0">
    <div className="font-medium text-slate-800 dark:text-slate-100 truncate max-w-[200px]">{primary || "—"}</div>
    {secondary && <div className="text-[9.5px] leading-tight text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{secondary}</div>}
  </div>
);

export const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("") || "?";

export const Avatar = ({ name, size = "w-7 h-7 text-[10px]" }) => (
  <span
    className={`${size} shrink-0 inline-flex items-center justify-center rounded-full font-bold bg-gradient-to-br from-slate-700 to-slate-900 text-white dark:from-white/20 dark:to-white/5 ring-2 ring-[var(--q-card)]`}
    title={name}
  >
    {initials(name)}
  </span>
);

// Circular score indicator (0-100)
export const ScoreRing = ({ value = 0, size = 40 }) => {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const tone = v >= 85 ? TONES.green : v >= 65 ? TONES.amber : TONES.red;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="5" className="stroke-slate-100 dark:stroke-white/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          stroke={tone.hex}
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          style={{ transition: "stroke-dashoffset .6s ease" }}
        />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center font-extrabold tracking-tight ${tone.text}`} style={{ fontSize: Math.max(9, Math.round(size * 0.24)) }}>{v}%</span>
    </div>
  );
};

// Themed card surface (see quality.css)
export const cardCls = "q-card rounded-2xl";
