const mongoose = require("mongoose");

// One execution cycle (month / quarter / single run) of a project.
// The project itself stays one continuous record; cycles only hold the plan state.
const SeoCycleSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    key: { type: String, required: true }, // 2026-12 | 2026-Q4 | once
    label: { type: String, default: "" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    planApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    planApprovedAt: { type: Date, default: null },
    generatedTaskCount: { type: Number, default: 0 },
    generationRuns: [
      {
        _id: false,
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        created: Number,
        skippedExisting: Number,
      },
    ],
  },
  { timestamps: true }
);

SeoCycleSchema.index({ project: 1, key: 1 }, { unique: true });
module.exports = mongoose.model("SeoCycle", SeoCycleSchema);
