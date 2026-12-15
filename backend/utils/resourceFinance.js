// What Accounts has to do: payables by age, and invoices that do not match the order or delivery
const { outstanding } = require("./resourceFunds");

const DAY = 86400000;
const BUCKETS = ["Not due", "1-30 days late", "31-60 days late", "Over 60 days late"];
const bucketOf = (date, now) => {
  const days = Math.floor((now.getTime() - new Date(date).getTime()) / DAY);
  return days <= 0 ? BUCKETS[0] : days <= 30 ? BUCKETS[1] : days <= 60 ? BUCKETS[2] : BUCKETS[3];
};

const live = (d) => d.approvedCost !== null && d.approvedCost !== undefined && !["Rejected", "Cancelled"].includes(d.status);

const payables = (docs, now = new Date()) => docs.filter(live)
  .flatMap((d) => outstanding(d).map((p) => ({
    id: d._id, requestId: d.requestId, name: d.name, vendor: d.vendorName || "", date: p.date, amount: p.amount, bucket: bucketOf(p.date, now),
  })))
  .sort((a, b) => new Date(a.date) - new Date(b.date));

// Order, delivery, invoice and payment compared
const issues = (d) => {
  if (!live(d)) return [];
  const out = [];
  const received = (d.deliveries || []).reduce((a, x) => a + x.quantity, 0);
  const quantity = d.approvedQuantity || d.quantity;
  const paid = (d.payments || []).reduce((a, p) => a + p.amount, 0);
  const invoiced = d.invoiceAmount !== null && d.invoiceAmount !== undefined;
  if (!invoiced) {
    if (received >= quantity) out.push("Delivered, no invoice recorded");
    return out;
  }
  if (d.invoiceAmount > d.approvedCost) out.push("Invoice is above the approved amount");
  if (d.orderAmount !== null && d.orderAmount !== undefined && d.invoiceAmount !== d.orderAmount) out.push("Invoice differs from the order");
  if (received < quantity) out.push(paid ? "Paid before full delivery" : "Invoiced before full delivery");
  if (!(d.attachments || []).length) out.push("Invoice file not attached");
  if (!d.invoiceVerified?.at) out.push("Invoice not verified");
  return out;
};

module.exports = { BUCKETS, bucketOf, payables, issues };
