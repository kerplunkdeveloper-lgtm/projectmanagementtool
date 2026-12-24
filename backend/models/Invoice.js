const mongoose = require("mongoose");

const money = { type: Number, default: 0 };

const lineSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceItem", default: null },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  hsnSac: { type: String, default: "", trim: true },
  unit: { type: String, default: "nos" },
  quantity: { type: Number, required: true, min: 0 },
  rate: { type: Number, required: true, min: 0 },
  discountType: { type: String, enum: ["percent", "amount"], default: "percent" },
  discountValue: money,
  taxRate: money,
  gross: money, discount: money, taxable: money, cgst: money, sgst: money, igst: money, total: money,
}, { _id: false });

const addr = { line1: String, line2: String, city: String, state: String, pincode: String, country: String };

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  // The number is given when the invoice is issued, so drafts leave no gaps in the series
  number: { type: String, default: "" },
  seq: { type: Number, default: 0 },
  status: { type: String, enum: ["Draft", "Sent", "Void"], default: "Draft", index: true },

  customer: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceCustomer", required: true, index: true },
  customerName: { type: String, default: "" },
  customerInfo: { gstin: String, gstTreatment: String, email: String, phone: String, whatsapp: String, billing: addr, shipping: addr },
  // Who issued it, frozen at issue so later Settings edits do not rewrite old invoices
  supplier: { businessName: String, gstin: String, pan: String, state: String, address: String, city: String, pincode: String, phone: String, email: String, bank: Object, lutNumber: String, signatureName: String },

  orderNumber: { type: String, default: "", trim: true },
  date: { type: Date, required: true },
  dueDate: { type: Date, required: true },
  paymentTermsDays: { type: Number, default: 0 },
  placeOfSupply: { type: String, default: "" },
  gstTreatment: { type: String, default: "Unregistered Business" },
  supplyKind: { type: String, enum: ["intra", "inter", "none"], default: "none" },
  supplyNote: { type: String, default: "" },
  salesperson: { type: String, default: "", trim: true },
  currency: { type: String, default: "INR" },

  lines: { type: [lineSchema], validate: [(v) => v.length > 0, "Add at least one line item"] },
  discountType: { type: String, enum: ["percent", "amount"], default: "percent" },
  discountValue: money,
  shipping: money,
  adjustment: money,
  tdsPercent: money,
  roundOff: { type: Boolean, default: true },
  totals: {
    subTotal: money, lineDiscount: money, discount: money, taxable: money, cgst: money, sgst: money, igst: money, tax: money,
    shipping: money, adjustment: money, roundOff: money, total: money, tdsPercent: money, tds: money, payable: money,
    secondTaxLabel: { type: String, default: "SGST" },
  },
  taxSummary: [{ _id: false, hsnSac: String, taxRate: Number, taxable: Number, cgst: Number, sgst: Number, igst: Number }],

  notes: { type: String, default: "" },
  terms: { type: String, default: "" },

  amountPaid: money,
  creditApplied: money,
  // Set when a recurring profile or an accepted quote created this invoice; the key stops a second copy
  recurringKey: { type: String, default: undefined },
  recurring: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceRecurring", default: undefined },
  sourceQuote: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceQuote", default: undefined },
  writeOff: { amount: money, reason: String, at: Date },
  // Public link for the customer portal. Created on demand and can be switched off.
  shareToken: { type: String, default: undefined },
  // Switch off automatic payment reminders for this invoice only
  remindersPaused: { type: Boolean, default: undefined },
  viewedAt: Date,
  // Filled in after the invoice is registered on the government e-invoice portal (IRP)
  eInvoice: { irn: String, ackNo: String, ackDate: Date, signedQr: String, cancelledAt: Date, cancelReason: String },
  eWayBill: { number: String, date: Date, validUpto: Date, vehicleNo: String, cancelledAt: Date },
  issuedAt: Date,
  sentAt: Date,
  voidedAt: Date,
  voidReason: String,

  activity: [{ _id: false, at: { type: Date, default: Date.now }, by: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, byName: String, action: String, note: String }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

schema.index({ shareToken: 1 }, { unique: true, partialFilterExpression: { shareToken: { $type: "string" } } });
schema.index({ org: 1, number: 1 });
schema.index({ org: 1, recurringKey: 1 }, { unique: true, partialFilterExpression: { recurringKey: { $type: "string" } } });
schema.index({ org: 1, date: -1 });
schema.index({ org: 1, status: 1, dueDate: 1 });
schema.index({ org: 1, status: 1, date: -1 }); // reports, GST returns, dashboard

module.exports = mongoose.model("Invoice", schema);
