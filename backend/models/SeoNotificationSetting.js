const mongoose = require("mongoose");
const { NOTIFICATION_DEFAULTS } = require("../config/seo");

// One document of switches / thresholds. An event that is not listed in `events` is ON.
const SeoNotificationSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "global", unique: true },
    events: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    dueSoonDays: { type: Number, default: NOTIFICATION_DEFAULTS.dueSoonDays, min: 0, max: 7 },
    runHour: { type: Number, default: NOTIFICATION_DEFAULTS.runHour, min: 0, max: 23 },
    awaitingReviewHours: { type: Number, default: NOTIFICATION_DEFAULTS.awaitingReviewHours, min: 0, max: 168 },
    declinePct: { type: Number, default: NOTIFICATION_DEFAULTS.declinePct, min: 5, max: 90 },
    // IST date (YYYY-MM-DD) the daily check last ran — claimed atomically so two server instances never both run it
    lastRunDate: { type: String, default: "" },
    lastRunAt: { type: Date, default: null },
    lastRunSummary: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false }
);

// Remembers every alert already sent to a person, so the same alert is never sent twice.
// The key encodes what the alert is about (task + due date, project + month, …) so a genuinely new
// situation (a carried-forward due date, next month's report) gets its own notification.
const SeoAlertLogSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    key: { type: String, required: true },
    event: { type: String, default: "" },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
SeoAlertLogSchema.index({ recipient: 1, key: 1 }, { unique: true });
SeoAlertLogSchema.index({ sentAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 200 }); // keys are date-scoped; old ones can never fire again

module.exports = mongoose.model("SeoNotificationSetting", SeoNotificationSettingSchema);
module.exports.SeoAlertLog = mongoose.model("SeoAlertLog", SeoAlertLogSchema);
