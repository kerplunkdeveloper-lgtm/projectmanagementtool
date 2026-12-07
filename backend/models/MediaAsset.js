const mongoose = require('mongoose');

const MEDIA_ASSET_TYPES = [
  'Reel concept',
  'Edited reel',
  'Photograph',
  'Photo set',
  'Raw video',
  'B-roll',
  'Story clip',
  'Product image',
  'Other',
];

// Available: usable, not allocated · Reserved: linked to an upcoming content task
// Used: published / delivered · Unusable: rejected or unsuitable
const MEDIA_USAGE_STATUSES = ['Available', 'Reserved', 'Used', 'Unusable'];

// Which inventory bucket an asset type counts towards on the dashboards.
// Raw video and B-roll are deliberately excluded from the reel count.
const MEDIA_CLASS_BY_TYPE = {
  'Reel concept': 'reel',
  'Edited reel': 'reel',
  Photograph: 'photo',
  'Photo set': 'photo',
  'Product image': 'photo',
  'Story clip': 'story',
  'Raw video': 'raw',
  'B-roll': 'raw',
  Other: 'other',
};

const linkedTaskSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'SocialmediaTaskCalendor', required: true },
    title: { type: String, trim: true, default: '' },
    contentType: { type: String, trim: true, default: '' },
    publishDate: Date,
    // Active: reservation in force · Published: content went live · Released: reservation removed
    state: { type: String, enum: ['Active', 'Published', 'Released'], default: 'Active' },
    linkedAt: { type: Date, default: Date.now },
    linkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    closedAt: Date,
  },
  { _id: false },
);

const publicationSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'SocialmediaTaskCalendor' },
    title: { type: String, trim: true, default: '' },
    platforms: { type: [String], default: [] },
    publishedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const usageLogSchema = new mongoose.Schema(
  {
    from: { type: String },
    to: { type: String },
    reason: { type: String, trim: true, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const mediaAssetSchema = new mongoose.Schema(
  {
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    shoot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shoot',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Asset name is required'],
      trim: true,
      maxlength: 160,
    },
    assetType: {
      type: String,
      enum: MEDIA_ASSET_TYPES,
      required: true,
    },
    category: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      default: '',
    },
    link: {
      type: String,
      trim: true,
      default: '',
    },
    capturedDate: {
      type: Date,
    },
    capturedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    quantity: {
      type: Number,
      min: 1,
      default: 1,
    },
    usageStatus: {
      type: String,
      enum: MEDIA_USAGE_STATUSES,
      default: 'Available',
    },
    // Evergreen media may be intentionally reused after it has been published.
    evergreen: {
      type: Boolean,
      default: false,
    },
    linkedTasks: {
      type: [linkedTaskSchema],
      default: [],
    },
    publicationHistory: {
      type: [publicationSchema],
      default: [],
    },
    usageLog: {
      type: [usageLogSchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    // `${shoot || client}:${assetType}:${normalised name}` - blocks duplicate records.
    dedupeKey: {
      type: String,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

mediaAssetSchema.index({ client: 1, usageStatus: 1 });
mediaAssetSchema.index({ client: 1, assetType: 1 });
mediaAssetSchema.index({ shoot: 1 });
mediaAssetSchema.index({ 'linkedTasks.task': 1 });
mediaAssetSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });

const buildMediaDedupeKey = ({ shoot, client, assetType, name }) => {
  const scope = String(shoot || client || '');
  const normalised = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${scope}:${assetType}:${normalised}`;
};

const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema);

MediaAsset.MEDIA_ASSET_TYPES = MEDIA_ASSET_TYPES;
MediaAsset.MEDIA_USAGE_STATUSES = MEDIA_USAGE_STATUSES;
MediaAsset.MEDIA_CLASS_BY_TYPE = MEDIA_CLASS_BY_TYPE;
MediaAsset.buildMediaDedupeKey = buildMediaDedupeKey;

module.exports = MediaAsset;
