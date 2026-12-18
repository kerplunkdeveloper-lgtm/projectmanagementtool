const mongoose = require('mongoose');

// Primary production workflow, in order.
const SHOOT_PRIMARY_STATUSES = [
  'Planning',
  'Confirmed',
  'Ready to Shoot',
  'In Progress',
  'Shoot Completed',
  'Post Production',
  'Delivered',
  'Closed',
];

// Exception statuses that can interrupt the primary workflow.
const SHOOT_EXCEPTION_STATUSES = ['Postponed', 'Reshoot Required', 'Cancelled'];

// Values written before the workflow was expanded. They stay valid so older
// documents keep loading and saving; the migration script maps them forward.
const SHOOT_LEGACY_STATUSES = ['Completed', 'Reshoot'];

const SHOOT_STATUSES = [...SHOOT_PRIMARY_STATUSES, ...SHOOT_EXCEPTION_STATUSES];

const SHOOT_TYPES = ['Photo', 'Video', 'Photo and Video', 'Event', 'Product', 'Other'];

const CREW_ROLES = ['Videographer', 'Photographer', 'Editor', 'Supporting Crew', 'Additional'];

const AVAILABILITY_RESPONSES = ['Pending', 'Available', 'Unavailable'];

const CLIENT_CONFIRMATION_STATUSES = ['Pending', 'Confirmed', 'Declined'];

const RESCHEDULE_REASONS = [
  'Client request',
  'Weather',
  'Team availability',
  'Location',
  'Internal',
  'Other',
];

const scheduleSnapshotSchema = new mongoose.Schema(
  {
    shootDate: Date,
    callTime: String,
    startTime: String,
    endTime: String,
  },
  { _id: false },
);

const crewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: CREW_ROLES, default: 'Supporting Crew' },
    response: { type: String, enum: AVAILABILITY_RESPONSES, default: 'Pending' },
    respondedAt: Date,
  },
  { _id: false },
);

