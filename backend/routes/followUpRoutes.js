const express = require("express");
const { protect } = require("../middleware/auth");
const {
  getFollowUps,
  createFollowUp,
  updateFollowUp,
  completeFollowUp,
  reopenFollowUp,
  deleteFollowUp,
} = require("../controllers/followUpController");

const router = express.Router();

router.use(protect);

router.route("/").get(getFollowUps).post(createFollowUp);
router.post("/:id/complete", completeFollowUp);
router.post("/:id/reopen", reopenFollowUp);
router.route("/:id").put(updateFollowUp).patch(updateFollowUp).delete(deleteFollowUp);

module.exports = router;
