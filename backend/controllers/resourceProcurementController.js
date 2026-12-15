// Stages 5 to 9 (spec §6, §11, §12): scheduling, order, delivery, invoice and payments,
// employee acknowledgement and closure.
const User = require("../models/User");
const rules = require("../utils/resourceRules");
const { handle, fail, notify, present, transition, loadVisible, historyRow } = require("./resourceController").shared;

const { idOf } = rules;
const money = (paise) => `Rs ${(paise / 100).toLocaleString("en-IN")}`;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "not set");
const text = (b, k, max = 200) => String(b[k] || "").trim().slice(0, max);
const dateOf = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

// Shared start of every step: the request is visible and this person may take the step now
const step = (name, fn) => handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.procurementActions(req.user, doc)[name]) return fail(res, 403, "This step is not available to you for this request right now");
  const done = async (set, push, after) => {
    const updated = await transition(res, doc, set, push);
    if (!updated) return;
    if (after) await after(updated);
    res.json({ success: true, data: present(settings, req.user, updated) });
  };
  await fn(req, res, { settings, doc, b: req.body || {}, done });
});

exports.schedule = step("schedule", async (req, res, { settings, doc, b, done }) => {
  const purchase = dateOf(b.purchaseDate);
  const payment = dateOf(b.paymentDate);
  const delivery = dateOf(b.deliveryDate);
  if (!purchase || !payment || !delivery) return fail(res, 400, "Choose the purchase, payment and delivery dates");

  const instalments = [];
  for (const row of Array.isArray(b.instalments) ? b.instalments.slice(0, 24) : []) {
    const date = dateOf(row?.date);
    const amount = rules.toPaise(row?.amount);
    if (!date || !amount) return fail(res, 400, "Every instalment needs a date and an amount");
    instalments.push({ date, amount });
  }
  if (instalments.length && instalments.reduce((a, i) => a + i.amount, 0) !== doc.approvedCost) {
    return fail(res, 400, `The instalments must add up to the approved ${money(doc.approvedCost)}`);
  }
  instalments.sort((a, c) => a.date - c.date);

  const revising = doc.status === "Purchase Scheduled";
  const reason = text(b, "reason", 1000);
  if (revising && !reason) return fail(res, 400, "Give the reason for changing the schedule");
  const changes = `Purchase ${revising ? `${day(doc.plannedPurchaseDate)} -> ` : ""}${day(purchase)}, payment ${revising ? `${day(doc.expectedPaymentDate)} -> ` : ""}${day(payment)}, delivery ${day(delivery)}`;

  await done(
    {
      status: "Purchase Scheduled", procurementStatus: "Scheduled", plannedPurchaseDate: purchase,
      expectedPaymentDate: instalments[0]?.date || payment, expectedDeliveryDate: delivery, instalments,
      procurementOwner: text(b, "owner") || req.user.name,
    },
    { history: historyRow(req.user, revising ? "Purchase rescheduled" : "Purchase scheduled", doc.status, "Purchase Scheduled", `${changes}${reason ? `. ${reason}` : ""}`) },
    async () => {
      const managerId = rules.managerFor(settings, doc.department, doc.location);
      const late = delivery > new Date(doc.requiredBy) ? " This is after the required-by date." : "";
      await notify(req, [doc.requester, managerId], doc, `${doc.requestId} (${doc.name}) ${revising ? "rescheduled" : "scheduled"}: delivery ${day(delivery)}.${late}`);
    }
  );
});

