// Dates for recurring invoices. Pure functions, all in UTC "yyyy-mm-dd" strings so the server's time zone never shifts a run.
const FREQUENCIES = { Weekly: { unit: "day", step: 7 }, Monthly: { unit: "month", step: 1 }, Quarterly: { unit: "month", step: 3 }, Yearly: { unit: "month", step: 12 } };
exports.FREQUENCIES = Object.keys(FREQUENCIES);

const parse = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
};
const fmt = (d) => d.toISOString().slice(0, 10);
exports.parseDay = parse;
exports.fmtDay = fmt;

// The n-th run (0 = the start date). Counted from the start date, never from the previous run, so a monthly
// invoice started on the 31st goes 31 Jan, 28 Feb, 31 Mar, not 28 Mar.
exports.occurrence = (startStr, frequency, interval, n) => {
  const start = parse(startStr);
  const f = FREQUENCIES[frequency];
  if (!start || !f) return null;
  const k = Math.max(1, Math.round(Number(interval) || 1)) * n;
  if (f.unit === "day") return fmt(new Date(start.getTime() + k * f.step * 86400000));
  const months = k * f.step;
  const total = start.getUTCFullYear() * 12 + start.getUTCMonth() + months;
  const y = Math.floor(total / 12);
  const m = total % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), last))));
};

// The run dates that are due on or before `today`, starting from run number `fromRun`, stopping at endDate and at `cap`
exports.dueRuns = ({ startDate, frequency, interval, endDate }, fromRun, today, cap = 12) => {
  const out = [];
  for (let n = fromRun; out.length < cap; n++) {
    const d = exports.occurrence(startDate, frequency, interval, n);
    if (!d || d > today || (endDate && d > endDate)) break;
    out.push({ run: n, date: d });
  }
  return out;
};

exports.todayStr = (now = new Date()) => fmt(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
