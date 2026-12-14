// Renewal dates, and subscriptions expressed as the purchase documents the forecasts already understand
const Subscription = require("../models/ResourceSubscription");
const { monthIndex } = require("./resourceFunds");

const STEP = { Monthly: 1, Annual: 12 };

// The same billing day some months later, clamped to the end of shorter months
const addMonths = (date, months, day) => {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day || d.getUTCDate(), last)));
};

const nextAfter = (sub) => addMonths(sub.nextRenewal, STEP[sub.cycle], sub.billingDay);

// Upcoming renewals within the horizon; without auto-renewal only the next one is expected
const upcoming = (sub, now = new Date(), span = 36) => {
  if (sub.status !== "Active") return [];
  const last = monthIndex(now) + span - 1;
  const out = [];
  const step = STEP[sub.cycle];
  for (let i = 0; i < 120; i++) {
    const date = addMonths(sub.nextRenewal, i * step, sub.billingDay);
    if (monthIndex(date) > last) break;
    out.push(date);
    if (!sub.autoRenew) break;
  }
  return out;
};

// One document per renewal: paid ones count as paid, coming ones as committed
const toDocs = (subs, now = new Date()) => subs.flatMap((s) => {
  const base = {
    subscription: true, name: s.name, requestId: "Subscription", department: s.department || "", location: "",
    priority: "Normal", requesterName: s.assignedName || "", requiredBy: s.nextRenewal,
  };
  const paid = (s.payments || []).map((p, i) => ({
    ...base, _id: `${s._id}-p${i}`, status: "Closed", approvedCost: p.amount, expectedPaymentDate: p.date, payments: [p],
  }));
  const due = upcoming(s, now).map((date, i) => ({
    ...base, _id: `${s._id}-d${i}`, status: "Purchase Approved", approvedCost: s.amount, expectedPaymentDate: date, payments: [],
  }));
  return [...paid, ...due];
});

const load = async (department) => toDocs(await Subscription.find(department ? { department } : {}).limit(2000).lean());

module.exports = { STEP, addMonths, nextAfter, upcoming, toDocs, load };
