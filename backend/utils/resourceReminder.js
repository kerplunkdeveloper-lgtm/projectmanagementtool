// Reminds approvers about requests that have waited two days. Runs in office hours (India time).
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const Asset = require("../models/ResourceAsset");
const Subscription = require("../models/ResourceSubscription");
const Notification = require("../models/Notification");
const User = require("../models/User");
const rules = require("./resourceRules");

const WAIT = 2 * 24 * 60 * 60 * 1000;

// Warranties ending within 30 days are announced to the admins once
const warranties = async (io, now, admins) => {
  const soon = await Asset.find({
    warrantyNotified: false, status: { $nin: ["Retired", "Disposed"] },
    warrantyExpiry: { $gte: now, $lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) },
  }).limit(100).lean();
  for (const asset of soon) {
    const claim = await Asset.updateOne({ _id: asset._id, warrantyNotified: false }, { $set: { warrantyNotified: true } }, { timestamps: false });
    if (!claim.modifiedCount) continue;
    for (const recipient of admins) {
      try {
        const n = await Notification.create({
          recipient, sender: recipient, type: "resource_alert", link: `resources?tab=assets&asset=${asset._id}`,
          message: `Warranty of ${asset.assetId} (${asset.name}) ends on ${new Date(asset.warrantyExpiry).toISOString().slice(0, 10)}.`,
        });
        io?.to(recipient).emit("notification", n);
      } catch (_) { /* relieved user */ }
    }
  }
};

// Renewals due within 7 days are announced once per renewal date
const renewals = async (io, now, admins) => {
  const soon = await Subscription.find({ status: "Active", nextRenewal: { $lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) } }).limit(200).lean();
  for (const s of soon) {
    const claim = await Subscription.updateOne({ _id: s._id, remindedFor: { $ne: s.nextRenewal } }, { $set: { remindedFor: s.nextRenewal } }, { timestamps: false });
    if (!claim.modifiedCount) continue;
    for (const recipient of new Set([...admins, rules.idOf(s.paymentOwner)].filter(Boolean))) {
      try {
        const n = await Notification.create({
          recipient, sender: recipient, type: "resource_alert", link: "resources?tab=subscriptions",
          message: `${s.name} renews on ${new Date(s.nextRenewal).toISOString().slice(0, 10)}${s.autoRenew ? " (auto-renewal)" : ""}.`,
        });
        io?.to(recipient).emit("notification", n);
      } catch (_) { /* relieved user */ }
    }
  }
};

const run = async (io, now = new Date()) => {
  const hour = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).getUTCHours();
  if (hour < 10 || hour >= 18) return 0;
  const admins = (await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean()).map((a) => rules.idOf(a));
  await warranties(io, now, admins);
  await renewals(io, now, admins);
  const cutoff = new Date(now.getTime() - WAIT);
  const due = { $or: [{ lastRemindedAt: null }, { lastRemindedAt: { $lt: cutoff } }] };
  const docs = await ResourceRequest.find({
    status: { $in: ["Submitted", "Under Review", "Awaiting Financial Approval"] }, updatedAt: { $lt: cutoff }, ...due,
  }).limit(200).lean();
  if (!docs.length) return 0;

  const settings = (await ResourceSetting.findOne({ key: "global" }).lean()) || {};
  let sent = 0;
  for (const doc of docs) {
    // Claimed first, so two server instances never both send it
    const claim = await ResourceRequest.updateOne({ _id: doc._id, ...due }, { $set: { lastRemindedAt: now } }, { timestamps: false });
    if (!claim.modifiedCount) continue;
    let to;
    if (doc.status === "Awaiting Financial Approval") {
      to = [...admins, ...(settings.financeApprovers || []).filter((a) => a.limit == null || a.limit >= doc.estimatedTotal).map((a) => rules.idOf(a.user))];
    } else {
      const manager = rules.managerFor(settings, doc.department, doc.location);
      to = manager && manager !== rules.idOf(doc.requester) ? [manager] : admins;
    }
    for (const recipient of new Set(to)) {
      if (recipient === rules.idOf(doc.requester) && !settings.allowSelfApproval) continue;
      try {
        const n = await Notification.create({
          recipient, sender: doc.requester, type: "resource_alert", link: `resources?request=${doc._id}`,
          message: `Reminder: ${doc.requestId} (${doc.name}) is still waiting for your approval.`,
        });
        io?.to(recipient).emit("notification", n);
        io?.to(recipient).emit("new_notification", n);
        sent++;
      } catch (_) { /* relieved user */ }
    }
  }
  return sent;
};

const start = (io) => {
  const tick = () => run(io).catch((e) => console.error("Resource reminder failed:", e.message));
  setInterval(tick, 60 * 60 * 1000).unref();
  setTimeout(tick, 60 * 1000).unref();
};

module.exports = { run, start };
