const mongoose = require("mongoose");

// Reusable SEO project template. Editing a template only affects projects created
// afterwards — tasks/checklists already generated are copies and never change.
const SeoTemplateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    services: { type: [String], default: [] },
    onboardingChecklist: [
      {
        _id: false,
        key: { type: String, required: true },
        label: { type: String, required: true },
      },
    ],
    // Used by monthly task generation (Slice 2)
    defaultTasks: [
      {
        _id: false,
        title: String,
        category: String,
        subcategory: String,
        frequency: { type: String, enum: ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "One-time"], default: "Monthly" },
        estimatedMinutes: { type: Number, default: 60 },
        // Suggested commitment details (copied into the commitment when it is imported)
        targetQty: { type: Number, default: 0 }, // 0 = use the frequency default
        unit: { type: String, default: "" },
        dueDay: { type: Number, default: 0, min: 0, max: 31 }, // suggested due date: day of month, 0 = last working day
        completionRequirements: { type: String, default: "" },
        evidenceRequired: { type: Boolean, default: false },
        qcRequirements: { type: String, default: "" },
      },
    ],
    // Default milestones, created on the project at start date + offset
    milestones: [
      {
        _id: false,
        title: { type: String, required: true },
        offsetDays: { type: Number, default: 0, min: 0 },
      },
    ],
    // Suggested client goals — shown as ideas when goals are created, never auto-created with targets
    suggestedGoals: [
      {
        _id: false,
        title: { type: String, required: true },
        category: { type: String, default: "" },
        metric: { type: String, default: "" },
      },
    ],
    // Bumped on every edit. Projects remember the version they started from; tasks, commitments and
    // checklists already created are copies and are never rewritten by a template edit.
    version: { type: Number, default: 1 },
    changeLog: [
      {
        _id: false,
        version: Number,
        summary: { type: String, default: "" },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
      },
    ],
    isDefault: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("SeoTemplate", SeoTemplateSchema);
