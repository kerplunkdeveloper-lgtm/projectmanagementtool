const express = require("express");
const router = express.Router();
const {
  createAnnouncement,
  getAnnouncements,
  acknowledgeAnnouncement,
  deleteAnnouncement,
  getAnnouncementStatus,
} = require("../controllers/announcementController");
const { protect } = require("../middleware/auth");

router.route("/").get(protect, getAnnouncements).post(protect, createAnnouncement);
router.post("/:id/ack", protect, acknowledgeAnnouncement);
router.get("/:id/status", protect, getAnnouncementStatus);
router.delete("/:id", protect, deleteAnnouncement);

module.exports = router;
