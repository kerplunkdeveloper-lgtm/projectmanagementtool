// Date / time helpers for the Shoot Calendar.
//
// Shoot dates are stored as UTC midnight of the calendar day ("YYYY-MM-DD"),
// and times as "hh:mm AM/PM" strings, which is what the calendar has always
// written. 24-hour "HH:mm" input is accepted and normalised.

const pad = (n) => String(n).padStart(2, '0');

const parseTimeToMinutes = (value) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text) return null;

  const twelve = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelve) {
    let hours = Number(twelve[1]);
    const minutes = Number(twelve[2]);
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    const period = twelve[3].toUpperCase();
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  const twentyFour = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (twentyFour) {
    const hours = Number(twentyFour[1]);
    const minutes = Number(twentyFour[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }
  return null;
};

const minutesTo12h = (total) => {
  const minutes = ((total % 1440) + 1440) % 1440;
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${pad(h12)}:${pad(m)} ${period}`;
};

// Returns the normalised "hh:mm AM" string, '' for empty input, or null when invalid.
const normaliseTime = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  const minutes = parseTimeToMinutes(value);
  return minutes === null ? null : minutesTo12h(minutes);
};

const dateKey = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

// Accepts "YYYY-MM-DD" (or an ISO string) and returns UTC midnight of that day.
const parseDateKey = (value) => {
  if (!value) return null;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dayRangeFilter = (key) => ({
  $gte: new Date(`${key}T00:00:00.000Z`),
  $lte: new Date(`${key}T23:59:59.999Z`),
});

const todayKey = () => {
  // Calendar "today" for the agency (IST), expressed as a date key.
  const now = new Date(Date.now() + 330 * 60 * 1000);
  return now.toISOString().slice(0, 10);
};

const addDaysToKey = (key, days) => {
  const date = parseDateKey(key);
  if (!date) return '';
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const daysBetweenKeys = (fromKey, toKey) => {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
};

const DEFAULT_SHOOT_DURATION_MINUTES = 120;

// Working window of a shoot in minutes since midnight. Call time counts as the
// start of the crew's day; shoots without an end time get a default length.
const shootWindow = (schedule) => {
  const call = parseTimeToMinutes(schedule?.callTime);
  const start = parseTimeToMinutes(schedule?.startTime);
  const end = parseTimeToMinutes(schedule?.endTime);
  const base = start !== null ? start : call;
  if (base === null) return null;
  const from = call !== null ? Math.min(call, base) : base;
  const to = end !== null && end > base ? end : base + DEFAULT_SHOOT_DURATION_MINUTES;
  return { from, to };
};

const normaliseLocation = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

// 'overlap' when the windows intersect, 'buffer' when they are closer than the
// travel buffer at different locations, otherwise null.
const compareWindows = (a, b, bufferMinutes, sameLocation) => {
  if (!a || !b) return null;
  if (a.from < b.to && b.from < a.to) return 'overlap';
  if (!sameLocation && bufferMinutes > 0) {
    const gap = a.from >= b.to ? a.from - b.to : b.from - a.to;
    if (gap < bufferMinutes) return 'buffer';
  }
  return null;
};

const isHttpUrl = (value) => {
  if (!value) return false;
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (err) {
    return false;
  }
};

const formatDateKey = (key) => {
  const date = parseDateKey(key);
  if (!date) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

module.exports = {
  parseTimeToMinutes,
  minutesTo12h,
  normaliseTime,
  dateKey,
  parseDateKey,
  dayRangeFilter,
  todayKey,
  addDaysToKey,
  daysBetweenKeys,
  shootWindow,
  normaliseLocation,
  compareWindows,
  isHttpUrl,
  formatDateKey,
  DEFAULT_SHOOT_DURATION_MINUTES,
};
