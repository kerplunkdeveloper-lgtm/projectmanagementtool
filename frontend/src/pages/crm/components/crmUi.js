// Shared look for the CRM pages (Leads, Follow-ups).

// Gradient stat-card themes
export const STAT_THEMES = {
  slate: {
    card: "from-slate-100 via-white to-white border-slate-300/70 dark:from-slate-400/15 dark:via-transparent dark:to-transparent dark:border-slate-400/30",
    tile: "from-slate-600 to-slate-900 shadow-slate-500/30",
    num: "text-slate-900 dark:text-white",
    label: "text-slate-600 dark:text-slate-300",
    bar: "from-slate-500 to-slate-800",
  },
  blue: {
    card: "from-blue-100 via-blue-50/40 to-white border-blue-200 dark:from-blue-500/20 dark:via-transparent dark:to-transparent dark:border-blue-500/30",
    tile: "from-blue-500 to-indigo-600 shadow-blue-500/30",
    num: "text-blue-700 dark:text-blue-300",
    label: "text-blue-700/80 dark:text-blue-300/80",
    bar: "from-blue-400 to-indigo-600",
  },
  amber: {
    card: "from-amber-100 via-orange-50/40 to-white border-amber-200 dark:from-amber-500/20 dark:via-transparent dark:to-transparent dark:border-amber-500/30",
    tile: "from-amber-400 to-orange-500 shadow-amber-500/30",
    num: "text-amber-700 dark:text-amber-300",
    label: "text-amber-700/80 dark:text-amber-300/80",
    bar: "from-amber-400 to-orange-500",
  },
  emerald: {
    card: "from-emerald-100 via-emerald-50/40 to-white border-emerald-200 dark:from-emerald-500/20 dark:via-transparent dark:to-transparent dark:border-emerald-500/30",
    tile: "from-emerald-500 to-green-600 shadow-emerald-500/30",
    num: "text-emerald-700 dark:text-emerald-300",
    label: "text-emerald-700/80 dark:text-emerald-300/80",
    bar: "from-emerald-400 to-green-600",
  },
  teal: {
    card: "from-teal-100 via-cyan-50/40 to-white border-teal-200 dark:from-teal-500/20 dark:via-transparent dark:to-transparent dark:border-teal-500/30",
    tile: "from-teal-500 to-cyan-600 shadow-teal-500/30",
    num: "text-teal-700 dark:text-teal-300",
    label: "text-teal-700/80 dark:text-teal-300/80",
    bar: "from-teal-400 to-cyan-600",
  },
  rose: {
    card: "from-rose-100 via-rose-50/40 to-white border-rose-200 dark:from-rose-500/20 dark:via-transparent dark:to-transparent dark:border-rose-500/30",
    tile: "from-rose-500 to-pink-600 shadow-rose-500/30",
    num: "text-rose-700 dark:text-rose-300",
    label: "text-rose-700/80 dark:text-rose-300/80",
    bar: "from-rose-400 to-pink-600",
  },
  violet: {
    card: "from-violet-100 via-violet-50/40 to-white border-violet-200 dark:from-violet-500/20 dark:via-transparent dark:to-transparent dark:border-violet-500/30",
    tile: "from-violet-500 to-purple-600 shadow-violet-500/30",
    num: "text-violet-700 dark:text-violet-300",
    label: "text-violet-700/80 dark:text-violet-300/80",
    bar: "from-violet-400 to-purple-600",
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
