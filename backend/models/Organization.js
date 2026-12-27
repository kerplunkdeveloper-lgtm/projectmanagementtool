const mongoose = require("mongoose");

// A company using the product. Not itself scoped to a company.
const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    ownerName: { type: String, trim: true, default: "" },
    ownerEmail: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    logo: {
      url: { type: String, default: "" },
      public_id: { type: String, default: "" },
    },
  },
  { timestamps: true, tenant: false }
);

module.exports = mongoose.model("Organization", organizationSchema);
