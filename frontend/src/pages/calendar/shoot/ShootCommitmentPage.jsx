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
  LuMinus,
  LuPlus,
  LuTrash2,
  LuTriangleAlert,
  LuX,
} from "react-icons/lu";
import { shootApi } from "./shootApi";
import { apiError, fmtDate, fmtDateTime, isoToKey, timeRange } from "./shootUtils";

const defaultPostRow = () => ({
  title: "",
  postType: "Photos",
  count: 1,
  carouselPhotos: [{ label: "" }, { label: "" }],
  done: false,
  doneAt: null,
});

const normalizeCommitment = (shoot) => {
  const raw = shoot?.commitmentDeliverables || {};
  const rawPosts = Array.isArray(raw.posts) && raw.posts.length > 0 ? raw.posts : [defaultPostRow()];
  const posts = rawPosts.map((p) => ({
    title: p?.title || "",
    postType: p?.postType === "Carousel" ? "Carousel" : "Photos",
    count: Number.isFinite(Number(p?.count)) ? Math.max(0, Number(p.count)) : 1,
    carouselPhotos:
      Array.isArray(p?.carouselPhotos) && p.carouselPhotos.length > 0
        ? p.carouselPhotos.map((ph) => ({ label: ph?.label || "" }))
        : [{ label: "" }, { label: "" }],
    done: Boolean(p?.done),
    doneAt: p?.doneAt || null,
  }));
  const rawReels = raw.reels || {};
  const reelsCount =
    rawReels.count !== undefined && rawReels.count !== null
      ? Math.max(0, Number(rawReels.count) || 0)
      : Math.max(0, Number(shoot?.plannedReels) || 0);
  return {
    posts,
    reels: {
      title: rawReels.title || "",
      count: reelsCount,
      done: Boolean(rawReels.done),
      doneAt: rawReels.doneAt || null,
    },
    updatedAt: raw.updatedAt || null,
  };
};

