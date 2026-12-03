const mongoose = require("mongoose");

const FOLLOWUP_TYPES = ["Call", "WhatsApp", "Email", "Meeting", "Other"];
const FOLLOWUP_OUTCOMES = [
  "Interested",
  "Needs more time",
  "No response",
  "Not interested",
  "Converted",
];

const followUpSchema = new mongoose.Schema(
  {
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: [true, "Lead is required"],
      index: true,
    },
    type: { type: String, enum: FOLLOWUP_TYPES, required: true, default: "Call" },
    purpose: { type: String, trim: true, required: [true, "Purpose is required"] },
    scheduledAt: { type: Date, required: [true, "Scheduled date and time is required"] },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Assigned to is required"],
    },
    status: { type: String, enum: ["Pending", "Completed"], default: "Pending" },
    notes: { type: String, trim: true, default: "" },
    // Minutes before scheduledAt. null = no reminder. (Stored only; no scheduler delivers it yet.)
    reminderMinutes: { type: Number, default: null },
    nextFollowUpAt: { type: Date, default: null },
    nextFollowUpCreated: { type: Boolean, default: false },
    outcome: { type: String, enum: [...FOLLOWUP_OUTCOMES, ""], default: "" },
    outcomeNotes: { type: String, trim: true, default: "" },
    completedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

followUpSchema.index({ status: 1, scheduledAt: 1 });
followUpSchema.index({ assignedTo: 1, scheduledAt: 1 });

module.exports = mongoose.model("FollowUp", followUpSchema);
module.exports.FOLLOWUP_TYPES = FOLLOWUP_TYPES;
module.exports.FOLLOWUP_OUTCOMES = FOLLOWUP_OUTCOMES;
