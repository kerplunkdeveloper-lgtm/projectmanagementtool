const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  // Marks rows made by scripts/seedInvoiceSample.js so they can be removed without touching real data
  sample: { type: Boolean, default: undefined },
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ["Service", "Goods"], default: "Service" },
  sku: { type: String, default: "", trim: true },
  hsnSac: { type: String, default: "", trim: true },
  unit: { type: String, default: "nos", trim: true },
  rate: { type: Number, default: 0, min: 0 },
  taxRate: { type: Number, default: 18, min: 0 },
  description: { type: String, default: "" },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
}, { timestamps: true });

schema.index({ org: 1, name: 1 });

module.exports = mongoose.model("InvoiceItem", schema);
