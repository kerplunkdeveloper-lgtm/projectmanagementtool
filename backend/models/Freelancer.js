const mongoose = require('mongoose');

// Freelancers are contacts only (no login), so they are kept apart from User.
const freelancerSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 100 },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^\+?[0-9][0-9\s-]{6,18}$/, 'Enter a valid phone number'],
    },
    department: { type: String, trim: true, maxlength: 100, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Freelancer', freelancerSchema);
