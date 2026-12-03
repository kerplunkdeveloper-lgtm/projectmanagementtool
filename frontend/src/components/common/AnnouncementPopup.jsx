import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useSelector } from "react-redux";
import { FiCheck, FiVolume2, FiVolumeX } from "react-icons/fi";
import { LuMegaphone } from "react-icons/lu";
import { playNotificationSound } from "../../utils/sound";
import {
  getAnnouncementsAPI,
  acknowledgeAnnouncementAPI,
} from "../../features/announcements/announcementApi";
import { useSocketContext } from "../../context/SocketContext";

// Custom ringtone: drop a file named announcement.mp3 (or .wav/.ogg/.m4a) into src/assets.
// If none exists, the default chime is used.
const ringtoneFiles = import.meta.glob("../../assets/announcement.{mp3,wav,ogg,m4a}", {
  eager: true,
  query: "?url",
  import: "default",
});
const RINGTONE_URL = Object.values(ringtoneFiles)[0] || null;

const DISMISS_KEY = "pmt_dismissed_announcements";

const readDismissed = () => {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) || "[]");
  } catch {
    return [];
  }
};
const saveDismissed = (ids) => {
  try {
    localStorage.setItem(DISMISS_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    /* ignore */
  }
};

const initials = (n = "") =>
  n.split(" ").filter(Boolean).map((x) => x[0]).join("").toUpperCase().slice(0, 2) || "U";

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
  const { user } = useSelector((s) => s.auth);
  const myId = String(user?._id || user?.id || "");
  const [queue, setQueue] = useState([]);

  const enqueue = useCallback(
    (items) => {
      const dismissed = new Set(readDismissed());
      setQueue((prev) => {
        const seen = new Set(prev.map((a) => a._id));
        const fresh = items.filter(
          (a) => a && !seen.has(a._id) && !dismissed.has(a._id) && a.senderId !== myId,
        );
        return fresh.length ? [...prev, ...fresh] : prev;
      });
    },
    [myId],
  );

  // Announcements missed while offline (last 24h)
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

  const close = () => {
    if (!current) return;
    saveDismissed([...readDismissed(), current._id]);
    acknowledgeAnnouncementAPI(current._id).catch(() => {});
    setQueue((q) => q.slice(1));
  };

  return createPortal(
    <AnimatePresence>
      {current && (
        <motion.div
          key="announcement-backdrop"
          className="fixed inset-0 z-[100001] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            key={current._id}
            role="alertdialog"
            aria-live="assertive"
            className="relative w-full max-w-md rounded-3xl overflow-hidden bg-white dark:bg-[#0f1a30] border border-slate-200 dark:border-white/10 shadow-2xl"
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                <LuMegaphone size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black tracking-wide">Announcement</p>
                {queue.length > 1 && (
                  <p className="text-[11px] text-white/80 font-semibold">
                    +{queue.length - 1} more
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                title={muted ? "Unmute" : "Mute"}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-black transition-colors cursor-pointer"
              >
                {muted ? <FiVolumeX size={15} /> : <FiVolume2 size={15} />}
                {muted ? "Unmute" : "Mute"}
              </button>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-2.5 mb-3">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {initials(current.senderName)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {current.senderName}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {formatRole(current.senderRole)}
                    {current.createdAt
                      ? ` • ${new Date(current.createdAt).toLocaleString([], {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : ""}
                  </p>
                </div>
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-[50vh] overflow-y-auto text-slate-800 dark:text-slate-100">
                {current.message}
              </p>
              <button
                type="button"
                onClick={close}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black transition-colors cursor-pointer"
              >
                <FiCheck size={16} />
                I watched
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default AnnouncementPopup;
