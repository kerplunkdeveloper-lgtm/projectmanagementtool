// Project workspace aggregates, project updates and notification settings.
const Task = require("../models/Task");
const SeoProject = require("../models/SeoProject");
const SeoIssue = require("../models/SeoIssue");
const SeoGoal = require("../models/SeoGoal");
const SeoKeyword = require("../models/SeoKeyword");
const SeoReport = require("../models/SeoReport");
const { SeoKpiConfig } = SeoReport;
const SeoNotificationSetting = require("../models/SeoNotificationSetting");
const { SeoMetricSnapshot } = require("../models/SeoIntegration");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const metrics = require("../utils/seoMetrics");
const notify = require("../utils/seoNotify");
const seo = require("./seoController");
const perf = require("./seoPerformanceController");
const rc = require("./seoReportController");

const { projectScope, fail, isId, str, istDate } = seo.helpers;
const isAdmin = (u) => (u?.role || "").toLowerCase() === "admin";

const loadProject = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid project id"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] })
    .populate({ path: "client", select: "companyName" });
  if (!project) return fail(res, 404, "SEO project not found"), null;
  return project;
};

// GET /api/seo/projects/:id/workspace — everything the workspace Overview tab shows
exports.getWorkspace = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const today = istDate();
    const now = new Date();
    const closed = ["Completed", "Rejected"];

    const [taskAgg, issueAgg, keywordRows, goals, snaps, reportsLast] = await Promise.all([
      Task.aggregate([
        { $match: { "seo.project": project._id } },
        {
          $group: {
            _id: null,
            open: { $sum: { $cond: [{ $in: ["$status", closed] }, 0, 1] } },
            overdue: { $sum: { $cond: [{ $and: [{ $not: [{ $in: ["$status", closed] }] }, { $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] }, 1, 0] } },
            review: { $sum: { $cond: [{ $eq: ["$status", "In Review"] }, 1, 0] } },
            unassigned: { $sum: { $cond: [{ $and: [{ $eq: ["$assignedTo", null] }, { $not: [{ $in: ["$status", closed] }] }] }, 1, 0] } },
            blocked: { $sum: { $cond: [{ $eq: ["$status", "Blocked"] }, 1, 0] } },
          },
        },
      ]),
      SeoIssue.aggregate([{ $match: { project: project._id, isOpen: true } }, { $group: { _id: "$severity", n: { $sum: 1 } } }]),
      SeoKeyword.find({ project: project._id, isActive: true }).select("currentPosition lastChecked").lean(),
      SeoGoal.find({ project: project._id, status: "Active" }).select("title deadline periodKey").lean(),
      SeoMetricSnapshot.find({ project: project._id }).sort({ periodKey: -1 }).limit(24).lean(),
      SeoReport.findOne({ project: project._id, periodKey: metrics.previousPeriodKey(today.slice(0, 7)) }).select("status").lean(),
    ]);

    const t = taskAgg[0] || { open: 0, overdue: 0, review: 0, unassigned: 0, blocked: 0 };
    const issueCount = (sev) => issueAgg.filter((g) => !sev || g._id === sev).reduce((a, g) => a + g.n, 0);

    // Commitment progress for the current cycle (verified work only)
    let commitment = null;
    if (project.executionCycle !== "None") {
      const key = planner.cycleKeyFor(project, today);
      const win = planner.cycleWindow(key, project);
      const cm = require("./seoCommitmentController");
      const SeoCommitment = require("../models/SeoCommitment");
      const list = win ? await SeoCommitment.find({ project: project._id, status: "Approved" }).lean() : [];
      if (list.length) {
        const stats = await cm.computeStats(list, key, win, await cm.loadCalendar(win));
        const tot = Object.values(stats).reduce((a, s) => ({ committed: a.committed + s.committed, verified: a.verified + s.verified, overdue: a.overdue + s.overdue }), { committed: 0, verified: 0, overdue: 0 });
        commitment = { label: win.label, cycleKey: key, ...tot, percent: tot.committed ? Math.round((tot.verified / tot.committed) * 100) : null, endsOn: win.end };
      }
    }

    // Latest month that actually has figures
    const periods = [...new Set(snaps.map((s) => s.periodKey))];
    let organic = null;
    for (const k of periods) {
      const merged = perf.mergeSnapshots(snaps.filter((s) => s.periodKey === k));
      if (Object.keys(merged).length) {
        organic = { periodKey: k, label: metrics.periodWindow(k).label, values: Object.fromEntries(cfg.METRIC_FIELDS.filter((f) => merged[f.key]).map((f) => [f.key, { label: f.label, value: merged[f.key].value, source: merged[f.key].source, decimals: !!f.decimals }])) };
        break;
      }
    }

    // Milestones: real dates only — goal deadlines, report due, cycle end, project end
    const milestones = [];
    goals.filter((g) => g.deadline).forEach((g) => milestones.push({ type: "Goal deadline", label: g.title, date: g.deadline, link: { page: "goals" } }));
    if (!reportsLast || !["Approved", "In Review"].includes(reportsLast.status)) {
      const lastKey = metrics.previousPeriodKey(today.slice(0, 7));
      const conf = await SeoKpiConfig.findOne({ key: "global" }).select("reportDueDay").lean();
      milestones.push({ type: "Report due", label: `${metrics.periodWindow(lastKey).label} report (${reportsLast?.status || "not started"})`, date: rc.reportDueDate(lastKey, conf?.reportDueDay || cfg.REPORT_DUE_DAY), link: { page: "reports", period: lastKey } });
    }
    if (commitment) milestones.push({ type: "Cycle ends", label: commitment.label, date: planner.endOfIstDay(commitment.endsOn), link: { page: "commitments" } });
    (project.milestones || []).filter((m) => m.status === "Pending").forEach((m) => milestones.push({ type: "Milestone", label: m.title, date: m.dueDate, link: null }));
    if (project.endDate) milestones.push({ type: "Project end", label: project.name, date: project.endDate, link: null });
    const horizon = Date.now() + 60 * 86400000;
    const upcoming = milestones.filter((m) => new Date(m.date).getTime() <= horizon).map((m) => ({ ...m, overdue: new Date(m.date) < now })).sort((a, b) => new Date(a.date) - new Date(b.date));

    const alerts = (await rc.buildAlerts(req, [project.toObject()])).filter((a) => a.projectId && String(a.projectId) === String(project._id));

    const ranked = keywordRows.filter((k) => k.currentPosition != null);
    res.json({
      success: true,
      data: {
        tasks: { open: t.open, overdue: t.overdue, awaitingReview: t.review, unassigned: t.unassigned, blocked: t.blocked || 0 },
        issues: { open: issueCount(), critical: issueCount("Critical") },
        commitment,
        organic,
        keywords: { tracked: keywordRows.length, ranking: ranked.length, top10: ranked.filter((k) => k.currentPosition <= 10).length, notChecked: keywordRows.filter((k) => !k.lastChecked).length },
        milestones: upcoming,
        alerts,
        activeGoals: goals.length,
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// POST /api/seo/projects/:id/updates   { text } — a manual note on the project timeline
exports.postUpdate = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const text = str(req.body.text);
    if (text.length < 3) return fail(res, 400, "Write the update first");
    project.activity.push({ action: "update", detail: text.slice(0, 1000), user: req.user._id });
    await project.save();
    res.status(201).json({ success: true });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// ───────────────────────── Notification settings ─────────────────────────
const settingsPayload = async () => {
  const s = await notify.getSettings({ fresh: true });
  return {
    events: Object.fromEntries(cfg.NOTIFICATION_EVENTS.map((e) => [e.key, s.events[e.key] !== false])),
    dueSoonDays: s.dueSoonDays,
    runHour: s.runHour,
    awaitingReviewHours: s.awaitingReviewHours,
    declinePct: s.declinePct,
    lastRunAt: s.lastRunAt,
    lastRunSummary: s.lastRunSummary,
  };
};

// GET /api/seo/notification-settings
exports.getNotificationSettings = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can view notification settings");
    res.json({ success: true, data: { settings: await settingsPayload(), catalogue: cfg.NOTIFICATION_EVENTS, canRun: isAdmin(req.user) } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

const intIn = (v, lo, hi, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw Object.assign(new Error(`${label} must be a whole number from ${lo} to ${hi}`), { status: 400 });
  return n;
};

// PUT /api/seo/notification-settings
exports.saveNotificationSettings = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can change notification settings");
    const b = req.body || {};
    const events = {};
    for (const e of cfg.NOTIFICATION_EVENTS) if (b.events && e.key in b.events) events[e.key] = b.events[e.key] !== false;
    const doc = {
      events,
      dueSoonDays: intIn(b.dueSoonDays, 0, 7, "Deadline reminder days"),
      runHour: intIn(b.runHour, 0, 23, "Daily check hour"),
      awaitingReviewHours: intIn(b.awaitingReviewHours, 0, 168, "Verification reminder hours"),
      declinePct: intIn(b.declinePct, 5, 90, "Decline threshold"),
      updatedBy: req.user._id,
    };
    await SeoNotificationSetting.findOneAndUpdate({ key: "global" }, { $set: doc }, { upsert: true });
    notify.invalidate();
    res.json({ success: true, data: { settings: await settingsPayload() } });
  } catch (e) {
    fail(res, e.status || 500, e.message);
  }
};

// POST /api/seo/notification-settings/run   { dryRun } — admin only. dryRun (default) sends nothing.
exports.runNotificationsNow = async (req, res) => {
  try {
    if (!isAdmin(req.user)) return fail(res, 403, "Only administrators can run the alert check manually");
    const dryRun = req.body?.dryRun !== false;
    const { runDailyCheck } = require("../utils/seoNotificationScheduler");
    const result = await runDailyCheck({ app: req.app, dryRun });
    res.json({ success: true, data: result });
  } catch (e) {
    fail(res, 500, e.message);
  }
};
