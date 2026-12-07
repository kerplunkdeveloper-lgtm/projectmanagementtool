const mongoose = require('mongoose');

// Append-only audit trail for a shoot. Entries are never edited or deleted, so
// the history of schedule, status, team and media changes stays permanent.
const SHOOT_ACTIVITY_TYPES = [
  'created',
  'updated',
  'date_changed',
  'status_changed',
  'client_confirmed',
  'team_assigned',
  'availability',
  'brief_added',
  'shoot_started',
  'shoot_completed',
  'report_updated',
  'footage_added',
  'media_updated',
  'deliverable_created',
  'deliverable_updated',
  'qc_completed',
  'asset_reserved',
  'asset_released',
  'asset_published',
  'asset_corrected',
  'shoot_closed',
  'note',
  'link',
];

const changeSchema = new mongoose.Schema(
  {
    field: { type: String, trim: true },
    label: { type: String, trim: true },
    from: { type: mongoose.Schema.Types.Mixed },
    to: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false },
);

const shootActivitySchema = new mongoose.Schema(
  {
    shoot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shoot',
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
    },
    type: {
      type: String,
      enum: SHOOT_ACTIVITY_TYPES,
      required: true,
    },
    message: {
      type: String,
      trim: true,
      default: '',
    },
    changes: {
      type: [changeSchema],
      default: [],
    },
    link: {
      url: { type: String, trim: true },
      label: { type: String, trim: true },
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

shootActivitySchema.index({ shoot: 1, createdAt: -1 });
shootActivitySchema.index({ client: 1, createdAt: -1 });

const ShootActivity = mongoose.model('ShootActivity', shootActivitySchema);
ShootActivity.SHOOT_ACTIVITY_TYPES = SHOOT_ACTIVITY_TYPES;

module.exports = ShootActivity;
