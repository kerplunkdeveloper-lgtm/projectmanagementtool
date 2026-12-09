const mongoose = require('mongoose');

// Reasons that can be given for a pending (undelivered) commitment.
// "Compensated with extra X" means the shortfall is covered by extra deliverables of another type.
const PENDING_REASONS = [
  'Compensated with extra Posts',
  'Compensated with extra Reels',
  'Compensated with extra Stories',
  'Carry forward to next month',
  'Client approval pending',
  'Content / inputs not received from client',
  'Client requested to skip',
  'Shoot pending',
  'Team delay',
  'Other',
];

const bucketSchema = new mongoose.Schema(
  {
    committed: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    inHand: { type: Number, default: 0 },
    pending: { type: Number, default: 0 },
    extra: { type: Number, default: 0 },
    reason: { type: String, enum: [...PENDING_REASONS, ''], default: '' },
    // How many of the pending items are covered by the compensation (only for "Compensated with extra X")
    compensated: { type: Number, default: 0 },
    note: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const clientRowSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    clientName: { type: String, required: true, trim: true },
    color: { type: String, default: '#6366f1' },
    posts: { type: bucketSchema, default: () => ({}) },
    reels: { type: bucketSchema, default: () => ({}) },
    stories: { type: bucketSchema, default: () => ({}) },
    remarks: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const totalsSchema = new mongoose.Schema(
  {
    committed: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    pending: { type: Number, default: 0 },
    extra: { type: Number, default: 0 },
    compensated: { type: Number, default: 0 },
    netPending: { type: Number, default: 0 },
  },
  { _id: false }
);

const contentCalendarSubmissionSchema = new mongoose.Schema(
  {
    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    branch: { type: String, required: true, trim: true, default: 'Pondicherry' },
    status: { type: String, enum: ['Draft', 'Closed', 'Reopened'], default: 'Closed' },
    clients: { type: [clientRowSchema], default: [] },
    totals: {
      posts: { type: totalsSchema, default: () => ({}) },
      reels: { type: totalsSchema, default: () => ({}) },
      stories: { type: totalsSchema, default: () => ({}) },
      overall: { type: totalsSchema, default: () => ({}) },
    },
    overallRemarks: { type: String, default: '', trim: true },
    draftSavedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    draftSavedByName: { type: String, default: '' },
    draftSavedAt: { type: Date, default: null },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    submittedByName: { type: String, default: '' },
    submittedAt: { type: Date, default: null },
    reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reopenedByName: { type: String, default: '' },
    reopenedAt: { type: Date, default: null },
    reopenReason: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

contentCalendarSubmissionSchema.index({ year: 1, month: 1, branch: 1 }, { unique: true });

const ContentCalendarSubmission = mongoose.model('ContentCalendarSubmission', contentCalendarSubmissionSchema);
ContentCalendarSubmission.PENDING_REASONS = PENDING_REASONS;

module.exports = ContentCalendarSubmission;
