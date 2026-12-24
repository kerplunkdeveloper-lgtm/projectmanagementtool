const mongoose = require("mongoose");
const Invoice = require("./Invoice");

const o = Invoice.schema.obj;
const money = { type: Number, default: 0 };

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  number: { type: String, default: "" },
  seq: { type: Number, default: 0 },
  // Draft -> Open (has balance to use) -> Closed (fully used) ; Void
  status: { type: String, enum: ["Draft", "Open", "Closed", "Void"], default: "Draft", index: true },
  customer: o.customer, customerName: o.customerName, customerInfo: o.customerInfo, supplier: o.supplier,
  // The invoice it corrects (optional)
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  invoiceNumber: { type: String, default: "" },
  reason: { type: String, default: "", trim: true },
  date: { type: Date, required: true },
  placeOfSupply: o.placeOfSupply, gstTreatment: o.gstTreatment, supplyKind: o.supplyKind, supplyNote: o.supplyNote,
  currency: o.currency,
  lines: o.lines, discountType: o.discountType, discountValue: o.discountValue, shipping: o.shipping, adjustment: o.adjustment, roundOff: o.roundOff,
  totals: o.totals, taxSummary: o.taxSummary,
  notes: { type: String, default: "" },
  // What has been done with the credit
  applied: money,
  refunded: money,
  allocations: [{ _id: false, invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }, invoiceNumber: String, amount: Number, at: { type: Date, default: Date.now } }],
  refunds: [{ _id: false, amount: Number, date: Date, mode: String, reference: String, at: { type: Date, default: Date.now } }],
  issuedAt: Date, voidedAt: Date, voidReason: String,
  activity: o.activity,
  createdBy: o.createdBy,
}, { timestamps: true });

schema.index({ org: 1, number: 1 });
schema.index({ org: 1, customer: 1, status: 1 });
schema.index({ org: 1, status: 1, date: -1 });

module.exports = mongoose.model("InvoiceCreditNote", schema);
