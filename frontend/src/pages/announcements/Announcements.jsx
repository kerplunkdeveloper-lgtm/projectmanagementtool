import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { LuMegaphone, LuSend, LuUsers, LuUser } from "react-icons/lu";
import { FiCheck, FiClock, FiSearch } from "react-icons/fi";
import {
  createAnnouncementAPI,
  getAnnouncementsAPI,
} from "../../features/announcements/announcementApi";
import { getUsersPageAPI } from "../../features/users/userApi";
import { useSocketContext } from "../../context/SocketContext";

const MAX = 2000;

const NameChips = ({ people, tone }) =>
  people.length === 0 ? (
    <p className="text-[11px] font-semibold text-slate-400">Nobody</p>
  ) : (
    <div className="flex flex-wrap gap-1.5">
      {people.map((p) => (
        <span
          key={p._id}
          title={p.at ? new Date(p.at).toLocaleString() : p.department}
          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
            tone === "ok"
              ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
              : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
          }`}
        >
          {p.name}
        </span>
      ))}
    </div>
  );

const Announcements = () => {
  const { socket } = useSocketContext() || {};
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all");
  const [selected, setSelected] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);

  const load = useCallback(async () => {
    try {
      setHistory(await getAnnouncementsAPI({ limit: 30 }));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Live update when someone clicks "I watched"
  useEffect(() => {
    if (!socket) return undefined;
    socket.on("announcement_acknowledged", load);
    socket.on("new_announcement", load);
    return () => {
      socket.off("announcement_acknowledged", load);
      socket.off("new_announcement", load);
    };
  }, [socket, load]);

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

  const send = async (e) => {
    e.preventDefault();
    const text = message.trim();
    if (!text || sending) return;
    if (audience === "selected" && !selected.length) {
      toast.error("Select at least one user");
      return;
    }
    setSending(true);
    try {
      await createAnnouncementAPI({
        message: text,
        audience,
        recipients: audience === "selected" ? selected : [],
      });
      toast.success(
        audience === "all"
          ? "Announcement sent to all users"
          : `Announcement sent to ${selected.length} user(s)`,
      );
      setMessage("");
      setSelected([]);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to send announcement");
    } finally {
      setSending(false);
    }
  };

  const tabCls = (on) =>
    `flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-black border transition-colors cursor-pointer ${
      on
        ? "bg-indigo-600 text-white border-indigo-600"
        : "bg-white dark:bg-[#16223c] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/15"
    }`;

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-5 space-y-5">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
          <LuMegaphone size={20} />
        </span>
        <div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white">Announcements</h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Message pops up in the center of the selected users' screens.
          </p>
        </div>
      </div>

      <form
        onSubmit={send}
        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] p-4 space-y-3"
      >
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

        {audience === "selected" && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-2.5 space-y-2">
            <div className="relative">
              <FiSearch className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name or department..."
                className="w-full pl-8! pr-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-white/15! bg-white dark:bg-[#16223c]! text-slate-800 dark:text-slate-100! focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span>{selected.length} selected</span>
              <span className="flex gap-3">
                <button
                  type="button"
                  className="text-indigo-500 cursor-pointer"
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
            <div className="max-h-52 overflow-y-auto custom-scrollbar grid sm:grid-cols-2 gap-1">
              {visibleUsers.map((u) => {
                const on = selected.includes(u._id);
                return (
                  <button
                    type="button"
                    key={u._id}
                    onClick={() => toggle(u._id)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-bold border cursor-pointer transition-colors ${
                      on
                        ? "bg-indigo-50 dark:bg-indigo-500/20 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-200"
                        : "border-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        on ? "bg-indigo-600 border-indigo-600 text-white" : "border-slate-300 dark:border-white/25"
                      }`}
                    >
                      {on && <FiCheck size={11} />}
                    </span>
                    <span className="truncate">{u.name}</span>
                    {u.department && (
                      <span className="ml-auto text-[10px] font-semibold text-slate-400 truncate">
                        {u.department}
                      </span>
                    )}
                  </button>
                );
              })}
              {!visibleUsers.length && (
                <p className="text-xs text-slate-400 font-semibold p-2">No users found</p>
              )}
            </div>
          </div>
        )}

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
          rows={5}
          placeholder="Type your announcement..."
          className="w-full resize-none rounded-xl border border-slate-200 dark:border-white/15! bg-white dark:bg-[#16223c]! text-slate-800 dark:text-slate-100! text-sm focus:outline-none focus:border-indigo-500"
        />
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400">
            {message.length}/{MAX}
          </span>
          <button
            type="submit"
            disabled={!message.trim() || sending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-black cursor-pointer transition-colors"
          >
            <LuSend size={15} />
            {sending ? "Sending..." : audience === "all" ? "Send to all" : "Send to selected"}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Recent announcements
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-400 font-semibold">No announcements yet.</p>
        ) : (
          history.map((a) => (
            <div
              key={a._id}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1a30] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {a.senderName}
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-500 dark:text-slate-300">
                    {a.audience === "all" ? "All users" : `${a.total} selected`}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words text-slate-700 dark:text-slate-200">
                {a.message}
              </p>
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-emerald-600 dark:text-emerald-400">
                    <FiCheck size={12} /> Watched ({a.watched.length}/{a.total})
                  </p>
                  <NameChips people={a.watched} tone="ok" />
                </div>
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-amber-600 dark:text-amber-400">
                    <FiClock size={12} /> Pending ({a.pending.length})
                  </p>
                  <NameChips people={a.pending} tone="pending" />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Announcements;
