import React, { useEffect, useState } from "react";
import { FiBell, FiX } from "react-icons/fi";
import toast from "react-hot-toast";
import {
  requestDesktopPermission,
  shouldShowPermissionPrompt,
  snoozePermissionPrompt,
} from "../../utils/desktopNotify";

/** One-time friendly card asking the user to allow desktop notifications. */
const NotificationPermissionPrompt = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!shouldShowPermissionPrompt()) return undefined;
    const t = setTimeout(() => setVisible(true), 4000);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    snoozePermissionPrompt();
    setVisible(false);
  };

  const enable = async () => {
    const result = await requestDesktopPermission();
    setVisible(false);
    if (result === "granted") toast.success("Desktop notifications enabled");
    else if (result === "denied") toast.error("Notifications blocked. You can allow them from the browser's site settings.");
    else snoozePermissionPrompt();
  };

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[300] w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161b2b] shadow-2xl p-4 flex items-start gap-3 animate-enter">
      <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center">
        <FiBell size={18} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-slate-900 dark:text-white">Don't miss a message</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          Get a pop-up when someone messages you or assigns you a task, even while you're on another tab.
        </p>
        <div className="flex items-center gap-2 mt-3">
          <button
            type="button"
            onClick={enable}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            Turn on
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            Not now
          </button>
        </div>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
        <FiX size={14} />
      </button>
    </div>
  );
};

export default NotificationPermissionPrompt;