exports.order = step("order", async (req, res, { doc, b, done }) => {
  const orderDate = dateOf(b.orderDate);
  const delivery = dateOf(b.deliveryDate);
  const amount = rules.toPaise(b.amount);
  if (!orderDate || !delivery) return fail(res, 400, "Choose the order date and expected delivery date");
  if (!text(b, "vendorName")) return fail(res, 400, "Enter the vendor");
  if (!amount) return fail(res, 400, "Enter the confirmed amount");
  if (amount > doc.approvedCost) return fail(res, 400, `This is above the approved ${money(doc.approvedCost)}. It needs a fresh approval.`);
  if (amount < paidOf(doc)) return fail(res, 400, "The amount is less than what has already been paid");

  await done(
    {
      status: "Ordered", procurementStatus: "Ordered", orderDate, orderRef: text(b, "orderRef"), vendorName: text(b, "vendorName"),
      orderAmount: amount, trackingRef: text(b, "trackingRef"), expectedDeliveryDate: delivery, paymentStatus: paymentStatus(paidOf(doc), amount),
    },
    { history: historyRow(req.user, "Order placed", doc.status, "Ordered", `${text(b, "vendorName")}: ${money(amount)}`) },
    () => notify(req, [doc.requester], doc, `${doc.requestId} (${doc.name}) has been ordered. Expected ${day(delivery)}.`)
  );
});

const orderedQuantity = (doc) => doc.approvedQuantity || doc.quantity;
const paidOf = (doc) => (doc.payments || []).reduce((a, p) => a + p.amount, 0);
const owedOf = (doc) => doc.invoiceAmount ?? doc.orderAmount ?? doc.approvedCost;
const paymentStatus = (paid, owed) => (paid <= 0 ? "Unpaid" : paid >= owed ? "Paid" : "Partially Paid");

exports.deliver = step("deliver", async (req, res, { doc, b, done }) => {
  const date = dateOf(b.date);
  const quantity = Number(b.quantity);
  const received = (doc.deliveries || []).reduce((a, d) => a + d.quantity, 0);
  const left = orderedQuantity(doc) - received;
  if (!date) return fail(res, 400, "Choose the delivery date");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > left) return fail(res, 400, `Quantity received must be from 1 to ${left}`);
  if (!text(b, "condition")) return fail(res, 400, "Record the condition of what arrived");

  const status = quantity === left ? "Delivered" : "Partially Delivered";
  await done(
    { status, procurementStatus: status },
    {
      deliveries: {
        date, quantity, condition: text(b, "condition"), serialNumbers: text(b, "serialNumbers", 1000), warranty: text(b, "warranty"),
        receivedBy: text(b, "receivedBy") || req.user.name, remarks: text(b, "remarks", 1000), byName: req.user.name,
      },
      history: historyRow(req.user, "Delivery recorded", doc.status, status, `${quantity} of ${orderedQuantity(doc)} received`),
    },
    () => notify(req, [doc.requester], doc, status === "Delivered"
      ? `${doc.requestId} (${doc.name}) has arrived. Please confirm once you receive it.`
      : `${doc.requestId} (${doc.name}): ${quantity} of ${orderedQuantity(doc)} delivered.`)
  );
});

// The actual invoice replaces the order amount everywhere; it is never added on top
exports.invoice = step("pay", async (req, res, { doc, b, done }) => {
  const amount = rules.toPaise(b.amount);
  if (!text(b, "number")) return fail(res, 400, "Enter the invoice number");
  if (!amount) return fail(res, 400, "Enter the invoice amount");
  if (amount < paidOf(doc)) return fail(res, 400, "The invoice is less than what has already been paid");
  const over = amount > doc.approvedCost;
  const reason = text(b, "reason", 1000);
  if (over && !reason) return fail(res, 400, `This is above the approved ${money(doc.approvedCost)}. Explain why.`);

  await done(
    { invoiceNumber: text(b, "number"), invoiceAmount: amount, invoiceVerified: null, paymentStatus: paymentStatus(paidOf(doc), amount) },
    { history: historyRow(req.user, "Invoice recorded", doc.status, doc.status, `${text(b, "number")}: ${money(amount)}${reason ? `. ${reason}` : ""}`) },
    async () => {
      if (!over) return;
      const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
      await notify(req, admins.map((a) => a._id), doc, `${doc.requestId}: invoice ${money(amount)} exceeds the approved ${money(doc.approvedCost)}. ${reason}`);
    }
  );
});