const rescheduleSchema = new mongoose.Schema(
  {
    previous: scheduleSnapshotSchema,
    revised: scheduleSnapshotSchema,
    reason: { type: String, trim: true, default: '' },
    reasonCategory: { type: String, enum: RESCHEDULE_REASONS, default: 'Other' },
    // Who asked for the change. Client-requested changes are excluded from
    // employee performance metrics.
    requestedBy: { type: String, enum: ['Client', 'Internal'], default: 'Internal' },
    clientReconfirmation: { type: String, enum: ['Pending', 'Confirmed'], default: 'Pending' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: true },
);

const completionReportSchema = new mongoose.Schema(
  {
    actualStart: { type: String, default: '' },
    actualEnd: { type: String, default: '' },
    plannedReelConcepts: { type: Number, min: 0, default: 0 },
    capturedReelConcepts: { type: Number, min: 0, default: 0 },
    usableReelConcepts: { type: Number, min: 0, default: 0 },
    totalPhotos: { type: Number, min: 0, default: 0 },
    usablePhotos: { type: Number, min: 0, default: 0 },
    // Raw clips / B-roll are tracked on their own and never counted as reels.
    rawClips: { type: Number, min: 0, default: 0 },
    rawFootageLink: { type: String, trim: true, default: '' },
    photoFolderLink: { type: String, trim: true, default: '' },
    backupConfirmed: { type: Boolean, default: false },
    missingShots: { type: String, trim: true, default: '' },
    reshootRequired: { type: Boolean, default: false },
    reshootReason: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    submittedAt: Date,
  },
  { _id: false },
);

const taskItemSchema = new mongoose.Schema(
  {
    category: { type: String, enum: ['Photos', 'Carousel', 'Reels', ''], default: '' },
    text: { type: String, trim: true, required: true, maxlength: 500 },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
    doneBy: { type: String, trim: true, maxlength: 120, default: '' },
    pendingReason: { type: String, trim: true, maxlength: 300, default: '' },
    // Added from the QR page (shown as "Extra")
    extra: { type: Boolean, default: false },
  },
  { _id: false },
);

const commitmentPostItemSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, maxlength: 200, default: '' },
    postType: { type: String, enum: ['Photos', 'Carousel'], default: 'Photos' },
    count: { type: Number, min: 0, default: 1 },
    carouselPhotos: {
      type: [
        new mongoose.Schema(
          {
            label: { type: String, trim: true, maxlength: 200, default: '' },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
  },
  { _id: false },
);

const commitmentDeliverablesSchema = new mongoose.Schema(
  {
    posts: { type: [commitmentPostItemSchema], default: [] },
    reels: {
      title: { type: String, trim: true, maxlength: 200, default: '' },
      count: { type: Number, min: 0, default: 0 },
      done: { type: Boolean, default: false },
      doneAt: { type: Date, default: null },
    },
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const shootSchema = new mongoose.Schema(
  {
    // Manual checklists shown in the shoot drawer (Commitment / Non-commitment tabs)
    commitmentTasks: { type: [taskItemSchema], default: [] },
    commitmentUpdatedAt: { type: Date, default: null },
    nonCommitmentTasks: { type: [taskItemSchema], default: [] },
    nonCommitmentUpdatedAt: { type: Date, default: null },
    readyToShootChecklist: {
      type: new mongoose.Schema(
        {
          allEquipment: { type: Boolean, default: false },
          allAssets: { type: Boolean, default: false },
          shootRequirement: { type: Boolean, default: false },
          confirmedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    commitmentDeliverables: {
      type: commitmentDeliverablesSchema,
      default: () => ({ posts: [], reels: { count: 0, done: false, doneAt: null } }),
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    shootType: {
      type: String,
      required: true,
      trim: true,
    },
    // Ticked when this is a pub shoot (shootType still holds the device: DSLR / Phone Shoot)
    pubShoot: { type: Boolean, default: false },
    schedule: {
      shootDate: {
        type: Date,
        required: true,
      },
      callTime: {
        type: String,
        default: '',
      },
      startTime: {
        type: String,
        required: true,
      },
      endTime: {
        type: String,
        default: '',
      },
    },
    location: {
      type: String,
    },
    mapsLink: {
      type: String,
      trim: true,
      default: '',
    },
    // Social Media Manager responsible for the client
    smm: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Lead cinematographer
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    leadResponse: {
      type: String,
      enum: AVAILABILITY_RESPONSES,
      default: 'Pending',
    },
    // Flat list of every supporting member (kept for existing queries & dashboards).
    shootTeam: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    // Role of each supporting member; shootTeam is derived from this list.
    crew: {
      type: [crewSchema],
      default: [],
    },
    clientConfirmation: {
      status: { type: String, enum: CLIENT_CONFIRMATION_STATUSES, default: 'Pending' },
      updatedAt: Date,
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    plannedReels: {
      type: Number,
      min: 0,
      default: 0,
    },
    plannedPhotos: {
      type: Number,
      min: 0,
      default: 0,
    },
    briefLink: {
      type: String,
      trim: true,
      default: '',
    },
    // Multi-day shoots: every day is its own shoot; days share a seriesId ("Day 1/2/3")
    seriesId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    dayNumber: { type: Number, default: 0 },
    // A reshoot points back at the shoot it replaces.
    reshootOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shoot',
      default: null,
    },

    // ---- Legacy fields (kept so historical records stay intact) ----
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
        default: false,
      },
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
      enum: [...SHOOT_STATUSES, ...SHOOT_LEGACY_STATUSES],
    },
    statusChangedAt: {
      type: Date,
    },
    // Milestone timestamps. Set the first time a stage is reached and never
    // cleared, so progress survives reshoots and backwards moves.
    planning_at: { type: Date, default: null },
    confirmed_at: { type: Date, default: null },
    ready_to_shoot_at: { type: Date, default: null },
    shoot_started_at: { type: Date, default: null },
    shoot_completed_at: { type: Date, default: null },
    post_production_at: { type: Date, default: null },
    delivered_at: { type: Date, default: null },
    closed_at: { type: Date, default: null },
    cancelled_at: { type: Date, default: null },
    // Append-only status history, saved in the same document write as the status.
    statusHistory: {
      type: [
        new mongoose.Schema(
          {
            from: { type: String, default: '' },
            to: { type: String, required: true },
            changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            changedAt: { type: Date, default: Date.now },
            remarks: { type: String, trim: true, default: '' },
          },
          { _id: true },
        ),
      ],
      default: [],
    },
    rescheduleHistory: {
      type: [rescheduleSchema],
      default: [],
    },
    rescheduleCount: {
      type: Number,
      default: 0,
    },
    completionReport: {
      type: completionReportSchema,
      default: undefined,
    },
    mediaHandoverAt: {
      type: Date,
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
  },
  {
    timestamps: true,
  },
);

// Create indexes to optimize calendar queries
shootSchema.index({ 'schedule.shootDate': 1 });
shootSchema.index({ status: 1 });
shootSchema.index({ shootType: 1 });
shootSchema.index({ client: 1 });
shootSchema.index({ assignedTo: 1 });
shootSchema.index({ shootTeam: 1 });
shootSchema.index({ createdBy: 1 });
shootSchema.index({ smm: 1 });
shootSchema.index({ 'crew.user': 1 });
shootSchema.index({ 'schedule.shootDate': 1, status: 1 });
shootSchema.index({ assignedTo: 1, 'schedule.shootDate': 1 });
shootSchema.index({ client: 1, 'schedule.shootDate': -1 });

const Shoot = mongoose.model('Shoot', shootSchema);

Shoot.SHOOT_PRIMARY_STATUSES = SHOOT_PRIMARY_STATUSES;
Shoot.SHOOT_EXCEPTION_STATUSES = SHOOT_EXCEPTION_STATUSES;
Shoot.SHOOT_LEGACY_STATUSES = SHOOT_LEGACY_STATUSES;
Shoot.SHOOT_STATUSES = SHOOT_STATUSES;
Shoot.SHOOT_TYPES = SHOOT_TYPES;
Shoot.CREW_ROLES = CREW_ROLES;
Shoot.AVAILABILITY_RESPONSES = AVAILABILITY_RESPONSES;
Shoot.CLIENT_CONFIRMATION_STATUSES = CLIENT_CONFIRMATION_STATUSES;
Shoot.RESCHEDULE_REASONS = RESCHEDULE_REASONS;

module.exports = Shoot;
