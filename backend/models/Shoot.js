const mongoose = require('mongoose');

const shootSchema = new mongoose.Schema({
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: true,
  },
  shootType: {
    type: String,
    required: true,
    trim: true,
  },
  schedule: {
    shootDate: {
      type: Date,
      required: true,
    },
    startTime: {
      type: String,
      required: true,
    },
  },
  location: {
    type: String,
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  shootTeam: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  transport: {
    type: String,
  },
  estimatedBudget: {
    type: Number,
  },
  shootSchedule: [{
    time: String,
    task: String,
  }],
  checklist: [{
    task: String,
    isCompleted: {
      type: Boolean,
      default: false
    }
  }],
  postsPlanned: {
    type: Number,
    min: 0,
  },
  postsTaken: {
    type: Number,
    min: 0,
  },
  postsFeedback: {
    type: String,
    trim: true,
  },
  notes: {
    type: String,
  },
  specialInstructions: {
    type: String,
  },
  attachedFiles: [{
    fileName: String,
    fileUrl: String,
    fileType: String,
    fileSize: String,
  }],
  status: {
    type: String,
    default: 'Planning',
    enum: ['Planning', 'In Progress', 'Completed', 'Reshoot', 'Cancelled'],
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
}, {
  timestamps: true,
});

// Create indexes to optimize calendar queries
shootSchema.index({ 'schedule.shootDate': 1 });
shootSchema.index({ status: 1 });
shootSchema.index({ shootType: 1 });
shootSchema.index({ client: 1 });
shootSchema.index({ assignedTo: 1 });
shootSchema.index({ shootTeam: 1 });
shootSchema.index({ createdBy: 1 });
shootSchema.index({ 'schedule.shootDate': 1, status: 1 });
shootSchema.index({ assignedTo: 1, 'schedule.shootDate': 1 });

module.exports = mongoose.model('Shoot', shootSchema);

