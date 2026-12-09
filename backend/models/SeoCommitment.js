const mongoose = require("mongoose");

// A recurring (or one-off) contractual / operational SEO deliverable for a client project.
// `targetQty` is the quantity promised per execution cycle; `frequency` decides how the
// work is spread into tasks inside that cycle.
const SeoCommitmentSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    name: { type: String, required: [true, "Commitment name is required"], trim: true },
    category: { type: String, required: true },
    subcategory: { type: String, default: "" },
    targetQty: { type: Number, required: true, min: [1, "Target quantity must be at least 1"] },
    unit: { type: String, default: "task", trim: true },
    frequency: { type: String, enum: ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "Custom"], default: "Monthly" },
    customIntervalDays: { type: Number, default: 0 },
    // Day of month the work is due (Monthly / Quarterly). 0 = last working day of the month.
    dueDay: { type: Number, default: 0, min: 0, max: 31 },
    assignedSpecialist: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    estimatedMinutes: { type: Number, default: 60, min: 0 }, // per generated task
    completionRequirements: { type: String, default: "" },
    evidenceRequired: { type: Boolean, default: false },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    // Only Approved commitments generate tasks and count toward delivery.
    status: { type: String, enum: ["Draft", "Approved", "Paused", "Ended"], default: "Draft" },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    template: { type: String, default: "" }, // SeoTemplate.key it came from
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SeoCommitmentSchema.index({ project: 1, status: 1 });
// One commitment per name inside a project (case-insensitive handled in controller)
module.exports = mongoose.model("SeoCommitment", SeoCommitmentSchema);
