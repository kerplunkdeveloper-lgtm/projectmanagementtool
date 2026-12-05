import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FiX } from 'react-icons/fi';

export const WATER_MASCOT_SRC = '/assets/water-mascot.png';
const MASCOT_FALLBACK_SRC = '/Robots/robot-1.png';

/**
 * WaterReminderToast
 * Minimal water break card: transparent mascot, today's progress (drunk / left)
 * as a slim segmented bar, and two actions.
 */
const WaterReminderToast = ({
  onLog,
  onSnooze,
  onClose,
  todayCount = 0,
  dailyGoal = 8,
  isLogging = false,
  className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const descId = useId();

  const drunk = Math.max(0, Number(todayCount) || 0);
  const goal = Math.max(1, Number(dailyGoal) || 8);
  const left = Math.max(0, goal - drunk);

  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={descId}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ type: 'spring', damping: 28, stiffness: 340 }}
      className={`w-[340px] max-w-full rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0f1513] shadow-lg shadow-slate-900/[0.06] dark:shadow-black/40 ${className}`}
    >
      <div className="flex items-center gap-3 p-3.5">
        <img
          src={WATER_MASCOT_SRC}
          alt=""
          aria-hidden="true"
          draggable="false"
          className="w-14 h-14 shrink-0 object-contain select-none"
          onError={(e) => {
            if (!e.currentTarget.src.endsWith(MASCOT_FALLBACK_SRC)) {
              e.currentTarget.src = MASCOT_FALLBACK_SRC;
            }
          }}
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 id={titleId} className="text-[15px] font-bold leading-tight text-slate-900">
                Water break 💧
              </h3>
              <p
                id={descId}
                className="mt-0.5 text-xs font-medium text-slate-500 dark:text-[#9fb3ab] tabular-nums"
              >
                {drunk} of {goal} glasses today
                <span className="mx-1 opacity-50">·</span>
                {left > 0 ? `${left} left` : 'goal reached 🎉'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Dismiss water reminder"
              className="-mt-1 -mr-1 w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-[#8aa39a] dark:hover:text-[#e6f4ee] dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <FiX size={15} />
            </button>
          </div>

          {/* slim segmented progress: one segment per glass */}
          <div
            className="mt-2 flex gap-1"
            role="img"
            aria-label={`${drunk} of ${goal} glasses drunk today, ${left} left`}
          >
            {Array.from({ length: goal }).map((_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i < drunk ? 'bg-emerald-500' : 'bg-slate-200/80 dark:bg-[#24302b]'
                }`}
              />
            ))}
          </div>

          <div className="mt-3 flex items-center gap-1">
            <button
              type="button"
              onClick={onLog}
              disabled={isLogging}
              className="h-8 px-3.5 rounded-full text-xs font-semibold text-white bg-[#10b981] hover:bg-[#059669] active:scale-95 transition-all disabled:opacity-70 disabled:cursor-wait cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0f1513]"
            >
              {isLogging ? 'Logging…' : 'Log a glass'}
            </button>
            <button
              type="button"
              onClick={onSnooze}
              title="Remind me again in 30 minutes"
              className="h-8 px-3 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-[#8aa39a] dark:hover:text-[#e6f4ee] dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default WaterReminderToast;
