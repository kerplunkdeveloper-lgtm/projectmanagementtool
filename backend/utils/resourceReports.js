// Report tables (spec §22). Pure functions: documents in, { columns, rows } out. Money is paise.
const { monthIndex, outstanding } = require("./resourceFunds");
const { monthName, plan } = require("./resourcePlanning");
const { payables } = require("./resourceFinance");
const { stats } = require("./resourceVendors");

const DAY = 86400000;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const text = (label) => ({ label });
const money = (label) => ({ label, money: true });
const table = (columns, rows) => ({ columns, rows });

const dead = (d) => ["Rejected", "Cancelled"].includes(d.status);
const approved = (d) => d.approvedCost !== null && d.approvedCost !== undefined;
const actual = (d) => d.invoiceAmount ?? d.orderAmount ?? null;
const paid = (d) => (d.payments || []).reduce((a, p) => a + p.amount, 0);
const approvedAt = (d) => (d.approvals || []).find((a) => a.decision === "Purchase approved")?.at;
const deliveredAt = (d) => (d.deliveries || []).length && ["Delivered", "Acknowledged", "Closed"].includes(d.status) ? d.deliveries[d.deliveries.length - 1].date : null;
const late = (d, now) => !dead(d) && ["Ordered", "Partially Delivered"].includes(d.status) && d.expectedDeliveryDate && new Date(d.expectedDeliveryDate).getTime() + DAY < now.getTime();

const group = (list, key, add, seed) => {
  const map = new Map();
  for (const item of list) {
    const k = key(item) || "Not set";
    map.set(k, add(map.get(k) || seed(), item));
  }
  return [...map].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
};

// Payments made within the range, each with its request or subscription
const spent = ({ docs, subs, from, to }) => [...docs, ...subs]
  .flatMap((d) => (d.payments || []).map((p) => ({ d, amount: p.amount, month: monthIndex(p.date) })))
  .filter((p) => p.month >= from && p.month <= to);

const spendBy = (label, key) => (ctx) => table(
  [text(label), text("Payments"), money("Paid")],
  group(spent(ctx), (p) => key(p.d), (a, p) => [a[0] + 1, a[1] + p.amount], () => [0, 0]).map(([k, v]) => [k, ...v])
);
const inRange = ({ from, to }, date) => monthIndex(date) >= from && monthIndex(date) <= to;

const mean = (list) => (list.length ? (list.reduce((a, b) => a + b, 0) / list.length / DAY).toFixed(1) + " days" : "No data");

