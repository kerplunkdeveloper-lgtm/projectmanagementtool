const mongoose = require("mongoose");
const Announcement = require("../models/Announcement");
const User = require("../models/User");

const ALLOWED_ROLES = ["admin", "operationmanager", "operation manager", "humanresource", "hr"];

const canAnnounce = (user) => ALLOWED_ROLES.includes(String(user?.role || "").toLowerCase());

const ACTIVE_FILTER = {
  employmentStatus: { $ne: "relieved" },
  accountStatus: { $ne: "inactive" },
};

// Popup payload (what a recipient sees)
const toPayload = (a) => ({
  _id: a._id,
  message: a.message,
  senderId: String(a.sender?._id || a.sender),
  senderName: a.senderName,
  senderRole: a.senderRole,
  senderDesignation: a.senderDesignation,
  audience: a.audience || "all",
  status: a.status || "sent",
  scheduledFor: a.scheduledFor || null,
  // effective delivery time (falls back to creation time for older records)
  createdAt: a.sentAt || a.createdAt,
});

// Deliver a stored announcement to its audience through the socket layer
const broadcast = (io, doc) => {
  if (!io) return;
  const payload = toPayload(doc);
  if ((doc.audience || "all") === "all") io.emit("new_announcement", payload);
  else (doc.recipients || []).forEach((id) => io.to(String(id)).emit("new_announcement", payload));
};
exports.broadcast = broadcast;

// Send every announcement whose scheduled time has arrived (atomic: once only)
exports.dispatchDueAnnouncements = async (io) => {
  for (let i = 0; i < 50; i += 1) {
    const doc = await Announcement.findOneAndUpdate(
      { status: "scheduled", scheduledFor: { $lte: new Date() } },
      { $set: { status: "sent", sentAt: new Date() } },
      { sort: { scheduledFor: 1 }, new: true },
    );
    if (!doc) break;
    broadcast(io, doc);
    if (io) io.emit("announcement_list_changed", {});
  }
};

// @route POST /api/announcements  (admin / operation manager / HR)
// body: { message, audience: "all" | "selected", recipients: [userId] }
exports.createAnnouncement = async (req, res) => {
  try {
    if (!canAnnounce(req.user)) {
      return res.status(403).json({ message: "Not allowed to send announcements" });
    }
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ message: "Message is required" });
    if (message.length > 2000) {
      return res.status(400).json({ message: "Message is too long (max 2000 characters)" });
    }

    const audience = req.body?.audience === "selected" ? "selected" : "all";
    let recipients = [];
    if (audience === "selected") {
      const ids = [...new Set((req.body?.recipients || []).map(String))].filter(
        (id) => mongoose.isValidObjectId(id) && id !== String(req.user._id),
      );
      if (!ids.length) {
        return res.status(400).json({ message: "Select at least one user" });
      }
      const found = await User.find({ _id: { $in: ids }, ...ACTIVE_FILTER }).select("_id").lean();
      recipients = found.map((u) => u._id);
      if (!recipients.length) {
        return res.status(400).json({ message: "No valid users selected" });
      }
    }

    let scheduledFor = null;
    if (req.body?.scheduledFor) {
      scheduledFor = new Date(req.body.scheduledFor);
      if (Number.isNaN(scheduledFor.getTime())) {
        return res.status(400).json({ message: "Invalid schedule date/time" });
      }
      if (scheduledFor.getTime() <= Date.now() + 15 * 1000) {
        return res.status(400).json({ message: "Schedule time must be in the future" });
      }
    }

    const doc = await Announcement.create({
      status: scheduledFor ? "scheduled" : "sent",
      scheduledFor,
      sentAt: scheduledFor ? null : new Date(),
      message,
      sender: req.user._id,
      senderName: req.user.name || "Unknown",
      senderRole: req.user.role || "",
      senderDesignation: req.user.designation || req.user.department || "",
      audience,
      recipients,
    });

    if (!scheduledFor) broadcast(req.app.get("io"), doc);

    res.status(201).json(toPayload(doc));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @route GET /api/announcements
