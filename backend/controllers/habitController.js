// Habit tracker. Every query is limited to the signed-in user: habits are private.
const mongoose = require("mongoose");
const Habit = require("../models/Habit");
const HabitDay = require("../models/HabitDay");
const { MAX_HABITS, cleanHabit, cleanDayUpdate } = require("../utils/habitRules");

const fail = (res, status, message) => res.status(status).json({ success: false, message });

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    console.error("[habits]", error);
    fail(res, 500, "Something went wrong with the habit tracker");
  }
};

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// @route GET /api/habits  - the user's habits and every day they have recorded
const getBoard = handle(async (req, res) => {
  const [habits, days] = await Promise.all([
    Habit.find({ user: req.user._id })
      .select("name icon weekdays startDate endDate order")
      .sort({ order: 1, createdAt: 1 })
      .lean(),
    HabitDay.find({ user: req.user._id }).select("date done mood motivation -_id").sort({ date: 1 }).lean(),
  ]);
  res.json({ success: true, data: { habits, days } });
});

// @route POST /api/habits  - one habit, or { habits: [...] } for the starter set
const createHabits = handle(async (req, res) => {
  const incoming = Array.isArray(req.body.habits) ? req.body.habits : [req.body];
  if (!incoming.length) return fail(res, 400, "No habits to add");

  const existing = await Habit.countDocuments({ user: req.user._id });
  if (existing + incoming.length > MAX_HABITS) {
    return fail(res, 400, `You can track ${MAX_HABITS} habits at most. Delete one to add another.`);
  }

  const docs = [];
  for (const [index, item] of incoming.entries()) {
    const { value, error } = cleanHabit(item);
    if (error) return fail(res, 400, error);
    delete value.endDate;
    docs.push({ ...value, user: req.user._id, order: existing + index });
  }

  const created = await Habit.create(docs);
  res.status(201).json({ success: true, data: created });
});

// @route PUT /api/habits/:id  - rename, reschedule, archive (endDate) or restore (endDate: null)
const updateHabit = handle(async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 404, "Habit not found");
  const { value, error } = cleanHabit(req.body, { partial: true });
  if (error) return fail(res, 400, error);

  const habit = await Habit.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: value },
    { returnDocument: "after" },
  ).lean();
  if (!habit) return fail(res, 404, "Habit not found");
  res.json({ success: true, data: habit });
});

// @route PUT /api/habits/order  - { ids: [...] } in the order to show them
const reorderHabits = handle(async (req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || ids.length > MAX_HABITS || !ids.every(validId)) {
    return fail(res, 400, "Invalid order");
  }
  await Promise.all(
    ids.map((id, order) => Habit.updateOne({ _id: id, user: req.user._id }, { $set: { order } })),
  );
  res.json({ success: true });
});

// @route DELETE /api/habits/:id  - removes the habit and its ticks
const deleteHabit = handle(async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 404, "Habit not found");
  const habit = await Habit.findOneAndDelete({ _id: req.params.id, user: req.user._id }).lean();
  if (!habit) return fail(res, 404, "Habit not found");
  await HabitDay.updateMany({ user: req.user._id }, { $pull: { done: habit._id } });
  res.json({ success: true, data: { _id: req.params.id } });
});

// Two first ticks of the same day can race on the unique index: the second try finds the document
const upsertDay = async (filter, update) => {
  try {
    await HabitDay.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await HabitDay.updateOne(filter, update, { upsert: true });
  }
};

// @route PUT /api/habits/days/:date  - { habitId, done } and or { mood, motivation }
const updateDay = handle(async (req, res) => {
  const { value, error } = cleanDayUpdate(req.params.date, req.body);
  if (error) return fail(res, 400, error);

  const { habitId, done, ...scores } = value;
  const update = {};

  if (habitId) {
    const habit = await Habit.findOne({ _id: habitId, user: req.user._id }).select("startDate endDate").lean();
    if (!habit) return fail(res, 404, "Habit not found");
    if (req.params.date < habit.startDate || (habit.endDate && req.params.date > habit.endDate)) {
      return fail(res, 400, "This habit was not active on that day");
    }
    update[done ? "$addToSet" : "$pull"] = { done: habit._id };
  }
  if (Object.keys(scores).length) update.$set = scores;

  await upsertDay({ user: req.user._id, date: req.params.date }, update);
  res.json({ success: true });
});

module.exports = { getBoard, createHabits, updateHabit, reorderHabits, deleteHabit, updateDay };
