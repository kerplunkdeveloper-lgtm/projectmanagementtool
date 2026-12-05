import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';
import useWaterReminder, { WATER_DAILY_GOAL } from '../../hooks/useWaterReminder.jsx';
import WaterReminderToast from './WaterReminderToast';
import { playWaterReminderSound, stopWaterReminderSound } from '../../utils/sound';

/**
 * WaterReminderManager
 * Global component: connects the water reminder timer with the compact toast card
 * (top-center, non-blocking) and plays drinkwater.mp3 while it is open.
 */
const WaterReminderManager = () => {
  const { isReminderOpen, handleClose, handleSnooze, handleLogGlass, todayLogsCount } =
    useWaterReminder();

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isLogging, setIsLogging] = useState(false);
  const isLoggingRef = useRef(false);

  // Manual preview trigger from Settings (works even when reminders are off)
  useEffect(() => {
    const handlePreview = () => setIsPreviewOpen(true);
    window.addEventListener('trigger-water-reminder-preview', handlePreview);
    return () => window.removeEventListener('trigger-water-reminder-preview', handlePreview);
  }, []);

  const isOpen = isReminderOpen || isPreviewOpen;

  // Sound follows the card: play while open, stop when it closes / unmounts
  useEffect(() => {
    if (isOpen) playWaterReminderSound();
    else stopWaterReminderSound();
  }, [isOpen]);

  useEffect(() => () => stopWaterReminderSound(), []);

  const handleToastClose = useCallback(() => {
    stopWaterReminderSound();
    setIsPreviewOpen(false);
    if (isReminderOpen) handleClose();
  }, [isReminderOpen, handleClose]);

  const handleToastSnooze = useCallback(() => {
    stopWaterReminderSound();
    setIsPreviewOpen(false);
    // Preview snooze must not touch the real reminder timer
    if (isReminderOpen) handleSnooze(30);
  }, [isReminderOpen, handleSnooze]);

  const handleToastLog = useCallback(async () => {
    if (isLoggingRef.current) return;
    isLoggingRef.current = true;
    setIsLogging(true);
    stopWaterReminderSound();
    setIsPreviewOpen(false);
    try {
      await handleLogGlass();
    } finally {
      isLoggingRef.current = false;
      setIsLogging(false);
    }
  }, [handleLogGlass]);

  // Escape dismisses the card
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleToastClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleToastClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="pointer-events-none fixed z-99990 top-4 inset-x-0 px-3 flex justify-center">
      <AnimatePresence>
        {isOpen && (
          <WaterReminderToast
            key="water-reminder"
            className="pointer-events-auto"
            onLog={handleToastLog}
            onSnooze={handleToastSnooze}
            onClose={handleToastClose}
            todayCount={todayLogsCount}
            dailyGoal={WATER_DAILY_GOAL}
            isLogging={isLogging}
          />
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
};

export const triggerWaterReminderPreview = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('trigger-water-reminder-preview'));
  }
};

export default WaterReminderManager;
