const express = require("express");
const { protect } = require("../middleware/auth");
const { errorLog, escalations, qcReviews, getMeta, getReports, isQualityAdmin } = require("../controllers/qualityController");

const router = express.Router();

// Quality module: Admin, Operation Manager and Social Media (Executive / Manager / Head).
// Non-admins only ever see the records they created (enforced in the controller).
const allowQuality = (req, res, next) => {
  const role = (req.user?.role || "").toLowerCase();
  const dept = (req.user?.department || "").toLowerCase();
  const allowed =
    isQualityAdmin(req.user) ||
    ["socialmediamanager", "socialmediahead"].includes(role) ||
    dept.includes("social media");
  if (!allowed) {
    return res.status(403).json({ success: false, message: "Not authorized to access Quality module" });
  }
  next();
};

router.use(protect, allowQuality);

router.get("/meta", getMeta);
router.get("/reports", getReports);

const mount = (path, crud) => {
  router.route(path).get(crud.list).post(crud.create);
  router.route(`${path}/:id`).put(crud.update).patch(crud.update).delete(crud.remove);
};

mount("/errors", errorLog);
mount("/escalations", escalations);
mount("/qc-reviews", qcReviews);

module.exports = router;
