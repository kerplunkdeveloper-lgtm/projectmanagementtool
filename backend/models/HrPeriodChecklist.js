const mongoose = require('mongoose');

// One document per HR member per period: a month ("2026-12") or a quarter ("2026-Q4").
// Items are copied from the catalog in hrPeriodChecklistController when the period is first touched.
const itemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true },
    responsibility: { type: String, default: '' },
    action: { type: String, default: '' },
    plannedDate: { type: String, default: '' }, // YYYY-MM-DD, planned in advance (defaults to period end)
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    completedDate: { type: String, default: '' }, // YYYY-MM-DD (IST) the tick happened on
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completedByName: { type: String, default: '' },
    timingStatus: { type: String, enum: ['pending', 'on-time', 'late'], default: 'pending' },
    evidence: { type: String, default: '' }, // completion evidence (what was done / where it is recorded)
    evidenceLink: { type: String, default: '' },
    pendingReason: { type: String, default: '' },
  },
  { _id: false }
);

const hrPeriodChecklistSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: '' },
    periodType: { type: String, enum: ['monthly', 'quarterly'], required: true },
    periodKey: { type: String, required: true }, // 2026-12 | 2026-Q4
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    items: [itemSchema],

    totalCount: { type: Number, default: 0 },
    completedCount: { type: Number, default: 0 },
    onTimeCount: { type: Number, default: 0 },
    lateCount: { type: Number, default: 0 },
    completionPercentage: { type: Number, default: 0 },

    isSubmitted: { type: Boolean, default: false },
    submittedAt: { type: Date, default: null },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    submittedByName: { type: String, default: '' },
    submissionNote: { type: String, default: '' },
    reopenedAt: { type: Date, default: null },
    reopenedByName: { type: String, default: '' },
  },
  { timestamps: true }
);

hrPeriodChecklistSchema.index({ user: 1, periodType: 1, periodKey: 1 }, { unique: true });
hrPeriodChecklistSchema.index({ periodType: 1, periodKey: 1 });

module.exports =
  mongoose.models.HrPeriodChecklist || mongoose.model('HrPeriodChecklist', hrPeriodChecklistSchema);