// Announcers: full history with watched / pending lists.
// Everyone else: only unacknowledged announcements addressed to them.
exports.getAnnouncements = async (req, res) => {
  try {
    const me = String(req.user._id);
    const limit = Math.min(parseInt(req.query.limit, 10) || 30, 100);
    const since = parseInt(req.query.sinceHours, 10);
    const filter = {};
    if (since > 0) {
      const from = new Date(Date.now() - since * 3600 * 1000);
      filter.$and = [
        { $or: [{ sentAt: { $gte: from } }, { sentAt: null, createdAt: { $gte: from } }] },
      ];
    }

    // Read-only history for a recipient: everything addressed to me, with my own status
    if (req.query.history === "true") {
      const list = await Announcement.find({
        ...filter,
        status: { $ne: "scheduled" },
        sender: { $ne: req.user._id },
        $or: [{ audience: "all" }, { audience: { $exists: false } }, { recipients: req.user._id }],
      })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      return res.json(
        list.map((a) => {
          const mine = (a.acknowledgedBy || []).find((x) => String(x.user) === me);
          return { ...toPayload(a), acknowledged: !!mine, acknowledgedAt: mine?.at || null };
        }),
      );
    }

    if (req.query.mine === "true" || !canAnnounce(req.user)) {
      const list = await Announcement.find({
        ...filter,
        status: { $ne: "scheduled" },
        sender: { $ne: req.user._id },
        $or: [{ audience: "all" }, { audience: { $exists: false } }, { recipients: req.user._id }],
        "acknowledgedBy.user": { $ne: req.user._id },
      })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      return res.json(list.map(toPayload));
    }

    const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);
    const list = await Announcement.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // Lightweight summary (counts only). Full per-user table: GET /:id/status
    const activeCount = await User.countDocuments(ACTIVE_FILTER);
    const senderIds = [...new Set(list.map((a) => String(a.sender)))];
    const activeSenders = new Set(
      (await User.find({ _id: { $in: senderIds }, ...ACTIVE_FILTER }).select("_id").lean()).map(
        (u) => String(u._id),
      ),
    );

    res.json(
      list.map((a) => {
        const audience = a.audience || "all";
        const total =
          audience === "all"
            ? Math.max(activeCount - (activeSenders.has(String(a.sender)) ? 1 : 0), 0)
            : (a.recipients || []).length;
        const scheduled = a.status === "scheduled";
        const watchedCount = scheduled ? 0 : Math.min((a.acknowledgedBy || []).length, total);
        return {
          ...toPayload(a),
          youSent: String(a.sender) === me,
          total,
          watchedCount,
          pendingCount: scheduled ? 0 : total - watchedCount,
        };
      }),
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @route POST /api/announcements/:id/ack  ("I watched")
exports.acknowledgeAnnouncement = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid id" });
    }
    // Only a delivered announcement that was addressed to this user can be acknowledged
    const res2 = await Announcement.updateOne(
      {
        _id: req.params.id,
        status: { $ne: "scheduled" },
        sender: { $ne: req.user._id },
        $or: [{ audience: "all" }, { audience: { $exists: false } }, { recipients: req.user._id }],
        "acknowledgedBy.user": { $ne: req.user._id },
      },
      { $push: { acknowledgedBy: { user: req.user._id, at: new Date() } } },
    );
    const io = req.app.get("io");
    if (io && res2.modifiedCount > 0) io.emit("announcement_acknowledged", { _id: req.params.id });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @route DELETE /api/announcements/:id  (sender or admin)
exports.deleteAnnouncement = async (req, res) => {
  try {
    if (!canAnnounce(req.user)) {
      return res.status(403).json({ message: "Not allowed" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid id" });
    }
    const doc = await Announcement.findById(req.params.id).select("sender").lean();
    if (!doc) return res.status(404).json({ message: "Announcement not found" });
    const isOwner = String(doc.sender) === String(req.user._id);
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ message: "You can only delete your own announcements" });
    }
    await Announcement.deleteOne({ _id: doc._id });
    const io = req.app.get("io");
    if (io) io.emit("announcement_deleted", { _id: String(doc._id) });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @route GET /api/announcements/:id/status  (announcers: per-user watched / pending)
exports.getAnnouncementStatus = async (req, res) => {
  try {
    if (!canAnnounce(req.user)) return res.status(403).json({ message: "Not allowed" });
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid id" });
    }
    const a = await Announcement.findById(req.params.id).lean();
    if (!a) return res.status(404).json({ message: "Announcement not found" });

    const audience = a.audience || "all";
    const fields = "name role department designation";
    let targetUsers;
    if (audience === "all") {
      targetUsers = await User.find({ ...ACTIVE_FILTER, _id: { $ne: a.sender } }).select(fields).lean();
    } else {
      targetUsers = await User.find({ _id: { $in: a.recipients || [] } }).select(fields).lean();
    }
    const ackAt = new Map((a.acknowledgedBy || []).map((x) => [String(x.user), x.at]));
    const brief = (u) => ({
      _id: String(u._id),
      name: u.name,
      role: u.role,
      department: u.department || "",
    });
    const watched = targetUsers
      .filter((u) => ackAt.has(String(u._id)))
      .map((u) => ({ ...brief(u), at: ackAt.get(String(u._id)) }))
      .sort((x, y) => new Date(x.at) - new Date(y.at));
    const pending = targetUsers.filter((u) => !ackAt.has(String(u._id))).map(brief);
    res.json({ _id: String(a._id), total: targetUsers.length, watched, pending });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
