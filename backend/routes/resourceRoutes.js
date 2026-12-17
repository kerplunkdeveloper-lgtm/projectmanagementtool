const express = require("express");
const { protect } = require("../middleware/auth");
const c = require("../controllers/resourceController");
const f = require("../controllers/resourceFinanceController");
const p = require("../controllers/resourceProcurementController");
const budget = require("../controllers/resourceBudgetController");
const a = require("../controllers/resourceAssetController");
const s = require("../controllers/resourceSubscriptionController");
const reports = require("../controllers/resourceReportController");
const quick = require("../controllers/resourceQuickController");
const x = require("../controllers/resourceExtrasController");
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
router.get("/requests/similar", x.similar);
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
router.post("/requests/:id/quick-update", quick.update);

for (const name of ["schedule", "order", "deliver", "invoice", "pay", "acknowledge", "close", "deliveryDate", "estimate"]) {
  router.post(`/requests/:id/${name}`, p[name]);
}

router.route("/budget").get(budget.get).put(budget.save);

router.route("/assets").get(a.list).post(a.create);
router.route("/assets/:id").get(a.get).put(a.update);
router.post("/assets/:id/move", a.move);
router.post("/assets/:id/acknowledge", a.acknowledge);
router.post("/assets/:id/issue", a.reportIssue);
router.post("/assets/:id/repair", a.updateRepair);
router.post("/requests/:id/allocate", a.allocateToRequest);
router.post("/requests/:id/register-assets", a.registerFromRequest);

router.route("/subscriptions").get(s.list).post(s.create);
router.put("/subscriptions/:id", s.update);
router.post("/subscriptions/:id/renew", s.renew);
router.get("/alerts/mine", reports.myAlerts);
router.post("/alerts/read", reports.readAlerts);
router.get("/alerts", reports.getAlerts);
router.post("/alerts/reviewed", reports.markReviewed);

router.get("/dashboard", x.getDashboard);
router.get("/dashboard/spending", x.getSpending);
router.post("/requests/:id/invoice-file", upload.single("attachment"), x.uploadInvoice);
router.post("/assets/:id/verify", x.verifyAsset);

router.post("/requests/:id/verify-invoice", x.verifyInvoice);

module.exports = router;
