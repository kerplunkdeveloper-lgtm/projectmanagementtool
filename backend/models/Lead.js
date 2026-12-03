const mongoose = require("mongoose");

const LEAD_STATUSES = ["New", "Contacted", "Qualified", "Proposal", "Won", "Lost"];

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Lead name is required"],
      trim: true,
    },
    countryCode: {
      type: String,
      trim: true,
      default: "+91",
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    source: {
      type: String,
      trim: true,
      default: "Manual",
    },
    status: {
      type: String,
      enum: LEAD_STATUSES,
      default: "New",
    },
    interest: {
      type: String,
      trim: true,
      default: "",
    },
    value: {
      type: Number,
      min: [0, "Value cannot be negative"],
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      default: null,
    },
    clientName: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

leadSchema.index({ status: 1, createdAt: -1 });
leadSchema.index({ source: 1 });
leadSchema.index({ client: 1 });
leadSchema.index({ phone: 1 });

module.exports = mongoose.model("Lead", leadSchema);
module.exports.LEAD_STATUSES = LEAD_STATUSES;
