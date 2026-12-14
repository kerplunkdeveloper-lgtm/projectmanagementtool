const mongoose = require("mongoose");

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: "User" };

// Deliberately no field for passwords or card details (spec §16)
const ResourceSubscriptionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    provider: String,
    plan: String,
    assignedTo: { ...userRef, default: null },
    assignedName: { type: String, default: "" },
    department: { type: String, default: "" },
    licences: { type: Number, default: 1, min: 1 },
    cycle: { type: String, enum: ["Monthly", "Annual"], default: "Monthly" },
    amount: { type: Number, required: true }, // paise per cycle
    startDate: Date,
    nextRenewal: { type: Date, required: true },
    // Day of the month renewals fall on, so a 31st does not drift to the 28th for good
    billingDay: Number,
    autoRenew: { type: Boolean, default: true },
    paymentOwner: { ...userRef, default: null },
    paymentOwnerName: { type: String, default: "" },
    status: { type: String, enum: ["Active", "Paused", "Cancelled"], default: "Active" },
    requestId: { type: String, default: "" },
    remindedFor: { type: Date, default: null },
    // Append-only renewal payments
    payments: [{ _id: false, amount: Number, date: Date, dueDate: Date, reference: String, byName: String }],
  },
  { timestamps: true }
);

ResourceSubscriptionSchema.index({ status: 1, nextRenewal: 1 });

module.exports = mongoose.model("ResourceSubscription", ResourceSubscriptionSchema);
