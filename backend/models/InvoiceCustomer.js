const mongoose = require("mongoose");

const address = {
  line1: { type: String, default: "", trim: true },
  line2: { type: String, default: "", trim: true },
  city: { type: String, default: "", trim: true },
  state: { type: String, default: "", trim: true },
  pincode: { type: String, default: "", trim: true },
  country: { type: String, default: "India", trim: true },
};

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  type: { type: String, enum: ["Business", "Individual"], default: "Business" },
  displayName: { type: String, required: true, trim: true },
  companyName: { type: String, default: "", trim: true },
  contactName: { type: String, default: "", trim: true },
  email: { type: String, default: "", trim: true, lowercase: true },
  phone: { type: String, default: "", trim: true },
  whatsapp: { type: String, default: "", trim: true },
  gstTreatment: { type: String, enum: ["Registered Business", "Unregistered Business", "Consumer", "Overseas", "SEZ"], default: "Unregistered Business" },
  gstin: { type: String, default: "", trim: true, uppercase: true },
  pan: { type: String, default: "", trim: true, uppercase: true },
  placeOfSupply: { type: String, default: "", trim: true },
  billing: address,
  shipping: address,
  paymentTermsDays: { type: Number, default: 15, min: 0 },
  notes: { type: String, default: "" },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  portalToken: { type: String, default: undefined },
}, { timestamps: true });

schema.index({ portalToken: 1 }, { unique: true, partialFilterExpression: { portalToken: { $type: "string" } } });
schema.index({ org: 1, displayName: 1 });

module.exports = mongoose.model("InvoiceCustomer", schema);
