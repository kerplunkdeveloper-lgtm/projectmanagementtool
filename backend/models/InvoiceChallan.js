const mongoose = require("mongoose");
const Invoice = require("./Invoice");
const o = Invoice.schema.obj;

// A delivery challan travels with goods that are sent without an invoice yet (on approval, job work, or before billing).
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  number: { type: String, default: "" },
  seq: { type: Number, default: 0 },
  // Draft -> Open (dispatched) -> Delivered, or Returned; Invoiced once billed; Void
  status: { type: String, enum: ["Draft", "Open", "Delivered", "Returned", "Invoiced", "Void"], default: "Draft", index: true },
  challanType: { type: String, enum: ["Supply on approval", "Job work", "Delivery of goods", "Exhibition or fair", "Others"], default: "Delivery of goods" },
  customer: o.customer, customerName: o.customerName, customerInfo: o.customerInfo, supplier: o.supplier,
  referenceNumber: { type: String, default: "", trim: true },
  date: { type: Date, required: true },
  placeOfSupply: o.placeOfSupply, gstTreatment: o.gstTreatment,
  // Quantities matter; the rate is only used when the challan is turned into an invoice
  lines: [{ _id: false, item: { type: mongoose.Schema.Types.ObjectId, ref: "InvoiceItem", default: null }, name: { type: String, required: true, trim: true }, description: String, hsnSac: String, unit: { type: String, default: "nos" }, quantity: { type: Number, required: true, min: 0.001 }, rate: { type: Number, default: 0, min: 0 }, taxRate: { type: Number, default: 0, min: 0 } }],
  transport: { name: String, gstin: String, vehicleNo: String, mode: { type: String, default: "Road" }, distanceKm: Number, docNo: String },
  notes: { type: String, default: "" },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: undefined },
  deliveredAt: Date, returnedAt: Date, voidReason: String,
  issuedAt: Date,
  activity: o.activity,
  createdBy: o.createdBy,
}, { timestamps: true });

schema.index({ org: 1, number: 1 });
schema.index({ org: 1, date: -1 });
schema.index({ org: 1, status: 1, date: -1 });

module.exports = mongoose.model("InvoiceChallan", schema);
