const express = require("express");
const { protect } = require("../middleware/auth");
const c = require("../controllers/seoController");
const cm = require("../controllers/seoCommitmentController");
const wf = require("../controllers/seoWorkflowController");
const pf = require("../controllers/seoPerformanceController");
const rp = require("../controllers/seoReportController");
const ws = require("../controllers/seoWorkspaceController");
const ex = require("../controllers/seoTaskExtrasController");
const tp = require("../controllers/seoTemplateController");
const vw = require("../controllers/seoViewController");
const seoUpload = require("../middleware/seoUpload");

const router = express.Router();

// SEO module: Admin, Operation Manager and SEO department only.
// Finer rules (lead vs specialist, project membership) are enforced in the controllers
// and in every query scope — not just in the UI.
const allowSeo = (req, res, next) => {
  if (c.isAdminOrOm(req.user) || c.isSeoDept(req.user)) return next();
  return res.status(403).json({ success: false, message: "Not authorized to access the SEO module" });
};

router.use(protect, allowSeo);

router.get("/meta", c.getMeta);
router.get("/overview", c.getOverview);
router.get("/eligible-clients", c.getEligibleClients);

router.route("/projects").get(c.listProjects).post(c.createProject);
router.route("/projects/:id").get(c.getProject).put(c.updateProject).delete(c.deleteProject);
router.patch("/projects/:id/checklist/:itemId", c.updateChecklistItem);

// Commitments & monthly plan
router.route("/projects/:id/commitments").get(cm.listCommitments).post(cm.createCommitment);
router.post("/projects/:id/commitments/from-template", cm.importFromTemplate);
router.get("/projects/:id/plan", cm.previewPlan);
router.post("/projects/:id/plan/generate", cm.generatePlan);
router.put("/commitments/:id", cm.updateCommitment);
router.post("/commitments/:id/status", cm.setCommitmentStatus);

router.route("/tasks").get(c.listTasks).post(c.createTask);
router.route("/tasks/:id").put(c.updateTask).delete(c.deleteTask);
router.post("/tasks/bulk", ex.bulkCreate);
router.post("/tasks/recurring", ex.createRecurring);
router.post("/tasks/:id/attachments", seoUpload.single("file"), ex.addAttachment);
router.delete("/tasks/:id/attachments/:attId", ex.deleteAttachment);
router.put("/tasks/:id/qc-reviewer", ex.setQcReviewer);
router.put("/tasks/:id/dependencies", ex.setDependencies);
router.post("/tasks/:id/claim", c.claimTask);
router.put("/tasks/:id/assign", c.assignTask);
router.post("/tasks/:id/carry-forward", cm.carryForward);
router.post("/tasks/:id/submit", wf.submitTask);
router.post("/tasks/:id/review", wf.reviewTask);

// Technical issues
router.route("/issues").get(wf.listIssues).post(wf.createIssue);
router.put("/issues/:id", wf.updateIssue);
router.post("/issues/:id/status", wf.setIssueStatus);
router.post("/issues/:id/task", wf.createIssueTask);

// Daily work schedule
router.get("/schedule", wf.getSchedule);
router.post("/schedule/toggle", wf.toggleScheduleItem);
router.get("/schedule/template", wf.getScheduleTemplate);
router.put("/schedule/template", wf.updateScheduleTemplate);
router.get("/schedule/team", wf.teamSchedule);

// Keyword tracking
router.route("/projects/:id/keywords").get(pf.listKeywords).post(pf.createKeyword);
router.post("/projects/:id/keywords/import", pf.importKeywords);
router.put("/keywords/:id", pf.updateKeyword);
router.post("/keywords/:id/check", pf.recordCheck);
router.get("/keywords/:id/history", pf.keywordHistory);
router.post("/keywords/:id/archive", pf.setKeywordActive(false));
router.post("/keywords/:id/restore", pf.setKeywordActive(true));

// Goals & targets
router.route("/projects/:id/goals").get(pf.listGoals).post(pf.createGoal);
router.route("/goals/:id").put(pf.updateGoal).delete(pf.deleteGoal);
router.post("/goals/:id/actual", pf.recordGoalActual);

// Integrations & performance figures
router.get("/projects/:id/integrations", pf.listIntegrations);
router.post("/projects/:id/integrations/pagespeed/sync", pf.syncPageSpeed);
router.put("/projects/:id/integrations/:provider", pf.mapIntegration);
router.get("/projects/:id/metrics", pf.listMetrics);
router.put("/projects/:id/metrics/:periodKey", pf.saveMetrics);

// Monthly reports
router.get("/reports", rp.listReports);
router.route("/projects/:id/reports/:periodKey").get(rp.getReport).put(rp.saveReport);
router.post("/projects/:id/reports/:periodKey/submit", rp.submitReport);
router.post("/projects/:id/reports/:periodKey/review", rp.reviewReport);
router.get("/projects/:id/reports/:periodKey/export", rp.exportReport);

// Employee KPI, exemptions, overview performance
router.get("/kpi", rp.getKpi);
router.put("/kpi/config", rp.saveKpiConfig);
router.post("/tasks/:id/exemption", rp.setExemption);
router.get("/performance-overview", rp.getPerformanceOverview);

// Project workspace, updates, notification settings
router.route("/categories").get(tp.getCategories).put(tp.saveCategories);
router.route("/views").get(vw.listViews).post(vw.saveView);
router.delete("/views/:id", vw.deleteView);

router.route("/templates").get(tp.listTemplates).post(tp.createTemplate);
router.put("/templates/:key", tp.updateTemplate);
router.post("/templates/:key/duplicate", tp.duplicateTemplate);
router.post("/templates/:key/active", tp.setTemplateActive);

router.get("/projects/:id/workspace", ws.getWorkspace);
router.route("/projects/:id/milestones").get(ex.listMilestones).post(ex.addMilestone);
router.route("/projects/:id/milestones/:mid").put(ex.updateMilestone).delete(ex.deleteMilestone);
router.post("/projects/:id/updates", ws.postUpdate);
router.route("/notification-settings").get(ws.getNotificationSettings).put(ws.saveNotificationSettings);
router.post("/notification-settings/run", ws.runNotificationsNow);

module.exports = router;
