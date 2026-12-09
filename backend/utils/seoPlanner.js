// Pure date / plan helpers for SEO recurring task generation. No DB access — easy to test.
// All calendar days are handled as "YYYY-MM-DD" strings in IST so a task never slips a day
// because of server timezone.

const MS_DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");

const toYmd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`; // m is 1-based
const parseYmd = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
};
// Day arithmetic via UTC so it is DST/timezone proof
const ymdToUtc = (s) => {
  const { y, m, d } = parseYmd(s);
  return Date.UTC(y, m - 1, d);
};
const utcToYmd = (ms) => {
  const dt = new Date(ms);
  return toYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
};
const addDays = (s, n) => utcToYmd(ymdToUtc(s) + n * MS_DAY);
const dayOfWeek = (s) => new Date(ymdToUtc(s)).getUTCDay(); // 0=Sun … 6=Sat
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // YYYY-MM-DD strings compare lexicographically

const istYmd = (date) => new Date(new Date(date).getTime() + 330 * 60000).toISOString().slice(0, 10);
// Due dates are stored as end of the IST day so "due today" is not overdue until tomorrow
const endOfIstDay = (ymd) => new Date(`${ymd}T23:59:59+05:30`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// cycle key → { key, label, start, end } (YYYY-MM-DD)
const cycleWindow = (key, project) => {
  let m = /^(\d{4})-(\d{2})$/.exec(key);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    return { key, label: `${MONTHS[mo - 1]} ${y}`, start: toYmd(y, mo, 1), end: toYmd(y, mo, daysInMonth(y, mo)) };
  }
  m = /^(\d{4})-Q([1-4])$/.exec(key);
  if (m) {
    const y = Number(m[1]);
    const q = Number(m[2]);
    const sm = (q - 1) * 3 + 1;
    return { key, label: `Q${q} ${y}`, start: toYmd(y, sm, 1), end: toYmd(y, sm + 2, daysInMonth(y, sm + 2)) };
  }
  if (key === "once" && project) {
    const start = istYmd(project.startDate || new Date());
    const end = project.endDate ? istYmd(project.endDate) : addDays(start, 29);
    return { key, label: "Project plan", start, end };
  }
  return null;
};

// The cycle key a project date falls into, according to the project's execution cycle
const cycleKeyFor = (project, ymd) => {
  if (project.executionCycle === "Monthly") return ymd.slice(0, 7);
  if (project.executionCycle === "Quarterly") {
    const { y, m } = parseYmd(ymd);
    return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
  }
  return "once";
};

const makeCalendar = ({ workingDays = [1, 2, 3, 4, 5, 6], holidays = [] } = {}) => {
  const wd = new Set(workingDays);
  const hol = new Set(holidays);
  const isWorking = (ymd) => wd.has(dayOfWeek(ymd)) && !hol.has(ymd);
  const hasAnyWorkingDay = wd.size > 0;
  // Nearest working day on/before `ymd` but not before `min`; else forward but not after `max`
  const snap = (ymd, min, max, preferBackward) => {
    if (!hasAnyWorkingDay) return ymd;
    const walk = (dir) => {
      let cur = ymd;
      for (let i = 0; i < 40; i += 1) {
        if (cmp(cur, min) < 0 || cmp(cur, max) > 0) return null;
        if (isWorking(cur)) return cur;
        cur = addDays(cur, dir);
      }
      return null;
    };
    return preferBackward ? walk(-1) || walk(1) : walk(1) || walk(-1);
  };
  return { isWorking, snap };
};

const monthsBetween = (startYmd, endYmd) => {
  const out = [];
  let { y, m } = parseYmd(startYmd);
  const end = parseYmd(endYmd);
  while (y < end.y || (y === end.y && m <= end.m)) {
    out.push({ y, m });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
};

// All due dates (YYYY-MM-DD) a commitment produces inside the window, before target capping.
const occurrenceDates = (commitment, window, cal) => {
  const { start, end } = window;
  const cStart = commitment.startDate ? istYmd(commitment.startDate) : null;
  const cEnd = commitment.endDate ? istYmd(commitment.endDate) : null;
  const lo = cStart && cmp(cStart, start) > 0 ? cStart : start;
  const hi = cEnd && cmp(cEnd, end) < 0 ? cEnd : end;
  if (cmp(lo, hi) > 0) return [];

  const dates = new Set();
  const freq = commitment.frequency;

  if (freq === "Daily") {
    for (let d = lo; cmp(d, hi) <= 0; d = addDays(d, 1)) if (cal.isWorking(d)) dates.add(d);
  } else if (freq === "Weekly" || freq === "Biweekly" || freq === "Custom") {
    const step = freq === "Weekly" ? 7 : freq === "Biweekly" ? 14 : Math.max(Number(commitment.customIntervalDays) || 0, 1);
    // Anchor on the commitment start (or the window start) so the weekday is stable month to month
    const anchor = cStart || start;
    const anchorMs = ymdToUtc(anchor);
    const loMs = ymdToUtc(lo);
    const k = Math.max(Math.ceil((loMs - anchorMs) / (step * MS_DAY)), 0);
    for (let d = utcToYmd(anchorMs + k * step * MS_DAY); cmp(d, hi) <= 0; d = addDays(d, step)) {
      if (cmp(d, lo) < 0) continue;
      const snapped = cal.snap(d, lo, hi, false);
      if (snapped) dates.add(snapped);
    }
  } else if (freq === "Monthly" || freq === "Quarterly") {
    const anchor = cStart ? parseYmd(cStart) : parseYmd(start);
    for (const { y, m } of monthsBetween(lo, hi)) {
      if (freq === "Quarterly") {
        const diff = (y - anchor.y) * 12 + (m - anchor.m);
        if (diff % 3 !== 0) continue;
      }
      const dim = daysInMonth(y, m);
      const wanted = commitment.dueDay > 0 ? Math.min(commitment.dueDay, dim) : dim;
      const monthStart = toYmd(y, m, 1);
      const monthEnd = toYmd(y, m, dim);
      const target = toYmd(y, m, wanted);
      const minD = cmp(monthStart, lo) > 0 ? monthStart : lo;
      const maxD = cmp(monthEnd, hi) < 0 ? monthEnd : hi;
      if (cmp(target, minD) < 0 || cmp(target, maxD) > 0) {
        // Target day outside the commitment's active range — fall back to the nearest allowed day
        if (cmp(minD, maxD) > 0) continue;
      }
      const clamped = cmp(target, minD) < 0 ? minD : cmp(target, maxD) > 0 ? maxD : target;
      const snapped = cal.snap(clamped, minD, maxD, true);
      if (snapped) dates.add(snapped);
    }
  }
  return [...dates].sort(cmp);
};

// Pick `n` dates spread evenly across the list
const spread = (dates, n) => {
  if (n >= dates.length) return dates;
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(dates[Math.floor((i * dates.length) / n)]);
  return out;
};

// Plan for one commitment: [{ dueYmd, qty, index, total }]
const planCommitment = (commitment, window, cal) => {
  const all = occurrenceDates(commitment, window, cal);
  if (!all.length) return [];
  const target = Math.max(Math.floor(commitment.targetQty) || 1, 1);
  const picked = spread(all, Math.min(all.length, target));
  const n = picked.length;
  const base = Math.floor(target / n);
  const rem = target % n;
  return picked.map((dueYmd, i) => ({ dueYmd, qty: base + (i < rem ? 1 : 0), index: i + 1, total: n }));
};

const generationKey = (commitmentId, cycleKey, ymd) => `${commitmentId}:${cycleKey}:${ymd}`;

// Whole months later, clamped to the last day of that month (31 Jan + 1 month = 28/29 Feb)
const addMonths = (s, n) => {
  const { y, m, d } = parseYmd(s);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return toYmd(ny, nm, Math.min(d, daysInMonth(ny, nm)));
};

// Due dates for a repeating task. Every date is computed from the FIRST one, so a monthly task starting
// on the 31st goes 31 Jan → 28 Feb → 31 Mar instead of drifting to the 28th for good.
const recurrenceDates = (startYmd, rule, count) =>
  Array.from({ length: count }, (_, i) => (rule.months ? addMonths(startYmd, rule.months * i) : addDays(startYmd, rule.days * i)));

module.exports = {
  addDays, dayOfWeek, istYmd, endOfIstDay, cycleWindow, cycleKeyFor, makeCalendar,
  occurrenceDates, planCommitment, generationKey, toYmd, parseYmd, addMonths, recurrenceDates,
};
