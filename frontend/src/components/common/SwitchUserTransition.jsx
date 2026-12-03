import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FiArrowRight, FiCheck } from "react-icons/fi";

// ---------------------------------------------------------------------------
// Switch-user transition.
//
// Switching user ends in a full page reload (so every Redux slice, cache and
// socket starts clean for the new account). To make that feel like one smooth
// motion, this overlay:
//   1. fades in instantly when the switch starts ("leaving" phase),
//   2. survives the reload through a sessionStorage flag,
//   3. is painted again on the very first React render after the reload
//      ("arriving" phase) and fades out once the new workspace is up.
// ---------------------------------------------------------------------------

const KEY = "pmt_switch_transition";
const EVENT_BEGIN = "pmt:switch-begin";
const EVENT_END = "pmt:switch-end";
const MAX_AGE_MS = 30 * 1000;
const MIN_ARRIVING_MS = 1100;

const readFlag = () => {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.at || Date.now() - parsed.at > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

// Module state, so other components (Preloader) can stay out of the way.
let active = !!readFlag();
export const isSwitchTransitionActive = () => active;

export const getUserAvatarUrl = (u) => {
  if (!u) return null;
  const pick = (v) => (typeof v === "string" ? v : v?.url) || null;
  return (
    pick(u.profile?.profileImage) ||
    pick(u.profileImage) ||
    pick(u.profilePic) ||
    pick(u.avatar) ||
    null
  );
};

export const describeUser = (u) => ({
  name: u?.name || "User",
  label: u?.department || u?.designation || u?.role || "",
  avatar: getUserAvatarUrl(u),
});

export const beginSwitchTransition = ({ mode = "switch", from, to }) => {
  const payload = { mode, from, to, at: Date.now() };
  active = true;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* storage unavailable: transition still shows until reload */
  }
  window.dispatchEvent(new CustomEvent(EVENT_BEGIN, { detail: payload }));
};

// Call when the switch failed and we are staying on this page
export const cancelSwitchTransition = () => {
  active = false;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(EVENT_END));
};

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";

const Avatar = ({ person, size = 64, ring = false, dim = false }) => (
  <div
    className="relative shrink-0"
    style={{ width: size, height: size, opacity: dim ? 0.55 : 1 }}
  >
    {ring && (
      <motion.span
        aria-hidden
        className="absolute -inset-1.5 rounded-full"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0 55%, #818cf8 75%, #22d3ee 90%, #818cf8 100%)",
          WebkitMask:
            "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
          mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
        }}
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
      />
    )}
    {person?.avatar ? (
      <img
        src={person.avatar}
        alt={person?.name}
        className="w-full h-full rounded-full object-cover ring-2 ring-white/20"
      />
    ) : (
      <div
        className="w-full h-full rounded-full flex items-center justify-center font-bold text-white bg-gradient-to-br from-indigo-500 to-cyan-500 ring-2 ring-white/20"
        style={{ fontSize: size * 0.34 }}
      >
        {initials(person?.name)}
      </div>
    )}
  </div>
);

