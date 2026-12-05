const mongoose = require("mongoose");

// Preset palette names, or any custom "#rrggbb" picked in the colour picker
const STICKY_NOTE_COLOR_RE = /^(yellow|green|blue|pink|purple|gray|#[0-9a-fA-F]{6})$/;

const stickyNoteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "User",
    },
    content: {
      type: String,
      required: true,
    },
    color: {
      type: String,
      default: "yellow",
      match: [STICKY_NOTE_COLOR_RE, "Invalid sticky note color"],
    },
  },
  {
    timestamps: true,
  }
);

// The page lists one user's notes, newest first
stickyNoteSchema.index({ user: 1, createdAt: -1 });

const StickyNote = mongoose.model("StickyNote", stickyNoteSchema);
StickyNote.COLOR_RE = STICKY_NOTE_COLOR_RE;

module.exports = StickyNote;
