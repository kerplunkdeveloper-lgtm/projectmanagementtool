const mongoose = require("mongoose");

const ChecklistItemSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  status: { type: String, enum: ["Pending", "Done", "Not Applicable"], default: "Pending" },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  completedAt: { type: Date, default: null },
});

const MilestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ["Pending", "Done"], default: "Pending" },
    doneAt: { type: Date, default: null },
    doneBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    source: { type: String, enum: ["template", "manual"], default: "manual" },
    notes: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

const ActivitySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    detail: { type: String, default: "" },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

// One continuous record per client SEO engagement. Recurring work lives in
// execution cycles (Slice 2) — a new parent project is never created per month.
const SeoProjectSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    name: { type: String, required: [true, "Project name is required"], trim: true },
    website: { type: String, trim: true, default: "" },

    projectType: {
      type: String,
      enum: ["Recurring", "Fixed Duration", "One-time Audit", "Website Migration", "Additional Optimisation"],
      default: "Recurring",
    },
    services: { type: [String], default: [] },

    primarySpecialist: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    supportingSpecialists: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    executionCycle: { type: String, enum: ["Monthly", "Quarterly", "None"], default: "Monthly" },

    template: { type: String, default: "custom" }, // SeoTemplate.key
    businessObjective: { type: String, default: "" },
    targetLocation: { type: String, default: "" },
    targetAudience: { type: String, default: "" },
    priority: { type: String, enum: ["Low", "Medium", "High", "Top High"], default: "Medium" },
    referenceLink: { type: String, default: "" },
    notes: { type: String, default: "" },

    // Lifecycle status and performance health are deliberately separate fields.
    status: {
      type: String,
      enum: ["Draft", "Onboarding", "Active", "On Hold", "Completed", "Cancelled"],
      default: "Onboarding",
    },
    health: { type: String, enum: ["On Track", "Needs Attention", "At Risk"], default: "On Track" },
    phase: {
      type: String,
      enum: ["Foundation", "Optimisation", "Growth", "Expansion", "Maintenance"],
      default: "Foundation",
    },

    onboardingChecklist: [ChecklistItemSchema],

    // Milestones and the final completion criteria matter most for fixed-duration / one-time projects
    completionCriteria: { type: String, default: "" },
    milestones: [MilestoneSchema],
    templateVersion: { type: Number, default: 0 }, // SeoTemplate.version the project was created from

    // Hidden shared Project record so SEO tasks reuse the existing Task engine
    // (workload, time tracking, QC). Excluded from the regular Projects list.
    backingProject: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    activity: [ActivitySchema],
  },
  { timestamps: true }
);

SeoProjectSchema.index({ client: 1, status: 1 });
SeoProjectSchema.index({ status: 1, health: 1 });
SeoProjectSchema.index({ primarySpecialist: 1 });
SeoProjectSchema.index({ supportingSpecialists: 1 });
SeoProjectSchema.index({ projectManager: 1 });

module.exports = mongoose.model("SeoProject", SeoProjectSchema);
