const mongoose = require("mongoose");
const { REPORT_STATUSES, KPI_DEFAULTS } = require("../config/seo");

// Monthly client report. While in Draft the data sections are assembled live from verified work,
// keywords, goals and metrics; the moment it is submitted the assembled data is FROZEN so an
// approved report never changes when later work or figures change.
const SeoReportSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    periodKey: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    status: { type: String, enum: REPORT_STATUSES, default: "Draft" },
    // Written by the specialist
    executiveSummary: { type: String, default: "" },
    contentNotes: { type: String, default: "" },
    localNotes: { type: String, default: "" },
    outstandingNotes: { type: String, default: "" },
    recommendations: { type: String, default: "" },
    frozen: { type: mongoose.Schema.Types.Mixed, default: null },
    frozenAt: { type: Date, default: null },
    preparedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    reviewComment: { type: String, default: "" },
    history: [
      {
        _id: false,
        action: String,
        note: { type: String, default: "" },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);
SeoReportSchema.index({ project: 1, periodKey: 1 }, { unique: true });
SeoReportSchema.index({ status: 1, periodKey: 1 });

// Admin-configurable KPI weights / targets per profile (single document)
const SeoKpiConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "global", unique: true },
    profiles: { type: mongoose.Schema.Types.Mixed, default: () => JSON.parse(JSON.stringify(KPI_DEFAULTS.profiles)) },
    errorPenaltyPerEntry: { type: Number, default: KPI_DEFAULTS.errorPenaltyPerEntry, min: 0, max: 50 },
    errorPenaltyCap: { type: Number, default: KPI_DEFAULTS.errorPenaltyCap, min: 0, max: 100 },
    reportDueDay: { type: Number, default: KPI_DEFAULTS.reportDueDay, min: 1, max: 28 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("SeoReport", SeoReportSchema);
module.exports.SeoKpiConfig = mongoose.model("SeoKpiConfig", SeoKpiConfigSchema);
