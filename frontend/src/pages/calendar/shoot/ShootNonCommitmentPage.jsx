import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LuCalendarDays,
  LuCheck,
  LuClock,
  LuExternalLink,
  LuFileText,
  LuFilm,
  LuHeart,
  LuImage,
  LuImages,
  LuListChecks,
  LuMapPin,
  LuPencil,
  LuPlus,
  LuTriangleAlert,
  LuUser,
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

const parsePoints = (text, defaultCategory = "Photos", extra = false) => {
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
    if (clean) result.push({ category: activeCategory, text: clean.slice(0, 500), done: false, doneAt: null, extra });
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
  const [openReasonIdx, setOpenReasonIdx] = useState(null);
  const [thanksOpen, setThanksOpen] = useState(false);
  const baseJsonRef = useRef(null); // last version known to the server
  const [, setDraftSavedAt] = useState(null);
  const draftKey = `shoot-draft:${isCommitment ? "commitment" : "non-commitment"}:${id}`;
  const submittedKey = `shoot-submitted:${isCommitment ? "commitment" : "non-commitment"}:${id}`;

  // The QR form is always light, whatever theme the app uses.
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    const previousScheme = root.style.colorScheme;
    const force = () => {
      if (root.classList.contains("dark")) root.classList.remove("dark");
    };
    force();
    root.style.colorScheme = "light";
    const observer = new MutationObserver(force);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      root.style.colorScheme = previousScheme;
      if (hadDark) root.classList.add("dark");
    };
  }, []);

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
        const serverUpdatedAt = (isCommitment ? res?.commitmentUpdatedAt : res?.nonCommitmentUpdatedAt) || null;
        baseJsonRef.current = JSON.stringify(Array.isArray(list) ? list : []);
        let restored = null;
        try {
          const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
          // Only use a draft that was started from the current saved version
          if (draft && Array.isArray(draft.items) && (draft.base || null) === serverUpdatedAt) restored = draft;
          else if (draft) localStorage.removeItem(draftKey);
        } catch {
          /* ignore broken draft */
        }
        setItems(restored ? restored.items : Array.isArray(list) ? list : []);
        if (restored) {
          setDraftSavedAt(restored.savedAt || null);
          toast("Your saved draft was restored", { icon: "📝" });
        }
        setLastUpdated(serverUpdatedAt);
        // Already submitted from this device (and nothing edited since): keep the thank-you screen up
        try {
          if (!restored && serverUpdatedAt && localStorage.getItem(submittedKey) === String(serverUpdatedAt)) {
            setThanksOpen(true);
          }
        } catch {
          /* ignore */
        }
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
  }, [id, isCommitment, draftKey, submittedKey]);

  const addSingle = () => {
    const clean = singleTask.trim().slice(0, 500);
    if (!clean) return;
    setItems((prev) => [...prev, { category, text: clean, done: false, doneAt: null, extra: isCommitment }]);
    setSingleTask("");
  };

  const addBulk = () => {
    const added = parsePoints(bulkText, category, isCommitment);
    if (!added.length) return;
    setItems((prev) => [...prev, ...added]);
    setBulkText("");
    setBulkMode(false);
  };

  const toggleItem = (idx) => {
    setItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              done: !item.done,
              doneAt: item.done ? null : new Date().toISOString(),
              doneBy: item.done ? "" : shoot?.assignedTo?.name || "",
              pendingReason: !item.done ? "" : item.pendingReason || "",
            }
          : item,
      ),
    );
    if (openReasonIdx === idx) setOpenReasonIdx(null);
  };

  const updatePendingReason = (idx, reason) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, pendingReason: reason.slice(0, 300) } : item)),
    );
  };

  // Auto-save a draft on this device whenever the list differs from the saved version
  useEffect(() => {
    if (loading || !shoot || baseJsonRef.current === null) return undefined;
    const timer = setTimeout(() => {
      try {
        if (JSON.stringify(items) === baseJsonRef.current) {
          localStorage.removeItem(draftKey);
          setDraftSavedAt(null);
          return;
        }
        const savedAt = new Date().toISOString();
        localStorage.setItem(draftKey, JSON.stringify({ items, savedAt, base: lastUpdated || null }));
        setDraftSavedAt(savedAt);
      } catch {
        /* storage unavailable — manual button still reports errors */
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [items, loading, shoot, draftKey, lastUpdated]);

  // Live sync: push every tick / pending reason to the server right away (no need to press Submit),
  // so the Shoot Calendar updates in real time. Submit remains the final confirmation.
  useEffect(() => {
    if (loading || !shoot || baseJsonRef.current === null || items.length === 0) return undefined;
    if (JSON.stringify(items) === baseJsonRef.current) return undefined;
    const snapshot = items;
    const timer = setTimeout(async () => {
      try {
        if (isCommitment) await shootApi.savePublicCommitment(id, { commitmentTasks: snapshot });
        else await shootApi.savePublicNonCommitment(id, { nonCommitmentTasks: snapshot });
        baseJsonRef.current = JSON.stringify(snapshot);
      } catch {
        /* offline / server error: the draft + Submit button still work */
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [items, loading, shoot, id, isCommitment]);

  // Pull changes made elsewhere (e.g. a deliverable un-ticked in the Shoot Calendar) every few seconds
  // and when the tab comes back into view. Never overwrites edits that are not saved yet.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    if (loading || !shoot) return undefined;
    let stopped = false;
    const fetcher = isCommitment ? shootApi.publicCommitment : shootApi.publicNonCommitment;
    const pull = async () => {
      if (document.hidden) return;
      try {
        const fresh = await fetcher(id);
        if (stopped || !fresh) return;
        const list = Array.isArray(isCommitment ? fresh.commitmentTasks : fresh.nonCommitmentTasks)
          ? isCommitment
            ? fresh.commitmentTasks
            : fresh.nonCommitmentTasks
          : [];
        const serverJson = JSON.stringify(list);
        const hasLocalEdits = JSON.stringify(itemsRef.current) !== baseJsonRef.current;
        if (serverJson === baseJsonRef.current || hasLocalEdits) return;
        baseJsonRef.current = serverJson;
        setItems(list);
        setShoot(fresh);
        setLastUpdated((isCommitment ? fresh.commitmentUpdatedAt : fresh.nonCommitmentUpdatedAt) || null);
        setThanksOpen(false);
      } catch {
        /* offline: try again on the next tick */
      }
    };
    const timer = setInterval(pull, 4000);
    document.addEventListener("visibilitychange", pull);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [loading, shoot, id, isCommitment]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const unresolved = items.filter((item) => !item.done && !String(item.pendingReason || "").trim()).length;
    if (saving || items.length === 0 || unresolved > 0) return;
    setSaving(true);
    try {
      const updated = isCommitment
        ? await shootApi.savePublicCommitment(id, { commitmentTasks: items, finalSubmit: true })
        : await shootApi.savePublicNonCommitment(id, { nonCommitmentTasks: items, finalSubmit: true });
      setShoot(updated);
      const list = isCommitment ? updated?.commitmentTasks : updated?.nonCommitmentTasks;
      setItems(Array.isArray(list) ? list : []);
      const submittedAt =
        (isCommitment ? updated?.commitmentUpdatedAt : updated?.nonCommitmentUpdatedAt) || new Date().toISOString();
      setLastUpdated(submittedAt);
      try {
        localStorage.setItem(submittedKey, String(submittedAt));
        localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      setDraftSavedAt(null);
      baseJsonRef.current = JSON.stringify(Array.isArray(list) ? list : []);
      setThanksOpen(true);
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
  const clientTargets = {
    Photos: Number(shoot.client?.posts) || 0,
    Carousel: Number(shoot.client?.posts) || 0,
    Reels: Number(shoot.client?.reels) || 0,
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28 sm:pb-12">
      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-xl px-4 pt-5 sm:pt-8 flex flex-col gap-4">
        {/* Header Card */}
        <header className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: shoot.client?.color || "#6366f1" }} />
                <span className="truncate">{shoot.client?.companyName || "Client Shoot"}</span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="shrink-0 text-indigo-600 dark:text-indigo-400">{isCommitment ? "Commitment" : "Non-commitment"}</span>
              </p>
              <h1 className="mt-1 text-lg font-bold leading-snug text-slate-900 dark:text-white">
                {shoot.title || (isCommitment ? "Commitment tasks" : "Non-commitment tasks")}
              </h1>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                items.length && doneCount === items.length
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
              }`}
            >
              <LuCheck className="h-3.5 w-3.5" />
              {doneCount}/{items.length}
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            {shoot.schedule?.shootDate && (
              <span className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2">
                <LuCalendarDays className="h-4 w-4 shrink-0 text-indigo-500" />
                <span className="truncate">{fmtDate(isoToKey(shoot.schedule.shootDate), { weekday: true, year: false })}</span>
              </span>
            )}
            {(shoot.schedule?.startTime || shoot.schedule?.endTime) && (
              <span className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2">
                <LuClock className="h-4 w-4 shrink-0 text-indigo-500" />
                <span className="truncate">{timeRange(shoot.schedule)}</span>
              </span>
            )}
            {shoot.assignedTo?.name && (
              <span className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2" title="Lead cinematographer">
                <LuUser className="h-4 w-4 shrink-0 text-indigo-500" />
                <span className="truncate">{shoot.assignedTo.name}</span>
              </span>
            )}
            {shoot.briefLink && (
              <a
                href={shoot.briefLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 font-semibold text-indigo-700 dark:text-indigo-300"
              >
                <LuFileText className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">Brief</span>
                <LuExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </a>
            )}
            {shoot.location || shoot.mapsLink ? (
              <a
                href={shoot.mapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shoot.location)}`}
                target="_blank"
                rel="noreferrer"
                className="col-span-2 flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2"
              >
                <LuMapPin className="h-4 w-4 shrink-0 text-rose-500" />
                <span className="min-w-0 flex-1 truncate">{shoot.location || "Open map"}</span>
                <LuExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </a>
            ) : null}
          </div>

          {lastUpdated && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              <LuCheck className="h-3 w-3 shrink-0 text-emerald-500" />
              Updated {fmtDateTime(lastUpdated)}
            </p>
          )}
        </header>

        {/* Category Color Summary Cards (Photos, Carousel, Reels) */}
        {(() => {
          return (
            <section className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const group = items.filter((item) => (item.category || "") === cat.key);
                const extras = isCommitment ? group.filter((item) => item.extra) : [];
                const regular = group.filter((item) => !extras.includes(item));
                const total = regular.length;
                const done = regular.filter((item) => item.done).length;
                const groupPct = total ? Math.round((done / total) * 100) : 0;
                const extraDone = extras.filter((item) => item.done).length;
                const baseCount = total;
                return (
                  <div key={cat.key} className={`rounded-2xl border p-2.5 sm:p-3 flex flex-col gap-2 shadow-sm min-w-0 ${cat.card}`}>
                    <div className={`flex items-center gap-1.5 min-w-0 ${cat.accent}`}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/80 dark:bg-white/10">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate text-[11px] font-bold tracking-wide">{cat.label}</span>
                    </div>
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className={`text-2xl font-black leading-none ${cat.accent}`}>{done}</span>
                      <span className="text-xs font-semibold text-slate-400">/ {total}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                      <div className={`h-full rounded-full transition-all duration-300 ${cat.bar}`} style={{ width: `${groupPct}%` }} />
                    </div>
                    {isCommitment ? (
                      clientTargets[cat.key] > 0 && (
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-tight">
                        <span className="text-slate-500 dark:text-slate-400">Target</span>
                        <span className={`rounded-full bg-white/80 dark:bg-white/10 px-1.5 py-0.5 tabular-nums ${cat.accent}`}>
                          {baseCount}/{clientTargets[cat.key]}
                        </span>
                      </div>
                      )
                    ) : (
                      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                        {total} added
                      </div>
                    )}
                    {extras.length > 0 && (
                      <div className="flex items-center justify-between gap-1 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 px-2 py-1 text-[10px] font-semibold leading-tight text-amber-800 dark:text-amber-300">
                        <span>+ Extra</span>
                        <span className="tabular-nums">{extraDone}/{extras.length}</span>
                      </div>
                    )}
                  </div>
                );
              })}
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
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition ${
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
            <div className="flex flex-col gap-2 min-[400px]:flex-row min-[400px]:items-center">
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
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-4 text-xs font-bold text-white active:scale-95 transition"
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
                          className={`rounded-xl border transition ${
                            item.done
                              ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                          }`}
                        >
                          <div className="flex items-stretch">
                            {/* Big tap target: tick + text */}
                            <button
                              type="button"
                              onClick={() => toggleItem(idx)}
                              aria-pressed={item.done}
                              aria-label={`Mark ${cat.label} step ${stepIdx + 1} ${item.done ? "not done" : "completed"}`}
                              className="flex min-w-0 flex-1 items-start gap-3 p-3 text-left active:bg-black/5 dark:active:bg-white/5 rounded-l-xl"
                            >
                              <span
                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition ${
                                  item.done
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent"
                                }`}
                              >
                                <LuCheck className="h-4 w-4" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={`block text-[15px] break-words leading-snug ${
                                    item.done
                                      ? "line-through text-slate-400 dark:text-slate-500"
                                      : "font-medium text-slate-800 dark:text-slate-100"
                                  }`}
                                >
                                  {item.text}
                                </span>
                                {isCommitment && item.extra && (
                                  <span className="mt-1 inline-block rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                                    Extra
                                  </span>
                                )}
                                {item.done && item.doneAt && (
                                  <span className="mt-0.5 block text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                    Done{item.doneBy ? ` by ${item.doneBy}` : ""} · {fmtDateTime(item.doneAt)}
                                  </span>
                                )}
                              </span>
                            </button>
                          </div>

                          {!item.done && (
                            <div className="px-3 pb-3 -mt-1">
                              {openReasonIdx === idx ? (
                                <div className="flex items-center gap-2 pl-10">
                                  <input
                                    type="text"
                                    value={item.pendingReason || ""}
                                    maxLength={300}
                                    autoFocus
                                    placeholder="Why pending?"
                                    onChange={(e) => updatePendingReason(idx, e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        setOpenReasonIdx(null);
                                      }
                                    }}
                                    className="h-10 min-w-0 flex-1 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setOpenReasonIdx(null)}
                                    className="h-10 shrink-0 rounded-lg bg-amber-600 active:bg-amber-700 px-3 text-xs font-bold text-white"
                                  >
                                    Save
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setOpenReasonIdx(idx)}
                                  className={`ml-10 inline-flex max-w-[calc(100%-2.5rem)] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-left ${
                                    item.pendingReason
                                      ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                                      : "border border-dashed border-amber-400 text-amber-700 dark:text-amber-300"
                                  }`}
                                >
                                  {item.pendingReason ? (
                                    <span className="break-words">Pending: {item.pendingReason}</span>
                                  ) : (
                                    <>
                                      <LuPlus className="h-3.5 w-3.5 shrink-0" /> Add pending reason
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          )}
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
        {(() => {
          const unresolvedCount = items.filter((item) => !item.done && !String(item.pendingReason || "").trim()).length;
          const canSubmit = items.length > 0 && unresolvedCount === 0;
          return (
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-4 py-3 sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto max-w-xl flex flex-col gap-1.5">
                {!canSubmit && (
                  <p className="text-center text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {items.length === 0
                      ? "Add at least one task before submitting"
                      : `${unresolvedCount} pending — check or add a pending reason to submit`}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!canSubmit || saving}
                  className="w-full rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 active:scale-[0.99] transition flex items-center justify-center gap-2"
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
          );
        })()}
      </form>

      {thanksOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="thanks-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60">
              <LuCheck className="h-8 w-8 text-emerald-600" />
            </div>
            <h2 id="thanks-title" className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
              Thank you for submitting!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Your {isCommitment ? "commitment" : "non-commitment"} update has been received. We truly appreciate your
              dedication and the great work you put into every shoot.
            </p>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-base font-bold text-indigo-600 dark:text-indigo-400">
              Happy Journey <LuHeart className="h-4 w-4 fill-current" />
            </p>
            <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">Stay safe and take care.</p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(submittedKey);
                } catch {
                  /* ignore */
                }
                setThanksOpen(false);
              }}
              className="mt-5 w-full rounded-2xl border border-slate-300 dark:border-slate-700 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200 active:scale-[0.99] transition inline-flex items-center justify-center gap-2"
            >
              <LuPencil className="h-4 w-4" />
              Edit
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ShootNonCommitmentPage() {
  return <ShootChecklistPage mode="non-commitment" />;
}
