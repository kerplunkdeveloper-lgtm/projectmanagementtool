import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";

// Right-side drawer used by every SEO form, detail view and the page guides
export const Drawer = ({ open, onClose, title, subtitle, children, footer, width = "max-w-xl" }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex justify-end">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"} className={`relative w-full ${width} h-full bg-white dark:bg-[#121212] shadow-2xl flex flex-col border-l border-slate-200 dark:border-white/10 sm:rounded-l-3xl overflow-hidden`}>
        <header className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-emerald-50 via-white to-white dark:from-emerald-500/10 dark:via-[#121212] dark:to-[#121212]">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">{title}</h2>
            {subtitle && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="shrink-0 p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors" aria-label="Close">
            <FiX size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="px-6 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] flex justify-end gap-2">{footer}</footer>}
      </aside>
    </div>,
    document.body
  );
};
