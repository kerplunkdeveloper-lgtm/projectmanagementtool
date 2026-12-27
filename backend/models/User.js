const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const tokenKey = require('../utils/tokenKey');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
  },

  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
  },

  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false,
  },

  // Retired: nothing writes it. Declared only so old stored values are never returned
  // (remove them with scripts/removePlainPasswords.js, then this can go)
  plainPassword: {
    type: String,
    select: false,
  },

  role: {
    type: String,
    enum: ['admin', 'operationmanager', 'team', 'humanresource', 'socialmediamanager', 'invoiceuser', 'superadmin'],
    default: 'team',
  },

  // Old invoice staff logins; the invoicing API refuses them
  invoiceOrg: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined, index: true },
  invoiceRole: { type: String, enum: ['manager', 'sales', 'accountant', 'viewer'], default: undefined },

  taskSections: {
    type: [String],
    default: ["Recently assigned", "Do today", "Do next week", "Do later"],
  },

  department: {
    type: String,
  },

  designation: {
    type: String,
    default: "",
    trim: true,
  },

  location: {
    type: String,
    default: "",
    trim: true,
  },

  salary: {
    type: Number,
    default: function() {
      if (this.role === 'admin') return 0;
      if (this.role === 'operationmanager') return 35000;
      if (this.role === 'socialmediamanager') return 30000;
      if (this.role === 'humanresource') return 30000;
      return 22000;
    },
  },

  overheadPercent: {
    type: Number,
    default: function() {
      if (this.role === 'admin') return 0;
      return 15;
    },
  },

  capacity: {
    type: Number,
    default: function() {
      if (this.role === 'admin') return 20;
      if (this.role === 'operationmanager') return 12;
      if (this.role === 'socialmediamanager') return 12;
      if (this.role === 'humanresource') return 8;
      return 8;
    },
  },

  profile: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Profile',
  },

  permissions: {
    type: Object,
    default: {},
  },

  accentColor: {
    type: String,
    default: 'neon-green',
  },

  themePreference: {
    type: String,
    default: 'light',
  },

  soundEnabled: {
    type: Boolean,
    default: true,
  },

  fontFamily: {
    type: String,
    default: 'roboto',
  },

  sidebarLayout: {
    type: String,
    default: 'vertical',
  },

  waterReminder: {
    enabled: {
      type: Boolean,
      default: true,
    },
    interval: {
      type: Number,
      // Allowed values (30/60/90) are enforced in userController.updateUser.
      // Kept loose here so legacy docs (e.g. old 1-min test value) don't break other saves.
      min: 1,
      max: 240,
      default: 60,
    },
    workingHours: {
      start: {
        type: String,
        default: '09:00',
      },
      end: {
        type: String,
        default: '18:00',
      },
    },
    logs: [
      {
        timestamp: {
          type: Date,
          default: Date.now,
        },
        date: {
          type: String,
        },
      },
    ],
  },

  lastSeen: {
    type: Date,
    default: Date.now,
  },

  presenceStatus: {
    type: String,
    enum: ['online', 'away', 'offline'],
    default: 'offline',
  },

  lastActivityAt: {
    type: Date,
    default: Date.now,
  },

  employmentStatus: {
    type: String,
    enum: ['active', 'relieved'],
    default: 'active',
  },

  accountStatus: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active',
  },

  relievedAt: {
    type: Date,
    default: null,
  },

  relievedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },

  relievedReason: {
    type: String,
    default: '',
    trim: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Encrypt password & set defaults
userSchema.pre('save', async function () {
  if (this.role === 'socialmediamanager' && (!this.department || this.department.trim() === '')) {
    this.department = 'Social media Head';
  }
  if (this.department && this.department.trim().toLowerCase() === 'social media head' && (!this.role || this.role === 'team')) {
    this.role = 'socialmediamanager';
  }
  if (this.role === 'humanresource' && (!this.department || this.department.trim() === '')) {
    this.department = 'HR';
  }

  if (!this.isModified('password')) {
    return;
  }

  // Prevent double hashing if already a bcrypt hash
  if (typeof this.password === 'string' && (this.password.startsWith('$2a$') || this.password.startsWith('$2b$'))) {
    return;
  }

  const salt = await bcrypt.genSalt(10);

  this.password = await bcrypt.hash(this.password, salt);
});

// Generate JWT
userSchema.methods.getSignedJwtToken = function () {
  return jwt.sign(
    { id: this._id, role: this.role },
    tokenKey(),
    {
      expiresIn: process.env.JWT_EXPIRE,
    }
  );
};

// Match Password
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Indexes for performance optimization
userSchema.index({ role: 1 });
userSchema.index({ department: 1 });
userSchema.index({ accountStatus: 1 });
userSchema.index({ employmentStatus: 1 });

module.exports = mongoose.model('User', userSchema);