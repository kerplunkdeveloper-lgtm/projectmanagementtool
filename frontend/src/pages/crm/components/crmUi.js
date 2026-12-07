// Shared look for the CRM pages (Leads, Follow-ups).

// Stat-card themes: a full soft tint (no fade to white) + a soft glow behind the icon
export const STAT_THEMES = {
  slate: {
    card: "from-slate-200/80 via-slate-100 to-slate-50 border-slate-300/80 dark:from-slate-400/20 dark:via-slate-400/[0.06] dark:to-transparent dark:border-slate-400/30",
    tile: "from-slate-600 to-slate-900 shadow-slate-500/30",
    num: "text-slate-900 dark:text-white",
    label: "text-slate-600 dark:text-slate-300",
    bar: "from-slate-500 to-slate-800",
    glow: "bg-slate-400/40",
  },
  indigo: {
    card: "from-indigo-100 via-indigo-50 to-violet-50 border-indigo-200 dark:from-indigo-500/20 dark:via-indigo-500/[0.06] dark:to-transparent dark:border-indigo-500/30",
    tile: "from-indigo-500 to-violet-600 shadow-indigo-500/30",
    num: "text-indigo-700 dark:text-indigo-300",
    label: "text-indigo-700/80 dark:text-indigo-300/80",
    bar: "from-indigo-400 to-violet-600",
    glow: "bg-indigo-300/50",
  },
  blue: {
    card: "from-blue-100 via-sky-50 to-blue-50 border-blue-200 dark:from-blue-500/20 dark:via-blue-500/[0.06] dark:to-transparent dark:border-blue-500/30",
    tile: "from-blue-500 to-indigo-600 shadow-blue-500/30",
    num: "text-blue-700 dark:text-blue-300",
    label: "text-blue-700/80 dark:text-blue-300/80",
    bar: "from-blue-400 to-indigo-600",
    glow: "bg-sky-300/50",
  },
  amber: {
    card: "from-amber-100 via-amber-50 to-orange-50 border-amber-200 dark:from-amber-500/20 dark:via-amber-500/[0.06] dark:to-transparent dark:border-amber-500/30",
    tile: "from-amber-400 to-orange-500 shadow-amber-500/30",
    num: "text-amber-700 dark:text-amber-300",
    label: "text-amber-700/80 dark:text-amber-300/80",
    bar: "from-amber-400 to-orange-500",
    glow: "bg-orange-300/50",
  },
  emerald: {
    card: "from-emerald-100 via-emerald-50 to-green-50 border-emerald-200 dark:from-emerald-500/20 dark:via-emerald-500/[0.06] dark:to-transparent dark:border-emerald-500/30",
    tile: "from-emerald-500 to-green-600 shadow-emerald-500/30",
    num: "text-emerald-700 dark:text-emerald-300",
    label: "text-emerald-700/80 dark:text-emerald-300/80",
    bar: "from-emerald-400 to-green-600",
    glow: "bg-green-300/50",
  },
  teal: {
    card: "from-teal-100 via-cyan-50 to-teal-50 border-teal-200 dark:from-teal-500/20 dark:via-teal-500/[0.06] dark:to-transparent dark:border-teal-500/30",
    tile: "from-teal-500 to-cyan-600 shadow-teal-500/30",
    num: "text-teal-700 dark:text-teal-300",
    label: "text-teal-700/80 dark:text-teal-300/80",
    bar: "from-teal-400 to-cyan-600",
    glow: "bg-cyan-300/50",
  },
  rose: {
    card: "from-rose-100 via-rose-50 to-pink-50 border-rose-200 dark:from-rose-500/20 dark:via-rose-500/[0.06] dark:to-transparent dark:border-rose-500/30",
    tile: "from-rose-500 to-pink-600 shadow-rose-500/30",
    num: "text-rose-700 dark:text-rose-300",
    label: "text-rose-700/80 dark:text-rose-300/80",
    bar: "from-rose-400 to-pink-600",
    glow: "bg-pink-300/50",
  },
  violet: {
    card: "from-violet-100 via-violet-50 to-purple-50 border-violet-200 dark:from-violet-500/20 dark:via-violet-500/[0.06] dark:to-transparent dark:border-violet-500/30",
    tile: "from-violet-500 to-purple-600 shadow-violet-500/30",
    num: "text-violet-700 dark:text-violet-300",
    label: "text-violet-700/80 dark:text-violet-300/80",
    bar: "from-violet-400 to-purple-600",
    glow: "bg-purple-300/50",
  },
};

// Compact page list: 1 … 4 5 6 … 23
export const pageList = (page, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, page - 1, page, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
};
