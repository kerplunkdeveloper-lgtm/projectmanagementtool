const mongoose = require("mongoose");

const ESCALATION_CHANNELS = ["Call", "WhatsApp", "Email", "Meeting", "Other"];
const ESCALATION_PRIORITIES = ["Low", "Medium", "High", "Critical"];
const ESCALATION_STATUSES = ["Open", "Investigating", "Resolved", "Closed"];
const ESCALATION_CATEGORIES = [
  "Quality of Work",
  "Delay / Missed Deadline",
  "Communication Gap",
  "Wrong Content Posted",
  "Performance / Results",
  "Billing",
  "Other",
];

const clientEscalationSchema = new mongoose.Schema(
  {
    subject: { type: String, required: [true, "Subject is required"], trim: true },
    date: { type: Date, default: Date.now },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
    clientName: { type: String, trim: true, default: "" },
    channel: { type: String, enum: ESCALATION_CHANNELS, default: "Call" },
    category: { type: String, enum: ESCALATION_CATEGORIES, default: "Other" },
    priority: { type: String, enum: ESCALATION_PRIORITIES, default: "Medium" },
    status: { type: String, enum: ESCALATION_STATUSES, default: "Open" },
    // Person responsible for resolving the escalation
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    employeeName: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    resolution: { type: String, trim: true, default: "" },
    resolvedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

clientEscalationSchema.index({ status: 1, date: -1 });
clientEscalationSchema.index({ client: 1, date: -1 });
clientEscalationSchema.index({ createdBy: 1, date: -1 });

module.exports = mongoose.model("ClientEscalation", clientEscalationSchema);
module.exports.STATUSES = ESCALATION_STATUSES;
module.exports.CHANNELS = ESCALATION_CHANNELS;
module.exports.PRIORITIES = ESCALATION_PRIORITIES;
module.exports.CATEGORIES = ESCALATION_CATEGORIES;
