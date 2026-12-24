const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceProject", required: true, index: true },
  projectName: { type: String, default: "" },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", required: true },
  customerName: { type: String, default: "" },
  date: { type: Date, required: true },
  hours: { type: Number, required: true, min: 0.25, max: 24 },
  task: { type: String, default: "", trim: true },
  notes: { type: String, default: "", trim: true },
  billable: { type: Boolean, default: false },
  // The hourly rate is copied at the time of logging, so changing the project rate later never rewrites logged time
  rate: { type: Number, default: 0, min: 0 },
  billingStatus: { type: String, enum: ["Non-billable", "Unbilled", "Invoiced"], default: "Non-billable", index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  claimToken: { type: String, default: undefined },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ org: 1, date: -1 });
schema.index({ org: 1, project: 1, billingStatus: 1 });

module.exports = mongoose.model("InvoiceTimeEntry", schema);
