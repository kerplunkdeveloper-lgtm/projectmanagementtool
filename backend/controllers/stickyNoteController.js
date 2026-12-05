const mongoose = require("mongoose");
const StickyNote = require("../models/StickyNote");

// Notes are always the requester's own, so the author is req.user (no populate query needed)
const authorOf = (req) => ({ _id: req.user._id, name: req.user.name });

const normalizeColor = (color) =>
  typeof color === "string" && color.startsWith("#") ? color.toLowerCase() : color;

// @desc    Get user sticky notes
// @route   GET /api/stickynotes
// @access  Private
const getStickyNotes = async (req, res) => {
  try {
    const stickyNotes = await StickyNote.find({ user: req.user._id })
      .select("-__v")
      .sort({ createdAt: -1 })
      .lean();
    const author = authorOf(req);
    res.status(200).json(stickyNotes.map((note) => ({ ...note, user: author })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create sticky note
// @route   POST /api/stickynotes
// @access  Private
const createStickyNote = async (req, res) => {
  try {
    const { content, color } = req.body;

    if (!content || typeof content !== "string") {
      return res.status(400).json({ message: "Content is required" });
    }
    if (color !== undefined && !StickyNote.COLOR_RE.test(color)) {
      return res.status(400).json({ message: "Invalid sticky note color" });
    }

    const stickyNote = await StickyNote.create({
      user: req.user._id,
      content,
      color: normalizeColor(color) || "yellow",
    });

    const { __v, ...note } = stickyNote.toObject();
    res.status(201).json({ ...note, user: authorOf(req) });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update sticky note
// @route   PUT /api/stickynotes/:id
// @access  Private
const updateStickyNote = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Sticky note not found" });
    }

    // Only content/colour are editable — never the owner, timestamps or _id
    const updates = {};
    if (req.body.content !== undefined) {
      if (typeof req.body.content !== "string") {
        return res.status(400).json({ message: "Invalid content" });
      }
      updates.content = req.body.content;
    }
    if (req.body.color !== undefined) {
      if (!StickyNote.COLOR_RE.test(req.body.color)) {
        return res.status(400).json({ message: "Invalid sticky note color" });
      }
      updates.color = normalizeColor(req.body.color);
    }

    // Ownership check and update in one query
    const updatedStickyNote = await StickyNote.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: updates },
      { returnDocument: "after" }
    )
      .select("-__v")
      .lean();

    if (!updatedStickyNote) {
      return res.status(404).json({ message: "Sticky note not found" });
    }

    res.status(200).json({ ...updatedStickyNote, user: authorOf(req) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete sticky note
// @route   DELETE /api/stickynotes/:id
// @access  Private
const deleteStickyNote = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Sticky note not found" });
    }

    const deleted = await StickyNote.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    })
      .select("_id")
      .lean();

    if (!deleted) {
      return res.status(404).json({ message: "Sticky note not found" });
    }

    res.status(200).json({ id: req.params.id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getStickyNotes,
  createStickyNote,
  updateStickyNote,
  deleteStickyNote,
};
