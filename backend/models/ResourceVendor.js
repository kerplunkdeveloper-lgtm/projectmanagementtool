const mongoose = require("mongoose");

// Lightweight vendor record (spec §17). History figures are worked out from the requests.
const ResourceVendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    nameKey: { type: String, required: true, unique: true },
    contactPerson: String,
    phone: String,
    email: String,
    category: String,
    address: String,
    gst: String,
    paymentTerms: String,
    remarks: String,
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ResourceVendor", ResourceVendorSchema);
