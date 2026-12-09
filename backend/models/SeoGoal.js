const mongoose = require("mongoose");
const { GOAL_CATEGORIES, GOAL_PERIODS, GOAL_STATUSES, GOAL_SOURCES } = require("../config/seo");

// Client-specific SEO objective. Targets are set by a manager per client — nothing is hardcoded
// or guaranteed. Progress is derived from baseline → target → actual at read time.
const SeoGoalSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    title: { type: String, required: [true, "Goal title is required"], trim: true, maxlength: 200 },
    category: { type: String, enum: GOAL_CATEGORIES, required: true },
    businessObjective: { type: String, trim: true, default: "" },
    metric: { type: String, required: [true, "Metric is required"], trim: true, maxlength: 120 },
    unit: { type: String, trim: true, default: "" },
    baselineValue: { type: Number, default: null },
    targetValue: { type: Number, required: [true, "Target value is required"] },
    actualValue: { type: Number, default: null },
    period: { type: String, enum: GOAL_PERIODS, default: "Monthly" },
    periodKey: { type: String, required: true }, // 2026-12 | 2026-Q4 | 2026
    dataSource: { type: String, enum: GOAL_SOURCES, default: "Manual" },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, // responsible employee
    deadline: { type: Date, default: null },
    notes: { type: String, default: "" },
    status: { type: String, enum: GOAL_STATUSES, default: "Draft" },
    // A manager can take a goal out of KPI scoring when results are outside the employee's control
    countsForKpi: { type: Boolean, default: true },
    kpiExclusionReason: { type: String, default: "" },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    actualUpdatedAt: { type: Date, default: null },
    actualUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Every measured value is kept so progress over time stays auditable
    valueHistory: [
      {
        _id: false,
        value: Number,
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        note: { type: String, default: "" },
        source: { type: String, default: "Manual" },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SeoGoalSchema.index({ project: 1, periodKey: 1, status: 1 });
SeoGoalSchema.index({ owner: 1, periodKey: 1 });

module.exports = mongoose.model("SeoGoal", SeoGoalSchema);
