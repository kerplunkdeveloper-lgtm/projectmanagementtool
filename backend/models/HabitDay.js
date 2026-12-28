const mongoose = require("mongoose");

// Everything a user recorded for one day: the habits ticked, plus mood and motivation (1-10)
const habitDaySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true },
    done: [{ type: mongoose.Schema.Types.ObjectId, ref: "Habit" }],
    mood: { type: Number, min: 1, max: 10, default: null },
    motivation: { type: Number, min: 1, max: 10, default: null },
  },
  { timestamps: true },
);

habitDaySchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("HabitDay", habitDaySchema);
