// Purchase history of each vendor, from the requests (matched by name)
const { outstanding } = require("./resourceFunds");

const key = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
const DAY = 86400000;

const stats = (docs) => {
  const map = new Map();
  const of = (name) => {
    const k = key(name);
    if (!map.has(k)) map.set(k, { name: String(name).trim(), quotations: 0, orders: 0, ordered: 0, paid: 0, due: 0, delivered: 0, late: 0 });
    return map.get(k);
  };
  for (const d of docs) {
    for (const q of d.quotations || []) if (q.vendorName) of(q.vendorName).quotations++;
    if (!d.vendorName || ["Rejected", "Cancelled"].includes(d.status)) continue;
    const v = of(d.vendorName);
    v.orders++;
    v.ordered += d.invoiceAmount ?? d.orderAmount ?? d.approvedCost ?? 0;
    v.paid += (d.payments || []).reduce((a, p) => a + p.amount, 0);
    if (d.approvedCost !== null && d.approvedCost !== undefined) v.due += outstanding(d).reduce((a, p) => a + p.amount, 0);
    const last = ["Delivered", "Acknowledged", "Closed"].includes(d.status) && d.deliveries?.[d.deliveries.length - 1];
    if (last) {
      v.delivered++;
      if (d.expectedDeliveryDate && new Date(last.date).getTime() >= new Date(d.expectedDeliveryDate).getTime() + DAY) v.late++;
    }
  }
  return map;
};

module.exports = { key, stats };
