const mongoose = require('mongoose');

// Shoot calendar settings. One `global` document holds the agency defaults; a
// `client` document overrides the inventory thresholds for a single client.
const SHOOT_SETTING_DEFAULTS = {
  // Gap kept between two shoots at different locations for the same person.
  travelBufferMinutes: 60,
  // Days the agency needs to organise a shoot for this client.
  leadTimeDays: 7,
  // Extra days of content on top of the lead time before the client turns amber.
  bufferDays: 14,
  // Optional absolute floors; 0 disables them.
  minReels: 0,
  minPhotos: 0,
  // Hours after the shoot date before a missing completion report counts as overdue.
  handoverSlaHours: 48,
};

const shootSettingSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ['global', 'client'],
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    travelBufferMinutes: { type: Number, min: 0, max: 480 },
    leadTimeDays: { type: Number, min: 0, max: 120 },
    bufferDays: { type: Number, min: 0, max: 180 },
    minReels: { type: Number, min: 0, max: 1000 },
    minPhotos: { type: Number, min: 0, max: 5000 },
    handoverSlaHours: { type: Number, min: 1, max: 720 },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  },
);

shootSettingSchema.index({ scope: 1, client: 1 }, { unique: true });

const ShootSetting = mongoose.model('ShootSetting', shootSettingSchema);
ShootSetting.SHOOT_SETTING_DEFAULTS = SHOOT_SETTING_DEFAULTS;

module.exports = ShootSetting;
