const mongoose = require("mongoose");
const { INTEGRATION_PROVIDERS, INTEGRATION_STATUSES, METRIC_FIELDS } = require("../config/seo");

// Maps one client project to one external property per provider.
// NO credentials, tokens or secrets are ever stored on this record — any future connector keeps
// them server-side only, and this schema deliberately has nowhere to put them.
const SeoIntegrationSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    provider: { type: String, enum: INTEGRATION_PROVIDERS.map((p) => p.key), required: true },
    propertyId: { type: String, trim: true, default: "" },
    status: { type: String, enum: INTEGRATION_STATUSES, default: "Not Connected" },
    lastSyncAt: { type: Date, default: null },
    lastError: { type: String, default: "" },
    notes: { type: String, default: "" },
    mappedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    mappedAt: { type: Date, default: null },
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
SeoIntegrationSchema.index({ project: 1, provider: 1 }, { unique: true });

// Monthly performance figures for a project. Source is always recorded: "Manual entry" for figures a
// person copied from the client's own reporting, or a provider key once a connector can sync.
// A metric left null means "no data" — it is never shown as zero.
const metricShape = {};
METRIC_FIELDS.forEach((m) => { metricShape[m.key] = { type: Number, default: null, min: 0 }; });

const SeoMetricSnapshotSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    periodKey: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    source: { type: String, default: "Manual entry" },
    metrics: metricShape,
    note: { type: String, default: "" },
    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    revisions: [
      {
        _id: false,
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        metrics: { type: mongoose.Schema.Types.Mixed },
      },
    ],
  },
  { timestamps: true }
);
SeoMetricSnapshotSchema.index({ project: 1, periodKey: 1, source: 1 }, { unique: true });
SeoMetricSnapshotSchema.index({ periodKey: 1 });

module.exports = mongoose.model("SeoIntegration", SeoIntegrationSchema);
module.exports.SeoMetricSnapshot = mongoose.model("SeoMetricSnapshot", SeoMetricSnapshotSchema);
