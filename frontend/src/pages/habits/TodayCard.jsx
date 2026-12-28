import { useState } from "react";
import { FiCheck, FiChevronDown, FiChevronUp } from "react-icons/fi";
import { LuFlame } from "react-icons/lu";
import AnimatedEmoji from "./AnimatedEmoji";
import { fromKey, isDone, isDue } from "./habitStats";

const RADIUS = 30;
const LENGTH = 2 * Math.PI * RADIUS;
const STORAGE_KEY = "habits_today_open";

const readOpen = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
};

// One face for each score, so the choice reads at a glance
const MOOD_FACES = ["😫", "😞", "😟", "😕", "😐", "🙂", "😊", "😄", "😁", "🤩"];
const DRIVE_FACES = ["🥱", "🐌", "🐢", "😐", "🚶", "🏃", "💪", "⚡", "🔥", "🚀"];

const Ratings = ({ label, value, faces, onPick }) => (
  <div>
    <div className="flex items-center justify-between text-xs font-bold mb-1.5 min-h-6">
      <span>{label}</span>
      <span className="ht-muted ht-num flex items-center gap-1.5">
        {value ? (
          <>
            <span key={value} className="ht-face" aria-hidden="true">{faces[value - 1]}</span>
            {value} of 10
          </>
        ) : (
          "Not rated"
        )}
      </span>
    </div>
    <div className="flex gap-1" role="group" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => (
        <button
          key={score}
          type="button"
          className="ht-score ht-num"
          aria-pressed={value === score}
          onClick={() => onPick(value === score ? null : score)}
        >
          {score}
        </button>
      ))}
    </div>
  </div>
);

// Everything needed for the daily check-in, without hunting for today's column
const TodayCard = ({ today, rows, index, streak, onToggle, onScore }) => {
  const [open, setOpen] = useState(readOpen);

  const due = rows.filter((row) => isDue(row.habit, today));
  const doneCount = due.filter((row) => isDone(index, today, row.habit._id)).length;
  const record = index.get(today);
  const left = due.length - doneCount;

  const toggleOpen = () => {
    setOpen(!open);
    try {
      localStorage.setItem(STORAGE_KEY, open ? "0" : "1");
    } catch {
      // Private browsing: the choice just is not remembered
    }
  };

  return (
    <section className={`ht-panel ht-rise @container flex flex-col p-3 ${open ? "" : "self-start"}`} style={{ "--i": 1 }} aria-label="Today's check-in">
      <div className="flex items-center gap-3 sm:gap-4">
        <svg
          className={`ht-ring ${due.length && !left ? "is-full" : ""}`}
          width="56"
          height="56"
          viewBox="0 0 72 72"
          role="img"
          aria-label={`${doneCount} of ${due.length} habits done today`}
        >
          <circle className="is-track" cx="36" cy="36" r={RADIUS} />
          {doneCount > 0 && (
            <circle
              className="is-value"
              cx="36"
              cy="36"
              r={RADIUS}
              strokeDasharray={LENGTH}
              strokeDashoffset={LENGTH * (1 - doneCount / due.length)}
              transform="rotate(-90 36 36)"
            />
          )}
          <text x="36" y="41" textAnchor="middle" fontSize="15" fontWeight="800" fill="currentColor">
            {doneCount}/{due.length}
          </text>
        </svg>

        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold leading-tight">
            {fromKey(today).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          <p className="ht-muted text-xs mt-0.5">
            {!due.length ? "Nothing planned for today." : left ? `${left} left to tick today.` : "All done for today."}
          </p>
          <p className="text-xs mt-1 flex items-center gap-1 flex-wrap">
            <LuFlame size={13} style={{ color: "var(--ht-done)" }} />
            <strong className="ht-num">{streak.current}</strong> perfect {streak.current === 1 ? "day" : "days"} in a row
            <span className="ht-muted">(best {streak.best})</span>
          </p>
        </div>

        <button type="button" className="ht-btn ht-btn-icon" onClick={toggleOpen} aria-expanded={open} aria-label={open ? "Hide today's check-in" : "Show today's check-in"}>
          {open ? <FiChevronUp /> : <FiChevronDown />}
        </button>
      </div>

      {open && (
        <div className="mt-3 flex-1 grid grid-cols-1 content-between gap-3 @4xl:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]">
          <div className="grid gap-1.5 content-start [grid-template-columns:repeat(auto-fill,minmax(min(100%,176px),1fr))]">
            {due.map(({ habit, streak: run }, i) => {
              const done = isDone(index, today, habit._id);
              return (
                <button key={habit._id} type="button" className="ht-chip" aria-pressed={done} onClick={(event) => onToggle(habit, today, event.currentTarget)}>
                  <span className={`ht-box ${done ? "is-done" : ""}`}>{done && <FiCheck size={12} strokeWidth={3.5} />}</span>
                  <AnimatedEmoji char={habit.icon} loop={!done} index={i} className="flex-none text-sm" />
                  <span className="min-w-0 flex-1 line-clamp-2 break-words text-xs font-bold leading-tight">{habit.name}</span>
                  {run.current > 1 && (
                    <span className="ht-muted ht-num flex items-center gap-0.5 text-[11px] font-bold">
                      <LuFlame size={11} className="ht-flame" />
                      {run.current}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-3 content-start @2xl:grid-cols-2 @4xl:grid-cols-1">
            <Ratings label="Mood" faces={MOOD_FACES} value={record?.mood ?? null} onPick={(score) => onScore(today, "mood", score)} />
            <Ratings label="Motivation" faces={DRIVE_FACES} value={record?.motivation ?? null} onPick={(score) => onScore(today, "motivation", score)} />
          </div>
        </div>
      )}
    </section>
  );
};

export default TodayCard;
