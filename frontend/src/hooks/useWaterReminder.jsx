import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { logWaterBreak, fetchWaterReminder } from '../features/users/userSlice';
import { stopWaterReminderSound, playWaterReminderSound } from '../utils/sound';
import {
  showWaterDesktopNotification,
  closeWaterDesktopNotification,
  startTitleBlink,
  stopTitleBlink,
} from '../utils/browserNotification';

export const WATER_REMINDER_TOAST_ID = 'water-break-reminder';
export const WATER_ALLOWED_INTERVALS = [30, 60, 90];
export const WATER_DAILY_GOAL = 8;
export const WATER_MAX_LOGS_PER_DAY = 20;

const DEFAULT_INTERVAL = 60;
// If no tab ticked for longer than this (device asleep, browser closed), the gap is not counted.
// Must be generous: browsers throttle/freeze timers in background tabs (once a minute, or longer),
// and a small limit made those minutes get dropped, so reminders fired late.
const MAX_TICK_GAP_SEC = 15 * 60;

/** Only 30 / 60 / 90 are valid. Anything else (e.g. old 1-min test value) falls back to 60. */
export const normalizeWaterInterval = (value) => {
  const n = Number(value);
  return WATER_ALLOWED_INTERVALS.includes(n) ? n : DEFAULT_INTERVAL;
};

const readInt = (key) => {
  try {
    return parseInt(localStorage.getItem(key) || '0', 10) || 0;
  } catch {
    return 0;
  }
};

const writeLS = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage unavailable */
  }
};

const todayKeyDate = () => new Date().toLocaleDateString('en-CA');

/**
 * Checks if current local time is within the user's configured working hours.
 * @param {{ start?: string, end?: string }} workingHours
 * @returns {boolean}
 */
export const isWithinWorkingHours = (workingHours) => {
  if (!workingHours || !workingHours.start || !workingHours.end) return true;
  if (workingHours.start === workingHours.end) return true;
  try {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const [startH, startM] = workingHours.start.split(':').map(Number);
    const [endH, endM] = workingHours.end.split(':').map(Number);

    if (isNaN(startH) || isNaN(startM) || isNaN(endH) || isNaN(endM)) return true;

    const startMins = startH * 60 + startM;
    const endMins = endH * 60 + endM;

    if (startMins < endMins) {
      return currentMins >= startMins && currentMins < endMins;
    }
    // Overnight shifts (e.g. 20:00 to 06:00)
    return currentMins >= startMins || currentMins < endMins;
  } catch (err) {
    console.error('Error checking working hours:', err);
    return true;
  }
};

/**
 * useWaterReminder hook
 * - Counts elapsed time inside the user's working hours (one shared clock across all tabs)
 * - Fully stops (no timer, no popup, no sound) when the user disables reminders
 * - Handles snooze, dismiss and water logging
 */
