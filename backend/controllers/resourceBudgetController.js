// Simple monthly budget: one company-wide amount that repeats every month until changed.
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const rules = require("../utils/resourceRules");
const planning = require("../utils/resourcePlanning");
const subscriptions = require("../utils/resourceSubscriptions");
const { monthIndex } = require("../utils/resourceFunds");
const { handle, fail, getSettings } = require("./resourceController").shared;

const FIELDS = "requestId name requester requesterName department location priority status requiredBy estimatedTotal approvedCost orderAmount invoiceAmount payments instalments plannedPurchaseDate expectedPaymentDate expectedDeliveryDate";

// Admin, operations manager and the Finance department
const canSet = (user) => rules.isAdmin(user) || rules.isOps(user) || rules.isFinance(user);
exports.canSet = canSet;

exports.get = handle(async (req, res) => {
  const settings = await getSettings();
  if (!canSet(req.user) && !rules.canSeeFunds(settings, req.user)) return fail(res, 403, "Budget is for management and accounts");
  const month = planning.parseMonth(req.query.month) ?? monthIndex(new Date());

  const [docs] = await Promise.all([ResourceRequest.find({}).select(FIELDS).limit(10000).lean()]);
  const result = planning.plan([...docs, ...(await subscriptions.load())], settings, { from: month, to: month });
  const budget = planning.budgetFor(settings, month);
  const spent = result.totals.counted;
  const departments = result.departments.filter((d) => d.counted > 0).map((d) => ({ name: d.name, spent: d.counted / 100 }));
  res.json({ success: true, data: { month: planning.monthName(month), canEdit: canSet(req.user), budget: budget === null ? null : budget / 100, spent: spent / 100, remaining: budget === null ? null : (budget - spent) / 100, departments } });
});

// Sets the company's monthly amount from the chosen month onwards
exports.save = handle(async (req, res) => {
  if (!canSet(req.user)) return fail(res, 403, "Only admin, operations manager or Finance can set the budget");
  const department = "";
  const amount = rules.toPaise(req.body.amount);
  const from = String(req.body.month || "");
  if (amount === null || Number.isNaN(amount)) return fail(res, 400, "Enter the monthly amount");
  if (planning.parseMonth(from) === null) return fail(res, 400, "Choose a month");

  const settings = await getSettings();
  // Earlier months keep their old amount; this row and anything later for the department is replaced
  const budgets = (settings.budgets || []).map((b) => (b.toObject ? b.toObject() : b)).filter((b) => !(
    rules.norm(b.department) === rules.norm(department) && !b.location && !b.user && planning.parseMonth(b.from) >= planning.parseMonth(from)
  ));
  for (const b of budgets) {
    if (rules.norm(b.department) === rules.norm(department) && !b.location && !b.user && (!b.to || planning.parseMonth(b.to) >= planning.parseMonth(from))) {
      const prev = planning.monthName(planning.parseMonth(from) - 1);
      b.to = prev;
    }
  }
  budgets.push({ department, location: "", user: null, userName: "", period: "Monthly", amount, from, to: "" });
  await ResourceSetting.findOneAndUpdate({ key: "global" }, { $set: { budgets, updatedBy: req.user._id } }, { upsert: true, runValidators: true });
  res.json({ success: true });
});
