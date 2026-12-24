const mongoose = require("mongoose");

// One row per online payment the gateway told us about. The unique gatewayId makes a repeated webhook harmless.
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  gateway: { type: String, default: "razorpay" },
  gatewayId: { type: String, required: true },
  event: { type: String, default: "" },
  amount: { type: Number, default: 0 },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  invoiceNumber: { type: String, default: "" },
  // Recorded: added to the invoice. Needs review: money arrived but could not be added (already paid, wrong amount...)
  status: { type: String, enum: ["Processing", "Recorded", "Needs review"], default: "Processing" },
  note: { type: String, default: "" },
}, { timestamps: true });

schema.index({ org: 1, gateway: 1, gatewayId: 1 }, { unique: true });
schema.index({ org: 1, createdAt: -1 });

module.exports = mongoose.model("InvoiceGatewayEvent", schema);
