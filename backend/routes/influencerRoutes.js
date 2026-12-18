const express = require("express");
const router = express.Router();
const { importInfluencers, getClientNames, getSmUsers, getInfluencers, createInfluencer, updateInfluencer, deleteInfluencer, getRemarks, addRemark, deleteRemark, getCounts } = require("../controllers/influencerController");
const { protect } = require("../middleware/auth");

router.use(protect);
// Influencer Data: admin, operation managers and the whole Social Media team (managers + executives)
const isSocialMediaTeam = (u) => !!u && (u.role === "socialmediamanager" || /social media|smm/i.test(u.department || ""));
router.use((req, res, next) => {
  if (["admin", "operationmanager", "operation manager"].includes(req.user?.role) || isSocialMediaTeam(req.user)) return next();
  return res.status(403).json({ success: false, message: "Not authorized to access influencer data" });
});

router.get("/clients", getClientNames);
router.get("/sm-users", getSmUsers);
router.get("/counts", getCounts);
router.post("/import", importInfluencers);
router.route("/").get(getInfluencers).post(createInfluencer);
router.route("/:id/remarks").get(getRemarks).post(addRemark);
router.delete("/:id/remarks/:remarkId", deleteRemark);
router.route("/:id").put(updateInfluencer).delete(deleteInfluencer);

module.exports = router;
