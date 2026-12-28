const mongoose = require("mongoose");

// One habit on a user's sheet. Dates are "YYYY-MM-DD" strings in the user's own calendar.
const habitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    icon: { type: String, default: "✅", maxlength: 16 },
    // Days of the week the habit is planned for, 0 = Sunday
    weekdays: { type: [Number], default: () => [0, 1, 2, 3, 4, 5, 6] },
    startDate: { type: String, required: true },
    // Set when the habit is archived: it stays on earlier months and stops counting after this day
    endDate: { type: String, default: null },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

habitSchema.index({ user: 1, order: 1 });

module.exports = mongoose.model("Habit", habitSchema);
