import React, { useEffect, useState } from "react";
import { FiHelpCircle, FiX, FiCheck } from "react-icons/fi";

/**
 * Floating "Guide" button (bottom-right) that opens a panel of steps.
 * steps: [{ icon, title, desc }]
 */
const PageGuide = ({ title, subtitle, steps, footer }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[300px] max-w-[calc(100vw-2.5rem)] max-h-[70vh] flex flex-col rounded-2xl bg-white dark:bg-[#181818] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
            <div>
              <p className="text-sm font-bold">{title}</p>
              {subtitle && <p className="text-[11px] text-white/80">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close guide"
              className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-y-auto p-3 space-y-1">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="flex gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
                      {i + 1}. {step.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          {footer && (
            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5">
              <FiCheck className="w-3.5 h-3.5 text-emerald-500" />
              {footer}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 pl-3 pr-3.5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
      >
        {open ? <FiX className="w-4 h-4" /> : <FiHelpCircle className="w-4 h-4" />}
        {open ? "Close" : "Guide"}
      </button>
    </div>
  );
};

export default PageGuide;
