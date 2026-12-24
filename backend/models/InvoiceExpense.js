const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  date: { type: Date, required: true },
  category: { type: String, required: true, trim: true },
  vendor: { type: String, default: "", trim: true },
  description: { type: String, required: true, trim: true },
  // Amounts are worked out on the server: tax = amount x rate, total = amount + tax
  amount: { type: Number, required: true, min: 0.01 },
  taxRate: { type: Number, default: 0, min: 0 },
  taxAmount: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  paymentMode: { type: String, enum: ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Other"], default: "UPI" },
  reference: { type: String, default: "", trim: true },
  notes: { type: String, default: "", trim: true },
  // Billable expenses can be charged to the customer on an invoice
  billable: { type: Boolean, default: false },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", default: undefined },
  customerName: { type: String, default: "" },
  billingStatus: { type: String, enum: ["Non-billable", "Unbilled", "Invoiced"], default: "Non-billable", index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  claimToken: { type: String, default: undefined },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ org: 1, date: -1 });
schema.index({ org: 1, customer: 1, billingStatus: 1 });

module.exports = mongoose.model("InvoiceExpense", schema);
