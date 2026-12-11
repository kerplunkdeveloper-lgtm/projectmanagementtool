import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuCalendarDays,
  LuCheck,
  LuClock,
  LuFilm,
  LuImage,
  LuImages,
  LuListChecks,
  LuPlus,
  LuTrash2,
  LuTriangleAlert,
} from "react-icons/lu";
import { shootApi } from "./shootApi";
import { apiError, fmtDate, fmtDateTime, isoToKey, timeRange } from "./shootUtils";

const CATEGORIES = [
  {
    key: "Photos",
    label: "Photos",
    icon: LuImage,
    card: "bg-emerald-50/80 dark:bg-[#0c1a17] border-emerald-200/90 dark:border-emerald-800/60",
    accent: "text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500",
  },
  {
    key: "Carousel",
    label: "Carousel",
    icon: LuImages,
    card: "bg-sky-50/80 dark:bg-[#0c1524] border-sky-200/90 dark:border-sky-800/60",
    accent: "text-sky-600 dark:text-sky-400",
    bar: "bg-sky-500",
  },
  {
    key: "Reels",
    label: "Reels",
    icon: LuFilm,
    card: "bg-purple-50/80 dark:bg-[#150d24] border-purple-200/90 dark:border-purple-800/60",
    accent: "text-purple-600 dark:text-purple-400",
    bar: "bg-purple-500",
  },
];

const detectHeading = (line) => {
  const clean = String(line || "").replace(/[:\-–—]+$/, "").trim().toLowerCase();
  if (clean === "photo" || clean === "photos") return "Photos";
  if (clean === "carousel" || clean === "carousels" || clean === "carasouel") return "Carousel";
  if (clean === "reel" || clean === "reels") return "Reels";
  return null;
};

const parsePoints = (text, defaultCategory = "Photos") => {
  let activeCategory = defaultCategory;
  const result = [];
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const heading = detectHeading(trimmed);
    if (heading) {
      activeCategory = heading;
      continue;
    }
    const clean = trimmed.replace(/^\s*(?:\d+\s*[.)\-:]|[-*\u2022\u25CF\u25AA>]+)\s*/, "").trim();
    if (clean) result.push({ category: activeCategory, text: clean.slice(0, 500), done: false, doneAt: null });
  }
  return result;
};

