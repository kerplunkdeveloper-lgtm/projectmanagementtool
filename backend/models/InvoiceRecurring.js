const mongoose = require("mongoose");
const Invoice = require("./Invoice");

const o = Invoice.schema.obj;

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  name: { type: String, required: true, trim: true },
  status: { type: String, enum: ["Active", "Paused", "Ended"], default: "Active", index: true },
  customer: o.customer, customerName: o.customerName,
  frequency: { type: String, enum: ["Weekly", "Monthly", "Quarterly", "Yearly"], required: true },
  interval: { type: Number, default: 1, min: 1 },
  // yyyy-mm-dd strings: a run date is a calendar day, not a moment in time
  startDate: { type: String, required: true },
  endDate: { type: String, default: "" },
  // Run number of the next invoice (0 = the start date). Moving it forward is how a run is claimed, so it can only happen once.
  runCount: { type: Number, default: 0 },
  nextRunDate: { type: String, default: "", index: true },
  autoIssue: { type: Boolean, default: true },
  paymentTermsDays: { type: Number, default: 15, min: 0 },
  // The invoice template, in the same shape the invoice form sends
  template: {
    placeOfSupply: String, gstTreatment: String, salesperson: String, orderNumber: String,
    lines: [{ _id: false, item: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceItem", default: null }, name: String, description: String, hsnSac: String, unit: String, quantity: Number, rate: Number, discountType: String, discountValue: Number, taxRate: Number }],
    discountType: String, discountValue: Number, shipping: Number, adjustment: Number, tdsPercent: Number, roundOff: Boolean, notes: String, terms: String,
  },
  lastRunAt: Date,
  lastError: { type: String, default: "" },
  runs: [{ _id: false, run: Number, date: String, invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }, number: String, at: { type: Date, default: Date.now } }],
  createdBy: o.createdBy,
}, { timestamps: true });

schema.index({ status: 1, nextRunDate: 1 });

module.exports = mongoose.model("InvoiceRecurring", schema);