export default function ShootCommitmentPage() {
  const { id } = useParams();
  const [shoot, setShoot] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSubmittedAt, setJustSubmittedAt] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    shootApi
      .publicCommitment(id)
      .then((res) => {
        if (!active) return;
        setShoot(res);
        setData(normalizeCommitment(res));
      })
      .catch((err) => {
        if (!active) return;
        setError(apiError(err, "Could not load shoot commitment details"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const updatePost = (idx, patch) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const addPostRow = () => {
    setData((prev) => ({ ...prev, posts: [...prev.posts, defaultPostRow()] }));
  };

  const removePostRow = (idx) => {
    setData((prev) => {
      if (prev.posts.length <= 1) return prev;
      return { ...prev, posts: prev.posts.filter((_, i) => i !== idx) };
    });
  };

  const addCarouselPhoto = (postIdx) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p, i) =>
        i === postIdx ? { ...p, carouselPhotos: [...p.carouselPhotos, { label: "" }] } : p,
      ),
    }));
  };

  const updateCarouselPhotoLabel = (postIdx, photoIdx, label) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p, i) =>
        i === postIdx
          ? { ...p, carouselPhotos: p.carouselPhotos.map((ph, j) => (j === photoIdx ? { ...ph, label } : ph)) }
          : p,
      ),
    }));
  };

  const removeCarouselPhoto = (postIdx, photoIdx) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p, i) => {
        if (i !== postIdx || p.carouselPhotos.length <= 1) return p;
        return { ...p, carouselPhotos: p.carouselPhotos.filter((_, j) => j !== photoIdx) };
      }),
    }));
  };

  const togglePostDone = (idx) => {
    const post = data.posts[idx];
    const nextDone = !post.done;
    updatePost(idx, { done: nextDone, doneAt: nextDone ? new Date().toISOString() : null });
  };

  const toggleReelsDone = () => {
    setData((prev) => {
      const nextDone = !prev.reels.done;
      return {
        ...prev,
        reels: { ...prev.reels, done: nextDone, doneAt: nextDone ? new Date().toISOString() : null },
      };
    });
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!data || saving) return;
    setSaving(true);
    try {
      const updated = await shootApi.savePublicCommitment(id, { commitmentDeliverables: data });
      setShoot(updated);
      const normalized = normalizeCommitment(updated);
      setData(normalized);
      const ts = normalized.updatedAt || new Date().toISOString();
      setJustSubmittedAt(ts);
      toast.success("Commitment updated!");
    } catch (err) {
      toast.error(apiError(err, "Failed to submit commitment"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <span className="text-sm font-medium">Loading commitment form…</span>
        </div>
      </div>
    );
  }

  if (error || !shoot || !data) {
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

  const photoPosts = data.posts.filter((p) => p.postType === "Photos");
  const carouselPosts = data.posts.filter((p) => p.postType === "Carousel");
  const photosTotal = photoPosts.reduce((sum, p) => sum + (Number(p.count) || 0), 0);
  const photosDone = photoPosts.filter((p) => p.done).reduce((sum, p) => sum + (Number(p.count) || 0), 0);
  const carouselTotal = carouselPosts.length;
  const carouselDone = carouselPosts.filter((p) => p.done).length;
  const carouselPhotosTotal = carouselPosts.reduce((sum, p) => sum + (p.carouselPhotos?.length || 0), 0);
  const carouselPhotosDone = carouselPosts.filter((p) => p.done).reduce((sum, p) => sum + (p.carouselPhotos?.length || 0), 0);
  const reelsTotal = Number(data.reels.count) || 0;
  const reelsDone = data.reels.done ? reelsTotal : 0;

  const totalItems = data.posts.length + 1;
  const doneItems = data.posts.filter((p) => p.done).length + (data.reels.done ? 1 : 0);
  const lastUpdated = justSubmittedAt || data.updatedAt;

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
                  {shoot.client?.companyName || "Client Shoot"}
                </span>
              </div>
              <h1 className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {shoot.title || "Shoot Commitment"}
              </h1>
            </div>
            <div className="shrink-0 flex flex-col items-end gap-1">
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {doneItems}/{totalItems} done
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

        {/* Posts Section */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Posts ({data.posts.length})
            </h2>
            <button
              type="button"
              onClick={addPostRow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 active:scale-95 transition"
            >
              <LuPlus className="h-3.5 w-3.5" />
              Add Post
            </button>
          </div>

          {data.posts.map((post, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {data.posts.length > 1 ? `Post ${idx + 1}` : "Post"}
                </span>
                {data.posts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePostRow(idx)}
                    aria-label={`Remove Post ${idx + 1}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <LuTrash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Title */}
              <input
                type="text"
                value={post.title}
                maxLength={200}
                placeholder="Post title (optional)"
                onChange={(e) => updatePost(idx, { title: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />

              {/* Photos / Carousel Split Toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
                <button
                  type="button"
                  onClick={() => updatePost(idx, { postType: "Photos" })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    post.postType === "Photos"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <LuImage className="h-4 w-4" />
                  Photos
                </button>
                <button
                  type="button"
                  onClick={() => updatePost(idx, { postType: "Carousel" })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    post.postType === "Carousel"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <LuImages className="h-4 w-4" />
                  Carousel
                </button>
              </div>

              {/* Photos Count OR Carousel Multiple Photos */}
              {post.postType === "Photos" ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Number of photos</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updatePost(idx, { count: Math.max(0, (Number(post.count) || 0) - 1) })}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
                      aria-label="Decrease photos"
                    >
                      <LuMinus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={post.count}
                      onChange={(e) =>
                        updatePost(idx, { count: Math.max(0, Math.min(999, Number(e.target.value) || 0)) })
                      }
                      className="h-9 w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center text-sm font-bold text-slate-900 dark:text-white"
                      aria-label="Number of photos"
                    />
                    <button
                      type="button"
                      onClick={() => updatePost(idx, { count: Math.min(999, (Number(post.count) || 0) + 1) })}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
                      aria-label="Increase photos"
                    >
                      <LuPlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Carousel Photos ({post.carouselPhotos.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addCarouselPhoto(idx)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 active:scale-95"
                    >
                      <LuPlus className="h-3.5 w-3.5" />
                      Add photo
                    </button>
                  </div>

                  <div className="flex flex-col gap-2">
                    {post.carouselPhotos.map((photo, pIdx) => (
                      <div key={pIdx} className="flex items-center gap-2">
                        <span className="w-14 shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Photo {pIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={photo.label}
                          maxLength={200}
                          placeholder={`Photo ${pIdx + 1} note (optional)`}
                          onChange={(e) => updateCarouselPhotoLabel(idx, pIdx, e.target.value)}
                          className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                        />
                        {post.carouselPhotos.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCarouselPhoto(idx, pIdx)}
                            aria-label={`Remove photo ${pIdx + 1}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <LuX className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status Checkbox */}
              <label
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer transition ${
                  post.done
                    ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={post.done}
                    onChange={() => togglePostDone(idx)}
                    className="h-5 w-5 rounded accent-emerald-600 cursor-pointer"
                  />
                  <div>
                    <span className={`block text-xs font-bold ${post.done ? "text-emerald-700 dark:text-emerald-300" : "text-slate-700 dark:text-slate-200"}`}>
                      {post.done ? "Completed" : "Mark as Completed"}
                    </span>
                    {post.done && post.doneAt && (
                      <span className="block text-[11px] text-emerald-600/80 dark:text-emerald-400/80">
                        {fmtDateTime(post.doneAt)}
                      </span>
                    )}
                  </div>
                </div>
              </label>
            </div>
          ))}
        </section>

        {/* Reels Section */}
        <section className="flex flex-col gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Reels
          </h2>
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col gap-3.5">
            <input
              type="text"
              value={data.reels.title}
              maxLength={200}
              placeholder="Reels title (optional)"
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  reels: { ...prev.reels, title: e.target.value },
                }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
            />
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <LuFilm className="h-4 w-4 text-purple-500" />
                Number of reels
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      reels: { ...prev.reels, count: Math.max(0, (Number(prev.reels.count) || 0) - 1) },
                    }))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
                  aria-label="Decrease reels"
                >
                  <LuMinus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={data.reels.count}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      reels: { ...prev.reels, count: Math.max(0, Math.min(999, Number(e.target.value) || 0)) },
                    }))
                  }
                  className="h-9 w-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center text-sm font-bold text-slate-900 dark:text-white"
                  aria-label="Number of reels"
                />
                <button
                  type="button"
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      reels: { ...prev.reels, count: Math.min(999, (Number(prev.reels.count) || 0) + 1) },
                    }))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
                  aria-label="Increase reels"
                >
                  <LuPlus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <label
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer transition ${
                data.reels.done
                  ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={data.reels.done}
                  onChange={toggleReelsDone}
                  className="h-5 w-5 rounded accent-emerald-600 cursor-pointer"
                />
                <div>
                  <span className={`block text-xs font-bold ${data.reels.done ? "text-emerald-700 dark:text-emerald-300" : "text-slate-700 dark:text-slate-200"}`}>
                    {data.reels.done ? "Completed" : "Mark as Completed"}
                  </span>
                  {data.reels.done && data.reels.doneAt && (
                    <span className="block text-[11px] text-emerald-600/80 dark:text-emerald-400/80">
                      {fmtDateTime(data.reels.doneAt)}
                    </span>
                  )}
                </div>
              </div>
            </label>
          </div>
        </section>

        {/* Final Result Summary */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">Final Result</p>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <LuImage className="h-3.5 w-3.5" />
                Photos
              </div>
              <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                {photosDone} <span className="text-xs font-medium text-slate-400">/ {photosTotal}</span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <LuImages className="h-3.5 w-3.5" />
                Carousel
              </div>
              <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                {carouselDone} <span className="text-xs font-medium text-slate-400">/ {carouselTotal}</span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {carouselPhotosDone}/{carouselPhotosTotal} photos
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <LuFilm className="h-3.5 w-3.5" />
                Reels
              </div>
              <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                {reelsDone} <span className="text-xs font-medium text-slate-400">/ {reelsTotal}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Submit Button (sticky on mobile, normal on desktop) */}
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
                  Updating Commitment…
                </>
              ) : (
                <>
                  <LuCheck className="h-4 w-4" />
                  Submit Commitment
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
