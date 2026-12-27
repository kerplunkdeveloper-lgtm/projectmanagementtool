const mongoose = require("mongoose");

const STATUSES = [
  "Applied",
  "Interview Scheduled",
  "Interview Attended",
  "Shortlisted",
  "Selected",
  "On Hold",
  "Rejected",
  "Not Interested",
  "No Show",
  "Offer Released",
  "Offer Accepted",
  "Offer Declined",
  "Joined",
  "Did Not Join",
];

const interviewSchema = new mongoose.Schema(
  {
    designation: { type: String, trim: true, default: "" },
    date: { type: Date },
    interviewedBy: { type: String, trim: true, default: "" },
    rating: { type: Number, min: 0, max: 10 },
    feedback: { type: String, trim: true, default: "" },
    outcome: { type: String, trim: true, default: "" },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const applicationSchema = new mongoose.Schema(
  {
    designation: { type: String, trim: true, default: "" },
    department: { type: String, trim: true, default: "" },
    source: { type: String, trim: true, default: "" },
    appliedAt: { type: Date, default: Date.now },
    outcome: { type: String, trim: true, default: "Applied" },
  },
  { _id: true }
);

const documentSchema = new mongoose.Schema(
  {
    name: String,
    url: String,
    fileType: String,
    size: Number,
    kind: { type: String, default: "Other" }, // Resume | Portfolio | Other
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const activitySchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["created", "status", "note", "followup", "interview", "document", "application", "convert", "update"], default: "note" },
    message: { type: String, default: "" },
    fromStatus: String,
    toStatus: String,
    reason: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    byName: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const candidateSchema = new mongoose.Schema(
  {
    candidateId: { type: String, unique: true, index: true },
    fullName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    mobileNorm: { type: String, index: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    emailNorm: { type: String, index: true },
    location: { type: String, trim: true, default: "" },
    designation: { type: String, trim: true, default: "" },
    department: { type: String, trim: true, default: "" },
    experienceType: { type: String, enum: ["Fresher", "Experienced"], default: "Fresher" },
    experienceYears: { type: Number, min: 0, default: 0 },
    currentCompany: { type: String, trim: true, default: "" },
    currentSalary: { type: Number, min: 0 },
    expectedSalary: { type: Number, min: 0 },
    noticePeriod: { type: String, trim: true, default: "" },
    portfolioLink: { type: String, trim: true, default: "" },
    resumeLink: { type: String, trim: true, default: "" },
    skills: { type: [String], default: [] },
    assessment: { type: String, enum: ["", "Yes", "No"], default: "" },
    source: { type: String, trim: true, default: "" },
    status: { type: String, enum: STATUSES, default: "Applied", index: true },
    statusReason: { type: String, default: "" },
    interviewDate: { type: Date },
    interviewRating: { type: Number, min: 0, max: 10 },
    followUpDate: { type: Date, index: true },
    expectedJoiningDate: { type: Date },
    futureHiring: { type: Boolean, default: false, index: true },
    hrRemarks: { type: String, trim: true, default: "" },
    assignedHr: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    interviews: [interviewSchema],
    applications: [applicationSchema],
    documents: [documentSchema],
    activities: [activitySchema],
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    lastUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

candidateSchema.index({ fullName: "text", designation: "text", email: "text" });

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = mongoose.models.CandidateCounter || mongoose.model("CandidateCounter", counterSchema);

candidateSchema.statics.nextCandidateId = async function () {
  const tenant = require("../utils/tenant");
  const org = tenant.current();
  const id = !org || org === tenant.DEFAULT_ORG_ID ? "candidate" : `candidate:${org}`;
  const c = await Counter.findByIdAndUpdate(id, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `CAN-${String(c.seq).padStart(4, "0")}`;
};

module.exports = mongoose.models.Candidate || mongoose.model("Candidate", candidateSchema);
module.exports.STATUSES = STATUSES;
