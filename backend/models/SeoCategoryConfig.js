const mongoose = require("mongoose");

// Manager-added SEO task categories / subcategories (spec §15). The built-in categories in config/seo.js are never
// edited or removed — this document only ADDS to them, so historical tasks always keep a valid category.
//   custom: { "Category name": ["Subcategory", ...] }   (a built-in category name just gains extra subcategories)
const SeoCategoryConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "global", unique: true },
    custom: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("SeoCategoryConfig", SeoCategoryConfigSchema);
