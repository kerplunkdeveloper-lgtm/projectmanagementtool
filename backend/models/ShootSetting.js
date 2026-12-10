const mongoose = require('mongoose');

// Shoot calendar settings. A single `global` document holds the agency defaults.
const SHOOT_SETTING_DEFAULTS = {
  // Gap kept between two shoots at different locations for the same person.
  travelBufferMinutes: 60,
};

const shootSettingSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ['global'],
      required: true,
    },
    travelBufferMinutes: { type: Number, min: 0, max: 480 },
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
