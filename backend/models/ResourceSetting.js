const mongoose = require("mongoose");

// One document of module settings, plus the yearly request number counters.
const ResourceSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true }, // "global" or "counter:<year>"
    seq: { type: Number, default: 0 },
    customCategories: { type: [String], default: [] },
    // location "" means the manager covers that department in every location
    departmentManagers: [
      {
        _id: false,
        department: { type: String, required: true },
        location: { type: String, default: "" },
        manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      },
    ],
    // Company-wide procurement budget per month in paise; null = not set
    monthlyBudget: { type: Number, default: null },
    // Besides admins. limit is in paise; null = any amount
    financeApprovers: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, limit: { type: Number, default: null } }],
    // Budgets by department and location ("" = all). from / to are "YYYY-MM"; to "" = ongoing
    budgets: [{ _id: false, department: String, location: String, user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, userName: String, period: { type: String, enum: ["Monthly", "Quarterly", "Annual"] }, amount: Number, from: String, to: String }],
    lastReview: { at: Date, by: String },
    allowSelfApproval: { type: Boolean, default: false },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ResourceSetting", ResourceSettingSchema);
