const mongoose = require("mongoose");
const money = { type: Number, default: 0 };

// An advance (retainer) received from a customer before an invoice exists.
// It stays as a balance on the customer until it is applied to invoices or refunded.
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  number: { type: String, default: "" },
  seq: { type: Number, default: 0 },
  status: { type: String, enum: ["Open", "Closed", "Void"], default: "Open", index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", required: true, index: true },
  customerName: { type: String, default: "" },
  date: { type: Date, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  mode: { type: String, enum: ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Online", "Other"], default: "UPI" },
  reference: { type: String, default: "", trim: true },
  notes: { type: String, default: "", trim: true },
  applied: money,
  refunded: money,
  allocations: [{ _id: false, invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }, invoiceNumber: String, amount: Number, at: { type: Date, default: Date.now } }],
  refunds: [{ _id: false, amount: Number, date: Date, mode: String, reference: String, at: { type: Date, default: Date.now } }],
  voidedAt: Date, voidReason: String,
  activity: [{ _id: false, at: { type: Date, default: Date.now }, by: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, byName: String, action: String, note: String }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ org: 1, customer: 1, status: 1 });
schema.index({ org: 1, date: -1 });

module.exports = mongoose.model("InvoiceRetainer", schema);
