// Stage 3 and 4 (spec §6, §17): quotations, sending for financial approval, and the decision.
const ResourceRequest = require("../models/ResourceRequest");
const User = require("../models/User");
const rules = require("../utils/resourceRules");
const { budgetFor } = require("../utils/resourcePlanning");
const { monthIndex, outstanding } = require("../utils/resourceFunds");
const subscriptions = require("../utils/resourceSubscriptions");
const { handle, fail, getSettings, notify, present, transition, loadVisible, historyRow } = require("./resourceController").shared;

const { idOf } = rules;
const money = (paise) => `Rs ${(paise / 100).toLocaleString("en-IN")}`;

const dateOrNull = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

// The admins and every finance approver whose limit covers the amount
const spendApprovers = async (settings, doc, amount) => {
  const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
  const listed = (settings.financeApprovers || []).filter((a) => a.limit === null || a.limit === undefined || a.limit >= amount).map((a) => a.user);
  return [...admins.map((a) => a._id), ...listed].filter((id) => settings.allowSelfApproval || idOf(id) !== idOf(doc.requester));
};

exports.addQuotation = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can record quotations");
  if (doc.status !== "Costing Pending") return fail(res, 409, "Quotations are added after the requirement is approved");

  const b = req.body || {};
  const text = (k, max = 200) => String(b[k] || "").trim().slice(0, max);
  const quantity = doc.approvedQuantity || doc.quantity;
  const unitPrice = rules.toPaise(b.unitPrice);
  const [tax, charges, discount] = ["tax", "deliveryCharges", "discount"].map((k) => rules.toPaise(b[k]) ?? 0);
  const deliveryDate = dateOrNull(b.deliveryDate);

  if (!text("vendorName")) return fail(res, 400, "Enter the vendor name");
  if (unitPrice === null || [unitPrice, tax, charges, discount].some(Number.isNaN)) return fail(res, 400, "Enter valid amounts");
  if (!deliveryDate) return fail(res, 400, "Enter the delivery date the vendor promised");
  const total = unitPrice * quantity + tax + charges - discount;
  if (total < 0) return fail(res, 400, "The discount is larger than the cost");
  if ((doc.quotations || []).length >= 20) return fail(res, 400, "A request can hold up to 20 quotations");

  const quotation = {
    vendorName: text("vendorName"), contact: text("contact"), product: text("product") || doc.name,
    unitPrice, quantity, tax, deliveryCharges: charges, discount, total, deliveryDate,
    warranty: text("warranty"), paymentTerms: text("paymentTerms"), notes: text("notes", 1000),
    addedBy: req.user._id, addedByName: req.user.name, at: new Date(),
  };
  const updated = await transition(res, doc,
    // The latest quotation is the working estimate until one is chosen
    { estimatedTotal: total, estimatedUnitPrice: null, ...(deliveryDate ? { expectedDeliveryDate: deliveryDate } : {}) },
    { quotations: quotation, history: historyRow(req.user, "Quotation added", doc.status, doc.status, `${quotation.vendorName}: ${money(total)}`) });
  if (!updated) return;
  res.status(201).json({ success: true, data: present(settings, req.user, updated) });
});

exports.submitForApproval = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can send this for financial approval");
  if (doc.status !== "Costing Pending") return fail(res, 409, `This is not possible while the request is "${doc.status}"`);

  const quotation = (doc.quotations || []).find((q) => idOf(q._id) === String(req.body.quotationId));
  if (!quotation) return fail(res, 400, "Choose the quotation to recommend");
  const paymentDate = dateOrNull(req.body.paymentDate);
  if (!paymentDate) return fail(res, 400, "Choose the expected payment date");
  const recommendation = String(req.body.recommendation || "").trim().slice(0, 1000);

  const updated = await transition(res, doc,
    {
      status: "Awaiting Financial Approval", approvalStatus: "Awaiting Financial Approval",
      selectedQuotation: quotation._id, estimatedTotal: quotation.total, estimatedUnitPrice: null,
      expectedDeliveryDate: quotation.deliveryDate, expectedPaymentDate: paymentDate, costedBy: req.user._id,
    },
    { history: historyRow(req.user, "Sent for financial approval", doc.status, "Awaiting Financial Approval", `${quotation.vendorName}: ${money(quotation.total)}. ${recommendation}`) });
  if (!updated) return;
  await notify(req, await spendApprovers(settings, doc, quotation.total), doc,
    `${doc.requestId} (${doc.name}) needs financial approval: ${money(quotation.total)} from ${quotation.vendorName}.`);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

