const express = require("express");
const { protect } = require("../middleware/auth");
const c = require("../controllers/resourceController");
const f = require("../controllers/resourceFinanceController");
const upload = require("../middleware/seoUpload"); // same safe file types and size limit

const router = express.Router();

// Every signed-in employee may raise requests; finer rules are enforced in the controller.
// The shared authorize() is deliberately not used: it would give operation managers approval rights.
router.use(protect);

router.get("/meta", c.getMeta);
router.route("/settings").get(c.getSettingsForAdmin).put(c.saveSettings);
router.route("/requests").get(c.listRequests).post(upload.single("attachment"), c.createRequest);
// Before "/requests/:id" so these words are not read as ids
router.get("/requests/export", c.exportRequests);
router.get("/requests/overview", c.getOverview);
router.get("/requests/pending", f.pendingForMe);
router.post("/requests/import", c.importRequests);
router.route("/requests/:id").get(c.getRequest).put(c.updateRequest).delete(c.deleteRequest);
router.get("/requests/:id/attachments/:attachmentId", c.getAttachment);
router.post("/requests/:id/review", c.reviewRequest);
router.post("/requests/:id/quotations", f.addQuotation);
router.post("/requests/:id/submit-spend", f.submitForApproval);
router.post("/requests/:id/decide-spend", f.decideSpend);
router.post("/requests/:id/respond", c.respondRequest);
router.post("/requests/:id/cancel", c.cancelRequest);

module.exports = router;
