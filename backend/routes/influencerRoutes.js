const express = require("express");
const router = express.Router();
const { importInfluencers, getClientNames, getSmUsers, getInfluencers, createInfluencer, updateInfluencer, deleteInfluencer } = require("../controllers/influencerController");
const { protect } = require("../middleware/auth");

router.use(protect);
// Influencer Data is for admin and operation managers only
router.use((req, res, next) => {
  if (["admin", "operationmanager", "operation manager"].includes(req.user?.role)) return next();
  return res.status(403).json({ success: false, message: "Not authorized to access influencer data" });
});

router.get("/clients", getClientNames);
router.get("/sm-users", getSmUsers);
router.post("/import", importInfluencers);
router.route("/").get(getInfluencers).post(createInfluencer);
router.route("/:id").put(updateInfluencer).delete(deleteInfluencer);

module.exports = router;
