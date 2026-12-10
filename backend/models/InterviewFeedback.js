const mongoose = require("mongoose");

const interviewFeedbackSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    phoneNorm: { type: String, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    feedback: { type: String, required: true, trim: true, maxlength: 2000 },
    // Matched automatically by phone number when the person is in the Candidate Database
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: "Candidate", index: true },
    candidateId: { type: String, default: "" },
    designation: { type: String, default: "" },
  },
  { timestamps: true }
);

interviewFeedbackSchema.index({ createdAt: -1 });

module.exports = mongoose.models.InterviewFeedback || mongoose.model("InterviewFeedback", interviewFeedbackSchema);
