// Fund Planning tab (spec §10-13): forecast, department budgets and purchase deferral.
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const User = require("../models/User");
const rules = require("../utils/resourceRules");
const planning = require("../utils/resourcePlanning");
const subscriptions = require("../utils/resourceSubscriptions");
const { monthIndex } = require("../utils/resourceFunds");
const { handle, fail, getSettings, notify, historyRow } = require("./resourceController").shared;

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "not set");

const loadDocs = () => ResourceRequest.find({})
  .select("requestId name requester requesterName department location priority status requiredBy estimatedTotal approvedCost orderAmount invoiceAmount payments instalments plannedPurchaseDate expectedPaymentDate expectedDeliveryDate")
  .limit(10000).lean();

exports.getPlan = handle(async (req, res) => {
  const settings = await getSettings();
  if (!rules.canSeeFunds(settings, req.user)) return fail(res, 403, "Fund Planning is for management and accounts");

  const current = monthIndex(new Date());
  const from = planning.parseMonth(req.query.from) ?? current;
  const to = planning.parseMonth(req.query.to) ?? from + 5;
  if (to < from || to - from > 35) return fail(res, 400, "Choose a range of up to 36 months");

  const [docs, departments, locations] = await Promise.all([loadDocs(), User.distinct("department"), User.distinct("location")]);
  const clean = (list) => [...new Set(list.map((v) => String(v || "").trim()).filter(Boolean))].sort();
  const admin = rules.isAdmin(req.user);
  res.json({
    success: true,
    data: {
      ...planning.plan([...docs, ...(await subscriptions.load())], settings, { from, to, department: req.query.department, location: req.query.location }),
      departmentNames: clean(departments),
      locationNames: clean(locations),
      canEdit: admin,
      budgets: admin ? (settings.budgets || []).map((b) => ({ ...b, user: String(b.user || ""), amount: b.amount / 100 })) : [],
      people: admin ? (await User.find({ accountStatus: "active", employmentStatus: { $ne: "relieved" } }).select("name department location").sort({ name: 1 }).lean()) : [],
    },
  });
});

exports.saveBudgets = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can set budgets");
  const budgets = [];
  for (const row of Array.isArray(req.body.budgets) ? req.body.budgets.slice(0, 200) : []) {
    const amount = rules.toPaise(row?.amount);
    const from = planning.parseMonth(row?.from);
    const to = row?.to ? planning.parseMonth(row.to) : null;
    if (amount === null || Number.isNaN(amount) || from === null) return fail(res, 400, "Every budget needs an amount and a start month");
    if (row.to && (to === null || to < from)) return fail(res, 400, "A budget cannot end before it starts");
    if (!planning.PERIODS[row.period]) return fail(res, 400, "Choose monthly, quarterly or annual");
    // A budget for one person is not also for a department or office
    let person = null;
    if (row.user) {
      person = await User.findById(row.user).select("name").lean();
      if (!person) return fail(res, 400, "Choose an existing person");
    }
    budgets.push({
      department: person ? "" : String(row.department || "").trim(), location: person ? "" : String(row.location || "").trim(),
      user: person ? person._id : null, userName: person ? person.name : "",
      period: row.period, amount, from: row.from, to: row.to || "",
    });
  }
  await ResourceSetting.findOneAndUpdate({ key: "global" }, { $set: { budgets, updatedBy: req.user._id } }, { upsert: true, runValidators: true });
  res.json({ success: true });
});

// With preview=true nothing is written: it returns how the months would change
exports.defer = handle(async (req, res) => {
  const settings = await getSettings();
  const preview = req.body.preview === true;
  if (!rules.canSeeFunds(settings, req.user) || (!preview && !rules.isAdmin(req.user))) return fail(res, 403, "Only an admin can move purchases");

  const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(String))].slice(0, 100);
  const date = new Date(req.body.paymentDate);
  const reason = String(req.body.reason || "").trim().slice(0, 1000);
  if (!ids.length) return fail(res, 400, "Select at least one purchase");
  if (!req.body.paymentDate || Number.isNaN(date.getTime())) return fail(res, 400, "Choose the new payment date");
  if (!preview && !reason) return fail(res, 400, "Give the reason for deferring");

  const docs = await loadDocs();
  const chosen = docs.filter((d) => ids.includes(String(d._id)));
  if (chosen.length !== ids.length || !chosen.every(planning.canDefer)) return fail(res, 409, "Some purchases can no longer be moved. Reload and try again.");

  const late = chosen.filter((d) => {
    const next = planning.deferred(d, date).expectedDeliveryDate;
    return next && next > new Date(d.requiredBy);
  }).map((d) => d.requestId);

  if (preview) {
    const renewals = await subscriptions.load();
    const from = monthIndex(new Date());
    const range = { from, to: Math.min(from + 35, Math.max(from + 5, monthIndex(date))) };
    const before = planning.plan([...docs, ...renewals], settings, range).months;
    const after = planning.plan([...docs.map((d) => (ids.includes(String(d._id)) ? { ...d, ...planning.deferred(d, date) } : d)), ...renewals], settings, range).months;
    return res.json({ success: true, late, months: before.map((m, i) => ({ month: m.month, before: m.requirement, after: after[i].requirement, budget: m.budget })) });
  }

  let moved = 0;
  for (const d of chosen) {
    const next = planning.deferred(d, date);
    const note = `Payment ${day(d.expectedPaymentDate)} -> ${day(next.expectedPaymentDate)}, purchase ${day(d.plannedPurchaseDate)} -> ${day(next.plannedPurchaseDate)}. ${reason}`;
    const done = await ResourceRequest.findOneAndUpdate(
      { _id: d._id, status: d.status, "payments.0": { $exists: false } },
      { $set: next, $push: { history: historyRow(req.user, "Purchase deferred", d.status, d.status, note) } }
    );
    if (!done) continue;
    moved++;
    await notify(req, [d.requester, rules.managerFor(settings, d.department, d.location)], d,
      `${d.requestId} (${d.name}): purchase moved, payment now ${day(date)}. ${reason}`);
  }
  res.json({ success: true, moved, late });
});
