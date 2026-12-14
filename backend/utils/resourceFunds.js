// Fund forecast for the All Requests screen (spec §11, first version: estimates only; approved costs,
// invoices and instalments replace these figures when the purchase stages are built).
const COMMITTED = ["Purchase Approved", "Purchase Scheduled", "Ordered", "Partially Delivered"];
const LIKELY = ["Submitted", "Under Review", "Additional Information Required", "Requirement Approved",
  "Costing Pending", "Awaiting Financial Approval", "Deferred", "On Hold"];

const IST = 5.5 * 60 * 60 * 1000;
const monthIndex = (date) => {
  const d = new Date(new Date(date).getTime() + IST);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

// Each request counts once, in one column, in the month it is expected (delivery date, else required-by).
// Anything already late is still needed, so it counts in the current month.
const forecast = (docs, now = new Date(), span = 6) => {
  const first = monthIndex(now);
  const months = Array.from({ length: span }, (_, i) => ({
    month: `${Math.floor((first + i) / 12)}-${String(((first + i) % 12) + 1).padStart(2, "0")}`,
    requests: 0, committed: 0, likely: 0, total: 0,
  }));
  const teams = new Map();
  let uncosted = 0;

  for (const d of docs) {
    const column = COMMITTED.includes(d.status) ? "committed" : LIKELY.includes(d.status) ? "likely" : null;
    if (!column) continue;
    const at = Math.max(0, monthIndex(d.expectedPaymentDate || d.expectedDeliveryDate || d.requiredBy) - first);
    if (at >= span) continue;
    // No price is "unknown", never zero
    if (d.estimatedTotal === null || d.estimatedTotal === undefined) { uncosted++; continue; }
    const amount = d.approvedCost ?? (d.approvedQuantity && d.estimatedUnitPrice !== null && d.estimatedUnitPrice !== undefined
      ? d.estimatedUnitPrice * d.approvedQuantity : d.estimatedTotal);
    months[at].requests++;
    months[at][column] += amount;
    months[at].total += amount;
    const team = d.department || "No department";
    teams.set(team, (teams.get(team) || 0) + amount);
  }

  const sum = (k) => months.reduce((a, m) => a + m[k], 0);
  return {
    months,
    totals: { requests: sum("requests"), committed: sum("committed"), likely: sum("likely"), total: sum("total") },
    teams: [...teams].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    uncosted,
  };
};

module.exports = { monthIndex, forecast, COMMITTED, LIKELY };
