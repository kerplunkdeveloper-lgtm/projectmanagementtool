import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import { FiCheck, FiChevronLeft, FiChevronRight, FiDownload, FiPlus, FiSliders } from "react-icons/fi";
import {
  habitError,
  useCreateHabitsMutation,
  useDeleteHabitMutation,
  useGetHabitBoardQuery,
  useReorderHabitsMutation,
  useUpdateHabitDayMutation,
  useUpdateHabitMutation,
} from "../../features/habits/habitApi";
import {
  STARTER_HABITS,
  addDays,
  addMonths,
  fromKey,
  indexDays,
  isDone,
  isDue,
  monthCsv,
  monthOf,
  monthView,
  percent,
  perfectStreak,
  toKey,
} from "./habitStats";
import HabitSheet from "./HabitSheet";
import TodayCard from "./TodayCard";
import Insights from "./Insights";
import { HabitForm, ManageHabits } from "./HabitDialogs";
import { Celebrations, RewardsCard } from "./Rewards";
import AnimatedEmoji from "./AnimatedEmoji";
import CountUp from "./CountUp";
import { XP_PER_PERFECT_DAY, XP_PER_TICK, computeRewards } from "./habitRewards";
import { confettiRain, tickBurst } from "./celebrate";
import "./habits.css";
import "./habitsMotion.css";

const NONE = [];

// Rolls over at midnight without a reload
const useToday = () => {
  const [today, setToday] = useState(() => toKey(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(toKey(new Date())), 60000);
    return () => clearInterval(timer);
  }, []);
  return today;
};

const monthName = (month, options) => fromKey(`${month}-01`).toLocaleDateString(undefined, options);

