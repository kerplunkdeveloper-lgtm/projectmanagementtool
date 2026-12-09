const mongoose = require("mongoose");
const { ISSUE_SEVERITIES, ISSUE_SOURCES, ISSUE_STATUSES } = require("../config/seo");

// Technical / audit issue registry. The original record and its full resolution history are kept;
// verified issues are never deleted or reopened (a recurrence is a new issue).
const SeoIssueSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    title: { type: String, required: [true, "Issue title is required"], trim: true },
    category: { type: String, required: true },
    detectedAt: { type: Date, default: Date.now },
    detectionSource: { type: String, enum: ISSUE_SOURCES, default: "Manual review" },
    affectedUrls: { type: [String], default: [] },
    severity: { type: String, enum: ISSUE_SEVERITIES, default: "Medium" },
    businessImpact: { type: String, default: "" },
    recommendedSolution: { type: String, default: "" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, // SEO specialist who owns it
    status: { type: String, enum: ISSUE_STATUSES, default: "Detected" },
    linkedTask: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null }, // current correction task
    // Stable identity of "the same website problem" — used to refuse duplicate open issues
    fingerprint: { type: String, required: true },
    isOpen: { type: Boolean, default: true },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    history: [
      {
        _id: false,
        status: String,
        note: { type: String, default: "" },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

SeoIssueSchema.index({ project: 1, status: 1 });
SeoIssueSchema.index({ client: 1, severity: 1 });
// Only one OPEN issue per project + fingerprint (closed ones may repeat)
SeoIssueSchema.index({ project: 1, fingerprint: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });

module.exports = mongoose.model("SeoIssue", SeoIssueSchema);
