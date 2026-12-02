const mongoose = require("mongoose");

const QC_DELIVERABLES = [
  "Post",
  "Carousel",
  "Reel",
  "Story",
  "Video",
  "Ad Creative",
  "Website",
  "Blog / Article",
  "Other",
];
const QC_RESULTS = ["Pass", "Rework", "Fail"];
// Each checklist item is scored 1-5
const QC_CRITERIA = ["brand", "content", "design", "grammar", "timeliness"];

const scoreField = { type: Number, min: 1, max: 5, default: 5 };

const qcReviewSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "Deliverable title is required"], trim: true },
    date: { type: Date, default: Date.now },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
    clientName: { type: String, trim: true, default: "" },
    deliverableType: { type: String, enum: QC_DELIVERABLES, default: "Post" },
    link: { type: String, trim: true, default: "" },
    // Creator of the deliverable
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    employeeName: { type: String, trim: true, default: "" },
    scores: {
      brand: scoreField,
      content: scoreField,
      design: scoreField,
      grammar: scoreField,
      timeliness: scoreField,
    },
    // Percentage 0-100 computed from scores
    overallScore: { type: Number, default: 100 },
    status: { type: String, enum: QC_RESULTS, default: "Pass" },
    feedback: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

qcReviewSchema.index({ status: 1, date: -1 });
qcReviewSchema.index({ employee: 1, date: -1 });
qcReviewSchema.index({ client: 1, date: -1 });
qcReviewSchema.index({ createdBy: 1, date: -1 });

module.exports = mongoose.model("QcReview", qcReviewSchema);
module.exports.STATUSES = QC_RESULTS;
module.exports.DELIVERABLES = QC_DELIVERABLES;
module.exports.CRITERIA = QC_CRITERIA;
