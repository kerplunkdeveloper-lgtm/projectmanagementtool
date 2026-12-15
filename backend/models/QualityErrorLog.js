const mongoose = require("mongoose");

const ERROR_CATEGORIES = [
  "Design",
  "Content / Copy",
  "Spelling / Grammar",
  "Brand Guideline",
  "Wrong Upload / Posting",
  "Missed Deadline",
  "Technical",
  "Communication",
  "Other",
];
const ERROR_SEVERITIES = ["Low", "Medium", "High", "Critical"];
const ERROR_STATUSES = ["Open", "In Progress", "Resolved"];

const qualityErrorLogSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "Title is required"], trim: true },
    // Task / deliverable the error happened on (e.g. "Diwali offer carousel")
    deliverable: { type: String, trim: true, default: "" },
    date: { type: Date, default: Date.now },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
    clientName: { type: String, trim: true, default: "" },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    employeeName: { type: String, trim: true, default: "" },
    // Multiple responsible members. `employee` / `employeeName` mirror the first one (back-compat for reports)
    employees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    employeeNames: [{ type: String, trim: true }],
    department: { type: String, trim: true, default: "" },
    category: { type: String, enum: ERROR_CATEGORIES, default: "Other" },
    severity: { type: String, enum: ERROR_SEVERITIES, default: "Medium" },
    status: { type: String, enum: ERROR_STATUSES, default: "Open" },
    caughtBy: { type: String, enum: ["Internal", "Client"], default: "Internal" },
    description: { type: String, trim: true, default: "" },
    rootCause: { type: String, trim: true, default: "" },
    correctiveAction: { type: String, trim: true, default: "" },
    resolvedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

qualityErrorLogSchema.index({ status: 1, date: -1 });
qualityErrorLogSchema.index({ employee: 1, date: -1 });
qualityErrorLogSchema.index({ employees: 1, date: -1 });
qualityErrorLogSchema.index({ client: 1, date: -1 });
qualityErrorLogSchema.index({ createdBy: 1, date: -1 });

module.exports = mongoose.model("QualityErrorLog", qualityErrorLogSchema);
module.exports.STATUSES = ERROR_STATUSES;
module.exports.CATEGORIES = ERROR_CATEGORIES;
module.exports.SEVERITIES = ERROR_SEVERITIES;
