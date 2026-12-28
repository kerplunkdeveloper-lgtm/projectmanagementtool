// All habit tracker numbers are worked out here, from the habits and the recorded days.
// Dates are "YYYY-MM-DD" keys in the user's own calendar; keys compare correctly as strings.

const pad = (n) => String(n).padStart(2, "0");

export const toKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
// Noon, so adding days never slips across a daylight-saving change
export const fromKey = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (key, amount) => {
  const date = fromKey(key);
  date.setDate(date.getDate() + amount);
  return toKey(date);
};
export const weekday = (key) => fromKey(key).getDay();

export const monthOf = (key) => key.slice(0, 7);
export const addMonths = (month, amount) => {
  const [y, m] = month.split("-").map(Number);
  return monthOf(toKey(new Date(y, m - 1 + amount, 1, 12)));
};
export const monthKeys = (month) => {
  const [y, m] = month.split("-").map(Number);
  const length = new Date(y, m, 0).getDate();
  return Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`);
};

export const indexDays = (days = []) =>
  new Map(days.map((d) => [d.date, { done: new Set(d.done), mood: d.mood ?? null, motivation: d.motivation ?? null }]));

export const isActiveOn = (habit, key) => key >= habit.startDate && (!habit.endDate || key <= habit.endDate);
export const isDue = (habit, key) => isActiveOn(habit, key) && habit.weekdays.includes(weekday(key));
export const isDone = (index, key, habitId) => Boolean(index.get(key)?.done.has(habitId));

const ratio = (done, goal) => (goal ? done / goal : 0);

// Habits due on a day and how many of them were ticked
export const dayTotals = (habits, index, key) => {
  const due = habits.filter((h) => isDue(h, key));
  const done = due.filter((h) => isDone(index, key, h._id)).length;
  return { due: due.length, done };
};

// A day that is not over yet never breaks a streak
const runStreak = (from, to, today, judge) => {
  let current = 0;
  let best = 0;
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const result = judge(key); // true: kept, false: missed, null: nothing was due
    if (result === true) {
      current += 1;
      best = Math.max(best, current);
    } else if (result === false && key !== today) {
      current = 0;
    }
  }
  return { current, best };
};

// Planned days in a row for one habit
export const habitStreak = (habit, index, today) =>
  runStreak(habit.startDate, habit.endDate && habit.endDate < today ? habit.endDate : today, today, (key) =>
    isDue(habit, key) ? isDone(index, key, habit._id) : null,
  );

// Days in a row with every planned habit done
export const perfectStreak = (habits, index, today) => {
  if (!habits.length) return { current: 0, best: 0 };
  const from = habits.reduce((min, h) => (h.startDate < min ? h.startDate : min), today);
  return runStreak(from, today, today, (key) => {
    const { due, done } = dayTotals(habits, index, key);
    return due ? done === due : null;
  });
};

// Everything the month sheet shows
export const monthView = (habits, index, month, today) => {
  const keys = monthKeys(month);
  const first = keys[0];
  const last = keys[keys.length - 1];
  // A habit archived on the day it was made has an end before its start and shows nowhere
  const visible = habits.filter((h) => h.startDate <= last && (!h.endDate || (h.endDate >= first && h.endDate >= h.startDate)));

  const columns = keys.map((key) => {
    const { due, done } = dayTotals(visible, index, key);
    const record = index.get(key);
    return {
      key,
      day: Number(key.slice(8)),
      dow: weekday(key),
      due,
      done,
      missed: due - done,
      pct: due ? done / due : null,
      isToday: key === today,
      isFuture: key > today,
      mood: record?.mood ?? null,
      motivation: record?.motivation ?? null,
    };
  });

  const rows = visible.map((habit) => {
    let goal = 0;
    let actual = 0;
    let goalSoFar = 0;
    for (const key of keys) {
      if (!isDue(habit, key)) continue;
      const done = isDone(index, key, habit._id);
      goal += 1;
      if (done) actual += 1;
      // Today counts only once it is ticked, so the morning does not look like a miss
      if (key < today || (key === today && done)) goalSoFar += 1;
    }
    return {
      habit,
      goal,
      actual,
      goalSoFar,
      pct: ratio(actual, goal),
      pctSoFar: ratio(actual, goalSoFar),
      streak: habitStreak(habit, index, today),
    };
  });

  const sum = (field) => rows.reduce((total, row) => total + row[field], 0);
  const goal = sum("goal");
  const actual = sum("actual");
  const goalSoFar = sum("goalSoFar");
  return {
    columns,
    rows,
    totals: { goal, actual, goalSoFar, pct: ratio(actual, goal), pctSoFar: ratio(actual, goalSoFar) },
  };
};

const average = (list) => list.reduce((total, n) => total + n, 0) / list.length;

// Short findings about the month. Each one is only returned when there is enough data for it.
export const monthInsights = ({ columns, rows }) => {
  const result = {};

  const rated = rows.filter((r) => r.goalSoFar >= 3).sort((a, b) => b.pctSoFar - a.pctSoFar);
  if (rated.length >= 2 && rated[0].pctSoFar > rated[rated.length - 1].pctSoFar) {
    result.strongest = rated[0];
    result.weakest = rated[rated.length - 1];
  }

  const past = columns.filter((c) => !c.isFuture && !c.isToday && c.due);
  const byWeekday = new Map();
  for (const c of past) byWeekday.set(c.dow, [...(byWeekday.get(c.dow) || []), c.pct]);
  const weekdays = [...byWeekday]
    .filter(([, list]) => list.length >= 2)
    .map(([dow, list]) => ({ dow, pct: average(list) }))
    .sort((a, b) => b.pct - a.pct);
  if (weekdays.length >= 2 && weekdays[0].pct > weekdays[weekdays.length - 1].pct) result.bestDay = weekdays[0];

  const moodDays = columns.filter((c) => !c.isFuture && c.due && c.mood !== null);
  const good = moodDays.filter((c) => c.pct >= 0.7).map((c) => c.mood);
  const rest = moodDays.filter((c) => c.pct < 0.7).map((c) => c.mood);
  if (good.length >= 3 && rest.length >= 3) result.mood = { good: average(good), rest: average(rest) };

  return result;
};

// The last `weeks` weeks, Monday first, for the consistency calendar
export const historyWeeks = (habits, index, today, weeks = 53) => {
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  let key = addDays(monday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, () =>
    Array.from({ length: 7 }, () => {
      const current = key;
      key = addDays(key, 1);
      if (current > today) return { key: current, due: 0, done: 0, level: null };
      const { due, done } = dayTotals(habits, index, current);
      const level = !due || !done ? 0 : Math.min(4, Math.ceil((done / due) * 4));
      return { key: current, due, done, level };
    }),
  );
};

export const percent = (value) => Math.round(value * 100);

// Spreadsheet apps run cells that start with these characters as formulas
const csvCell = (value) => {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export const monthCsv = ({ columns, rows }, index) => {
  const header = ["Habit", ...columns.map((c) => c.day), "Goal", "Done", "Progress %"];
  const body = rows.map((row) => [
    row.habit.name,
    ...columns.map((c) => (!isDue(row.habit, c.key) || c.isFuture ? "" : isDone(index, c.key, row.habit._id) ? 1 : 0)),
    row.goal,
    row.actual,
    percent(row.pct),
  ]);
  const scores = ["mood", "motivation"].map((field) => [
    field === "mood" ? "Mood" : "Motivation",
    ...columns.map((c) => c[field] ?? ""),
  ]);
  return [header, ...body, ...scores].map((line) => line.map(csvCell).join(",")).join("\r\n");
};

// Smooth line through the points that never overshoots them (monotone cubic)
export const smoothPath = (points) => {
  if (points.length < 2) return "";
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    if (slopes[i - 1] * slopes[i] <= 0) return 0;
    return 2 / (1 / slopes[i - 1] + 1 / slopes[i]);
  });
  return points.slice(1).reduce((path, p, i) => {
    const from = points[i];
    const third = (p.x - from.x) / 3;
    return `${path} C ${from.x + third} ${from.y + tangents[i] * third} ${p.x - third} ${p.y - tangents[i + 1] * third} ${p.x} ${p.y}`;
  }, `M ${points[0].x} ${points[0].y}`);
};

export const STARTER_HABITS = [
  { name: "Wake up at 05:00", icon: "⏰" },
  { name: "Gym", icon: "🏋️" },
  { name: "Reading / Learning", icon: "📚" },
  { name: "Day planning", icon: "🗓️" },
  { name: "Budget tracking", icon: "💰" },
  { name: "Project work", icon: "💻" },
  { name: "No alcohol", icon: "🚱" },
  { name: "Social media detox", icon: "📵" },
  { name: "Goal journaling", icon: "📝" },
  { name: "Cold shower", icon: "🚿" },
];
