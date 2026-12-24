import React, { useCallback, useEffect, useState } from "react";
import { getBaseTitle } from "../../utils/pageTitle";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useSelector } from "react-redux";
import { FiCheck, FiVolume2, FiVolumeX } from "react-icons/fi";
import { LuMegaphone } from "react-icons/lu";
import mascot from "../../assets/announcement-mascot.png";
import { playNotificationSound } from "../../utils/sound";
import {
  getAnnouncementsAPI,
  acknowledgeAnnouncementAPI,
} from "../../features/announcements/announcementApi";
import { ANNOUNCEMENTS_CHANGED_EVENT } from "../../hooks/useUnreadAnnouncements";
import { useSocketContext } from "../../context/SocketContext";

// Custom ringtone: drop a file named announcement.mp3 (or .wav/.ogg/.m4a) into src/assets.
// If none exists, the default chime is used.
const ringtoneFiles = import.meta.glob("../../assets/announcement.{mp3,wav,ogg,m4a}", {
  eager: true,
  query: "?url",
  import: "default",
});
const RINGTONE_URL = Object.values(ringtoneFiles)[0] || null;

const initials = (n = "") =>
  n.split(" ").filter(Boolean).map((x) => x[0]).join("").toUpperCase().slice(0, 2) || "U";

// "Today, 2:30 PM" / "Yesterday, ..." / "3 days ago" / "1 week ago" / "2 weeks ago"
const relativeWhen = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86400000);
  if (days <= 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
};

const formatRole = (r = "") =>
  ({
    admin: "Admin",
    operationmanager: "Operation Manager",
    "operation manager": "Operation Manager",
    humanresource: "HR",
    hr: "HR",
  })[String(r).toLowerCase()] || r;