const StarterSet = ({ saving, onAdd, onCustom }) => {
  const [picked, setPicked] = useState(() => STARTER_HABITS.map((h) => h.name));
  const chosen = STARTER_HABITS.filter((h) => picked.includes(h.name));
  return (
    <section className="ht-panel ht-rise p-5 sm:p-8 max-w-2xl mx-auto">
      <h2 className="text-xl font-bold">Start your habit sheet</h2>
      <p className="ht-muted text-sm mt-1">Pick the habits you want to tick off each day. You can change them any time.</p>
      <div className="grid gap-2 sm:grid-cols-2 mt-5">
        {STARTER_HABITS.map((habit, i) => {
          const on = picked.includes(habit.name);
          return (
            <button
              key={habit.name}
              type="button"
              className="ht-chip"
              aria-pressed={on}
              onClick={() => setPicked(on ? picked.filter((n) => n !== habit.name) : [...picked, habit.name])}
            >
              <span className={`ht-box ${on ? "is-done" : ""}`}>{on && <FiCheck size={12} strokeWidth={3.5} />}</span>
              <span className="text-[13px] font-bold">
                <AnimatedEmoji char={habit.icon} loop={on} index={i} className="mr-1.5" />
                {habit.name}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 mt-5">
        <button type="button" className="ht-btn ht-btn-solid" disabled={!chosen.length || saving} onClick={() => onAdd(chosen)}>
          Add {chosen.length} {chosen.length === 1 ? "habit" : "habits"}
        </button>
        <button type="button" className="ht-btn" onClick={onCustom}>Create my own</button>
      </div>
    </section>
  );
};

const HabitTracker = () => {
  const { data, isLoading, isError, refetch } = useGetHabitBoardQuery();
  const [createHabits, { isLoading: creating }] = useCreateHabitsMutation();
  const [updateHabit, { isLoading: updating }] = useUpdateHabitMutation();
  const [deleteHabit] = useDeleteHabitMutation();
  const [reorderHabits] = useReorderHabitsMutation();
  const [updateDay] = useUpdateHabitDayMutation();

  const today = useToday();
  const [picked, setPicked] = useState(null);
  const month = picked ?? monthOf(today);
  const setMonth = (next) => {
    if (next === month) return;
    setSlide(next < month ? "ht-from-left" : "ht-from-right");
    setPicked(next === monthOf(today) ? null : next);
  };
  const [form, setForm] = useState(null); // null, {} to add, { habit } to edit
  const [managing, setManaging] = useState(false);
  const [slide, setSlide] = useState(""); // which way the sheet moves in after a month change
  const user = useSelector((state) => state.auth.user);
  const userId = user?._id || user?.id;

  const habits = data?.habits || NONE;
  const index = useMemo(() => indexDays(data?.days), [data?.days]);
  const view = useMemo(() => monthView(habits, index, month, today), [habits, index, month, today]);
  const streak = useMemo(() => perfectStreak(habits, index, today), [habits, index, today]);
  const rewards = useMemo(() => computeRewards(habits, index, today), [habits, index, today]);

  const isCurrent = month === monthOf(today);
  const tabs = useMemo(() => {
    const first = habits.reduce((min, h) => (h.startDate < min ? h.startDate : min), today);
    const list = [];
    for (let m = monthOf(today); m >= monthOf(first) && list.length < 12; m = addMonths(m, -1)) list.unshift(m);
    return list;
  }, [habits, today]);

  const save = async (request, success) => {
    try {
      await request.unwrap();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(habitError(error));
      return false;
    }
  };

  // `element` is what was clicked; the celebration starts from there
  const toggle = (habit, date, element) => {
    const done = !isDone(index, date, habit._id);
    if (done) {
      const due = habits.filter((h) => isDue(h, date));
      const completesDay = isDue(habit, date) && due.every((h) => h._id === habit._id || isDone(index, date, h._id));
      tickBurst(element, { emoji: habit.icon, points: XP_PER_TICK + (completesDay ? XP_PER_PERFECT_DAY : 0) });
      if (completesDay && date === today) {
        confettiRain();
        toast.success("All habits done today 🎉", { id: "habits-day-done" });
      }
    }
    updateDay({ date, habitId: habit._id, done });
  };
  const score = (date, field, value) => updateDay({ date, [field]: value });

  const saveForm = async (values) => {
    const request = form.habit ? updateHabit({ id: form.habit._id, ...values }) : createHabits(values);
    if (await save(request, form.habit ? "Habit saved" : "Habit added")) setForm(null);
  };

  // An archived habit stops counting from today, unless today is already ticked
  const archive = async (habit) => {
    const endDate = isDone(index, today, habit._id) ? today : addDays(today, -1);
    if (await save(updateHabit({ id: habit._id, endDate }), "Habit archived")) setForm(null);
  };
  const restore = (habit) => save(updateHabit({ id: habit._id, endDate: null }), "Habit restored");
  const remove = async (habit) => {
    if (await save(deleteHabit(habit._id), "Habit deleted")) setForm(null);
  };

  const move = (from, step) => {
    const ids = habits.map((h) => h._id);
    [ids[from], ids[from + step]] = [ids[from + step], ids[from]];
    reorderHabits(ids);
  };

  const exportCsv = () => {
    // The byte-order mark makes Excel read the file as UTF-8
    const blob = new Blob(["﻿", monthCsv(view, index)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `habits-${month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (isLoading) {
    return (
      <div className="ht p-1">
        <div className="ht-panel p-10 text-center text-sm ht-muted" role="status">Loading your habits…</div>
      </div>
    );
  }

  if (isError && !data) {
    return (
      <div className="ht p-1">
        <div className="ht-panel p-10 text-center">
          <p className="text-sm font-bold">Your habits could not be loaded.</p>
          <button type="button" className="ht-btn mt-3" onClick={refetch}>Try again</button>
        </div>
      </div>
    );
  }

  const count = view.rows.length;

  return (
    <div className="ht p-2 sm:p-3 space-y-3">
      <Celebrations key={userId} userId={userId} rewards={rewards} />
      {!habits.length ? (
        <StarterSet saving={creating} onAdd={(chosen) => save(createHabits({ habits: chosen.map((h) => ({ ...h, startDate: `${monthOf(today)}-01` })) }), "Habits added")} onCustom={() => setForm({})} />
      ) : (
        <>
          <header className="ht-panel ht-rise px-3 py-2.5 lg:pr-12 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-3">
              <button type="button" className="ht-btn ht-btn-icon" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= "2020-01"} aria-label="Previous month">
                <FiChevronLeft />
              </button>
              <div className="text-center min-w-[120px]">
                <h1 className="ht-month">{monthName(month, { month: "long" })}</h1>
                <div className="ht-muted text-[11px] font-semibold mt-0.5">
                  {month.slice(0, 4)}, {count} {count === 1 ? "habit" : "habits"}
                </div>
              </div>
              <button type="button" className="ht-btn ht-btn-icon" onClick={() => setMonth(addMonths(month, 1))} disabled={isCurrent} aria-label="Next month">
                <FiChevronRight />
              </button>
            </div>

            <div className="flex-1 min-w-[200px]">
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <span className="text-xs font-bold">Month progress</span>
                <span className="ht-num text-base font-extrabold leading-none">
                  <CountUp value={percent(view.totals.pct)} suffix="%" />
                </span>
              </div>
              <div className="ht-bar" role="progressbar" aria-label="Month progress" aria-valuenow={percent(view.totals.pct)} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${view.totals.pct * 100}%` }} />
              </div>
              <div className="ht-muted ht-num text-[11px] mt-1">
                {view.totals.actual} of {view.totals.goal} planned ticks done
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!isCurrent && <button type="button" className="ht-btn" onClick={() => setMonth(monthOf(today))}>This month</button>}
              <button type="button" className="ht-btn" onClick={() => setManaging(true)}><FiSliders /> Manage</button>
              <button type="button" className="ht-btn" onClick={exportCsv} disabled={!count}><FiDownload /> Export</button>
              <button type="button" className="ht-btn ht-btn-solid" onClick={() => setForm({})}><FiPlus /> Add habit</button>
            </div>
          </header>

          {/* Check-in on the left, rewards on the right; stacked on smaller screens */}
          <div className={`grid grid-cols-1 gap-3 ${isCurrent && count > 0 ? "xl:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]" : ""}`}>
            {isCurrent && count > 0 && (
              <TodayCard today={today} rows={view.rows} index={index} streak={streak} onToggle={toggle} onScore={score} />
            )}
            <RewardsCard rewards={rewards} />
          </div>

          <section className="ht-panel ht-rise overflow-hidden" style={{ "--i": 3 }} aria-label={`Habit sheet for ${monthName(month, { month: "long", year: "numeric" })}`}>
            <div key={month} className={slide}>
              {count ? (
                <HabitSheet view={view} index={index} onToggle={toggle} onScore={score} onEdit={(habit) => setForm({ habit })} />
              ) : (
                <p className="ht-muted text-sm text-center py-10 px-4">No habits were being tracked in {monthName(month, { month: "long", year: "numeric" })}.</p>
              )}
            </div>
            {tabs.length > 1 && (
              <nav className="ht-tabs" aria-label="Months">
                {tabs.map((m) => (
                  <button key={m} type="button" className="ht-tab" aria-current={m === month} onClick={() => setMonth(m)}>
                    {monthName(m, { month: "short", year: "numeric" })}
                  </button>
                ))}
              </nav>
            )}
          </section>

          {count > 0 && <Insights view={view} habits={habits} index={index} today={today} />}
        </>
      )}

      {form && (
        <HabitForm
          key={form.habit?._id || "new"}
          habit={form.habit}
          existingNames={habits.map((h) => h.name.toLowerCase())}
          today={today}
          saving={creating || updating}
          onSave={saveForm}
          onArchive={() => archive(form.habit)}
          onDelete={() => remove(form.habit)}
          onClose={() => setForm(null)}
        />
      )}
      {managing && !form && (
        <ManageHabits
          habits={habits}
          onMove={move}
          onEdit={(habit) => setForm({ habit })}
          onArchive={archive}
          onRestore={restore}
          onDelete={remove}
          onClose={() => setManaging(false)}
        />
      )}
    </div>
  );
};

export default HabitTracker;
