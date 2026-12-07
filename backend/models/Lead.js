const mongoose = require("mongoose");

const LEAD_STATUSES = ["New lead", "Under followup", "Not required", "Won", "No Response"];
const PIPELINE_STAGES = [
  "New Lead",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
];
const PIPELINE_PRIORITIES = ["Low", "Medium", "High"];
const LEAD_SERVICES = [
  "Digital Marketing",
  "Performance Marketing",
  "Branding",
  "Website Development",
  "Mobile App Development",
  "Wordpress Development",
  "SEO",
  "Video shoot",
  "Ai Video Editing",
  "Designs",
];

// Uploaded document (stored in S3). One per slot; replacing it deletes the old object.
const leadFileSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    key: { type: String, default: "" }, // S3 key
    name: { type: String, default: "" }, // original file name
    mimetype: { type: String, default: "" },
    size: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { _id: false }
);

const LEAD_FILE_FIELDS = ["estimate", "proposal"];

// One follow-up remark. Lead.notes always mirrors the newest one (table / search / CSV).
const leadRemarkSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    byName: { type: String, trim: true, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

// Fields mirror the Leads sheet:
// Date | Company Name | Client Name | Industry Type | Contact Number | Location |
// Requirements | Lead Source | Status | Incharge | Remarks
// plus the Estimate / Proposal documents.
const leadSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    dealName: { type: String, trim: true, default: "" },
    clientName: { type: String, trim: true, default: "" }, // Company Name
    name: { type: String, trim: true, default: "" }, // Client Name
    email: { type: String, trim: true, default: "" },
    industry: { type: String, trim: true, default: "" }, // Industry Type
    phone: {
      type: String,
      required: [true, "Contact number is required"],
      trim: true,
    }, // Contact Number
    location: { type: String, trim: true, default: "" },
    interest: { type: String, trim: true, default: "" }, // Requirements
    service: { type: [{ type: String, trim: true }], default: [] }, // Services (multi-select, from LEAD_SERVICES)
    source: { type: String, trim: true, default: "Google" }, // Lead Source
    status: { type: String, enum: LEAD_STATUSES, default: "New lead" },
    pipelineStage: { type: String, enum: PIPELINE_STAGES, default: "New Lead" },
    dealValue: { type: Number, min: 0, default: 0 },
    probability: { type: Number, min: 0, max: 100, default: null },
    expectedCloseDate: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    priority: { type: String, enum: PIPELINE_PRIORITIES, default: "Medium" },
    column12: { type: String, trim: true, default: "" }, // Incharge
    notes: { type: String, trim: true, default: "" }, // Remarks (latest remark text)
    notesUpdatedAt: { type: Date, default: null }, // when the latest remark was added
    remarks: { type: [leadRemarkSchema], default: [] }, // full remark history, oldest first
    remarksCount: { type: Number, default: 0 },
    tags: { type: [String], default: [] },
    isStarred: { type: Boolean, default: false },
    estimate: { type: leadFileSchema, default: null },
    proposal: { type: leadFileSchema, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

leadSchema.index({ status: 1, date: -1 });
leadSchema.index({ source: 1, status: 1, date: -1 });
leadSchema.index({ date: -1, createdAt: -1 });
leadSchema.index({ phone: 1 });
leadSchema.index({ updatedAt: -1 }); // Contacts list sort
leadSchema.index({ column12: 1 }); // Incharge / owner filter

module.exports = mongoose.model("Lead", leadSchema);
module.exports.LEAD_STATUSES = LEAD_STATUSES;
module.exports.LEAD_FILE_FIELDS = LEAD_FILE_FIELDS;
module.exports.PIPELINE_STAGES = PIPELINE_STAGES;
module.exports.PIPELINE_PRIORITIES = PIPELINE_PRIORITIES;
module.exports.LEAD_SERVICES = LEAD_SERVICES;
