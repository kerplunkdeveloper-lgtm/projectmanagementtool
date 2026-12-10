const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/auth");
const chatUpload = require("../middleware/chatUpload");
const c = require("../controllers/candidateController");
const { broadcastOnWrite } = require("../utils/hrRealtime");

const router = express.Router();

// Public: candidate scans the QR code and fills the basic form (no login)
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many submissions. Please try again later." },
});
router.post("/public/apply", publicLimiter, c.publicApply);

// Everything below needs login + HR / Admin / Operation Manager
router.use(protect);
router.use(c.authorize);
router.use(broadcastOnWrite("candidate"));

router.get("/summary", c.getSummary);
router.get("/check-duplicate", c.checkDuplicate);
router.get("/export", c.exportCandidates);
router.post("/import", c.importCandidates);

router.route("/").get(c.getCandidates).post(c.createCandidate);
router.route("/:id").get(c.getCandidate).put(c.updateCandidate).delete(c.deleteCandidate);

router.patch("/:id/status", c.updateStatus);
router.post("/:id/interviews", c.addInterview);
router.post("/:id/notes", c.addNote);
router.post("/:id/applications", c.addApplication);
router.post("/:id/documents", chatUpload.single("file"), c.uploadDocument);
router.delete("/:id/documents/:docId", c.deleteDocument);
router.post("/:id/convert", c.convertToEmployee);

module.exports = router;
