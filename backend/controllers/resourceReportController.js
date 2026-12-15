// Reports and the operations manager's alerts (spec §21, §22)
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const Asset = require("../models/ResourceAsset");
const Subscription = require("../models/ResourceSubscription");
const User = require("../models/User");
const Notification = require("../models/Notification");
const rules = require("../utils/resourceRules");
const { REPORTS, late } = require("../utils/resourceReports");
const { toDocs } = require("../utils/resourceSubscriptions");
const { parseMonth } = require("../utils/resourcePlanning");
const { monthIndex } = require("../utils/resourceFunds");
const { handle, fail, getSettings } = require("./resourceController").shared;

// Money reports are for management and accounts; the operations manager gets the rest
const mayRead = (settings, user, report) => rules.canSeeFunds(settings, user) || (rules.isOps(user) && !report.money);

exports.getReport = handle(async (req, res) => {
  const settings = await getSettings();
  const types = Object.entries(REPORTS).filter(([, r]) => mayRead(settings, req.user, r)).map(([id, r]) => ({ id, label: r.label }));
  if (!types.length) return fail(res, 403, "Reports are for management and accounts");
  const type = String(req.query.type || types[0].id);
  if (!types.some((t) => t.id === type)) return fail(res, 403, "You cannot open this report");

  const now = new Date();
  const to = parseMonth(req.query.to) ?? monthIndex(now);
  const from = parseMonth(req.query.from) ?? to - 5;
  if (to < from || to - from > 35) return fail(res, 400, "Choose a range of up to 36 months");

  const [docs, assets, subscriptions, people] = await Promise.all([
    ResourceRequest.find({}).select("-history -attachments -justification -specifications").limit(10000).lean(),
    Asset.find({}).select("-history").limit(10000).lean(),
    Subscription.find({}).limit(2000).lean(),
    User.find({}).select("name").sort({ name: 1 }).lean(),
  ]);
  const data = REPORTS[type].run({ docs, assets, subscriptions, subs: toDocs(subscriptions, now), people, settings, from, to, now });
  res.json({ success: true, data: { ...data, type, types } });
});

const DAY = 86400000;
const today = (now) => new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

exports.getAlerts = handle(async (req, res) => {
  if (!rules.isAdmin(req.user) && !rules.isOps(req.user)) return fail(res, 403, "Not available");
  const now = new Date();
  const [settings, docs, assets] = await Promise.all([
    getSettings(),
    ResourceRequest.find({ status: { $nin: ["Rejected", "Cancelled", "Closed", "Acknowledged", "Delivered"] } })
      .select("requestId name requesterName department priority status requiredBy expectedDeliveryDate createdAt").limit(5000).lean(),
    Asset.find({ "repairs.0": { $exists: true }, status: { $nin: ["Retired", "Disposed"] } }).select("assetId name assignedName repairs").limit(2000).lean(),
  ]);
  const line = (d) => ({ id: d._id, label: `${d.requestId} ${d.name}`, note: d.requesterName });
  const group = (key, title, list) => ({ key, title, count: list.length, items: list.slice(0, 5) });
  const overdue = (d) => new Date(d.requiredBy).getTime() + DAY < now.getTime();
  res.json({
    success: true,
    data: {
      groups: [
        group("urgent", "Urgent requirements", docs.filter((d) => d.priority === "Urgent").map(line)),
        group("shortage", "Past the required date", docs.filter(overdue).map(line)),
        group("manager", "Manager approval overdue", docs.filter((d) => ["Submitted", "Under Review"].includes(d.status) && now - new Date(d.createdAt) > 2 * DAY).map(line)),
        group("unbought", "Approved, not yet purchased", docs.filter((d) => ["Purchase Approved", "Purchase Scheduled"].includes(d.status)).map(line)),
        group("delays", "Delivery delays", docs.filter((d) => late(d, now)).map(line)),
        group("repairs", "Repairs pending", assets.flatMap((a) => a.repairs.filter((r) => !r.completedAt).map((r) => ({ asset: a._id, label: `${a.assetId} ${a.name}: ${r.issue}`, note: a.assignedName })))),
      ],
      reviewedToday: !!settings.lastReview?.at && today(settings.lastReview.at) === today(now),
      reviewedBy: settings.lastReview?.by || "",
    },
  });
});

// "Resource Requests Review" on the operations manager's daily checklist
exports.markReviewed = handle(async (req, res) => {
  if (!rules.isAdmin(req.user) && !rules.isOps(req.user)) return fail(res, 403, "Not available");
  await ResourceSetting.findOneAndUpdate({ key: "global" }, { $set: { lastReview: { at: new Date(), by: req.user.name } } }, { upsert: true });
  res.json({ success: true });
});

// The signed-in person's own Assets Request alerts (the bell in the page header)
exports.myAlerts = handle(async (req, res) => {
  const [rows, unread] = await Promise.all([
    Notification.find({ recipient: req.user._id, type: "resource_alert" }).sort({ createdAt: -1 }).limit(80).select("message link isRead createdAt").lean(),
    Notification.countDocuments({ recipient: req.user._id, type: "resource_alert", isRead: false }),
  ]);
  res.json({ success: true, data: { unread, items: rows.map((n) => ({ id: n._id, message: n.message, link: n.link || "", read: !!n.isRead, at: n.createdAt })) } });
});

exports.readAlerts = handle(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((i) => /^[a-f0-9]{24}$/i.test(String(i))) : null;
  const filter = { recipient: req.user._id, type: "resource_alert", isRead: false };
  if (ids) filter._id = { $in: ids };
  await Notification.updateMany(filter, { $set: { isRead: true } });
  res.json({ success: true });
});
