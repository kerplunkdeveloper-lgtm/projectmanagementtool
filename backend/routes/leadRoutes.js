const express = require("express");
const { protect } = require("../middleware/auth");
const {
  getLeads,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  importLeads,
  getClientOptions,
} = require("../controllers/leadController");

const router = express.Router();

router.use(protect);

router.get("/client-options", getClientOptions);
router.post("/import", importLeads);
router.post("/bulk-delete", bulkDeleteLeads);

router.route("/").get(getLeads).post(createLead);
router.route("/:id").put(updateLead).patch(updateLead).delete(deleteLead);

module.exports = router;
