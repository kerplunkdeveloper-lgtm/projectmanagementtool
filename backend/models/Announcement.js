const mongoose = require("mongoose");

const announcementSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderName: { type: String, required: true },
    senderRole: { type: String, default: "" },
    senderDesignation: { type: String, default: "" },
    // Missing status (older documents) is treated as "sent"
    status: { type: String, enum: ["scheduled", "sent"], default: "sent" },
    scheduledFor: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    audience: { type: String, enum: ["all", "selected"], default: "all" },
    recipients: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    acknowledgedBy: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
        _id: false,
      },
    ],
  },
  { timestamps: true },
);

announcementSchema.index({ createdAt: -1 });
announcementSchema.index({ status: 1, scheduledFor: 1 });

module.exports = mongoose.model("Announcement", announcementSchema);
