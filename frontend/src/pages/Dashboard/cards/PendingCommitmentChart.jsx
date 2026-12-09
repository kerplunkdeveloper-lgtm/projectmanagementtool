import { memo, useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { Bar, Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import { format, isSameMonth, addMonths, subMonths } from "date-fns";
import {
  FiBarChart2,
  FiChevronLeft,
  FiChevronRight,
  FiImage,
  FiFilm,
  FiClock,
  FiRefreshCw,
  FiUsers,
} from "react-icons/fi";
import { useTheme } from "../../../context/ThemeContext";
import {
  computeAllClientsCommitments,
  isTaskReel,
  isTaskStory,
} from "../../../utils/smCommitmentUtils";
import {
  monthCacheKey,
  readCachedMonth,
  fetchContentCalendarMonth,
} from "../../../utils/contentCalendarMonthCache";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

// Same "done" rule as the commitment utils: these no longer count as pending.
const DONE_STATUSES = new Set(["completed", "live", "published", "published live"]);
const isDone = (t) => DONE_STATUSES.has((t.status || "").trim().toLowerCase());

const EMPTY_LIST = [];
const EXCLUDED_TYPES = new Set(["others task", "other", "seo", "website", "shoot"]);

const TYPE_META = {
  posts: { label: "Posts", color: "#6366f1", soft: "rgba(99,102,241,0.14)", Icon: FiImage },
  reels: { label: "Reels", color: "#ec4899", soft: "rgba(236,72,153,0.14)", Icon: FiFilm },
  story: { label: "Stories", color: "#f59e0b", soft: "rgba(245,158,11,0.16)", Icon: FiClock },
};

const bucketOf = (contentType) =>
  isTaskReel(contentType) ? "reels" : isTaskStory(contentType) ? "story" : "posts";

const useIsDark = () => {
  const { theme } = useTheme();
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, [theme]);
  return isDark;
};

// Draws the total pending count in the middle of the doughnut.
const centerTextPlugin = {
  id: "pccCenterText",
  afterDraw(chart, _args, opts) {
    if (!opts?.text) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const x = (chartArea.left + chartArea.right) / 2;
    const y = (chartArea.top + chartArea.bottom) / 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = opts.color;
    ctx.font = "900 18px Inter, system-ui, sans-serif";
    ctx.fillText(opts.text, x, y - 6);
    ctx.fillStyle = opts.subColor;
    ctx.font = "700 8px Inter, system-ui, sans-serif";
    ctx.fillText(opts.subText || "", x, y + 10);
    ctx.restore();
  },
};

const PendingCommitmentChart = () => {
  const isDark = useIsDark();
  const currentUser = useSelector((state) => state.auth?.user);
  const clientsFromStore = useSelector((state) => state.clients?.clients || []);
  const usersFromStore = useSelector((state) => state.users?.users || []);

  const currentUserId = String(currentUser?._id || currentUser?.id || "anon");
  const [selectedMonthDate, setSelectedMonthDate] = useState(new Date());
  const [selectedClient, setSelectedClient] = useState("all");
  const monthKey = monthCacheKey(selectedMonthDate, currentUserId);
  // Result of the latest finished request: { key, tick, list }
  const [fetched, setFetched] = useState({ key: null, tick: -1, list: [] });
  const [refreshTick, setRefreshTick] = useState(0);

  // Cached data paints instantly; the request below refreshes it in the background.
  const cachedList = readCachedMonth(monthKey);
  const rawTasks = useMemo(
    () => (fetched.key === monthKey ? fetched.list : cachedList || EMPTY_LIST),
    [fetched, monthKey, cachedList]
  );
  const loading = fetched.key !== monthKey && !cachedList;
  const fetching = fetched.key !== monthKey || fetched.tick !== refreshTick;

  useEffect(() => {
    let cancelled = false;
    fetchContentCalendarMonth(selectedMonthDate, currentUserId)
      .then((list) => {
        if (!cancelled) setFetched({ key: monthKey, tick: refreshTick, list });
      })
      .catch((error) => {
        console.error("Failed to load pending commitments:", error);
        if (!cancelled) {
          setFetched((prev) => ({
            key: monthKey,
            tick: refreshTick,
            list: prev.key === monthKey ? prev.list : readCachedMonth(monthKey) || [],
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMonthDate, currentUserId, monthKey, refreshTick]);

  // Active clients that actually have Posts / Reels / Stories committed
  const committedClients = useMemo(
    () =>
      (clientsFromStore || [])
        .filter((c) => (c.status || "Active").toLowerCase() !== "inactive")
        .filter(
          (c) => (Number(c.posts) || 0) + (Number(c.reels) || 0) + (Number(c.story) || 0) > 0
        )
        .sort((a, b) => (a.companyName || "").localeCompare(b.companyName || "")),
    [clientsFromStore]
  );

  const selectedClientObj = useMemo(
    () => committedClients.find((c) => String(c._id) === selectedClient) || null,
    [committedClients, selectedClient]
  );

  // Commitment tasks of the selected month (+ client filter)
  const monthTasks = useMemo(() => {
    const clientId = selectedClientObj ? String(selectedClientObj._id) : null;
    const clientName = (selectedClientObj?.companyName || "").trim().toLowerCase();
    return rawTasks.filter((t) => {
      if (t.commitment === false) return false;
      if (EXCLUDED_TYPES.has((t.contentType || "").trim().toLowerCase())) return false;
      if (t.client && typeof t.client === "object" && (t.client.status || "").toLowerCase() === "inactive") {
        return false;
      }
      const dateStr = t.publishDate || t.dueDate;
      if (!dateStr) return false;
      const d = new Date(dateStr);
      if (isNaN(d.getTime()) || !isSameMonth(d, selectedMonthDate)) return false;
      if (clientId) {
        const tId = (t.client?._id || t.client)?.toString();
        const tName = (t.clientName || t.client?.companyName || "").trim().toLowerCase();
        if (tId !== clientId && tName !== clientName) return false;
      }
      return true;
    });
  }, [rawTasks, selectedMonthDate, selectedClientObj]);

  // Committed vs published per type (client commitment numbers)
  const summary = useMemo(() => {
    const clients = selectedClientObj ? [selectedClientObj] : committedClients;
    return computeAllClientsCommitments(
      clients,
      monthTasks,
      selectedMonthDate.getMonth() + 1,
      selectedMonthDate.getFullYear(),
      true
    );
  }, [committedClients, selectedClientObj, monthTasks, selectedMonthDate]);

  const typeStats = useMemo(() => {
    const make = (committed, published) => ({
      committed,
      published,
      pending: Math.max(0, committed - published),
      pct: committed > 0 ? Math.min(100, Math.round((published / committed) * 100)) : 0,
    });
    return {
      posts: make(summary.totalPostsCommitted, summary.totalPostsPublished),
      reels: make(summary.totalReelsCommitted, summary.totalReelsPublished),
      story: make(summary.totalStoriesCommitted, summary.totalStoriesPublished),
    };
  }, [summary]);

  const totalPending = typeStats.posts.pending + typeStats.reels.pending + typeStats.story.pending;
  const totalCommitted =
    typeStats.posts.committed + typeStats.reels.committed + typeStats.story.committed;
  const overallPct = summary.deliverablesProgressPct;

  // Pending (not yet published) commitment tasks grouped by the user who created them
  const usersById = useMemo(() => {
    const map = new Map();
    (usersFromStore || []).forEach((u) => {
      if (u._id) map.set(String(u._id), u);
      if (u.id) map.set(String(u.id), u);
    });
    return map;
  }, [usersFromStore]);

  const creatorRows = useMemo(() => {
    const map = new Map();
    monthTasks.forEach((t) => {
      if (isDone(t)) return;
      const cId = (t.createdBy?._id || t.createdBy)?.toString();
      const name =
        (typeof t.createdBy === "object" && t.createdBy?.name) ||
        (cId && usersById.get(cId)?.name) ||
        t.createdByName ||
        "Unknown";
      const key = name.trim().toLowerCase();
      if (!map.has(key)) map.set(key, { name: name.trim(), posts: 0, reels: 0, story: 0, total: 0 });
      const row = map.get(key);
      row[bucketOf(t.contentType)] += 1;
      row.total += 1;
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [monthTasks, usersById]);

  // ─── Chart config ─────────────────────────────────────────────────────────
  const textColor = isDark ? "#cbd5e1" : "#334155";
  const mutedColor = isDark ? "#64748b" : "#94a3b8";
  const gridColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.06)";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    titleColor: isDark ? "#f8fafc" : "#0f172a",
    bodyColor: isDark ? "#cbd5e1" : "#334155",
    borderColor: isDark ? "#223149" : "#e2e8f0",
    borderWidth: 1,
    padding: 10,
    cornerRadius: 10,
    boxPadding: 4,
    usePointStyle: true,
    titleFont: { weight: "800", size: 12 },
    bodyFont: { weight: "600", size: 11 },
  };

  const doughnutData = useMemo(
    () => ({
      labels: ["Posts", "Reels", "Stories"],
      datasets: [
        {
          data:
            totalPending > 0
              ? [typeStats.posts.pending, typeStats.reels.pending, typeStats.story.pending]
              : [1],
          backgroundColor:
            totalPending > 0
              ? [TYPE_META.posts.color, TYPE_META.reels.color, TYPE_META.story.color]
              : [isDark ? "#1e293b" : "#e2e8f0"],
          borderColor: isDark ? "#0f172a" : "#ffffff",
          borderWidth: 3,
          hoverOffset: totalPending > 0 ? 8 : 0,
          borderRadius: 6,
          spacing: totalPending > 0 ? 2 : 0,
        },
      ],
    }),
    [typeStats, totalPending, isDark]
  );

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "74%",
    layout: { padding: 6 },
    animation: { animateRotate: true, animateScale: true, duration: 1100, easing: "easeOutQuart" },
    plugins: {
      legend: { display: false },
      tooltip: { ...tooltipStyle, enabled: totalPending > 0 },
      pccCenterText: {
        text: String(totalPending),
        subText: "PENDING",
        color: isDark ? "#f8fafc" : "#0f172a",
        subColor: mutedColor,
      },
    },
  };

  const barData = useMemo(
    () => ({
      labels: creatorRows.map((r) => r.name),
      datasets: ["posts", "reels", "story"].map((k) => ({
        label: TYPE_META[k].label,
        data: creatorRows.map((r) => r[k]),
        backgroundColor: TYPE_META[k].color,
        hoverBackgroundColor: TYPE_META[k].color,
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 12,
      })),
    }),
    [creatorRows]
  );

  const barOptions = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 900,
      easing: "easeOutQuart",
      // Staggered entrance: each bar grows in slightly after the previous one
      delay: (ctx) =>
        ctx.type === "data" && ctx.mode === "default" ? ctx.dataIndex * 70 + ctx.datasetIndex * 140 : 0,
    },
    interaction: { mode: "index", intersect: false },
    scales: {
      x: {
        stacked: true,
        beginAtZero: true,
        ticks: { precision: 0, color: mutedColor, font: { size: 9.5, weight: "600" } },
        grid: { color: gridColor },
        border: { display: false },
      },
      y: {
        stacked: true,
        ticks: { color: textColor, font: { size: 10, weight: "600" } },
        grid: { display: false },
        border: { display: false },
      },
    },
    plugins: {
      legend: {
        position: "top",
        align: "end",
        labels: {
          color: textColor,
          usePointStyle: true,
          pointStyle: "rectRounded",
          boxWidth: 7,
          boxHeight: 7,
          padding: 12,
          font: { size: 9.5, weight: "600" },
        },
      },
      tooltip: {
        ...tooltipStyle,
        callbacks: {
          footer: (items) => `Total pending: ${items.reduce((s, i) => s + (i.raw || 0), 0)}`,
        },
      },
    },
  };

  const barHeight = Math.min(230, Math.max(140, creatorRows.length * 22 + 40));
  const isCurrentMonth = isSameMonth(selectedMonthDate, new Date());

  return (
    <div className="w-full sidebar-bg rounded-3xl border border-white/70 dark:border-[#223149] shadow-[0_10px_40px_-12px_rgba(15,23,42,0.12)] p-4 sm:p-5 flex flex-col gap-4">
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3.5 pb-4 border-b border-slate-900/[0.06] dark:border-white/10">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent text-white shadow-lg shadow-emerald-500/25 ring-4 ring-white/60 dark:ring-white/5 flex items-center justify-center shrink-0">
              <FiBarChart2 size={17} className="stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13px] sm:text-[14px] font-extrabold text-slate-900 dark:text-white tracking-tight">
                Pending Commitments
              </h2>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                Posts, Reels &amp; Stories yet to publish •{" "}
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {format(selectedMonthDate, "MMMM yyyy")}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            title="Refresh"
            className="p-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/80 shadow-sm text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-white/5 transition-all shrink-0"
          >
            <FiRefreshCw size={13} className={loading || fetching ? "animate-spin" : ""} />
          </button>
        </div>

        {/* Filters: month + client */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex items-center gap-1 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] shadow-sm p-1 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedMonthDate((d) => subMonths(d, 1))}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
              aria-label="Previous month"
            >
              <FiChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonthDate(new Date())}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold min-w-24 text-center transition-colors ${
                isCurrentMonth
                  ? "theme-bg-accent text-white shadow-md shadow-emerald-500/25"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
              title="Go to current month"
            >
              {format(selectedMonthDate, "MMM yyyy")}
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonthDate((d) => addMonths(d, 1))}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
              aria-label="Next month"
            >
              <FiChevronRight size={14} />
            </button>
          </div>
          <select
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="flex-1 min-w-0 px-4 py-2.5 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-[#0f1a2b] shadow-sm text-[11px] font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            <option value="all">All clients ({committedClients.length})</option>
            {committedClients.map((c) => (
              <option key={c._id} value={String(c._id)}>
                {c.companyName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="flex gap-4 items-center">
            <div className="skel w-28 h-28 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skel h-12 rounded-xl" />
              ))}
            </div>
          </div>
          <div className="skel h-48 rounded-xl" />
        </div>
      ) : (
        <>
          {/* ─── Doughnut + type tiles ─────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-5 items-center">
            <div className="relative h-36 w-full max-w-36 mx-auto">
              <Doughnut
                key={`d-${isDark}`}
                data={doughnutData}
                options={doughnutOptions}
                plugins={[centerTextPlugin]}
              />
            </div>
            <div className="space-y-2">
              {["posts", "reels", "story"].map((k) => {
                const meta = TYPE_META[k];
                const s = typeStats[k];
                return (
                  <div
                    key={k}
                    className="rounded-2xl border border-white/70 dark:border-white/5 px-3.5 py-2.5 shadow-sm"
                    style={{ background: `linear-gradient(135deg, ${meta.soft}, rgba(255,255,255,0.55))` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-7 h-7 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ background: meta.color, boxShadow: `0 6px 14px -4px ${meta.color}99` }}
                        >
                          <meta.Icon size={13} />
                        </span>
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-right leading-tight">
                        <span className="text-[16px] font-extrabold tracking-tight" style={{ color: meta.color }}>
                          {s.pending}
                        </span>
                        <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 ml-1">
                          pending
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="flex-1 h-2 rounded-full bg-white/80 dark:bg-white/10 overflow-hidden shadow-inner">
                        <div
                          className="h-full rounded-full transition-[width] duration-1000 ease-out"
                          style={{ width: `${s.pct}%`, background: meta.color }}
                        />
                      </div>
                      <span className="text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {s.published}/{s.committed} published
                      </span>
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1 pt-1">
                <span>
                  Overall {overallPct}% delivered
                </span>
                <span>{totalCommitted} committed</span>
              </div>
            </div>
          </div>

          {/* ─── Pending by creator ────────────────────────────── */}
          <div className="rounded-2xl border border-slate-200/60 dark:border-white/5 bg-white/70 dark:bg-white/[0.02] shadow-sm p-4 flex-1 flex flex-col min-h-0">
            <div className="flex items-center gap-2 mb-2">
              <FiUsers size={13} className="text-slate-500 dark:text-slate-400" />
              <h3 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                Pending by creator
              </h3>
              <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500">
                (not yet published)
              </span>
            </div>
            {creatorRows.length === 0 ? (
              <div className="flex-1 min-h-40 flex flex-col items-center justify-center text-center gap-1">
                <span className="text-2xl">🎉</span>
                <p className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300">
                  No pending content for this filter
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                  Everything planned this month is published.
                </p>
              </div>
            ) : (
              // Absolute inner box: the canvas fills the stretched space without
              // feeding its own size back into the layout (avoids resize loops).
              <div className="relative flex-1" style={{ minHeight: barHeight }}>
                <div className="absolute inset-0">
                <Bar
                  key={`b-${isDark}-${selectedClient}-${format(selectedMonthDate, "yyyy-MM")}`}
                  data={barData}
                  options={barOptions}
                />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default memo(PendingCommitmentChart);
