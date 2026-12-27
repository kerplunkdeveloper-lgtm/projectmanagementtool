const express = require("express");
const { protectSuperAdmin } = require("../middleware/auth");
const c = require("../controllers/organizationController");

const router = express.Router();
router.use(protectSuperAdmin);
router.get("/organizations", c.listOrganizations);
router.put("/organizations/:id/status", c.setStatus);

module.exports = router;
