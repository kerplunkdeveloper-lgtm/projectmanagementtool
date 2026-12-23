const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User", // null for group chat messages
    },
    chatRoom: {
      type: String, // 'group' or 'direct'
      default: "direct",
    },
    text: {
      type: String,
      trim: true,
    },
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    sticker: {
      type: String, // Code/emoji/URL of the sticker
    },
    messageType: {
      type: String,
      enum: ["text", "sticker", "call", "file", "poll"],
      default: "text",
    },
    file: {
      url: { type: String },
      public_id: { type: String },
      filename: { type: String },
      fileType: { type: String }, // "image", "video", "audio", "document"
      size: { type: Number },
    },
    // Poll (messageType === "poll"). Every vote keeps who voted and when.
    deletedForEveryone: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  poll: {
      question: { type: String, trim: true },
      allowMultiple: { type: Boolean, default: false },
      closesAt: { type: Date, default: null },
      closed: { type: Boolean, default: false },
      closedAt: { type: Date, default: null },
      options: [
        {
          text: { type: String, trim: true, required: true },
          votes: [
            {
              userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
              name: { type: String },
              votedAt: { type: Date, default: Date.now },
            },
          ],
        },
      ],
    },
    callStatus: {
      type: String, // 'started', 'missed', 'ended'
    },
    callDuration: {
      type: Number,
    },
    mentions: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        username: {
          type: String,
        },
      },
    ],
    seenBy: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        seenAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    reactions: [
      {
        emoji: {
          type: String,
          required: true,
        },
        users: [
          {
            userId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "User",
            },
            name: {
              type: String,
            },
          },
        ],
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Indexes to speed up direct/group message loading and sorting by date
MessageSchema.index({ sender: 1, recipient: 1 });
MessageSchema.index({ chatRoom: 1, sender: 1, recipient: 1, createdAt: -1 });
MessageSchema.index({ chatRoom: 1, createdAt: -1 });
// Direct-chat sidebar ("last message") scans use $or on sender / recipient
MessageSchema.index({ chatRoom: 1, recipient: 1, createdAt: -1 });
MessageSchema.index({ createdAt: 1 });
MessageSchema.index({ "seenBy.userId": 1 });

module.exports = mongoose.model("Message", MessageSchema);
