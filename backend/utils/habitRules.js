// Validation for the habit tracker. No database access, so it can be checked on its own.
const MAX_HABITS = 50;
const EARLIEST_DATE = "2020-01-01";
// The furthest timezone ahead of UTC: a user there can be this far into "tomorrow"
const MAX_TZ_AHEAD_MS = 14 * 60 * 60 * 1000;

const isDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

// The latest date that is "today" anywhere in the world right now
const latestToday = (now = new Date()) =>
  new Date(now.getTime() + MAX_TZ_AHEAD_MS).toISOString().slice(0, 10);

// Returns { value } with only the fields that may be written, or { error }.
// With partial: true (an edit) fields that were not sent are left alone.
const cleanHabit = (body = {}, { partial = false, now = new Date() } = {}) => {
  const value = {};
  const wants = (field) => !partial || body[field] !== undefined;

  if (wants("name")) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return { error: "Habit name is required" };
    if (name.length > 60) return { error: "Habit name can be 60 characters at most" };
    value.name = name;
  }

  if (body.icon !== undefined) {
    if (typeof body.icon !== "string" || body.icon.length > 16) return { error: "Invalid icon" };
    value.icon = body.icon || "✅";
  }

  if (body.weekdays !== undefined) {
    const days = Array.isArray(body.weekdays) ? body.weekdays : [];
    if (!days.length || days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      return { error: "Pick at least one day of the week" };
    }
    value.weekdays = [...new Set(days)].sort((a, b) => a - b);
  }

  if (wants("startDate")) {
    if (!isDate(body.startDate) || body.startDate < EARLIEST_DATE || body.startDate > latestToday(now)) {
      return { error: "Start date must be a day from 2020 up to today" };
    }
    value.startDate = body.startDate;
  }

  if (body.endDate !== undefined) {
    if (body.endDate !== null && !isDate(body.endDate)) return { error: "Invalid end date" };
    value.endDate = body.endDate;
  }

  return { value };
};

// A day's update: tick / untick one habit, and or set mood and motivation (null clears)
const cleanDayUpdate = (date, body = {}, now = new Date()) => {
  if (!isDate(date) || date < EARLIEST_DATE) return { error: "Invalid date" };
  if (date > latestToday(now)) return { error: "That day has not started yet" };

  const value = {};
  if (body.habitId !== undefined) {
    if (typeof body.habitId !== "string" || !/^[a-f\d]{24}$/i.test(body.habitId)) return { error: "Invalid habit" };
    if (typeof body.done !== "boolean") return { error: "done must be true or false" };
    value.habitId = body.habitId;
    value.done = body.done;
  }

  for (const field of ["mood", "motivation"]) {
    const score = body[field];
    if (score === undefined) continue;
    if (score !== null && !(Number.isInteger(score) && score >= 1 && score <= 10)) {
      return { error: `${field} must be a number from 1 to 10` };
    }
    value[field] = score;
  }

  if (!Object.keys(value).length) return { error: "Nothing to save" };
  return { value };
};

module.exports = { MAX_HABITS, EARLIEST_DATE, isDate, latestToday, cleanHabit, cleanDayUpdate };
