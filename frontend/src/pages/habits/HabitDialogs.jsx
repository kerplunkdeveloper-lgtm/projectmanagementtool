import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiArchive, FiArrowDown, FiArrowUp, FiCheck, FiEdit2, FiRotateCcw, FiTrash2, FiX } from "react-icons/fi";
import { STARTER_HABITS } from "./habitStats";
import AnimatedEmoji from "./AnimatedEmoji";

const ICONS = ["✅", "⏰", "🏋️", "📚", "🗓️", "💰", "💻", "🚱", "📵", "📝", "🚿", "🏃", "🧘", "💧", "🥗", "😴", "🚶", "🎯", "🎨", "🎸", "🌱", "🙏", "🦷", "🚭"];
const WEEKDAYS = [
  [1, "Mo"], [2, "Tu"], [3, "We"], [4, "Th"], [5, "Fr"], [6, "Sa"], [0, "Su"],
];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORK_DAYS = [1, 2, 3, 4, 5];

export const Dialog = ({ title, onClose, children, wide = false, keepOnBackdrop = false }) => {
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.querySelector("[data-autofocus]")?.focus();
    const key = (event) => event.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="ht ht-overlay" onMouseDown={(event) => !keepOnBackdrop && event.target === event.currentTarget && onClose()}>
      <div ref={ref} className={`ht-panel ht-dialog p-5 ${wide ? "is-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" className="ht-btn ht-btn-icon" onClick={onClose} aria-label="Close">
            <FiX />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
};

export const HabitForm = ({ habit, existingNames, today, saving, onSave, onArchive, onDelete, onClose }) => {
  const [name, setName] = useState(habit?.name || "");
  const [icon, setIcon] = useState(habit?.icon || "✅");
  const [weekdays, setWeekdays] = useState(habit?.weekdays || EVERY_DAY);
  const [startDate, setStartDate] = useState(habit?.startDate || `${today.slice(0, 7)}-01`);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const ideas = habit ? [] : STARTER_HABITS.filter((idea) => !existingNames.includes(idea.name.toLowerCase()));
  const same = (list) => list.length === weekdays.length && list.every((d) => weekdays.includes(d));
  const valid = name.trim() && weekdays.length && startDate;

  const submit = (event) => {
    event.preventDefault();
    if (valid) onSave({ name: name.trim(), icon, weekdays, startDate });
  };

  return (
    <Dialog title={habit ? "Edit habit" : "Add a habit"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-bold">
          <span className="block mb-1.5">Habit</span>
          <input
            data-autofocus
            className="ht-input"
            value={name}
            maxLength={60}
            placeholder="Read 20 pages"
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        {ideas.length > 0 && !name && (
          <div className="flex flex-wrap gap-1.5">
            {ideas.map((idea) => (
              <button
                key={idea.name}
                type="button"
                className="ht-btn"
                onClick={() => {
                  setName(idea.name);
                  setIcon(idea.icon);
                }}
              >
                <AnimatedEmoji char={idea.icon} /> {idea.name}
              </button>
            ))}
          </div>
        )}

        <fieldset>
          <legend className="text-xs font-bold mb-1.5">Icon</legend>
          <div className="grid grid-cols-8 gap-1">
            {ICONS.map((choice) => (
              <button
                key={choice}
                type="button"
                className="ht-score text-base"
                style={{ height: 36, ...(icon === choice ? { background: "var(--ht-today)", borderColor: "var(--ht-done)", boxShadow: "inset 0 0 0 1px var(--ht-done)" } : null) }}
                aria-pressed={icon === choice ? "mixed" : false}
                onClick={() => setIcon(choice)}
              >
                <AnimatedEmoji char={choice} loop={icon === choice} />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs font-bold mb-1.5">Days I plan to do it</legend>
          <div className="flex gap-1">
            {WEEKDAYS.map(([day, label]) => (
              <button
                key={day}
                type="button"
                className="ht-score"
                aria-pressed={weekdays.includes(day)}
                onClick={() => setWeekdays(weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day])}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 mt-2">
            <button type="button" className="ht-btn" aria-pressed={same(EVERY_DAY)} onClick={() => setWeekdays(EVERY_DAY)}>
              Every day
            </button>
            <button type="button" className="ht-btn" aria-pressed={same(WORK_DAYS)} onClick={() => setWeekdays(WORK_DAYS)}>
              Monday to Friday
            </button>
          </div>
        </fieldset>

        <label className="block text-xs font-bold">
          <span className="block mb-1.5">Count it from</span>
          <input
            type="date"
            className="ht-input"
            value={startDate}
            min="2020-01-01"
            max={today}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {habit ? (
            <div className="flex gap-1.5">
              {!habit.endDate && (
                <button type="button" className="ht-btn" onClick={onArchive} title="Stop tracking, keep the history">
                  <FiArchive /> Archive
                </button>
              )}
              <button type="button" className="ht-btn ht-btn-danger" onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}>
                <FiTrash2 /> {confirmDelete ? "Delete with its history" : "Delete"}
              </button>
            </div>
          ) : (
            <span />
          )}
          <button type="submit" className="ht-btn ht-btn-solid btn-ghost" disabled={!valid || saving}>
            <FiCheck /> {habit ? "Save changes" : "Add habit"}
          </button>
        </div>
      </form>
    </Dialog>
  );
};

export const ManageHabits = ({ habits, onMove, onEdit, onArchive, onRestore, onDelete, onClose }) => {
  const [confirming, setConfirming] = useState(null);
  return (
    <Dialog title="Manage habits" onClose={onClose}>
      <ul className="space-y-1.5">
        {habits.map((habit, i) => (
          <li key={habit._id} className="ht-panel flex items-center gap-2 p-2">
            <AnimatedEmoji char={habit.icon} />
            <span className={`min-w-0 flex-1 truncate text-[13px] font-bold ${habit.endDate ? "ht-muted" : ""}`}>
              {habit.name}
              {habit.endDate && <span className="block text-[11px] font-semibold">Archived</span>}
            </span>
            {confirming === habit._id ? (
              <>
                <button type="button" className="ht-btn ht-btn-danger" onClick={() => onDelete(habit)}>Delete with history</button>
                <button type="button" className="ht-btn" onClick={() => setConfirming(null)}>Keep</button>
              </>
            ) : (
              <>
                <button type="button" className="ht-btn ht-btn-icon" disabled={i === 0} onClick={() => onMove(i, -1)} aria-label={`Move ${habit.name} up`}><FiArrowUp /></button>
                <button type="button" className="ht-btn ht-btn-icon" disabled={i === habits.length - 1} onClick={() => onMove(i, 1)} aria-label={`Move ${habit.name} down`}><FiArrowDown /></button>
                <button type="button" className="ht-btn ht-btn-icon" onClick={() => onEdit(habit)} aria-label={`Edit ${habit.name}`}><FiEdit2 /></button>
                {habit.endDate ? (
                  <button type="button" className="ht-btn ht-btn-icon" onClick={() => onRestore(habit)} aria-label={`Restore ${habit.name}`} title="Restore"><FiRotateCcw /></button>
                ) : (
                  <button type="button" className="ht-btn ht-btn-icon" onClick={() => onArchive(habit)} aria-label={`Archive ${habit.name}`} title="Archive"><FiArchive /></button>
                )}
                <button type="button" className="ht-btn ht-btn-icon ht-btn-danger" onClick={() => setConfirming(habit._id)} aria-label={`Delete ${habit.name}`}><FiTrash2 /></button>
              </>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
};
