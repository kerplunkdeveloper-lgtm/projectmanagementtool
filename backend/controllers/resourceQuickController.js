// Simple status update for managers: pick a status and, once confirmed, enter the estimated and delivery dates.
const ResourceRequest = require("../models/ResourceRequest");
const rules = require("../utils/resourceRules");
const { handle, fail, notify, historyRow } = require("./resourceController").shared;

// Admin, operations manager and the Finance department
const canQuick = (user) => rules.isAdmin(user) || rules.isOps(user) || rules.isFinance(user);

// Simple label -> stored status
const STATUS = { New: "Submitted", Approved: "Purchase Approved", Ordered: "Ordered", Delivered: "Delivered", "On Hold": "On Hold", Rejected: "Rejected" };
const NEEDS_DATES = ["Approved", "Ordered"];
const NEEDS_REASON = ["On Hold", "Rejected"];

exports.canQuick = canQuick;
exports.STATUS = STATUS;

exports.update = handle(async (req, res) => {
  if (!canQuick(req.user)) return fail(res, 403, "Only admin, operations manager or Finance can update the status");
  const doc = await ResourceRequest.findById(req.params.id).lean();
  if (!doc) return fail(res, 404, "Request not found");
  if (["Closed", "Cancelled"].includes(doc.status)) return fail(res, 409, `This request is ${doc.status.toLowerCase()} and cannot be changed`);

  const label = String(req.body.status || "");
  const status = STATUS[label];
  if (!status) return fail(res, 400, "Choose a status");
  const reason = String(req.body.reason || "").trim().slice(0, 2000);
  if (NEEDS_REASON.includes(label) && !reason) return fail(res, 400, "Please give a reason");

  const date = (v) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d : null; };
  const estimated = date(req.body.estimatedDate);
  let delivery = date(req.body.deliveryDate);
  if (NEEDS_DATES.includes(label) && (!estimated || !delivery)) return fail(res, 400, "Enter the estimated date and the delivery date");
  if (estimated && delivery && delivery < estimated) return fail(res, 400, "Delivery date cannot be before the estimated date");
  if (label === "Delivered" && !delivery) delivery = new Date();

  // The reason shows in the table only while the request is in that status
  const set = { status, holdReason: label === "On Hold" ? reason : "", ...(label === "Rejected" ? {} : { rejectionReason: "" }) };
  if (estimated) { set.plannedPurchaseDate = estimated; set.expectedPaymentDate = estimated; }
  if (delivery) set.expectedDeliveryDate = delivery;
  if (label === "Approved") {
    set.approvalStatus = "Requirement Approved";
    set.procurementStatus = "Scheduled";
    if (!doc.approvedQuantity) set.approvedQuantity = doc.quantity;
    // The approved cost is what the monthly budget counts
    if ((doc.approvedCost === null || doc.approvedCost === undefined) && doc.estimatedTotal != null) set.approvedCost = doc.estimatedTotal;
  }
  if (label === "Ordered") set.procurementStatus = "Ordered";
  if (label === "Delivered") set.procurementStatus = "Delivered";
  if (label === "Rejected") { set.approvalStatus = "Rejected"; set.rejectionReason = reason; }

  const updated = await ResourceRequest.findOneAndUpdate(
    { _id: doc._id, status: doc.status },
    { $set: set, $push: { history: historyRow(req.user, `Status set to ${label}`, doc.status, status, reason) } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) return fail(res, 409, "This request was just updated by someone else. Reload and try again.");

  const when = (d) => d.toISOString().slice(0, 10);
  const dates = [estimated && `estimated ${when(estimated)}`, delivery && `delivery ${when(delivery)}`].filter(Boolean).join(", ");
  await notify(req, [doc.requester], doc, `${doc.requestId} (${doc.name}) is now ${label}${dates ? ` (${dates})` : ""}${reason ? `. ${reason}` : ""}`);
  res.json({ success: true });
});
