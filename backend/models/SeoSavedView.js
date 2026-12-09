const mongoose = require("mongoose");

// A saved set of filters (+ view tab / layout / table columns) on one SEO page.
// Personal by default; an SEO lead can share a view with the whole team.
const SeoSavedViewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    scope: { type: String, enum: ["projects", "tasks", "issues"], required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    shared: { type: Boolean, default: false },
    state: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false }
);

SeoSavedViewSchema.index({ user: 1, scope: 1, name: 1 }, { unique: true });
SeoSavedViewSchema.index({ scope: 1, shared: 1 });

module.exports = mongoose.model("SeoSavedView", SeoSavedViewSchema);
