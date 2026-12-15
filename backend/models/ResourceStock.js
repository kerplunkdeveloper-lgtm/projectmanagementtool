const mongoose = require("mongoose");

// Consumables counted by quantity (cables, stationery ...), unlike assets which are tracked one by one
const ResourceStockSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    unit: { type: String, default: "Nos" },
    location: { type: String, default: "" },
    quantity: { type: Number, default: 0, min: 0 },
    minimum: { type: Number, default: 0, min: 0 },
    lowNotified: { type: Boolean, default: false },
    history: [{ _id: false, change: Number, note: String, byName: String, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("ResourceStock", ResourceStockSchema);
