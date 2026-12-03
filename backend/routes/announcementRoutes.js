const express = require("express");
const router = express.Router();
const {
  createAnnouncement,
  getAnnouncements,
  acknowledgeAnnouncement,
} = require("../controllers/announcementController");
const { protect } = require("../middleware/auth");

router.route("/").get(protect, getAnnouncements).post(protect, createAnnouncement);
router.post("/:id/ack", protect, acknowledgeAnnouncement);

module.exports = router;
