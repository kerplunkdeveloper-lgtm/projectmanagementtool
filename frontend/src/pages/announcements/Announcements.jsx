import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { LuMegaphone, LuSend, LuUsers, LuUser, LuCalendarClock } from "react-icons/lu";
import { FiCheck, FiClock, FiSearch, FiTrash2 } from "react-icons/fi";
import {
  createAnnouncementAPI,
  getAnnouncementsAPI,
  deleteAnnouncementAPI,
  getAnnouncementStatusAPI,
} from "../../features/announcements/announcementApi";
import { getUsersPageAPI } from "../../features/users/userApi";
import { useSelector } from "react-redux";
import { useSocketContext } from "../../context/SocketContext";

const MAX = 2000;
const PAGE_SIZE = 10;

const formatDuration = (ms) => {
  if (!(ms >= 0)) return "—";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "< 1 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
};

const fmtDateTime = (d) =>
  new Date(d).toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const toLocalInput = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const roleLabel = (r = "") =>
  ({
    admin: "Admin",
    operationmanager: "Operation Manager",
    humanresource: "HR",
    team: "Team",
  })[String(r).toLowerCase()] || r;

// Message text; long ones collapse behind "Show more"
const MessageBody = ({ text = "", boxed = false }) => {
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <div
      className={
        boxed
          ? "rounded-xl bg-slate-50 dark:bg-[#0c1526] border border-slate-100 dark:border-white/5 px-3 py-2.5"
          : ""
      }
    >
      <p
        className={`text-[13px] leading-relaxed whitespace-pre-wrap break-words text-slate-700 dark:text-slate-200 ${
          long && !open ? "line-clamp-4" : ""
        }`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-1 text-[10.5px] font-black theme-text-accent cursor-pointer"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
};

// Per-recipient status table for one announcement
const AckDetails = ({ a }) => {
  const [filter, setFilter] = useState("all");
  const rows = useMemo(
    () => [
      ...a.watched.map((p) => ({ ...p, done: true })),
      ...a.pending.map((p) => ({ ...p, done: false })),
    ],
    [a.watched, a.pending],
  );
  const shown = rows.filter(
    (r) => filter === "all" || (filter === "watched" ? r.done : !r.done),
  );
  const pct = a.total ? Math.round((a.watched.length / a.total) * 100) : 0;

  const pill = (key, label, count) => (
    <button
      type="button"
      onClick={() => setFilter(key)}
      className={`announce-tab px-2.5 py-1 rounded-lg text-[10.5px] font-black cursor-pointer transition-colors ${
        filter === key ? "is-active" : ""
      }`}
    >
      {label} ({count})
    </button>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {pill("all", "All", rows.length)}
        {pill("watched", "Watched", a.watched.length)}
        {pill("pending", "Pending", a.pending.length)}
        <div className="ml-auto flex items-center gap-2 min-w-[140px]">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10.5px] font-black text-slate-500 dark:text-slate-300">{pct}%</span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="max-h-72 overflow-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50 dark:bg-[#16223c] border-b border-slate-200 dark:border-white/10">
                {["#", "User", "Department", "Status", "Watched at", "Response time"].map((h) => (
                  <th
                    key={h}
                    className="py-2 px-3 text-[9.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.07]">
              {shown.map((r, i) => (
                <tr key={r._id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.04] transition-colors">
                  <td className="py-2 px-3 text-[10.5px] font-bold text-slate-400">{i + 1}</td>
                  <td className="py-2 px-3">
                    <p className="text-[11.5px] font-black text-slate-900 dark:text-slate-100">{r.name}</p>
                    <p className="text-[9.5px] font-semibold text-slate-400">{roleLabel(r.role)}</p>
                  </td>
                  <td className="py-2 px-3 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                    {r.department || "—"}
                  </td>
                  <td className="py-2 px-3">
                    {r.done ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30">
                        <FiCheck size={11} /> Watched
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30">
                        <FiClock size={11} /> Pending
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                    {r.done ? fmtDateTime(r.at) : "—"}
                  </td>
                  <td className="py-2 px-3 text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                    {r.done ? formatDuration(new Date(r.at) - new Date(a.createdAt)) : "—"}
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-[11.5px] font-semibold text-slate-400">
                    No users in this view
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// Collapsed summary; the per-user table is fetched only when expanded
const AckTable = ({ a, refreshKey }) => {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    getAnnouncementStatusAPI(a._id)
      .then((d) => !cancelled && setDetail(d))
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, a._id, refreshKey]);

  const pct = a.total ? Math.round((a.watchedCount / a.total) * 100) : 0;

  return (
    <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-emerald-600 dark:text-emerald-400">
          <FiCheck size={12} /> Watched {a.watchedCount}/{a.total}
        </span>
        <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-amber-600 dark:text-amber-400">
          <FiClock size={12} /> Pending {a.pendingCount}
        </span>
        <div className="flex items-center gap-2 flex-1 min-w-[120px]">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[10.5px] font-black text-slate-500 dark:text-slate-300">{pct}%</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="announce-tab px-3 py-1 rounded-lg text-[10.5px] font-black cursor-pointer transition-colors"
        >
          {open ? "Hide details" : "View details"}
        </button>
      </div>
      {open &&
        (detail ? (
          <AckDetails a={{ ...a, watched: detail.watched, pending: detail.pending, total: detail.total }} />
        ) : (
          <p className="py-4 text-center text-[11.5px] font-semibold text-slate-400">
            {loading ? "Loading..." : "No data"}
          </p>
        ))}
    </div>
  );
};

const CAN_ANNOUNCE = ["admin", "operationmanager", "operation manager", "humanresource", "hr"];

// Everyone else: read-only table of announcements addressed to them
const AnnouncementsReadOnly = ({ embedded }) => {
  const { socket } = useSocketContext() || {};
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setRows(await getAnnouncementsAPI({ history: true, limit: 100 }));
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on("new_announcement", load);
    socket.on("announcement_deleted", load);
    return () => {
      socket.off("new_announcement", load);
      socket.off("announcement_deleted", load);
    };
  }, [socket, load]);

  return (
    <div className={embedded ? "@container space-y-4" : "w-full max-w-[1500px] mx-auto p-3 sm:p-5 space-y-5"}>
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
          <LuMegaphone size={20} />
        </span>
        <div>
          <h1 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
            Announcements
          </h1>
          <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
            Messages sent to you by Admin, Operation Manager and HR.
          </p>
        </div>
      </div>

      {/* Mobile: card list */}
      <div className="md:hidden space-y-2.5">
        {rows.map((r) => (
          <div
            key={r._id}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] shadow-sm p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full theme-bg-accent text-white text-[10.5px] font-black flex items-center justify-center shrink-0">
                  {(r.senderName || "U").split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-black text-slate-900 dark:text-slate-100 truncate">{r.senderName}</p>
                  <p className="text-[9.5px] font-semibold text-slate-400">
                    {roleLabel(r.senderRole)} · {fmtDateTime(r.createdAt)}
                  </p>
                </div>
              </div>
              {r.acknowledged ? (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30">
                  <FiCheck size={10} /> Watched
                </span>
              ) : (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30">
                  <FiClock size={10} /> Pending
                </span>
              )}
            </div>
            <MessageBody text={r.message} />
          </div>
        ))}
        {!rows.length && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] py-12 text-center text-[11.5px] font-semibold text-slate-400">
            {loading ? "Loading..." : "No announcements yet"}
          </div>
        )}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] shadow-sm overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#16223c] border-b border-slate-200 dark:border-white/10">
                {["#", "From", "Announcement", "Received", "Status"].map((h) => (
                  <th
                    key={h}
                    className="py-3 px-4 text-[10.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.07]">
              {rows.map((r, i) => (
                <tr key={r._id} className="align-top hover:bg-slate-50/80 dark:hover:bg-white/[0.04] transition-colors">
                  <td className="py-3 px-4 text-[10.5px] font-bold text-slate-400">{i + 1}</td>
                  <td className="py-3 px-4">
                    <p className="text-[11.5px] font-black text-slate-900 dark:text-slate-100">{r.senderName}</p>
                    <p className="text-[9.5px] font-semibold text-slate-400">{roleLabel(r.senderRole)}</p>
                  </td>
                  <td className="py-3 px-4 text-[13px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words max-w-xl">
                    {r.message}
                  </td>
                  <td className="py-3 px-4 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {fmtDateTime(r.createdAt)}
                  </td>
                  <td className="py-3 px-4">
                    {r.acknowledged ? (
                      <span
                        title={r.acknowledgedAt ? new Date(r.acknowledgedAt).toLocaleString() : ""}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                      >
                        <FiCheck size={11} /> Watched
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black border bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30">
                        <FiClock size={11} /> Not acknowledged
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[13px] font-semibold text-slate-400">
                    {loading ? "Loading..." : "No announcements yet"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// embedded: shown as a section of the Settings page instead of as its own page
const Announcements = ({ embedded = false }) => {
  const { user } = useSelector((s) => s.auth);
  const canAnnounce = CAN_ANNOUNCE.includes(String(user?.role || "").toLowerCase());
  return canAnnounce ? <AnnouncementsManager embedded={embedded} /> : <AnnouncementsReadOnly embedded={embedded} />;
};

const AnnouncementsManager = ({ embedded }) => {
  const { socket } = useSocketContext() || {};
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all");
  const [selected, setSelected] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const [scheduleOn, setScheduleOn] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const countRef = useRef(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Newest first (server order). Fetch one extra row to know if more exist.
  const load = useCallback(async () => {
    try {
      const n = countRef.current;
      const list = await getAnnouncementsAPI({ limit: n + 1 });
      setHasMore(list.length > n);
      setHistory(list.slice(0, n));
    } catch {
      /* ignore */
    }
  }, []);

  const loadMore = async () => {
    countRef.current += PAGE_SIZE;
    setLoadingMore(true);
    await load();
    setLoadingMore(false);
  };

  useEffect(() => {
    load();
  }, [load]);

  // Live updates, debounced so a burst of "I watched" clicks reloads once
  const timerRef = useRef(null);
  const scheduleReload = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      load();
      setRefreshKey((k) => k + 1);
    }, 1500);
  }, [load]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (!socket) return undefined;
    const events = [
      "announcement_acknowledged",
      "new_announcement",
      "announcement_deleted",
      "announcement_list_changed",
    ];
    events.forEach((e) => socket.on(e, scheduleReload));
    return () => events.forEach((e) => socket.off(e, scheduleReload));
  }, [socket, scheduleReload]);

  // Users list (only needed for "specific users")
  useEffect(() => {
    if (audience !== "selected" || users.length) return;
    getUsersPageAPI({ all: true })
      .then((res) => setUsers(res?.data || []))
      .catch(() => toast.error("Could not load users"));
  }, [audience, users.length]);

  const visibleUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        u.name &&
        (!q ||
          u.name.toLowerCase().includes(q) ||
          (u.department || "").toLowerCase().includes(q)),
    );
  }, [users, userSearch]);

  const toggle = (id) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const remove = async (id) => {
    setDeletingId(id);
    try {
      await deleteAnnouncementAPI(id);
      setHistory((h) => h.filter((x) => x._id !== id));
      toast.success("Announcement deleted");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete");
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    const text = message.trim();
    if (!text || sending) return;
    if (audience === "selected" && !selected.length) {
      toast.error("Select at least one user");
      return;
    }
    let when = null;
    if (scheduleOn) {
      when = scheduledAt ? new Date(scheduledAt) : null;
      if (!when || Number.isNaN(when.getTime())) {
        toast.error("Pick a date and time");
        return;
      }
      if (when.getTime() <= Date.now() + 30 * 1000) {
        toast.error("Schedule time must be in the future");
        return;
      }
    }
    setSending(true);
    try {
      await createAnnouncementAPI({
        message: text,
        audience,
        recipients: audience === "selected" ? selected : [],
        scheduledFor: when ? when.toISOString() : undefined,
      });
      toast.success(
        when
          ? `Scheduled for ${fmtDateTime(when)}`
          : audience === "all"
            ? "Announcement sent to all users"
            : `Announcement sent to ${selected.length} user(s)`,
      );
      setMessage("");
      setScheduleOn(false);
      setScheduledAt("");
      setSelected([]);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to send announcement");
    } finally {
      setSending(false);
    }
  };

  const tabCls = (on) =>
    `announce-tab flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[11.5px] font-black transition-colors cursor-pointer ${
      on ? "is-active" : ""
    }`;

  const stats = useMemo(() => {
    const total = history.filter((h) => h.status !== "scheduled").length;
    const watched = history.reduce((n, h) => n + h.watchedCount, 0);
    const pending = history.reduce((n, h) => n + h.pendingCount, 0);
    return { total, watched, pending };
  }, [history]);

  const card =
    "rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] shadow-sm";

  return (
    <div className={embedded ? "@container space-y-4" : "w-full max-w-[1500px] mx-auto p-3 sm:p-5 space-y-5"}>
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl theme-bg-accent text-white flex items-center justify-center shadow-lg">
            <LuMegaphone size={20} />
          </span>
          <div>
            <h1 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
              Announcements
            </h1>
            <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
              Broadcast a message and track who has seen it.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            ["Sent", stats.total, "theme-text-accent"],
            ["Watched", stats.watched, "text-emerald-600 dark:text-emerald-400"],
            ["Pending", stats.pending, "text-amber-600 dark:text-amber-400"],
          ].map(([label, value, tone]) => (
            <div key={label} className={`${card} px-3 py-1.5 text-center min-w-[72px]`}>
              <p className={`text-base font-black leading-tight ${tone}`}>{value}</p>
              <p className="text-[9.5px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div
        className={`grid grid-cols-1 items-start ${
          embedded ? "gap-4 @4xl:grid-cols-[360px_minmax(0,1fr)]" : "gap-5 xl:grid-cols-[420px_minmax(0,1fr)]"
        }`}
      >
        {/* Composer */}
        <form onSubmit={send} className={`${card} overflow-hidden ${embedded ? "" : "xl:sticky xl:top-20"}`}>
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-[#0c1526]">
            <h2 className="text-[13px] font-black text-slate-900 dark:text-white">New announcement</h2>
          </div>
          <div className="p-5 space-y-4">
            <div>
              <p className="mb-2 text-[10.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Send to
              </p>
              <div className="flex gap-2">
                <button type="button" className={tabCls(audience === "all")} onClick={() => setAudience("all")}>
                  <LuUsers size={14} /> All users
                </button>
                <button
                  type="button"
                  className={tabCls(audience === "selected")}
                  onClick={() => setAudience("selected")}
                >
                  <LuUser size={14} /> Specific users
                </button>
              </div>
            </div>

            {audience === "selected" && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 p-2.5 space-y-2 bg-slate-50/50 dark:bg-[#0c1526]">
                <div className="relative">
                  <FiSearch className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name or department..."
                    className="announce-field w-full pl-8! pr-3 py-1.5 text-[11.5px] font-bold rounded-lg border border-slate-200 dark:border-white/15! bg-white dark:bg-[#16223c]! text-slate-800 dark:text-slate-100! focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  <span>{selected.length} selected</span>
                  <span className="flex gap-3">
                    <button
                      type="button"
                      className="theme-text-accent cursor-pointer"
                      onClick={() =>
                        setSelected((s) => [...new Set([...s, ...visibleUsers.map((u) => u._id)])])
                      }
                    >
                      Select shown
                    </button>
                    <button type="button" className="text-rose-500 cursor-pointer" onClick={() => setSelected([])}>
                      Clear
                    </button>
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1">
                  {visibleUsers.map((u) => {
                    const on = selected.includes(u._id);
                    return (
                      <button
                        type="button"
                        key={u._id}
                        onClick={() => toggle(u._id)}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] font-bold border cursor-pointer transition-colors ${
                          on
                            ? "theme-bg-accent-subtle theme-border-accent theme-text-accent"
                            : "border-transparent hover:bg-white dark:hover:bg-white/5 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            on ? "theme-bg-accent theme-border-accent text-white" : "border-slate-400 dark:border-slate-400 bg-white dark:bg-[#16223c]"
                          }`}
                        >
                          {on && <FiCheck size={11} />}
                        </span>
                        <span className="truncate">{u.name}</span>
                        {u.department && (
                          <span className="ml-auto text-[9.5px] font-semibold text-slate-500 dark:text-slate-300 truncate max-w-[40%]">
                            {u.department}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {!visibleUsers.length && (
                    <p className="text-[11.5px] text-slate-400 font-semibold p-2">No users found</p>
                  )}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-[10.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                When
              </p>
              <div className="flex gap-2">
                <button type="button" className={tabCls(!scheduleOn)} onClick={() => setScheduleOn(false)}>
                  <LuSend size={14} /> Send now
                </button>
                <button type="button" className={tabCls(scheduleOn)} onClick={() => setScheduleOn(true)}>
                  <LuCalendarClock size={14} /> Schedule
                </button>
              </div>
              {scheduleOn && (
                <div className="mt-2.5 space-y-1.5">
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    min={toLocalInput(new Date(Date.now() + 60 * 1000))}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="announce-field w-full rounded-xl border border-slate-200 dark:border-white/15! bg-white dark:bg-[#16223c]! text-slate-800 dark:text-slate-100! text-[13px] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                  <p className="text-[10.5px] font-semibold text-slate-400">
                    Popup will appear to the audience at this time
                    {scheduledAt && !Number.isNaN(new Date(scheduledAt).getTime())
                      ? ` (${fmtDateTime(scheduledAt)})`
                      : ""}
                    .
                  </p>
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-[10.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Message
              </p>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
                rows={6}
                placeholder="Type your announcement..."
                className="announce-field w-full resize-none rounded-xl border border-slate-200 dark:border-white/15! bg-white dark:bg-[#16223c]! text-slate-800 dark:text-slate-100! text-[13px] focus:outline-none focus:border-[var(--accent-color)]"
              />
              <p className="mt-1 text-right text-[10.5px] font-bold text-slate-400">
                {message.length}/{MAX}
              </p>
            </div>

            <button
              type="submit"
              disabled={!message.trim() || sending}
              className="announce-send w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-black cursor-pointer transition-colors"
            >
              <LuSend size={15} />
              {sending
                ? "Sending..."
                : scheduleOn
                  ? "Schedule announcement"
                  : audience === "all"
                  ? "Send to all users"
                  : `Send to ${selected.length || ""} selected`.replace("  ", " ")}
            </button>
          </div>
        </form>

        {/* History */}
        <div className="space-y-3 min-w-0">
          <h2 className="text-[11.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Scheduled &amp; recent announcements
          </h2>
          {history.length === 0 ? (
            <div className={`${card} py-14 flex flex-col items-center text-slate-400`}>
              <LuMegaphone size={34} className="mb-2 opacity-40" />
              <p className="text-[13px] font-black">No announcements yet</p>
            </div>
          ) : (
            history.map((a) => (
              <div key={a._id} className={`${card} p-4 space-y-3`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full theme-bg-accent text-white text-[11.5px] font-black flex items-center justify-center shrink-0">
                      {(a.senderName || "U").split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-black text-slate-900 dark:text-white truncate">
                        {a.senderName}
                      </p>
                      <p className="text-[10.5px] font-semibold text-slate-400">
                        {a.status === "scheduled"
                          ? `Created by ${a.senderName}`
                          : new Date(a.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9.5px] font-black border ${
                      a.audience === "all"
                        ? "theme-bg-accent-subtle theme-text-accent theme-border-accent"
                        : "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30"
                    }`}
                  >
                    {a.status === "scheduled" ? (
                      <LuCalendarClock size={11} />
                    ) : a.audience === "all" ? (
                      <LuUsers size={11} />
                    ) : (
                      <LuUser size={11} />
                    )}
                    {a.audience === "all" ? `All users (${a.total})` : `${a.total} selected`}
                  </span>
                    {confirmId === a._id ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === a._id}
                          onClick={() => remove(a._id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[9.5px] font-black cursor-pointer"
                        >
                          {deletingId === a._id ? "Deleting..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 text-[9.5px] font-black cursor-pointer"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        title="Delete announcement"
                        aria-label="Delete announcement"
                        onClick={() => setConfirmId(a._id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                      >
                        <FiTrash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
                <MessageBody text={a.message} boxed />
                {a.status === "scheduled" ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2.5 text-[11.5px] font-bold text-amber-700 dark:text-amber-300">
                    <LuCalendarClock size={15} />
                    Scheduled for {new Date(a.scheduledFor).toLocaleString()} — delete to cancel
                  </div>
                ) : (
                  <AckTable a={a} refreshKey={refreshKey} />
                )}
              </div>
            ))
          )}
          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="announce-tab w-full py-2.5 rounded-xl text-[11.5px] font-black cursor-pointer transition-colors disabled:opacity-60"
            >
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Announcements;