const SwitchUserTransition = () => {
  const [info, setInfo] = useState(() => {
    const flag = readFlag();
    return flag ? { ...flag, phase: "arriving" } : null;
  });

  // Start / cancel from anywhere in the app
  useEffect(() => {
    const onBegin = (e) => setInfo({ ...e.detail, phase: "leaving" });
    const onEnd = () => setInfo(null);
    window.addEventListener(EVENT_BEGIN, onBegin);
    window.addEventListener(EVENT_END, onEnd);
    return () => {
      window.removeEventListener(EVENT_BEGIN, onBegin);
      window.removeEventListener(EVENT_END, onEnd);
    };
  }, []);

  // After the reload: hold for a beat, then reveal the new workspace
  const arriving = info?.phase === "arriving";
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!arriving) return undefined;
    let cancelled = false;
    const started = Date.now();

    const finish = () => {
      if (cancelled) return;
      const wait = Math.max(0, MIN_ARRIVING_MS - (Date.now() - started));
      setTimeout(() => {
        if (cancelled) return;
        setDone(true); // swaps the spinner for a check
        setTimeout(() => {
          if (cancelled) return;
          active = false;
          try {
            sessionStorage.removeItem(KEY);
          } catch {
            /* ignore */
          }
          setInfo(null);
        }, 450);
      }, wait);
    };

    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", finish);
    };
  }, [arriving]);

  // Lock scroll while the overlay is up
  useEffect(() => {
    if (!info) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [info]);

  const to = info?.to;
  const from = info?.from;
  const isBack = info?.mode === "back";

  const title = arriving
    ? done
      ? `Welcome, ${to?.name?.split(" ")[0] || ""}`
      : "Setting up your workspace"
    : isBack
      ? "Switching back"
      : "Switching account";

  return (
    <AnimatePresence>
      {info && (
        <motion.div
          key="switch-user-overlay"
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100000] flex items-center justify-center overflow-hidden bg-[#070b14]"
          initial={{ opacity: arriving ? 1 : 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: "easeInOut" } }}
          transition={{ duration: 0.25 }}
        >
          {/* Ambient blobs */}
          <motion.div
            aria-hidden
            className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-indigo-600/25 blur-[100px]"
            animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
            transition={{ repeat: Infinity, duration: 8, ease: "easeInOut" }}
          />
          <motion.div
            aria-hidden
            className="absolute -bottom-32 -right-24 w-[380px] h-[380px] rounded-full bg-cyan-500/20 blur-[100px]"
            animate={{ x: [0, -40, 0], y: [0, -30, 0] }}
            transition={{ repeat: Infinity, duration: 9, ease: "easeInOut" }}
          />

          <motion.div
            className="relative flex flex-col items-center text-center px-6"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 1.03 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          >
            {/* from → to */}
            <div className="flex items-center gap-5">
              {!arriving && from && (
                <>
                  <motion.div
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 0.6, x: 0 }}
                    transition={{ delay: 0.1 }}
                  >
                    <Avatar person={from} size={52} dim />
                  </motion.div>
                  <div className="flex items-center gap-1.5 text-indigo-300">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-current"
                        animate={{ opacity: [0.2, 1, 0.2], x: [0, 4, 0] }}
                        transition={{
                          repeat: Infinity,
                          duration: 1,
                          delay: i * 0.15,
                        }}
                      />
                    ))}
                    <FiArrowRight size={16} />
                  </div>
                </>
              )}

              <div className="relative">
                <Avatar person={to} size={arriving ? 84 : 72} ring={!done} />
                <AnimatePresence>
                  {arriving && done && (
                    <motion.span
                      initial={{ scale: 0, rotate: -40 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 18 }}
                      className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-[#070b14]"
                    >
                      <FiCheck size={15} className="stroke-[3]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Text */}
            <div className="mt-7 min-h-[84px]">
              <AnimatePresence mode="wait">
                <motion.h2
                  key={title}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="text-xl font-bold tracking-tight text-white"
                >
                  {title}
                </motion.h2>
              </AnimatePresence>
              <p className="mt-1 text-sm font-semibold text-indigo-200">
                {to?.name}
              </p>
              {to?.label && (
                <span className="mt-2 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-slate-300 bg-white/10 border border-white/10">
                  {to.label}
                </span>
              )}
            </div>

            {/* Indeterminate progress */}
            <div className="mt-6 w-52 h-1 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                className="h-full w-1/3 rounded-full bg-gradient-to-r from-indigo-400 to-cyan-400"
                animate={
                  done
                    ? { x: "200%", width: "100%" }
                    : { x: ["-100%", "300%"] }
                }
                transition={
                  done
                    ? { duration: 0.3 }
                    : { repeat: Infinity, duration: 1.1, ease: "easeInOut" }
                }
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SwitchUserTransition;
