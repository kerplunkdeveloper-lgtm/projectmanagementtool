const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  name: { type: String, required: true, trim: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", required: true, index: true },
  customerName: { type: String, default: "" },
  description: { type: String, default: "", trim: true },
  // Hourly: logged hours are billed at `rate`. Fixed / Non-billable: hours are tracked only (a fixed price is invoiced by hand).
  billingMethod: { type: String, enum: ["Hourly", "Fixed", "Non-billable"], default: "Hourly" },
  rate: { type: Number, default: 0, min: 0 },
  taxRate: { type: Number, default: 18, min: 0 },
  hsnSac: { type: String, default: "", trim: true },
  fixedAmount: { type: Number, default: 0, min: 0 },
  budgetHours: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["Active", "On Hold", "Completed"], default: "Active", index: true },
  startDate: { type: Date, default: undefined },
  endDate: { type: Date, default: undefined },
  tasks: [{ type: String, trim: true }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ org: 1, name: 1 });

module.exports = mongoose.model("InvoiceProject", schema);
