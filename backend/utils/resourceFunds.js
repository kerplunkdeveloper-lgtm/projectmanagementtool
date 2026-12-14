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

// What is still to be paid on an approved purchase, and when. The invoice replaces the order amount,
// which replaces the approved amount; payments made are taken off the earliest instalments first.
const outstanding = (d) => {
  const owed = d.invoiceAmount ?? d.orderAmount ?? d.approvedCost;
  let paid = (d.payments || []).reduce((a, p) => a + p.amount, 0);
  const due = d.expectedPaymentDate || d.expectedDeliveryDate || d.requiredBy;
  const plan = (d.instalments?.length ? d.instalments : [{ date: due, amount: owed }]).map((i) => ({ date: i.date, amount: i.amount }));
  // An invoice or order that differs from the plan changes the last instalments
  let gap = owed - plan.reduce((a, i) => a + i.amount, 0);
  if (gap > 0) plan[plan.length - 1].amount += gap;
  for (let i = plan.length - 1; i >= 0 && gap < 0; i--) {
    const cut = Math.min(plan[i].amount, -gap);
    plan[i].amount -= cut;
    gap += cut;
  }
  return plan.map((i) => {
    const used = Math.min(paid, i.amount);
    paid -= used;
    return { date: i.date, amount: i.amount - used };
  }).filter((i) => i.amount > 0);
};

// Each rupee counts once, in one column, in the month it is expected to be paid.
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
    if (["Rejected", "Cancelled"].includes(d.status)) continue;
    const approved = d.approvedCost !== null && d.approvedCost !== undefined;
    const column = approved || COMMITTED.includes(d.status) ? "committed" : LIKELY.includes(d.status) ? "likely" : null;
    if (!column) continue;
    let parts;
    if (approved) parts = outstanding(d);
    else {
      // No price is "unknown", never zero
      if (d.estimatedTotal === null || d.estimatedTotal === undefined) { uncosted++; continue; }
      const amount = d.approvedQuantity && d.estimatedUnitPrice !== null && d.estimatedUnitPrice !== undefined
        ? d.estimatedUnitPrice * d.approvedQuantity : d.estimatedTotal;
      parts = [{ date: d.expectedPaymentDate || d.expectedDeliveryDate || d.requiredBy, amount }];
    }
    const counted = new Set();
    for (const part of parts) {
      const at = Math.max(0, monthIndex(part.date) - first);
      if (at >= span) continue;
      if (!counted.has(at)) { months[at].requests++; counted.add(at); }
      months[at][column] += part.amount;
      months[at].total += part.amount;
      const team = d.department || "No department";
      teams.set(team, (teams.get(team) || 0) + part.amount);
    }
  }

  const sum = (k) => months.reduce((a, m) => a + m[k], 0);
  return {
    months,
    totals: { requests: sum("requests"), committed: sum("committed"), likely: sum("likely"), total: sum("total") },
    teams: [...teams].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    uncosted,
  };
};

module.exports = { outstanding, monthIndex, forecast, COMMITTED, LIKELY };
