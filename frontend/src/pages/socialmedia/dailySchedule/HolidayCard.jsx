import { memo } from "react";
import { FiSun, FiCoffee } from "react-icons/fi";
import { formatLongDate } from "./scheduleUtils";

// Shown instead of the checklist on a non-working day (e.g. Sunday)
const HolidayCard = ({ holiday, date, onGoToWorkday }) => (
  <section className="relative overflow-hidden rounded-3xl border border-amber-200/70 dark:border-amber-900/40 bg-linear-to-br from-amber-50 via-orange-50 to-rose-50 dark:from-[#2a1d0a] dark:via-[#2a140d] dark:to-[#2a0f1a] px-6 py-12 sm:py-16 text-center">
    <span className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-amber-300/30 dark:bg-amber-500/10 blur-2xl" />
    <span className="pointer-events-none absolute -bottom-20 -left-12 w-60 h-60 rounded-full bg-rose-300/30 dark:bg-rose-500/10 blur-2xl" />

    <div className="relative">
      <span className="mx-auto w-20 h-20 rounded-full bg-linear-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
        <FiSun size={38} />
      </span>
      <p className="mt-5 text-[11px] font-black uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400">
        {holiday?.label || "Holiday"}
      </p>
      <h3 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
        {holiday?.title || "It's a Holiday"}
      </h3>
      <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-300 max-w-sm mx-auto">
        {holiday?.message || "No tasks scheduled today. Rest well!"}
      </p>
      <p className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/70 dark:bg-white/10 border border-amber-200 dark:border-white/10 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200">
        <FiCoffee size={12} /> {formatLongDate(date)}
      </p>
      {onGoToWorkday && (
        <div className="mt-6">
          <button
            type="button"
            onClick={onGoToWorkday}
            className="px-4 py-2 rounded-xl text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700"
          >
            Back to today
          </button>
        </div>
      )}
    </div>
  </section>
);

export default memo(HolidayCard);