const REPORTS = {
  monthly: { label: "Monthly resource requests", run: (ctx) => table(
    [text("Month"), text("Raised"), text("Delivered"), text("Rejected"), text("Cancelled"), money("Approved value")],
    group(ctx.docs.filter((d) => inRange(ctx, d.createdAt)), (d) => monthName(monthIndex(d.createdAt)),
      (a, d) => [a[0] + 1, a[1] + (deliveredAt(d) ? 1 : 0), a[2] + (d.status === "Rejected" ? 1 : 0), a[3] + (d.status === "Cancelled" ? 1 : 0), a[4] + (approved(d) && !dead(d) ? d.approvedCost : 0)],
      () => [0, 0, 0, 0, 0]).map(([k, v]) => [k, ...v])
  ) },
  department: { label: "Department-wise expenditure", money: true, run: spendBy("Department", (d) => d.department) },
  office: { label: "Office-wise expenditure", money: true, run: spendBy("Office", (d) => d.location) },
  category: { label: "Category-wise purchases", money: true, run: spendBy("Category", (d) => (d.subscription ? "Subscriptions" : d.category)) },
  employee: { label: "Employee-wise resource allocation", run: ({ assets, subs, people }) => table(
    [text("Employee"), text("Assets"), text("Asset IDs"), text("Subscriptions")],
    people.map((u) => {
      const mine = assets.filter((a) => String(a.assignedTo) === String(u._id));
      const licences = new Set(subs.filter((s) => s.assignedName === u.name && s.status === "Purchase Approved").map((s) => s.name));
      return [u.name, mine.length, mine.map((a) => a.assetId).join(", "), [...licences].join(", ")];
    }).filter((r) => r[1] || r[3])
  ) },
  upcoming: { label: "Upcoming fund requirement", money: true, run: ({ docs, subs, settings, now }) => table(
    [text("Month"), money("Committed unpaid"), money("Likely"), money("Total"), money("Budget")],
    plan([...docs, ...subs], settings, { from: monthIndex(now), to: monthIndex(now) + 5, now }).months.map((m) => [m.month, m.committed, m.likely, m.requirement, m.budget])
  ) },
  variance: { label: "Approved vs actual expenditure", money: true, run: (ctx) => table(
    [text("Request"), text("Item"), text("Department"), money("Approved"), money("Order / invoice"), money("Paid"), money("Variance")],
    ctx.docs.filter((d) => approved(d) && !dead(d) && inRange(ctx, approvedAt(d) || d.createdAt))
      .map((d) => [d.requestId, d.name, d.department, d.approvedCost, actual(d), paid(d), actual(d) === null ? null : actual(d) - d.approvedCost])
  ) },
  outstanding: { label: "Outstanding payments", money: true, run: ({ docs }) => table(
    [text("Request"), text("Item"), text("Vendor"), text("Due"), money("Amount")],
    docs.filter((d) => approved(d) && !dead(d)).flatMap((d) => outstanding(d).map((p) => [d.requestId, d.name, d.vendorName || "", day(p.date), p.amount]))
      .sort((a, b) => a[3].localeCompare(b[3]))
  ) },
  pending: { label: "Pending purchases", run: ({ docs }) => table(
    [text("Request"), text("Item"), text("Department"), text("Status"), text("Priority"), text("Required by")],
    docs.filter((d) => ["Costing Pending", "Awaiting Financial Approval", "Purchase Approved", "Purchase Scheduled"].includes(d.status))
      .map((d) => [d.requestId, d.name, d.department, d.status, d.priority, day(d.requiredBy)])
  ) },
  delays: { label: "Delivery delays", run: ({ docs, now }) => table(
    [text("Request"), text("Item"), text("Vendor"), text("Expected"), text("Days late")],
    docs.filter((d) => late(d, now)).map((d) => [d.requestId, d.name, d.vendorName || "", day(d.expectedDeliveryDate), Math.floor((now - new Date(d.expectedDeliveryDate)) / DAY)])
  ) },
  renewals: { label: "Subscription renewals", money: true, run: ({ subscriptions }) => table(
    [text("Software"), text("Assigned to"), text("Cycle"), text("Next renewal"), text("Auto-renew"), text("Status"), money("Amount")],
    subscriptions.map((s) => [s.name, s.assignedName || s.department || "", s.cycle, day(s.nextRenewal), s.autoRenew ? "Yes" : "No", s.status, s.amount])
  ) },
  assets: { label: "Asset allocation", run: ({ assets }) => table(
    [text("Asset ID"), text("Asset"), text("Category"), text("Status"), text("Assigned to"), text("Department"), text("Location"), text("Warranty until")],
    assets.map((a) => [a.assetId, a.name, a.category, a.status, a.assignedName || "", a.department || "", a.location || "", day(a.warrantyExpiry)])
  ) },
  repairs: { label: "Repair and maintenance expenditure", money: true, run: (ctx) => table(
    [text("Asset ID"), text("Asset"), text("Issue"), text("Provider"), text("Completed"), money("Estimated"), money("Actual")],
    ctx.assets.flatMap((a) => (a.repairs || []).filter((r) => inRange(ctx, r.completedAt || r.reportedAt))
      .map((r) => [a.assetId, a.name, r.issue, r.provider || "", day(r.completedAt), r.estimatedCost ?? null, r.actualCost ?? null]))
  ) },
  audit: { label: "Asset verification audit", run: ({ assets }) => table(
    [text("Asset ID"), text("Asset"), text("Assigned to"), text("Status"), text("Last verified"), text("Verified by")],
    assets.filter((a) => !["Retired", "Disposed"].includes(a.status))
      .map((a) => [a.assetId, a.name, a.assignedName || "", a.status, a.lastVerifiedAt ? day(a.lastVerifiedAt) : "Never", a.lastVerifiedBy || ""])
  ) },
  ageing: { label: "Payables ageing", money: true, run: ({ docs, now }) => table(
    [text("Request"), text("Item"), text("Vendor"), text("Due"), text("Age"), money("Amount")],
    payables(docs, now).map((p) => [p.requestId, p.name, p.vendor, day(p.date), p.bucket, p.amount])
  ) },
  payments: { label: "Payment register", money: true, run: (ctx) => table(
    [text("Paid on"), text("Request"), text("Item"), text("Vendor"), text("Mode"), text("Reference"), text("Recorded by"), money("Amount")],
    [...ctx.docs, ...ctx.subs].flatMap((d) => (d.payments || []).filter((p) => inRange(ctx, p.date))
      .map((p) => [day(p.date), d.requestId, d.name, d.vendorName || "", p.mode || "", p.reference || "", p.byName || "", p.amount]))
      .sort((a, b) => a[0].localeCompare(b[0]))
  ) },
  ledger: { label: "Vendor ledger", money: true, run: ({ docs }) => table(
    [text("Vendor"), text("Orders"), money("Ordered"), money("Paid"), money("Outstanding"), text("Late deliveries")],
    [...stats(docs).values()].filter((v) => v.orders).map((v) => [v.name, v.orders, v.ordered, v.paid, v.due, v.late])
  ) },
  gst: { label: "Tax (GST) summary", money: true, run: (ctx) => table(
    [text("Request"), text("Item"), text("Vendor"), text("Invoice"), money("Invoice amount"), money("Tax on quotation")],
    ctx.docs.filter((d) => approved(d) && !dead(d) && d.invoiceNumber && inRange(ctx, approvedAt(d) || d.createdAt))
      .map((d) => [d.requestId, d.name, d.vendorName || "", d.invoiceNumber, d.invoiceAmount,
        (d.quotations || []).find((q) => String(q._id) === String(d.selectedQuotation))?.tax ?? null])
  ) },
  metrics: { label: "Operational metrics", run: ({ docs: all, from, to, now }) => {
    const docs = all.filter((d) => inRange({ from, to }, d.createdAt));
    const done = docs.filter(deliveredAt);
    const onTime = done.filter((d) => day(deliveredAt(d)) <= day(d.requiredBy)).length;
    return table([text("Measure"), text("Value")], [
      ["Average approval turnaround", mean(docs.filter(approvedAt).map((d) => new Date(approvedAt(d)) - new Date(d.createdAt)))],
      ["Average procurement turnaround", mean(done.filter(approvedAt).map((d) => Math.max(0, new Date(deliveredAt(d)) - new Date(approvedAt(d)))))],
      ["Requests delivered by the required date", done.length ? `${onTime} of ${done.length}` : "No data"],
      ["Overdue deliveries (now)", all.filter((d) => late(d, now)).length],
      ["Pending financial approvals (now)", all.filter((d) => d.status === "Awaiting Financial Approval").length],
      ["Requests served from existing assets", docs.filter((d) => d.procurementStatus === "Fulfilled from stock").length],
    ]);
  } },
  costs: { label: "Cost and budget variance", money: true, run: ({ docs, subs, settings, from, to, now }) => table(
    [text("Department"), money("Budget"), money("Paid"), money("Budget left"), money("Purchase cost variance")],
    plan([...docs, ...subs], settings, { from, to, now }).departments.map((row) => [
      row.name, row.budget, row.paid, row.available,
      docs.filter((d) => (d.department || "No department") === row.name && approved(d) && !dead(d) && actual(d) !== null && inRange({ from, to }, approvedAt(d) || d.createdAt))
        .reduce((a, d) => a + actual(d) - d.approvedCost, 0),
    ])
  ) },
};

module.exports = { REPORTS, late };
