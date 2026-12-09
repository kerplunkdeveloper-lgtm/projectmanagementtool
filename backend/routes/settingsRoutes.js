const express = require("express");
const path = require("path");
const multer = require("multer");
const router = express.Router();
const OfficeSettings = require("../models/OfficeSettings");
const { protect, authorize } = require("../middleware/auth");
const { uploadMedia, deleteMedia } = require("../config/s3");

const AUDIO_EXTS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac", ".webm"]);
const audioUploader = multer({
  storage: multer.diskStorage({}),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }, // 10MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const isAudioMime = Boolean(file.mimetype && file.mimetype.startsWith("audio/"));
    if (isAudioMime || AUDIO_EXTS.has(ext)) {
      return cb(null, true);
    }
    cb(new Error("Only audio files (.mp3, .wav, .ogg, .m4a, .aac) are allowed."));
  },
});

const uploadAudioSingle = (req, res, next) => {
  audioUploader.single("audio")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE"
      ? "Audio file is too large (maximum 10 MB)."
      : err.message || "Audio upload failed.";
    return res.status(400).json({ success: false, message });
  });
};

const defaultSoundsPayload = (doc) => {
  const s = doc?.notificationSounds || {};
  return {
    systemSoundUrl: s.systemSoundUrl || "",
    systemSoundName: s.systemSoundName || "Default Chime",
    messageSoundUrl: s.messageSoundUrl || "",
    messageSoundName: s.messageSoundName || "Default Notification",
    waterSoundUrl: s.waterSoundUrl || "",
    waterSoundName: s.waterSoundName || "Default Water Reminder",
    customLibrary: Array.isArray(s.customLibrary) ? s.customLibrary : [],
  };
};