// Centered pop-up for company announcements (live via socket + missed ones on load)
const AnnouncementPopup = () => {
  const { socket } = useSocketContext() || {};
  const { user, originalAdminUser } = useSelector((s) => s.auth);
  // An admin viewing as another user must not acknowledge announcements on their behalf
  const impersonating = Boolean(
    originalAdminUser ||
      (typeof window !== "undefined" && localStorage.getItem("originalAdminUser")),
  );
  const myId = String(user?._id || user?.id || "");
  const [queue, setQueue] = useState([]);

  const enqueue = useCallback(
    (items) => {
      if (impersonating) return;
      setQueue((prev) => {
        const seen = new Set(prev.map((a) => a._id));
        const fresh = items.filter(
          (a) => a && !seen.has(a._id) && a.senderId !== myId,
        );
        return fresh.length ? [...prev, ...fresh] : prev;
      });
    },
    [myId, impersonating],
  );

  // Announcements missed while offline (last 72h, not yet acknowledged)
  useEffect(() => {
    if (!myId) return undefined;
    let cancelled = false;
    getAnnouncementsAPI({ sinceHours: 72, limit: 10, mine: true })
      .then((list) => {
        if (!cancelled) enqueue([...list].reverse());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [myId, enqueue]);

  // Live announcements
  useEffect(() => {
    if (!socket) return undefined;
    const onNew = (a) => enqueue([a]);
    const onDeleted = ({ _id }) => setQueue((q) => q.filter((a) => a._id !== _id));
    socket.on("new_announcement", onNew);
    socket.on("announcement_deleted", onDeleted);
    return () => {
      socket.off("new_announcement", onNew);
      socket.off("announcement_deleted", onDeleted);
    };
  }, [socket, enqueue]);

  const current = queue[0];

  // Repeating alert sound while the popup is open (can be muted)
  const [muted, setMuted] = useState(false);
  const currentId = current?._id;
  useEffect(() => {
    if (!currentId || muted) return undefined;
    if (localStorage.getItem("soundEnabled") === "false") return undefined;

    if (RINGTONE_URL) {
      const audio = new Audio(RINGTONE_URL);
      audio.loop = true;
      audio.volume = 1;
      let unlock = null;
      audio.play().catch(() => {
        // Autoplay blocked: start on the first click/key press
        unlock = () => audio.play().catch(() => {});
        window.addEventListener("pointerdown", unlock, { once: true });
        window.addEventListener("keydown", unlock, { once: true });
      });
      return () => {
        audio.pause();
        audio.src = "";
        if (unlock) {
          window.removeEventListener("pointerdown", unlock);
          window.removeEventListener("keydown", unlock);
        }
      };
    }

    playNotificationSound("announcement");
    const t = setInterval(() => playNotificationSound("announcement"), 2500);
    return () => clearInterval(t);
  }, [currentId, muted]);

  // Browser notification + blinking tab title when the tab is in the background
  useEffect(() => {
    if (!current) return undefined;
    const bg = () => document.hidden || !document.hasFocus();
    let notif = null;
    let blink = null;

    const stopBlink = () => {
      if (blink) clearInterval(blink);
      blink = null;
      document.title = getBaseTitle();
    };

    if (bg()) {
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          notif = new Notification(`📢 Announcement from ${current.senderName}`, {
            body: String(current.message).slice(0, 160),
            icon: "/favicon.ico",
            tag: `announcement-${current._id}`,
            requireInteraction: true,
          });
          notif.onclick = () => {
            try {
              window.focus();
            } catch {
              /* ignore */
            }
            notif.close();
          };
        } catch {
          /* notification blocked */
        }
      }
      let on = true;
      document.title = "📢 New announcement!";
      blink = setInterval(() => {
        on = !on;
        document.title = on ? "📢 New announcement!" : getBaseTitle();
      }, 1200);
    }

    const onVisible = () => {
      if (!bg()) {
        stopBlink();
        if (notif) notif.close();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      stopBlink();
      if (notif) notif.close();
    };
  }, [current]);

  // Ask for notification permission once, on the first click/keypress
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "default") return undefined;
    const ask = () => Notification.requestPermission().catch(() => {});
    window.addEventListener("pointerdown", ask, { once: true });
    window.addEventListener("keydown", ask, { once: true });
    return () => {
      window.removeEventListener("pointerdown", ask);
      window.removeEventListener("keydown", ask);
    };
  }, []);

  const close = () => {
    if (!current) return;
    acknowledgeAnnouncementAPI(current._id)
      .catch(() => {})
      .finally(() => window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED_EVENT)));
    setQueue((q) => q.slice(1));
  };

  return createPortal(
    <AnimatePresence>
      {current && (
        <motion.div
          key="announcement-backdrop"
          className="fixed inset-0 z-[100001] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-black/70 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            key={current._id}
            role="alertdialog"
            aria-live="assertive"
            className="relative w-full max-w-lg mt-16"
            initial={{ opacity: 0, scale: 0.9, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
          >
            {/* Mascot peeking above the card */}
            <motion.img
              src={mascot}
              alt=""
              draggable={false}
              className="absolute -top-[88px] left-6 w-[104px] h-auto z-20 select-none pointer-events-none drop-shadow-[0_10px_14px_rgba(16,185,129,0.35)]"
              animate={{ y: [0, -7, 0], rotate: [-2, 2, -2] }}
              transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}
            />

            <div className="relative rounded-3xl overflow-hidden bg-white dark:bg-[#0c1a1f] border border-emerald-100 dark:border-emerald-400/15 shadow-[0_25px_60px_-15px_rgba(5,150,105,0.35)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8)]">
              {/* Header */}
              <div className="relative pl-[148px] pr-4 pt-4 pb-4 bg-gradient-to-br from-emerald-50 via-teal-50 to-white dark:from-emerald-500/15 dark:via-teal-500/10 dark:to-transparent border-b border-emerald-100 dark:border-emerald-400/10">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                      <LuMegaphone size={12} />
                      Announcement
                    </span>
                    <p className="mt-2 text-base font-black leading-tight text-slate-900 dark:text-white">
                      New message for you
                    </p>
                    {queue.length > 1 && (
                      <p className="mt-0.5 text-[11px] font-bold text-emerald-700/80 dark:text-emerald-300/80">
                        +{queue.length - 1} more waiting
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Unmute sound" : "Mute sound"}
                    title={muted ? "Unmute" : "Mute"}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-400/20 bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-black transition-colors cursor-pointer"
                  >
                    {muted ? <FiVolumeX size={14} /> : <FiVolume2 size={14} />}
                    {muted ? "Unmute" : "Mute"}
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="p-5">
                <div className="flex items-center gap-3 mb-3.5">
                  <span className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-xs font-black flex items-center justify-center shrink-0 ring-4 ring-emerald-100 dark:ring-emerald-400/10">
                    {initials(current.senderName)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {current.senderName}
                    </p>
                    <p
                      title={current.createdAt ? new Date(current.createdAt).toLocaleString() : ""}
                      className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                    >
                      {formatRole(current.senderRole)}
                      {current.createdAt ? ` • ${relativeWhen(current.createdAt)}` : ""}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl rounded-tl-md bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-white/10 px-4 py-3.5">
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-[40vh] overflow-y-auto custom-scrollbar text-slate-800 dark:text-slate-100">
                    {current.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={close}
                  className="mt-5 w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-sm font-black shadow-lg shadow-emerald-500/30 transition-all active:scale-[0.99] cursor-pointer"
                >
                  <FiCheck size={17} className="stroke-[3]" />
                  I watched
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default AnnouncementPopup;
