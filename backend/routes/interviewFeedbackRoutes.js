const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/auth");
const c = require("../controllers/interviewFeedbackController");
const { broadcastOnWrite } = require("../utils/hrRealtime");

const router = express.Router();

// Public: candidate scans the feedback QR and submits (no login)
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100, // many candidates can share one office/venue Wi-Fi (same IP)
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many submissions. Please try again later." },
});
router.post("/public", publicLimiter, c.publicSubmit);

router.use(protect);
router.use(c.authorize);
router.use(broadcastOnWrite("feedback"));
router.get("/", c.list);
router.delete("/:id", c.remove);

module.exports = router;
