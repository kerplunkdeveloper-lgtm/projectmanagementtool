const mongoose = require("mongoose");

// Manager-configurable daily checklist template (single global record).
const ScheduleTemplateSchema = new mongoose.Schema(
  {
    key: { type: String, default: "global", unique: true, immutable: true },
    sections: [
      {
        _id: false,
        key: { type: String, required: true },
        title: { type: String, required: true },
        items: [{ _id: false, key: { type: String, required: true }, label: { type: String, required: true } }],
      },
    ],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// One generated checklist per specialist per working day. Items are a snapshot, so later template
// edits never rewrite days that already happened.
const DailyChecklistSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD (IST)
    items: [
      {
        _id: false,
        section: String,
        sectionTitle: String,
        key: String,
        label: String,
        done: { type: Boolean, default: false },
        doneAt: { type: Date, default: null },
      },
    ],
  },
  { timestamps: true }
);
DailyChecklistSchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = {
  SeoScheduleTemplate: mongoose.model("SeoScheduleTemplate", ScheduleTemplateSchema),
  SeoDailyChecklist: mongoose.model("SeoDailyChecklist", DailyChecklistSchema),
};