exports.pay = step("pay", async (req, res, { doc, b, done }) => {
  const amount = rules.toPaise(b.amount);
  const date = dateOf(b.date);
  const left = owedOf(doc) - paidOf(doc);
  if (!amount || !date) return fail(res, 400, "Enter the amount and payment date");
  if (amount > left) return fail(res, 400, `Only ${money(left)} is outstanding`);

  // Card numbers must never be stored (spec §16)
  if (/\b(?:\d[ -]?){13,19}\b/.test(`${b.mode || ""}`)) return fail(res, 400, "Do not enter card numbers");
  // The history row and the status guard are written together, and the count guard stops a double submit
  const status = paymentStatus(paidOf(doc) + amount, owedOf(doc));
  if (Number(b.paymentCount) !== (doc.payments || []).length) return fail(res, 409, "A payment was just recorded. Reload and check.");
  await done(
    { paymentStatus: status },
    {
      payments: { amount, date, mode: text(b, "mode"), reference: text(b, "reference"), byName: req.user.name },
      history: historyRow(req.user, "Payment recorded", doc.status, doc.status, `${money(amount)} (${status})`),
    }
  );
});

exports.acknowledge = step("acknowledge", async (req, res, { doc, b, done }) => {
  if (b.received !== true || b.conditionOk !== true) return fail(res, 400, "Confirm that you received it and checked its condition");
  const comments = text(b, "comments", 1000);
  if (b.specsOk !== true && !comments) return fail(res, 400, "Say which specification is not met");

  await done(
    { status: "Acknowledged", acknowledgement: { specsOk: b.specsOk === true, comments, at: new Date() } },
    { history: historyRow(req.user, "Receipt acknowledged", doc.status, "Acknowledged", `${b.specsOk === true ? "Specifications met" : "Specifications NOT met"}. ${comments}`) },
    async () => {
      const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
      await notify(req, admins.map((a) => idOf(a._id)), doc, `${req.user.name} acknowledged ${doc.requestId}${b.specsOk === true ? "" : " but the specifications are not met"}.`);
    }
  );
});

// One place to change the promised delivery date at any point before delivery
exports.deliveryDate = step("deliveryDate", async (req, res, { doc, b, done }) => {
  const delivery = dateOf(b.deliveryDate);
  if (!delivery) return fail(res, 400, "Choose the new delivery date");
  await done(
    { expectedDeliveryDate: delivery },
    { history: historyRow(req.user, "Delivery date changed", doc.status, doc.status, `${day(doc.expectedDeliveryDate)} to ${day(delivery)}`) },
    () => notify(req, [doc.requester], doc, `${doc.requestId} (${doc.name}): expected delivery is now ${day(delivery)}.`)
  );
});

// Admin can correct the estimated cost until the purchase is approved (the approved cost is then fixed)
exports.estimate = step("estimate", async (req, res, { doc, b, done }) => {
  const unit = rules.toPaise(b.unitPrice);
  if (!unit || unit < 0) return fail(res, 400, "Enter the estimated unit price");
  const quantity = doc.approvedQuantity || doc.quantity;
  const total = unit * quantity;
  const was = doc.estimatedTotal == null ? "not set" : money(doc.estimatedTotal);
  await done(
    { estimatedUnitPrice: unit, estimatedTotal: total },
    { history: historyRow(req.user, "Estimated cost edited", doc.status, doc.status, `${was} to ${money(total)}`) },
    () => notify(req, [doc.requester], doc, `${doc.requestId} (${doc.name}): estimated cost is now ${money(total)}.`)
  );
});

exports.close = step("close", async (req, res, { doc, done }) => {
  await done(
    { status: "Closed" },
    { history: historyRow(req.user, "Request closed", doc.status, "Closed") },
    () => notify(req, [doc.requester], doc, `${doc.requestId} (${doc.name}) is closed.`)
  );
});
