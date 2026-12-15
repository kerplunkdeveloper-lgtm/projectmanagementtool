import { getTodayStr, shiftDateStr } from "../../socialmedia/dailySchedule/scheduleUtils";

export const PERIOD_API = "/hr-period-checklist";

export const PERIOD_TYPES = [
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
];

const pad = (n) => String(n).padStart(2, "0");

export const currentPeriodKey = (type, todayStr = getTodayStr()) => {
  const [y, m] = todayStr.split("-").map(Number);
  return type === "monthly" ? `${y}-${pad(m)}` : `${y}-Q${Math.ceil(m / 3)}`;
};

// Move a period key forward / back (delta in months or quarters)
export const shiftPeriod = (type, key, delta) => {
  if (type === "monthly") {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  }
  const [y, q] = [Number(key.slice(0, 4)), Number(key.slice(-1))];
  const idx = y * 4 + (q - 1) + delta;
  return `${Math.floor(idx / 4)}-Q${(idx % 4) + 1}`;
};

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const MONTH_SHORT = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });

export const periodLabel = (type, key) => {
  if (type === "monthly") {
    const [y, m] = key.split("-").map(Number);
    return MONTH.format(new Date(Date.UTC(y, m - 1, 1)));
  }
  const y = key.slice(0, 4);
  const q = Number(key.slice(-1));
  const first = MONTH_SHORT.format(new Date(Date.UTC(Number(y), (q - 1) * 3, 1)));
  const last = MONTH_SHORT.format(new Date(Date.UTC(Number(y), (q - 1) * 3 + 2, 1)));
  return `Q${q} ${y} · ${first} – ${last}`;
};

export const formatDay = (dateStr) => {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
};

const toUtc = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const daysBetween = (fromStr, toStr) => Math.round((toUtc(toStr) - toUtc(fromStr)) / 86400000);

// One status per item, from the planned date and today's date
export const itemStatus = (item, periodStart, today) => {
  if (item.completed) return item.timingStatus === "late" ? "late" : "on-time";
  if (item.plannedDate && item.plannedDate < today) return "overdue";
  if (periodStart > today) return "upcoming";
  if (item.plannedDate && daysBetween(today, item.plannedDate) <= 3) return "due-soon";
  return "pending";
};

export const STATUS_STYLE = {
  "on-time": { rail: "bg-emerald-500", label: "Done on time", cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60" },
  late: { rail: "bg-amber-500", label: "Done late", cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60" },
  overdue: { rail: "bg-rose-500", label: "Overdue", cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60" },
  "due-soon": { rail: "bg-orange-500", label: "Due soon", cls: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60" },
  pending: { rail: "bg-slate-300 dark:bg-slate-600", label: "Pending", cls: "bg-slate-50 text-slate-600 border-slate-200 dark:bg-white/5 dark:text-slate-300 dark:border-white/10" },
  upcoming: { rail: "bg-sky-400", label: "Upcoming", cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60" },
};

export { getTodayStr, shiftDateStr };
