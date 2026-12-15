// Fund Planning figures (spec §10-13). Pure functions over request documents, in integer paise.
const { monthIndex, outstanding, COMMITTED, LIKELY } = require("./resourceFunds");

const PERIODS = { Monthly: 1, Quarterly: 3, Annual: 12 };
const norm = (v) => String(v || "").trim().toLowerCase();
const monthName = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const parseMonth = (s) => {
  const m = String(s || "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};

// One month's budget for a scope ("" = whole company or every location), or null when none is set.
// A quarterly or annual amount is spread evenly; the row that started latest wins.
const budgetFor = (settings, month, department = "", location = "", user = "") => {
  const row = (settings?.budgets || [])
    .filter((b) => norm(b.department) === norm(department) && norm(b.location) === norm(location) && String(b.user || "") === String(user || ""))
    .filter((b) => parseMonth(b.from) <= month && (!b.to || parseMonth(b.to) >= month))
    .sort((a, b) => parseMonth(b.from) - parseMonth(a.from))[0];
  if (row) return Math.round(row.amount / PERIODS[row.period]);
  return !department && !location && !user ? settings?.monthlyBudget ?? null : null;
};

const dead = (d) => ["Rejected", "Cancelled"].includes(d.status);
const isApproved = (d) => d.approvedCost !== null && d.approvedCost !== undefined;
const owedOf = (d) => d.invoiceAmount ?? d.orderAmount ?? d.approvedCost;
const dueOf = (d) => d.expectedPaymentDate || d.expectedDeliveryDate || d.requiredBy;

// Money per request, tagged with its month. Unpaid amounts that are late count in the current month.
const DAY_MS = 86400000;
const IST_MS = 5.5 * 60 * 60 * 1000;
// Midnight (India) that starts the day of this moment
const dayStart = (date) => new Date(Math.floor((new Date(date).getTime() + IST_MS) / DAY_MS) * DAY_MS - IST_MS);

const entries = (docs, current, now = new Date()) => {
  const out = [];
  // Unpaid money that is already late is still needed, so it counts from today
  const from = (date) => new Date(Math.max(new Date(date).getTime(), dayStart(now).getTime()));
  for (const d of docs) {
    for (const p of d.payments || []) out.push({ d, kind: "paid", date: new Date(p.date), month: monthIndex(p.date), amount: p.amount });
    if (dead(d)) continue;
    if (isApproved(d)) {
      out.push({ d, kind: "approved", date: new Date(dueOf(d)), month: monthIndex(dueOf(d)), amount: owedOf(d) });
      if (d.invoiceAmount !== null && d.invoiceAmount !== undefined) out.push({ d, kind: "actual", date: new Date(dueOf(d)), month: monthIndex(dueOf(d)), amount: d.invoiceAmount });
      for (const p of outstanding(d)) out.push({ d, kind: "committed", date: from(p.date), month: Math.max(current, monthIndex(p.date)), amount: p.amount });
    } else if (d.estimatedTotal !== null && d.estimatedTotal !== undefined && (LIKELY.includes(d.status) || COMMITTED.includes(d.status))) {
      out.push({ d, kind: COMMITTED.includes(d.status) ? "committed" : "likely", date: from(dueOf(d)), month: Math.max(current, monthIndex(dueOf(d))), amount: d.estimatedTotal });
    }
  }
  return out;
};

const KINDS = ["approved", "committed", "likely", "actual", "paid"];
const zero = () => Object.fromEntries(KINDS.map((k) => [k, 0]));
const totalsOf = (list) => list.reduce((a, e) => { a[e.kind] += e.amount; return a; }, zero());

// budget - paid = available; what is still needed beyond that is the shortfall
const withBudget = (totals, budget) => {
  const requirement = totals.committed + totals.likely;
  const available = budget === null ? null : budget - totals.paid;
  return {
    ...totals, requirement, budget, available, shortfall: available === null ? null : Math.max(0, requirement - available),
    counted: totals.paid + requirement, remaining: budget === null ? null : budget - totals.paid - requirement,
  };
};

// Several months with a budget set for only some of them: compare each budget with the same months' spending,
// so months without a budget are neither "not set" for the whole period nor counted against it.
const rollup = (list, range, budgets) => {
  const totals = totalsOf(list);
  const set = range.filter((m, i) => budgets[i] !== null);
  if (!set.length) return { ...withBudget(totals, null), budgetMonths: 0, months: range.length };
  const same = totalsOf(list.filter((e) => set.includes(e.month)));
  const budget = budgets.reduce((a, b) => a + (b || 0), 0);
  const requirement = totals.committed + totals.likely;
  const counted = same.paid + same.committed + same.likely;
  return {
    ...totals, requirement, budget, available: budget - same.paid, shortfall: Math.max(0, counted - same.paid - (budget - same.paid)),
    counted, remaining: budget - counted, budgetMonths: set.length, months: range.length,
  };
};

// Totals for exact dates (end excluded). The monthly budget counts for the days of each month inside the range.
const windowPlan = (docs, settings, { from, to, now = new Date() }) => {
  const list = entries(docs, monthIndex(now), now).filter((e) => e.date >= from && e.date < to);
  const budgets = [];
  for (let m = monthIndex(from); m <= monthIndex(new Date(to.getTime() - 1)); m++) {
    const start = new Date(Date.UTC(Math.floor(m / 12), m % 12, 1) - IST_MS);
    const end = new Date(Date.UTC(Math.floor(m / 12), (m % 12) + 1, 1) - IST_MS);
    const days = Math.round((Math.min(end, to) - Math.max(start, from)) / DAY_MS);
    const whole = Math.round((end - start) / DAY_MS);
    const budget = budgetFor(settings, m);
    budgets.push(budget === null ? null : Math.round((budget * days) / whole));
  }
  return rollup(list, Array.from({ length: budgets.length }, (_, i) => monthIndex(from) + i), budgets);
};

const plan = (docs, settings, { from, to, now = new Date(), department = "", location = "" }) => {
  const current = monthIndex(now);
  const scoped = docs.filter((d) => (!department || norm(d.department) === norm(department)) && (!location || norm(d.location) === norm(location)));
  const all = entries(scoped, current);
  const inRange = all.filter((e) => e.month >= from && e.month <= to);
  const range = Array.from({ length: to - from + 1 }, (_, i) => from + i);

  const months = range.map((m) => {
    const totals = zero();
    const ids = new Set();
    for (const e of inRange) {
      if (e.month !== m) continue;
      totals[e.kind] += e.amount;
      if (e.kind === "committed" || e.kind === "likely") ids.add(String(e.d._id));
    }
    return { month: monthName(m), requests: ids.size, ...withBudget(totals, budgetFor(settings, m, department, location)) };
  });

  const totals = rollup(inRange, range, range.map((m) => budgetFor(settings, m, department, location)));
  // Everything still unpaid on approved purchases, whatever month it falls in
  totals.outstanding = scoped.filter((d) => !dead(d) && isApproved(d)).flatMap(outstanding).reduce((a, p) => a + p.amount, 0);

  const names = new Set([
    ...inRange.map((e) => e.d.department || ""),
    ...(settings?.budgets || []).filter((b) => b.department && !b.location).map((b) => b.department),
  ]);
  const departments = [...names]
    .filter((n) => !department || norm(n) === norm(department))
    .map((name) => ({
      name: name || "No department",
      // Who the money is for: each person's paid plus still-needed amount
      people: [...inRange.filter((e) => norm(e.d.department) === norm(name) && e.kind !== "approved" && e.kind !== "actual")
        .reduce((m, e) => m.set(e.d.requesterName || "Unknown", (m.get(e.d.requesterName || "Unknown") || 0) + e.amount), new Map())]
        .map(([person, amount]) => ({ name: person, amount })).sort((a, b) => b.amount - a.amount),
      ...rollup(inRange.filter((e) => norm(e.d.department) === norm(name)), range, range.map((m) => (name ? budgetFor(settings, m, name, location) : null))),
    }))
    .sort((a, b) => b.requirement - a.requirement);

  // Budgets set for a single person
  const people = new Map();
  for (const b of settings?.budgets || []) if (b.user) people.set(String(b.user), b.userName || "");
  const users = [...people].map(([id, savedName]) => {
    const list = inRange.filter((e) => String(e.d.requester || "") === id);
    return {
      id, name: savedName || list[0]?.d.requesterName || "Unknown",
      ...rollup(list, range, range.map((m) => budgetFor(settings, m, "", "", id))),
    };
  }).sort((a, b) => b.requirement - a.requirement);

  const brief = (d) => ({
    _id: d._id, requestId: d.requestId, name: d.name, requesterName: d.requesterName, department: d.department,
    priority: d.priority, status: d.status, requiredBy: d.requiredBy, amount: isApproved(d) ? owedOf(d) : d.estimatedTotal,
    paymentDate: d.expectedPaymentDate || null,
  });
  const open = scoped.filter((d) => !d.subscription && !dead(d) && !["Delivered", "Acknowledged", "Closed"].includes(d.status));

  return {
    months,
    totals,
    departments,
    users,
    uncosted: open.filter((d) => !isApproved(d) && (d.estimatedTotal === null || d.estimatedTotal === undefined)).map(brief),
    unscheduled: open.filter((d) => !d.expectedPaymentDate && (isApproved(d) || (d.estimatedTotal ?? null) !== null)).map(brief),
    movable: scoped.filter(canDefer).map(brief),
  };
};

// Only a purchase that is approved but not yet ordered or paid can be moved
function canDefer(d) {
  return !d.subscription && ["Purchase Approved", "Purchase Scheduled"].includes(d.status) && !(d.payments || []).length;
}

// Moving the payment to another date: instalments and the other planned dates move by the same number of days
const deferred = (d, paymentDate) => {
  const delta = paymentDate.getTime() - new Date(dueOf(d)).getTime();
  const shift = (v) => (v ? new Date(new Date(v).getTime() + delta) : v);
  return {
    expectedPaymentDate: paymentDate,
    plannedPurchaseDate: shift(d.plannedPurchaseDate),
    expectedDeliveryDate: shift(d.expectedDeliveryDate),
    instalments: (d.instalments || []).map((i) => ({ date: shift(i.date), amount: i.amount })),
  };
};

module.exports = { dayStart, windowPlan, PERIODS, parseMonth, monthName, budgetFor, plan, canDefer, deferred };