exports.decideSpend = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  const action = String(req.body.action || "");
  const rule = rules.FINANCE_ACTIONS[action];
  if (!rule) return fail(res, 400, "Unknown action");
  if (!rule.from.includes(doc.status)) return fail(res, 409, `This is not possible while the request is "${doc.status}"`);
  if (!rules.canDecideSpend(settings, req.user, doc)) return fail(res, 403, "This amount is above what you may approve, or it is your own request");
  const remarks = String(req.body.remarks || "").trim().slice(0, 2000);
  if (rule.needsRemarks && !remarks) return fail(res, 400, "Please give a reason");

  const set = { status: rule.to, approvalStatus: rule.approvalStatus };
  if (action === "approve") Object.assign(set, { approvedCost: doc.estimatedTotal, paymentStatus: "Unpaid" });
  if (action === "reject") set.rejectionReason = remarks;

  const updated = await transition(res, doc, set, {
    approvals: { stage: "Finance", decision: rule.decision, by: req.user._id, byName: req.user.name, remarks, at: new Date() },
    history: historyRow(req.user, rule.decision, doc.status, rule.to, remarks),
  });
  if (!updated) return;
  await notify(req, [doc.requester, doc.costedBy], doc,
    `${doc.requestId} (${doc.name}): ${rule.decision.toLowerCase()} by ${req.user.name}${remarks ? ` - ${remarks}` : ""}.`);
  if (action === "approve") await warnIfOverBudget(req, settings, updated);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

// Tells the admins when an approval takes the month past the company or department budget
const warnIfOverBudget = async (req, settings, doc) => {
  const month = monthIndex(doc.expectedPaymentDate || doc.requiredBy);
  const user = idOf(doc.requester);
  const scopes = [["", "", "company"], ...(doc.department ? [[doc.department, "", `${doc.department} department`]] : []), ["", user, `${doc.requesterName}'s personal`]]
    .map(([department, person, label]) => ({ department, person, label, budget: budgetFor(settings, month, department, "", person) }))
    .filter((s) => s.budget !== null);
  if (!scopes.length) return;
  const docs = await ResourceRequest.find({ approvedCost: { $ne: null }, status: { $nin: ["Rejected", "Cancelled"] } })
    .select("requester department approvedCost orderAmount invoiceAmount payments instalments expectedPaymentDate expectedDeliveryDate requiredBy").limit(10000).lean();
  docs.push(...(await subscriptions.load()));
  const over = scopes.filter(({ department, person, budget }) => {
    const list = docs.filter((d) => (!department || d.department === department) && (!person || idOf(d.requester) === person));
    const paid = list.flatMap((d) => d.payments || []).filter((p) => monthIndex(p.date) === month);
    return [...paid, ...list.flatMap(outstanding).filter((p) => monthIndex(p.date) === month)].reduce((a, p) => a + p.amount, 0) > budget;
  });
  if (!over.length) return;
  const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
  await notify(req, admins.map((a) => a._id), doc, `Budget exceeded: approving ${doc.requestId} takes the ${over.map((s) => s.label).join(" and ")} budget over for that month.`);
};

// Requests waiting for this person's decision, for the Approvals tab and its count
exports.pendingForMe = handle(async (req, res) => {
  const settings = await getSettings();
  const docs = await ResourceRequest.find({ status: { $in: ["Submitted", "Under Review", "Awaiting Financial Approval", "Deferred"] } })
    .select("requestId name requester requesterName department location priority requiredBy status estimatedTotal createdAt")
    .sort({ requiredBy: 1 }).limit(1000).lean();
  const mine = docs.filter((d) => (rules.FINANCE_ACTIONS.approve.from.includes(d.status)
    ? rules.canDecideSpend(settings, req.user, d)
    : rules.canReview(settings, req.user, d)));
  res.json({ success: true, data: mine });
});
