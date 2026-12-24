const mongoose = require("mongoose");
const Invoice = require("./Invoice");

// Quotes share the invoice's customer snapshot, lines and totals definitions so both are always worked out the same way
const o = Invoice.schema.obj;
const money = { type: Number, default: 0 };

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  number: { type: String, default: "" },
  seq: { type: Number, default: 0 },
  // Draft -> Sent -> Accepted / Declined, then Invoiced once converted. "Expired" is worked out from the expiry date.
  status: { type: String, enum: ["Draft", "Sent", "Accepted", "Declined", "Invoiced"], default: "Draft", index: true },
  customer: o.customer, customerName: o.customerName, customerInfo: o.customerInfo, supplier: o.supplier,
  referenceNumber: { type: String, default: "", trim: true },
  date: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  placeOfSupply: o.placeOfSupply, gstTreatment: o.gstTreatment, supplyKind: o.supplyKind, supplyNote: o.supplyNote,
  salesperson: o.salesperson, currency: o.currency,
  lines: o.lines, discountType: o.discountType, discountValue: o.discountValue, shipping: o.shipping, adjustment: o.adjustment, roundOff: o.roundOff,
  totals: o.totals, taxSummary: o.taxSummary,
  notes: { type: String, default: "" }, terms: { type: String, default: "" },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  decidedAt: Date, declineReason: String,
  shareToken: { type: String, default: undefined },
  viewedAt: Date,
  issuedAt: Date,
  activity: o.activity,
  createdBy: o.createdBy,
}, { timestamps: true });

schema.index({ shareToken: 1 }, { unique: true, partialFilterExpression: { shareToken: { $type: "string" } } });
schema.index({ org: 1, number: 1 });
schema.index({ org: 1, date: -1 });

module.exports = mongoose.model("InvoiceQuote", schema);