// GET current settings (protected to all authenticated users)
router.get("/office-hours", protect, async (req, res) => {
  try {
    let settings = await OfficeSettings.findOne({ key: "global" });
    if (!settings) {
      settings = await OfficeSettings.create({ key: "global", startTime: "09:00", endTime: "19:00" });
    }
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put("/office-hours", protect, authorize("admin", "operationmanager"), async (req, res) => {
  const { startTime, endTime, workingDays, breakStartTime, breakEndTime } = req.body;
  try {
    const updateData = {
      startTime,
      endTime,
    };
    if (breakStartTime !== undefined) updateData.breakStartTime = breakStartTime;
    if (breakEndTime !== undefined) updateData.breakEndTime = breakEndTime;
    if (Array.isArray(workingDays)) {
      updateData.workingDays = workingDays.map(Number);
    }
    const settings = await OfficeSettings.findOneAndUpdate(
      { key: "global" },
      updateData,
      { returnDocument: 'after', upsert: true }
    );
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET global notification sounds (all authenticated users so everyone's browser plays the configured sound)
router.get("/notification-sounds", protect, async (req, res) => {
  try {
    let settings = await OfficeSettings.findOne({ key: "global" });
    if (!settings) {
      settings = await OfficeSettings.create({ key: "global", startTime: "09:00", endTime: "19:00" });
    }
    res.json({ success: true, data: defaultSoundsPayload(settings) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT active notification sound selections (Admin & Operation Manager only)
router.put("/notification-sounds", protect, authorize("admin", "operationmanager"), async (req, res) => {
  try {
    const {
      systemSoundUrl,
      systemSoundName,
      messageSoundUrl,
      messageSoundName,
      waterSoundUrl,
      waterSoundName,
    } = req.body || {};

    let settings = await OfficeSettings.findOne({ key: "global" });
    if (!settings) {
      settings = await OfficeSettings.create({ key: "global", startTime: "09:00", endTime: "19:00" });
    }

    const cur = settings.notificationSounds || {};
    if (systemSoundUrl !== undefined) cur.systemSoundUrl = String(systemSoundUrl || "");
    if (systemSoundName !== undefined) cur.systemSoundName = String(systemSoundName || (cur.systemSoundUrl ? "Custom Sound" : "Default Chime"));
    if (messageSoundUrl !== undefined) cur.messageSoundUrl = String(messageSoundUrl || "");
    if (messageSoundName !== undefined) cur.messageSoundName = String(messageSoundName || (cur.messageSoundUrl ? "Custom Sound" : "Default Notification"));
    if (waterSoundUrl !== undefined) cur.waterSoundUrl = String(waterSoundUrl || "");
    if (waterSoundName !== undefined) cur.waterSoundName = String(waterSoundName || (cur.waterSoundUrl ? "Custom Sound" : "Default Water Reminder"));

    settings.notificationSounds = cur;
    await settings.save();

    const payload = defaultSoundsPayload(settings);
    const io = req.app.get("io");
    if (io) {
      io.emit("notification_sounds_updated", payload);
    }
    res.json({ success: true, data: payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST upload a custom notification sound / music file (Admin & Operation Manager only)
router.post("/notification-sounds/upload", protect, authorize("admin", "operationmanager"), uploadAudioSingle, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select an audio file to upload." });
    }

    const uploaded = await uploadMedia(req.file, "notification_sounds");
    const customName = (req.body?.name || "").trim() || path.basename(req.file.originalname, path.extname(req.file.originalname)) || "Custom Sound";
    const target = req.body?.target || ""; // optional: "system" | "message" | "water"

    let settings = await OfficeSettings.findOne({ key: "global" });
    if (!settings) {
      settings = await OfficeSettings.create({ key: "global", startTime: "09:00", endTime: "19:00" });
    }

    const cur = settings.notificationSounds || {};
    const lib = Array.isArray(cur.customLibrary) ? cur.customLibrary : [];
    const entry = {
      name: customName,
      url: uploaded.secure_url,
      key: uploaded.key || "",
      uploadedBy: req.user._id,
      createdAt: new Date(),
    };
    lib.unshift(entry);
    cur.customLibrary = lib;

    if (target === "system") {
      cur.systemSoundUrl = entry.url;
      cur.systemSoundName = entry.name;
    } else if (target === "message") {
      cur.messageSoundUrl = entry.url;
      cur.messageSoundName = entry.name;
    } else if (target === "water") {
      cur.waterSoundUrl = entry.url;
      cur.waterSoundName = entry.name;
    }

    settings.notificationSounds = cur;
    await settings.save();

    const payload = defaultSoundsPayload(settings);
    if (target) {
      const io = req.app.get("io");
      if (io) io.emit("notification_sounds_updated", payload);
    }

    res.status(201).json({ success: true, data: payload, uploaded: entry });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE a custom sound from the library (Admin & Operation Manager only)
router.delete("/notification-sounds/library/:itemId", protect, authorize("admin", "operationmanager"), async (req, res) => {
  try {
    const settings = await OfficeSettings.findOne({ key: "global" });
    if (!settings || !settings.notificationSounds) {
      return res.status(404).json({ success: false, message: "Settings not found." });
    }

    const cur = settings.notificationSounds;
    const lib = Array.isArray(cur.customLibrary) ? cur.customLibrary : [];
    const idx = lib.findIndex((x) => String(x._id) === String(req.params.itemId));
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Sound item not found." });
    }

    const [removed] = lib.splice(idx, 1);
    cur.customLibrary = lib;

    let activeChanged = false;
    if (cur.systemSoundUrl === removed.url) {
      cur.systemSoundUrl = "";
      cur.systemSoundName = "Default Chime";
      activeChanged = true;
    }
    if (cur.messageSoundUrl === removed.url) {
      cur.messageSoundUrl = "";
      cur.messageSoundName = "Default Notification";
      activeChanged = true;
    }
    if (cur.waterSoundUrl === removed.url) {
      cur.waterSoundUrl = "";
      cur.waterSoundName = "Default Water Reminder";
      activeChanged = true;
    }

    settings.notificationSounds = cur;
    await settings.save();

    if (removed.key || removed.url) {
      deleteMedia(removed.key || removed.url).catch(() => {});
    }

    const payload = defaultSoundsPayload(settings);
    if (activeChanged) {
      const io = req.app.get("io");
      if (io) io.emit("notification_sounds_updated", payload);
    }

    res.json({ success: true, data: payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
