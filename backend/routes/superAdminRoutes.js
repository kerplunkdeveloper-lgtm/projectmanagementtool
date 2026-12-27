const express = require("express");
const { protectSuperAdmin } = require("../middleware/auth");
const c = require("../controllers/superAdminController");

const router = express.Router();
router.use(protectSuperAdmin);

router.get("/overview", c.getOverview);
router.get("/organizations", c.listOrganizations);
router.post("/organizations", c.createOrganization);
router.get("/organizations/:id", c.getOrganization);
router.put("/organizations/:id", c.updateOrganization);
router.put("/organizations/:id/status", c.setStatus);
router.get("/users", c.listUsers);
router.get("/system", c.getSystem);
router.put("/password", c.changePassword);

module.exports = router;
