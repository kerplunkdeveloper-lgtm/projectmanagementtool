const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true, index: true },
  invoiceNumber: { type: String, default: "" },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", required: true },
  customerName: { type: String, default: "" },
  receiptNumber: { type: String, default: "" },
  amount: { type: Number, required: true, min: 0.01 },
  date: { type: Date, required: true },
  mode: { type: String, enum: ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Online", "Other"], default: "UPI" },
  // Set for payments made through a gateway (the gateway's payment id)
  gatewayId: { type: String, default: undefined },
  reference: { type: String, default: "", trim: true },
  notes: { type: String, default: "", trim: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ org: 1, date: -1 });
schema.index({ org: 1, gatewayId: 1 }, { unique: true, partialFilterExpression: { gatewayId: { $type: "string" } } });

module.exports = mongoose.model("InvoicePayment", schema);