export function ShootChecklistPage({ mode = "non-commitment" }) {
  const isCommitment = mode === "commitment";
  const { id } = useParams();
  const [shoot, setShoot] = useState(null);
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState("Photos");
  const [singleTask, setSingleTask] = useState("");
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const fetcher = isCommitment ? shootApi.publicCommitment : shootApi.publicNonCommitment;
    fetcher(id)
      .then((res) => {
        if (!active) return;
        setShoot(res);
        const list = isCommitment ? res?.commitmentTasks : res?.nonCommitmentTasks;
        setItems(Array.isArray(list) ? list : []);
        setLastUpdated((isCommitment ? res?.commitmentUpdatedAt : res?.nonCommitmentUpdatedAt) || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(apiError(err, `Could not load ${isCommitment ? "commitment" : "non-commitment"} tasks`));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isCommitment]);

  const addSingle = () => {
    const clean = singleTask.trim().slice(0, 500);
    if (!clean) return;
    setItems((prev) => [...prev, { category, text: clean, done: false, doneAt: null }]);
    setSingleTask("");
  };

  const addBulk = () => {
    const added = parsePoints(bulkText, category);
    if (!added.length) return;
    setItems((prev) => [...prev, ...added]);
    setBulkText("");
    setBulkMode(false);
  };

  const toggleItem = (idx) => {
    setItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, done: !item.done, doneAt: item.done ? null : new Date().toISOString() }
          : item,
      ),
    );
  };

  const removeItem = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const updated = isCommitment
        ? await shootApi.savePublicCommitment(id, { commitmentTasks: items })
        : await shootApi.savePublicNonCommitment(id, { nonCommitmentTasks: items });
      setShoot(updated);
      const list = isCommitment ? updated?.commitmentTasks : updated?.nonCommitmentTasks;
      setItems(Array.isArray(list) ? list : []);
      setLastUpdated((isCommitment ? updated?.commitmentUpdatedAt : updated?.nonCommitmentUpdatedAt) || new Date().toISOString());
      toast.success(`${isCommitment ? "Commitment" : "Non-commitment"} tasks updated!`);
    } catch (err) {
      toast.error(apiError(err, `Failed to update ${isCommitment ? "commitment" : "non-commitment"} tasks`));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <span className="text-sm font-medium">Loading non-commitment tasks…</span>
        </div>
      </div>
    );
  }

  if (error || !shoot) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 text-center shadow-sm">
          <LuTriangleAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">Unable to load shoot</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{error || "Shoot not found"}</p>
        </div>
      </div>
    );
  }

  const doneCount = items.filter((item) => item.done).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28 sm:pb-12">
      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-xl px-4 pt-5 sm:pt-8 flex flex-col gap-4">
        {/* Header Card */}
        <header className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: shoot.client?.color || "#6366f1" }}
                />
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
                  {shoot.client?.companyName || "Client Shoot"} · {isCommitment ? "Commitment" : "Non-Commitment"}
                </span>
              </div>
              <h1 className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {shoot.title || (isCommitment ? "Commitment Tasks" : "Non-Commitment Tasks")}
              </h1>
            </div>
            <div className="shrink-0 flex flex-col items-end gap-1">
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {doneCount}/{items.length} done
              </span>
              {shoot.assignedTo?.name && (
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 text-right">
                  Lead: {shoot.assignedTo.name}
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            {shoot.schedule?.shootDate && (
              <span className="inline-flex items-center gap-1.5">
                <LuCalendarDays className="h-3.5 w-3.5" />
                {fmtDate(isoToKey(shoot.schedule.shootDate), { weekday: true })}
              </span>
            )}
            {(shoot.schedule?.startTime || shoot.schedule?.endTime) && (
              <span className="inline-flex items-center gap-1.5">
                <LuClock className="h-3.5 w-3.5" />
                {timeRange(shoot.schedule)}
              </span>
            )}
          </div>

          {lastUpdated && (
            <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <LuCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Last updated: {fmtDateTime(lastUpdated)}</span>
            </div>
          )}
        </header>

        {/* Category Color Summary Cards (Posts: Photos + Carousel, and Reels) */}
        {(() => {
          const photosGroup = items.filter((item) => (item.category || "") === "Photos");
          const carouselGroup = items.filter((item) => (item.category || "") === "Carousel");
          const reelsGroup = items.filter((item) => (item.category || "") === "Reels");

          const photosDone = photosGroup.filter((i) => i.done).length;
          const carouselDone = carouselGroup.filter((i) => i.done).length;
          const postsTotal = photosGroup.length + carouselGroup.length;
          const postsDone = photosDone + carouselDone;
          const postsPct = postsTotal ? Math.round((postsDone / postsTotal) * 100) : 0;

          const reelsTotal = reelsGroup.length;
          const reelsDone = reelsGroup.filter((i) => i.done).length;
          const reelsPct = reelsTotal ? Math.round((reelsDone / reelsTotal) * 100) : 0;

          return (
            <section className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border p-3 flex flex-col gap-1.5 shadow-sm bg-emerald-50/80 dark:bg-[#0c1a17] border-emerald-200/90 dark:border-emerald-800/60">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <LuImages className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Posts · Photos &amp; Carousel</span>
                </div>
                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="text-xl font-black leading-none text-emerald-600 dark:text-emerald-400">{postsDone}</span>
                  <span className="text-xs font-semibold text-slate-400">/ {postsTotal}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                  <div className="h-full rounded-full transition-all duration-300 bg-emerald-500" style={{ width: `${postsPct}%` }} />
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  <span>Photos: <strong className="text-slate-700 dark:text-slate-200">{photosDone}/{photosGroup.length}</strong></span>
                  <span>Carousel: <strong className="text-slate-700 dark:text-slate-200">{carouselDone}/{carouselGroup.length}</strong></span>
                </div>
              </div>

              <div className="rounded-2xl border p-3 flex flex-col gap-1.5 shadow-sm bg-purple-50/80 dark:bg-[#150d24] border-purple-200/90 dark:border-purple-800/60">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  <LuFilm className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Reels</span>
                </div>
                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="text-xl font-black leading-none text-purple-600 dark:text-purple-400">{reelsDone}</span>
                  <span className="text-xs font-semibold text-slate-400">/ {reelsTotal}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                  <div className="h-full rounded-full transition-all duration-300 bg-purple-500" style={{ width: `${reelsPct}%` }} />
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {reelsTotal} entered · {reelsDone} done
                </div>
              </div>
            </section>
          );
        })()}

        {/* Step 1: Add Task */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                1
              </span>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Add Tasks</h2>
            </div>
            <button
              type="button"
              onClick={() => setBulkMode((v) => !v)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {bulkMode ? "Single task" : "Paste multiple"}
            </button>
          </div>

          {/* Category Heading Selector */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    category === cat.key
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          {!bulkMode ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={singleTask}
                maxLength={500}
                placeholder={`Type a ${category} step point…`}
                onChange={(e) => setSingleTask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSingle();
                  }
                }}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={addSingle}
                disabled={!singleTask.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-4 text-xs font-bold text-white active:scale-95 transition"
              >
                <LuPlus className="h-4 w-4" />
                Add
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <textarea
                rows={4}
                value={bulkText}
                placeholder="Paste or type multiple tasks — one per line"
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={addBulk}
                  disabled={!bulkText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-4 py-2 text-xs font-bold text-white active:scale-95 transition"
                >
                  <LuPlus className="h-4 w-4" />
                  Add Points
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Step 2: Step-by-Step Checklist */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                2
              </span>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Step-by-Step Checklist</h2>
            </div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">{pct}%</span>
          </div>

          {items.length > 0 && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}

          {items.length > 0 ? (
            <div className="flex flex-col gap-3">
              {[...CATEGORIES, { key: "", label: "General", icon: LuListChecks }].map((cat) => {
                const group = items
                  .map((item, idx) => ({ item, idx }))
                  .filter(({ item }) => (item.category || "") === cat.key);
                if (!group.length) return null;
                const Icon = cat.icon;
                const groupDone = group.filter(({ item }) => item.done).length;
                return (
                  <div key={cat.key || "general"} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <Icon className="h-3.5 w-3.5 text-indigo-500" />
                        {cat.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {groupDone}/{group.length}
                      </span>
                    </div>
                    <ol className="flex flex-col gap-2">
                      {group.map(({ item, idx }, stepIdx) => (
                        <li
                          key={`${idx}-${item.text}`}
                          className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                            item.done
                              ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              item.done
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {item.done ? <LuCheck className="h-3.5 w-3.5" /> : stepIdx + 1}
                          </span>

                          <label className="min-w-0 flex-1 flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => toggleItem(idx)}
                              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-emerald-600 cursor-pointer"
                            />
                            <div className="min-w-0 flex-1">
                              <span
                                className={`block text-sm break-words leading-snug ${
                                  item.done
                                    ? "line-through text-slate-400 dark:text-slate-500"
                                    : "font-medium text-slate-800 dark:text-slate-100"
                                }`}
                              >
                                {item.text}
                              </span>
                              {item.done && (
                                <span className="mt-1 block text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                  Completed {item.doneAt ? `· ${fmtDateTime(item.doneAt)}` : ""}
                                </span>
                              )}
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            aria-label={`Remove ${cat.label} step ${stepIdx + 1}`}
                            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <LuTrash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 text-center">
              <LuListChecks className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No tasks yet — add your first task in Step 1 above.</p>
            </div>
          )}
        </section>

        {/* Submit Button */}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-4 py-3 sm:static sm:border-0 sm:bg-transparent sm:p-0">
          <div className="mx-auto max-w-xl">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 active:scale-[0.99] transition flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Updating Tasks…
                </>
              ) : (
                <>
                  <LuCheck className="h-4 w-4" />
                  {isCommitment ? "Submit Commitment" : "Submit Non-Commitment"}
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function ShootNonCommitmentPage() {
  return <ShootChecklistPage mode="non-commitment" />;
}
