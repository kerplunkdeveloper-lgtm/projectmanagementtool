const mongoose = require("mongoose");
const { KEYWORD_INTENTS, KEYWORD_DEVICES, KEYWORD_ENGINES, KEYWORD_PRIORITIES, KEYWORD_SOURCES } = require("../config/seo");

// Client-specific keyword register. Positions here are EXACT, location/device-specific rank checks.
// Search Console "average position" is a different measure and lives in SeoMetricSnapshot.
const SeoKeywordSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    keyword: { type: String, required: [true, "Keyword is required"], trim: true, maxlength: 200 },
    group: { type: String, trim: true, default: "" },
    intent: { type: String, enum: [...KEYWORD_INTENTS, ""], default: "" },
    targetUrl: { type: String, trim: true, default: "" },
    location: { type: String, trim: true, default: "" },
    device: { type: String, enum: KEYWORD_DEVICES, default: "Desktop" },
    searchEngine: { type: String, enum: KEYWORD_ENGINES, default: "Google" },
    baselinePosition: { type: Number, min: 1, max: 1000, default: null },
    currentPosition: { type: Number, min: 1, max: 1000, default: null }, // null + lastChecked = checked, not ranking
    previousPosition: { type: Number, min: 1, max: 1000, default: null },
    searchVolume: { type: Number, min: 0, default: null },
    priority: { type: String, enum: KEYWORD_PRIORITIES, default: "Medium" },
    dataSource: { type: String, enum: KEYWORD_SOURCES, default: "Manual" },
    lastChecked: { type: Date, default: null },
    // Stable identity (keyword + location + device + engine) — blocks duplicates in the register
    fingerprint: { type: String, required: true },
    isActive: { type: Boolean, default: true }, // archived keywords keep their history
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SeoKeywordSchema.index({ project: 1, isActive: 1, priority: 1 });
SeoKeywordSchema.index({ project: 1, fingerprint: 1 }, { unique: true, partialFilterExpression: { isActive: true } });

// One row per rank check — never rewritten, so trends and reports stay reproducible.
const SeoKeywordHistorySchema = new mongoose.Schema(
  {
    keyword: { type: mongoose.Schema.Types.ObjectId, ref: "SeoKeyword", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    position: { type: Number, min: 1, max: 1000, default: null }, // null = not ranking at the time
    searchVolume: { type: Number, default: null },
    source: { type: String, enum: KEYWORD_SOURCES, default: "Manual" },
    checkedAt: { type: Date, required: true },
    note: { type: String, default: "" },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
SeoKeywordHistorySchema.index({ keyword: 1, checkedAt: -1 });
SeoKeywordHistorySchema.index({ project: 1, checkedAt: -1 });

module.exports = mongoose.model("SeoKeyword", SeoKeywordSchema);
module.exports.SeoKeywordHistory = mongoose.model("SeoKeywordHistory", SeoKeywordHistorySchema);