export const useWaterReminder = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const userId = user?._id || user?.id;

  // Settings saved in another tab update localStorage "user" but not this tab's redux state.
  // Keep a synced copy so turning reminders OFF in one tab stops them in every tab.
  const [syncedReminder, setSyncedReminder] = useState(null);
  useEffect(() => {
    setSyncedReminder(null);
  }, [user?.waterReminder]);

  useEffect(() => {
    if (!userId) return;
    const handleUserStorage = (e) => {
      if (e.key !== 'user' || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if ((parsed?._id || parsed?.id) === userId && parsed?.waterReminder) {
          setSyncedReminder(parsed.waterReminder);
        }
      } catch {
        /* ignore malformed */
      }
    };
    window.addEventListener('storage', handleUserStorage);
    return () => window.removeEventListener('storage', handleUserStorage);
  }, [userId]);

  // Always pull fresh settings from the server once per login/page load,
  // so a reminder the user turned OFF is never treated as ON from stale data.
  useEffect(() => {
    if (!userId) return;
    dispatch(fetchWaterReminder());
  }, [userId, dispatch]);

  // Until the real settings are known, never start the timer or show anything
  const settingsKnown = !!(syncedReminder || user?.waterReminder);
  const waterReminder = syncedReminder || user?.waterReminder || {};
  const isEnabled = !!userId && settingsKnown && waterReminder.enabled !== false;
  const intervalMinutes = normalizeWaterInterval(waterReminder.interval);
  const targetSeconds = intervalMinutes * 60;
  const whStart = waterReminder.workingHours?.start || '09:00';
  const whEnd = waterReminder.workingHours?.end || '18:00';
  const workingHours = useMemo(() => ({ start: whStart, end: whEnd }), [whStart, whEnd]);

  const activeKey = `water_reminder_active_sec_${userId}`;
  const lastTickKey = `water_reminder_last_tick_${userId}`;

  const [activeSeconds, setActiveSeconds] = useState(() => (userId ? readInt(activeKey) : 0));
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [todayLogsCount, setTodayLogsCount] = useState(() =>
    userId ? readInt(`water_reminder_today_${userId}_${todayKeyDate()}`) : 0
  );

  const activeSecondsRef = useRef(activeSeconds);
  activeSecondsRef.current = activeSeconds;
  const isLoggingRef = useRef(false);
  const todayCountRef = useRef(todayLogsCount);
  const waterLogs = user?.waterReminder?.logs;
  const waterLogsRef = useRef(waterLogs);
  useEffect(() => {
    todayCountRef.current = todayLogsCount;
  }, [todayLogsCount]);
  useEffect(() => {
    waterLogsRef.current = waterLogs;
  }, [waterLogs]);

  // Sync today's count from user model if available
  useEffect(() => {
    if (!Array.isArray(waterLogs)) return;
    const todayStr = todayKeyDate();
    const count = waterLogs.filter((l) => l.date === todayStr).length;
    setTodayLogsCount(count);
    if (userId) writeLS(`water_reminder_today_${userId}_${todayStr}`, count);
  }, [waterLogs, userId]);

  // Called right before a reminder opens: make sure the count belongs to *today*
  // (handles midnight rollover and glasses logged from another tab)
  const refreshTodayCount = useCallback(() => {
    if (!userId) return;
    const todayStr = todayKeyDate();
    const logs = waterLogsRef.current;
    const fromLogs = Array.isArray(logs) ? logs.filter((l) => l.date === todayStr).length : 0;
    const count = Math.max(fromLogs, readInt(`water_reminder_today_${userId}_${todayStr}`));
    todayCountRef.current = count;
    setTodayLogsCount(count);
  }, [userId]);

  // Keep activeSeconds in sync with user change
  useEffect(() => {
    if (!userId) return;
    const val = readInt(activeKey);
    setActiveSeconds(val);
    activeSecondsRef.current = val;
  }, [userId, activeKey]);

  const closeAllAlerts = useCallback(() => {
    toast.dismiss(WATER_REMINDER_TOAST_ID);
    stopWaterReminderSound();
    stopTitleBlink();
    closeWaterDesktopNotification();
    setIsReminderOpen(false);
  }, []);

  const setTimerValue = useCallback(
    (val) => {
      setActiveSeconds(val);
      activeSecondsRef.current = val;
      if (userId) writeLS(activeKey, val);
    },
    [userId, activeKey]
  );

  // Reset timer when settings are saved
  useEffect(() => {
    const handleReset = () => {
      setTimerValue(0);
      closeAllAlerts();
    };
    window.addEventListener('water-reminder-reset-timer', handleReset);
    return () => window.removeEventListener('water-reminder-reset-timer', handleReset);
  }, [setTimerValue, closeAllAlerts]);

  // When user returns to tab, restore tab title
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') stopTitleBlink();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  // Cross-tab synchronization of timer & today's count
  useEffect(() => {
    if (!userId) return;

    const handleStorage = (e) => {
      if (e.key === activeKey) {
        const val = e.newValue ? parseInt(e.newValue, 10) || 0 : 0;
        activeSecondsRef.current = val;
        setActiveSeconds(val);
        // Another tab logged / closed / snoozed -> close popup here too
        if (val < targetSeconds && isReminderOpen) closeAllAlerts();
      }
      if (e.key === `water_reminder_today_${userId}_${todayKeyDate()}`) {
        setTodayLogsCount(e.newValue ? parseInt(e.newValue, 10) || 0 : 0);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [userId, activeKey, targetSeconds, isReminderOpen, closeAllAlerts]);

  // Reminders turned OFF (or logged out): stop everything immediately and clear the timer
  useEffect(() => {
    if (isEnabled) return;
    closeAllAlerts();
    // Only wipe progress when we *know* reminders are off (not while settings are still loading)
    if (userId && settingsKnown) {
      setTimerValue(0);
      try {
        localStorage.removeItem(lastTickKey);
      } catch {
        /* ignore */
      }
    }
  }, [isEnabled, settingsKnown, userId, lastTickKey, closeAllAlerts, setTimerValue]);

  // Main timer: counts elapsed time within working hours, shared across all open tabs
  useEffect(() => {
    if (!isEnabled) return undefined;

    const timer = setInterval(() => {
      const now = Date.now();
      const sharedActive = readInt(activeKey);

      // Already due (this tab or another tab reached it) -> show popup here too, stop counting
      if (sharedActive >= targetSeconds) {
        activeSecondsRef.current = sharedActive;
        if (!isReminderOpen && isWithinWorkingHours(workingHours)) {
          refreshTodayCount();
          setIsReminderOpen(true);
        }
        writeLS(lastTickKey, now);
        return;
      }

      // Multi-tab dedupe: one shared clock, only one tab counts each whole second.
      // The tick marker only advances by the whole seconds counted, so the sub-second
      // remainder is kept (no rounding drift, no double counting between tabs).
      const sharedLastTick = readInt(lastTickKey);
      let deltaSec = 1;
      if (sharedLastTick) {
        deltaSec = Math.floor((now - sharedLastTick) / 1000);
        if (deltaSec < 1) return;
        // Clock moved backwards, or device slept / browser closed for a long time -> don't count that gap
        if (deltaSec > MAX_TICK_GAP_SEC) {
          writeLS(lastTickKey, now);
          return;
        }
        writeLS(lastTickKey, sharedLastTick + deltaSec * 1000);
      } else {
        writeLS(lastTickKey, now);
      }

      // Paused outside working hours
      if (deltaSec === 0 || !isWithinWorkingHours(workingHours)) return;

      const nextSeconds = Math.min(sharedActive + deltaSec, targetSeconds);
      activeSecondsRef.current = nextSeconds;
      setActiveSeconds(nextSeconds);
      writeLS(activeKey, nextSeconds);

      // This tab crossed the threshold -> it owns the sound / desktop notification
      if (nextSeconds >= targetSeconds && !isReminderOpen) {
        refreshTodayCount();
        setIsReminderOpen(true);
        playWaterReminderSound();

        if (document.visibilityState !== 'visible' || !document.hasFocus()) {
          const drunk = todayCountRef.current;
          const left = Math.max(0, WATER_DAILY_GOAL - drunk);
          showWaterDesktopNotification({
            title: '💧 Time to drink water!',
            body:
              left > 0
                ? `${drunk} of ${WATER_DAILY_GOAL} glasses today — ${left} more to go. Take a sip!`
                : `Daily goal reached (${drunk} glasses). A sip now keeps you fresh!`,
            onClick: () => {
              try {
                window.focus();
              } catch {
                /* ignore */
              }
            },
          });
          startTitleBlink('💧 Drink Water! (Break Time)');
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isEnabled, activeKey, lastTickKey, targetSeconds, workingHours, isReminderOpen, refreshTodayCount]);

  // Dismiss (×): close and start a fresh interval
  const handleClose = useCallback(() => {
    closeAllAlerts();
    setTimerValue(0);
  }, [closeAllAlerts, setTimerValue]);

  // Snooze: next reminder fires after `snoozeMinutes` (never longer than the interval)
  const handleSnooze = useCallback(
    (snoozeMinutes = 30) => {
      closeAllAlerts();
      if (!isEnabled) return;
      const mins = typeof snoozeMinutes === 'number' && snoozeMinutes > 0 ? snoozeMinutes : 30;
      const snoozeSeconds = Math.min(mins * 60, targetSeconds);
      setTimerValue(targetSeconds - snoozeSeconds);
      toast.success(`Reminder snoozed for ${Math.round(snoozeSeconds / 60)} minutes`, {
        duration: 3000,
        icon: '⏰',
        style: {
          borderRadius: '16px',
          background: '#ffffff',
          color: '#0f172a',
          fontSize: '13px',
          fontWeight: '700',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
        },
      });
    },
    [isEnabled, targetSeconds, closeAllAlerts, setTimerValue]
  );

  // Log a glass of water
  const handleLogGlass = useCallback(async () => {
    closeAllAlerts();
    if (isEnabled) setTimerValue(0);

    if (isLoggingRef.current) return; // prevent double-click duplicates
    if (todayLogsCount >= WATER_MAX_LOGS_PER_DAY) {
      toast.error(`Daily limit reached (${WATER_MAX_LOGS_PER_DAY} glasses)`);
      return;
    }

    isLoggingRef.current = true;
    let newCount;
    try {
      const res = await dispatch(logWaterBreak()).unwrap();
      newCount = typeof res?.countToday === 'number' ? res.countToday : todayLogsCount + 1;
      setTodayLogsCount(newCount);
      if (userId) {
        writeLS(`water_reminder_today_${userId}_${todayKeyDate()}`, newCount);
        writeLS(`water_reminder_last_log_${userId}`, Date.now());
      }
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to log glass of water');
      return;
    } finally {
      isLoggingRef.current = false;
    }

    const left = Math.max(0, WATER_DAILY_GOAL - newCount);
    toast.custom(
      (t) => (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-3 pl-2 pr-4 py-2 rounded-2xl bg-white dark:bg-[#121c18] border border-emerald-200 dark:border-emerald-800/60 shadow-xl transition-all duration-300 ${
            t.visible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
          }`}
        >
          <img
            src="/assets/water-mascot.png"
            alt=""
            aria-hidden="true"
            className="w-11 h-11 object-contain select-none"
          />
          <div>
            <p className="text-xs font-black text-slate-800 dark:text-slate-100">
              {left > 0 ? 'Glass logged! 💧' : 'Daily goal reached! 🎉'}
            </p>
            <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {newCount} of {WATER_DAILY_GOAL} today
              {left > 0 ? ` · ${left} more to go` : ' · great job!'}
            </p>
          </div>
        </div>
      ),
      { duration: 3500 }
    );
  }, [dispatch, userId, isEnabled, todayLogsCount, closeAllAlerts, setTimerValue]);

  return {
    isEnabled,
    intervalMinutes,
    targetSeconds,
    workingHours,
    activeSeconds,
    isReminderOpen,
    setIsReminderOpen,
    todayLogsCount,
    remainingToday: Math.max(0, WATER_DAILY_GOAL - todayLogsCount),
    handleClose,
    handleSnooze,
    handleLogGlass,
  };
};

export default useWaterReminder;
