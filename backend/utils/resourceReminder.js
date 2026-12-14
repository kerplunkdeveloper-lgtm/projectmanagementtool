// Reminds approvers about requests that have waited two days. Runs in office hours (India time).
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const Notification = require("../models/Notification");
const User = require("../models/User");
const rules = require("./resourceRules");

const WAIT = 2 * 24 * 60 * 60 * 1000;

const run = async (io, now = new Date()) => {
  const hour = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).getUTCHours();
  if (hour < 10 || hour >= 18) return 0;
  const cutoff = new Date(now.getTime() - WAIT);
  const due = { $or: [{ lastRemindedAt: null }, { lastRemindedAt: { $lt: cutoff } }] };
  const docs = await ResourceRequest.find({
    status: { $in: ["Submitted", "Under Review", "Awaiting Financial Approval"] }, updatedAt: { $lt: cutoff }, ...due,
  }).limit(200).lean();
  if (!docs.length) return 0;

  const settings = (await ResourceSetting.findOne({ key: "global" }).lean()) || {};
  const admins = (await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean()).map((a) => rules.idOf(a));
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
