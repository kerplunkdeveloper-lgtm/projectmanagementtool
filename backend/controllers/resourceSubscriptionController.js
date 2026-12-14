// Software and subscription management (spec §16)
const Subscription = require("../models/ResourceSubscription");
const ResourceRequest = require("../models/ResourceRequest");
const User = require("../models/User");
const rules = require("../utils/resourceRules");
const { nextAfter } = require("../utils/resourceSubscriptions");
const { handle, fail, getSettings } = require("./resourceController").shared;

const text = (b, k, max = 200) => String(b[k] || "").trim().slice(0, max);
const dateOf = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
// A run of 13-19 digits looks like a card number
const CARD = /\b(?:\d[ -]?){13,19}\b/;

const allowed = async (req, res) => {
  if (rules.canSeeFunds(await getSettings(), req.user)) return true;
  fail(res, 403, "Subscriptions are for management and accounts");
  return false;
};

const fieldsFrom = async (b) => {
  const amount = rules.toPaise(b.amount);
  const nextRenewal = dateOf(b.nextRenewal);
  const licences = Number(b.licences || 1);
  if (!text(b, "name")) return { error: "Enter the software name" };
  if (amount === null || Number.isNaN(amount)) return { error: "Enter the subscription amount" };
  if (!nextRenewal) return { error: "Enter the next renewal date" };
  if (!Number.isInteger(licences) || licences < 1) return { error: "Licences must be 1 or more" };
  if (["name", "provider", "plan"].some((k) => CARD.test(text(b, k)))) return { error: "Do not enter card or account numbers here" };

  const person = async (id) => (id ? await User.findById(id).select("name department").lean() : null);
  const [assignee, owner] = await Promise.all([person(b.assignedTo), person(b.paymentOwner)]);
  const requestId = text(b, "requestId", 40).toUpperCase();
  if (requestId && !(await ResourceRequest.exists({ requestId, approvedCost: { $ne: null }, status: { $nin: ["Rejected", "Cancelled"] } }))) {
    return { error: "That request ID has no approved purchase" };
  }
  return {
    fields: {
      name: text(b, "name"), provider: text(b, "provider"), plan: text(b, "plan"), licences, amount, nextRenewal,
      billingDay: nextRenewal.getUTCDate(), startDate: dateOf(b.startDate), requestId,
      cycle: b.cycle === "Annual" ? "Annual" : "Monthly",
      autoRenew: b.autoRenew !== false && b.autoRenew !== "false",
      status: ["Active", "Paused", "Cancelled"].includes(b.status) ? b.status : "Active",
      assignedTo: assignee ? assignee._id : null, assignedName: assignee?.name || "",
      department: assignee?.department || text(b, "department"),
      paymentOwner: owner ? owner._id : null, paymentOwnerName: owner?.name || "",
    },
  };
};

// Same software for the same person or department; or licences held by someone who has left
const flags = (rows, gone) => {
  const key = (s) => `${s.name.trim().toLowerCase()}|${s.assignedTo || s.department.toLowerCase()}`;
  const count = new Map();
  rows.filter((s) => s.status === "Active").forEach((s) => count.set(key(s), (count.get(key(s)) || 0) + 1));
  return rows.map((s) => ({
    ...s,
    duplicate: s.status === "Active" && count.get(key(s)) > 1,
    unused: s.status === "Active" && !!s.assignedTo && gone.has(String(s.assignedTo)),
  }));
};

exports.list = handle(async (req, res) => {
  if (!(await allowed(req, res))) return;
  const [rows, people] = await Promise.all([
    Subscription.find({}).sort({ status: 1, nextRenewal: 1 }).limit(2000).lean(),
    User.find({}).select("name department accountStatus employmentStatus").sort({ name: 1 }).lean(),
  ]);
  const left = (u) => u.accountStatus === "inactive" || u.employmentStatus === "relieved";
  const gone = new Set(people.filter(left).map((u) => String(u._id)));
  res.json({
    success: true,
    data: flags(rows, gone),
    canManage: rules.isAdmin(req.user),
    canRenew: rules.isAdmin(req.user) || rules.isFinance(req.user),
    people: people.filter((u) => !left(u)),
  });
});

exports.create = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can add subscriptions");
  const { fields, error } = await fieldsFrom(req.body || {});
  if (error) return fail(res, 400, error);
  res.status(201).json({ success: true, data: await Subscription.create(fields) });
});

exports.update = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can edit subscriptions");
  const { fields, error } = await fieldsFrom(req.body || {});
  if (error) return fail(res, 400, error);
  const updated = await Subscription.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: "after", runValidators: true });
  if (!updated) return fail(res, 404, "Subscription not found");
  res.json({ success: true, data: updated });
});

// Records the payment of the renewal that is due and moves on to the next one
exports.renew = handle(async (req, res) => {
  if (!rules.isAdmin(req.user) && !rules.isFinance(req.user)) return fail(res, 403, "Only an admin or Accounts can record payments");
  const b = req.body || {};
  const amount = rules.toPaise(b.amount);
  const date = dateOf(b.date);
  const reference = text(b, "reference", 100);
  if (amount === null || Number.isNaN(amount) || !amount || !date) return fail(res, 400, "Enter the amount and date paid");
  if (CARD.test(reference)) return fail(res, 400, "Do not enter card or account numbers in the reference");
  const sub = await Subscription.findById(req.params.id).lean();
  if (!sub) return fail(res, 404, "Subscription not found");
  // The screen sends the date it showed, so the same renewal cannot be paid twice
  const due = dateOf(b.dueDate);
  if (!due || sub.status !== "Active" || due.getTime() !== new Date(sub.nextRenewal).getTime()) {
    return fail(res, 409, "This renewal was already recorded or the subscription is not active");
  }
  const updated = await Subscription.findOneAndUpdate(
    { _id: sub._id, nextRenewal: sub.nextRenewal, status: "Active" },
    { $set: { nextRenewal: nextAfter(sub) }, $push: { payments: { amount, date, dueDate: sub.nextRenewal, reference, byName: req.user.name } } },
    { returnDocument: "after" }
  );
  if (!updated) return fail(res, 409, "This renewal was already recorded");
  res.json({ success: true, data: updated });
});
