const mongoose = require("mongoose");

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: "User" };
const STATUSES = ["Available", "Assigned", "In Storage", "Under Repair", "Damaged", "Returned", "Retired", "Disposed"];
const CONDITIONS = ["New", "Good", "Fair", "Poor"];

const ResourceAssetSchema = new mongoose.Schema(
  {
    assetId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, required: true },
    brand: String,
    model: String,
    serialNumber: String,
    purchaseDate: Date,
    purchaseValue: { type: Number, default: null }, // paise
    vendor: String,
    invoiceRef: String,
    warrantyExpiry: Date,
    warrantyNotified: { type: Boolean, default: false },
    // Physical stock check, and the leaver it was last reported for
    lastVerifiedAt: Date,
    lastVerifiedBy: String,
    exitNotified: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    location: { type: String, default: "" },
    department: { type: String, default: "" },
    assignedTo: { ...userRef, default: null },
    assignedName: { type: String, default: "" },
    allocationDate: Date,
    // True until the employee confirms they have it
    awaitingAcknowledgement: { type: Boolean, default: false },
    condition: { type: String, enum: CONDITIONS, default: "Good" },
    status: { type: String, enum: STATUSES, default: "Available" },
    request: { type: mongoose.Schema.Types.ObjectId, ref: "ResourceRequest", default: null },
    // Append-only allocation history
    history: [{ _id: false, action: String, byName: String, remarks: String, at: { type: Date, default: Date.now } }],
    repairs: [{
      issue: String, impact: String, priority: String, reportedByName: String, reportedAt: Date,
      provider: String, estimatedCost: Number, expectedDate: Date, actualCost: Number, outcome: String, completedAt: Date,
    }],
  },
  { timestamps: true, optimisticConcurrency: true }
);

ResourceAssetSchema.index({ assignedTo: 1 });
ResourceAssetSchema.index({ status: 1, category: 1 });

module.exports = mongoose.model("ResourceAsset", ResourceAssetSchema);
module.exports.STATUSES = STATUSES;
module.exports.CONDITIONS = CONDITIONS;
