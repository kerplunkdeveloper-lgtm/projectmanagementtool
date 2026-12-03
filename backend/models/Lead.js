const mongoose = require("mongoose");

const LEAD_STATUSES = ["New", "Contacted", "Qualified", "Proposal", "Won", "Lost"];

// Fields mirror the Leads sheet:
// Date | Company Name | Client Name | Industry Type | Contact Number | Location |
// Requirements | Lead Source | Status | Column 12 | Remarks
const leadSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    clientName: { type: String, trim: true, default: "" }, // Company Name
    name: { type: String, trim: true, default: "" }, // Client Name
    industry: { type: String, trim: true, default: "" }, // Industry Type
    phone: {
      type: String,
      required: [true, "Contact number is required"],
      trim: true,
    }, // Contact Number
    location: { type: String, trim: true, default: "" },
    interest: { type: String, trim: true, default: "" }, // Requirements
    source: { type: String, trim: true, default: "Manual" }, // Lead Source
    status: { type: String, enum: LEAD_STATUSES, default: "New" },
    column12: { type: String, trim: true, default: "" }, // Column 12
    notes: { type: String, trim: true, default: "" }, // Remarks
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

leadSchema.index({ status: 1, date: -1 });
leadSchema.index({ source: 1 });
leadSchema.index({ phone: 1 });

module.exports = mongoose.model("Lead", leadSchema);
module.exports.LEAD_STATUSES = LEAD_STATUSES;
