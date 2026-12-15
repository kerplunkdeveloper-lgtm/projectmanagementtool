// Monthly SEO reports, employee KPI scoring, alerts and the performance overview.
const Task = require("../models/Task");
const User = require("../models/User");
const Notification = require("../models/Notification");
const QualityErrorLog = require("../models/QualityErrorLog");
const SeoProject = require("../models/SeoProject");
const SeoCommitment = require("../models/SeoCommitment");
const SeoIssue = require("../models/SeoIssue");
const SeoGoal = require("../models/SeoGoal");
const SeoKeyword = require("../models/SeoKeyword");
const { SeoKeywordHistory } = SeoKeyword;
const SeoReport = require("../models/SeoReport");
const { SeoKpiConfig } = SeoReport;
const { SeoMetricSnapshot } = require("../models/SeoIntegration");
const { SeoDailyChecklist } = require("../models/SeoSchedule");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const metrics = require("../utils/seoMetrics");
const seo = require("./seoController");
const perf = require("./seoPerformanceController");
const cm = require("./seoCommitmentController");
const seoNotify = require("../utils/seoNotify");

const { projectScope, fail, isId, str, istDate, SEO_DEPT_REGEX } = seo.helpers;

const isAdmin = (u) => (u?.role || "").toLowerCase() === "admin";
const monthStart = (ymd) => new Date(`${ymd}T00:00:00+05:30`);
const thisMonthKey = () => istDate().slice(0, 7);

const notifyMany = async (req, recipients, message, { event, link } = {}) => {
  const ids = [...new Set(recipients.map(String))];
  for (const recipient of ids) await seoNotify.send({ io: req.app?.get?.("io"), sender: req.user._id, recipient, message, event, link });
};

const leadRecipients = async () => {
  const users = await User.find({
    employmentStatus: { $ne: "relieved" },
    accountStatus: { $ne: "inactive" },
    $or: [
      { role: { $in: ["admin", "operationmanager"] } },
      { $and: [{ department: SEO_DEPT_REGEX }, { department: /lead|head|manager/i }] },
    ],
  }).select("_id").lean();
  return users.map((u) => u._id);
};

// ───────────────────────── Report assembly ─────────────────────────
const lastAtOrBefore = (rows, ms) => {
  let found = null;
  for (const r of rows) {
    if (r.checkedAt.getTime() <= ms) found = r;
    else break;
  }
  return found;
};

const rankSummary = (positions) => {
  const ranked = positions.filter((p) => p != null);
  return {
    tracked: positions.length,
    ranking: ranked.length,
    top3: ranked.filter((p) => p <= 3).length,
    top10: ranked.filter((p) => p <= 10).length,
    avgPosition: ranked.length ? metrics.round1(ranked.reduce((a, p) => a + p, 0) / ranked.length) : null,
  };
};

// Everything below is read from verified records. Nothing is estimated, and figures with no source
// are left out (shown as "No data") rather than defaulted to zero.
const assembleReport = async (project, periodKey) => {
  const win = metrics.periodWindow(periodKey);
  const prevKey = metrics.previousPeriodKey(periodKey);
  const prevWin = metrics.periodWindow(prevKey);
  const startMs = monthStart(win.start).getTime();
  const endDate = planner.endOfIstDay(win.end);
  const endMs = endDate.getTime();
  const prevEndMs = planner.endOfIstDay(prevWin.end).getTime();

  // 1. Commitments for the cycle that contains the report month
  const cycleKey = planner.cycleKeyFor(project, win.start);
  const cycleWin = planner.cycleWindow(cycleKey, project);
  const commitmentList = await SeoCommitment.find({ project: project._id, status: { $ne: "Draft" } }).lean();
  let commitments = { cycleKey, cycleLabel: cycleWin?.label || cycleKey, rows: [], totals: { committed: 0, verified: 0, remaining: 0, overdue: 0 } };
  if (commitmentList.length && cycleWin) {
    const stats = await cm.computeStats(commitmentList, cycleKey, cycleWin, await cm.loadCalendar(cycleWin));
    for (const c of commitmentList) {
      const st = stats[String(c._id)];
      if (!st || (!st.committed && !st.verified && !st.taskCount)) continue;
      commitments.rows.push({ name: c.name, category: c.category, unit: c.unit, status: c.status, committed: st.committed, verified: st.verified, remaining: st.remaining, overdue: st.overdue });
      commitments.totals.committed += st.committed;
      commitments.totals.verified += st.verified;
      commitments.totals.remaining += st.remaining;
      commitments.totals.overdue += st.overdue;
    }
  }

  // 2. Completed (verified) SEO activities in the month
  const done = await Task.find({
    "seo.project": project._id,
    "seo.taskKind": { $ne: "developer" },
    status: "Completed",
    $or: [
      { completedAt: { $gte: new Date(startMs), $lte: endDate } },
      { completedAt: null, updatedAt: { $gte: new Date(startMs), $lte: endDate } },
    ],
  })
    .select("title assignedTo completedAt updatedAt seo.category seo.subcategory seo.plannedQty seo.actualQty seo.completion.affectedUrls seo.targetUrl")
    .populate({ path: "assignedTo", select: "name" })
    .sort({ completedAt: 1 })
    .limit(500)
    .lean();
  const byCategory = {};
  const items = done.map((t) => {
    const qty = t.seo.actualQty != null ? Number(t.seo.actualQty) : Number(t.seo.plannedQty) || 0;
    const cat = t.seo.category || "Other";
    byCategory[cat] = byCategory[cat] || { category: cat, count: 0, qty: 0 };
    byCategory[cat].count += 1;
    byCategory[cat].qty += qty;
    return {
      title: t.title,
      category: cat,
      subcategory: t.seo.subcategory || "",
      qty,
      by: t.assignedTo?.name || "",
      completedAt: t.completedAt || t.updatedAt,
      urls: (t.seo.completion?.affectedUrls || []).slice(0, 5),
    };
  });

  // 3. Keyword performance (exact rank checks only)
  const [kws, hist] = await Promise.all([
    SeoKeyword.find({ project: project._id, isActive: true, createdAt: { $lte: endDate } }).select("keyword group targetUrl location device priority baselinePosition").lean(),
    SeoKeywordHistory.find({ project: project._id, checkedAt: { $lte: endDate } }).select("keyword position checkedAt").sort({ checkedAt: 1 }).lean(),
  ]);
  const histBy = new Map();
  hist.forEach((h) => {
    const k = String(h.keyword);
    if (!histBy.has(k)) histBy.set(k, []);
    histBy.get(k).push(h);
  });
  const rows = [];
  const startPositions = [];
  let notChecked = 0;
  for (const k of kws) {
    const list = histBy.get(String(k._id)) || [];
    const endRow = lastAtOrBefore(list, endMs);
    // Only keywords with a rank check INSIDE the month are reported — an older position is not
    // evidence of where the keyword stood at month end.
    if (!endRow || endRow.checkedAt.getTime() < startMs) { notChecked += 1; continue; }
    const startRow = lastAtOrBefore(list, prevEndMs);
    const startPos = startRow ? startRow.position : k.baselinePosition ?? null;
    if (startRow) startPositions.push(startRow.position);
    rows.push({
      keyword: k.keyword, group: k.group, location: k.location, device: k.device, priority: k.priority, targetUrl: k.targetUrl,
      startPosition: startPos, endPosition: endRow.position,
      change: metrics.positionChange(startPos, endRow.position),
      movement: metrics.movement(startPos, endRow.position, true),
    });
  }
  const keywords = {
    summary: { ...rankSummary(rows.map((r) => r.endPosition)), notChecked },
    previous: startPositions.length ? rankSummary(startPositions) : null,
    improved: rows.filter((r) => r.change > 0).sort((a, b) => b.change - a.change).slice(0, 10),
    declined: rows.filter((r) => r.change < 0).sort((a, b) => a.change - b.change).slice(0, 10),
    newlyRanking: rows.filter((r) => r.movement === "New").slice(0, 10),
    lost: rows.filter((r) => r.movement === "Lost").slice(0, 10),
    counts: {
      improved: rows.filter((r) => r.change > 0).length,
      declined: rows.filter((r) => r.change < 0).length,
      unchanged: rows.filter((r) => r.change === 0).length,
    },
    all: rows.sort((a, b) => (a.endPosition ?? 9999) - (b.endPosition ?? 9999)).slice(0, 200),
  };

  // 4. Organic performance figures (manual entries or connected sources) vs previous equivalent period
  const snaps = await SeoMetricSnapshot.find({ project: project._id, periodKey: { $in: [periodKey, prevKey] } }).lean();
  const cur = perf.mergeSnapshots(snaps.filter((s) => s.periodKey === periodKey));
  const prev = perf.mergeSnapshots(snaps.filter((s) => s.periodKey === prevKey));
  const performance = {
    available: Object.keys(cur).length > 0,
    previousLabel: prevWin.label,
    fields: cfg.METRIC_FIELDS.filter((f) => cur[f.key] || prev[f.key]).map((f) => ({
      key: f.key, label: f.label, group: f.group, decimals: !!f.decimals, lowerIsBetter: !!f.lowerIsBetter,
      current: cur[f.key]?.value ?? null, previous: prev[f.key]?.value ?? null,
      source: cur[f.key]?.source || null,
      changePct: metrics.pctChange(cur[f.key]?.value, prev[f.key]?.value),
    })),
  };

  // 5. Goals whose measurement period overlaps this month
  const goalDocs = await SeoGoal.find({ project: project._id, status: { $in: ["Active", "Achieved", "Missed"] } }).populate({ path: "owner", select: "name" }).lean();
  const goals = goalDocs
    .filter((g) => { const w = metrics.periodWindow(g.periodKey); return w && metrics.overlaps(w, win); })
    .map((g) => ({
      title: g.title, category: g.category, metric: g.metric, unit: g.unit, period: g.period, periodKey: g.periodKey,
      baseline: g.baselineValue, target: g.targetValue, actual: g.actualValue, progress: metrics.goalProgress(g),
      status: g.status, dataSource: g.dataSource, owner: g.owner?.name || "", measuredAt: g.actualUpdatedAt,
    }));

  // 6. Technical issues identified / resolved / outstanding
  const issueDocs = await SeoIssue.find({ project: project._id, detectedAt: { $lte: endDate } }).select("title severity category status isOpen detectedAt history verifiedAt").lean();
  const resolvedAtOf = (i) => {
    const h = (i.history || []).find((x) => x.status === "Fixed" || x.status === "Verified");
    return h?.at || i.verifiedAt || null;
  };
  const inWin = (d) => d && new Date(d).getTime() >= startMs && new Date(d).getTime() <= endMs;
  const brief = (i) => ({ title: i.title, severity: i.severity, category: i.category, status: i.status, detectedAt: i.detectedAt, resolvedAt: resolvedAtOf(i) });
  const issues = {
    identified: issueDocs.filter((i) => inWin(i.detectedAt)).map(brief),
    resolved: issueDocs.filter((i) => inWin(resolvedAtOf(i))).map(brief),
    outstanding: issueDocs.filter((i) => i.isOpen).map(brief),
  };

  return {
    period: { key: periodKey, label: win.label, start: win.start, end: win.end, previousKey: prevKey, previousLabel: prevWin.label },
    project: { name: project.name, website: project.website, projectType: project.projectType, services: project.services },
    commitments,
    activities: { count: items.length, items: items.slice(0, 200), byCategory: Object.values(byCategory).sort((a, b) => b.count - a.count) },
    keywords,
    performance,
    goals,
    issues,
    generatedAt: new Date(),
  };
};

const REPORT_POPULATE = [
  { path: "preparedBy", select: "name" },
  { path: "submittedBy", select: "name" },
  { path: "approvedBy", select: "name" },
  { path: "history.by", select: "name" },
];

const reportDueDate = (periodKey, dueDay = cfg.REPORT_DUE_DAY) => {
  const next = planner.addDays(metrics.periodWindow(periodKey).end, 1); // 1st of the next month
  return planner.endOfIstDay(`${next.slice(0, 8)}${String(dueDay).padStart(2, "0")}`);
};

const loadReportProject = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid project id"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "SEO project not found"), null;
  return project;
};

const validMonth = (key, res) => {
  const w = metrics.periodWindow(key);
  if (!w || w.type !== "Monthly") return fail(res, 400, "Report period must be a month (YYYY-MM)"), null;
  if (w.start > istDate()) return fail(res, 400, "A report cannot be prepared for a future month"), null;
  return w;
};

const EDITABLE = ["Draft", "Changes Requested"];
const reportPermissions = (req, report) => ({
  canEdit: !report || EDITABLE.includes(report.status),
  canSubmit: !!report && EDITABLE.includes(report.status),
  canReview: !!report && report.status === "In Review" && seo.isSeoLead(req.user) && (seo.isAdminOrOm(req.user) || String(report.submittedBy?._id || report.submittedBy) !== String(req.user._id)),
  canExport: !!report && report.status === "Approved",
});

// GET /api/seo/reports  — queue for the signed-in user (+ what is due)
exports.listReports = async (req, res) => {
  try {
    const projects = await SeoProject.find(projectScope(req.user)).select("name client website status executionCycle startDate primarySpecialist").populate({ path: "client", select: "companyName color icon" }).populate({ path: "primarySpecialist", select: "name" }).lean();
    const ids = projects.map((p) => p._id);
    const q = { project: { $in: ids } };
    if (req.query.status) q.status = String(req.query.status);
    const reports = await SeoReport.find(q).select("-frozen").populate(REPORT_POPULATE).sort({ periodKey: -1, updatedAt: -1 }).limit(300).lean();
    const pMap = new Map(projects.map((p) => [String(p._id), p]));
    const conf = await SeoKpiConfig.findOne({ key: "global" }).select("reportDueDay").lean();
    const dueDay = conf?.reportDueDay || cfg.REPORT_DUE_DAY;

    // Last complete month: every live project is expected to have an approved report
    const lastKey = metrics.previousPeriodKey(thisMonthKey());
    const lastWin = metrics.periodWindow(lastKey);
    const due = [];
    for (const p of projects) {
      if (!["Active", "Onboarding"].includes(p.status)) continue;
      if (p.startDate && istDate(new Date(p.startDate)) > lastWin.end) continue;
      const r = reports.find((x) => String(x.project) === String(p._id) && x.periodKey === lastKey);
      if (r?.status === "Approved") continue;
      const dueAt = reportDueDate(lastKey, dueDay);
      due.push({ project: p, periodKey: lastKey, periodLabel: lastWin.label, status: r?.status || "Not started", dueAt, overdue: dueAt < new Date(), reportId: r?._id || null });
    }
    res.json({
      success: true,
      data: {
        reports: reports.map((r) => ({ ...r, project: pMap.get(String(r.project)) || { _id: r.project } })),
        due: due.sort((a, b) => Number(b.overdue) - Number(a.overdue)),
        projects: projects.map((p) => ({ _id: p._id, name: p.name, client: p.client })),
        isLead: seo.isSeoLead(req.user),
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// GET /api/seo/projects/:id/reports/:periodKey
exports.getReport = async (req, res) => {
  try {
    const project = await loadReportProject(req, res);
    if (!project) return;
    const win = validMonth(req.params.periodKey, res);
    if (!win) return;
    const report = await SeoReport.findOne({ project: project._id, periodKey: win.key }).populate(REPORT_POPULATE).lean();
    const frozen = report && !EDITABLE.includes(report.status) && report.frozen;
    const data = frozen ? report.frozen : await assembleReport(project, win.key);
    res.json({
      success: true,
      data: {
        report: report || { project: project._id, periodKey: win.key, status: "Draft", executiveSummary: "", contentNotes: "", localNotes: "", outstandingNotes: "", recommendations: "", history: [] },
        exists: !!report,
        frozen: !!frozen,
        data,
        permissions: reportPermissions(req, report),
        dueAt: reportDueDate(win.key),
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

const NARRATIVE = ["executiveSummary", "contentNotes", "localNotes", "outstandingNotes", "recommendations"];

// PUT /api/seo/projects/:id/reports/:periodKey   — save the specialist's narrative (draft)
exports.saveReport = async (req, res) => {
  try {
    const project = await loadReportProject(req, res);
    if (!project) return;
    const win = validMonth(req.params.periodKey, res);
    if (!win) return;
    let report = await SeoReport.findOne({ project: project._id, periodKey: win.key });
    if (report && !EDITABLE.includes(report.status)) return fail(res, 400, report.status === "Approved" ? "An approved report is a historical record and cannot be edited" : "This report is awaiting review and cannot be edited");
    if (!report) report = new SeoReport({ project: project._id, client: project.client, periodKey: win.key, preparedBy: req.user._id, history: [{ action: "created", by: req.user._id }] });
    NARRATIVE.forEach((f) => { if (req.body[f] !== undefined) report[f] = str(req.body[f]).slice(0, 8000); });
    await report.save();
    res.json({ success: true, data: { _id: report._id, status: report.status } });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, "A report for this month already exists");
    fail(res, 500, e.message);
  }
};

// POST /api/seo/projects/:id/reports/:periodKey/submit
exports.submitReport = async (req, res) => {
  try {
    const project = await loadReportProject(req, res);
    if (!project) return;
    const win = validMonth(req.params.periodKey, res);
    if (!win) return;
    const report = await SeoReport.findOne({ project: project._id, periodKey: win.key });
    if (!report) return fail(res, 400, "Save the report draft first");
    if (!EDITABLE.includes(report.status)) return fail(res, 400, "This report has already been submitted");
    if (str(report.executiveSummary).length < 30) return fail(res, 400, "Write an executive summary (at least a couple of sentences) before submitting");
    if (str(report.recommendations).length < 10) return fail(res, 400, "Add next-month recommendations before submitting");

    report.frozen = JSON.parse(JSON.stringify(await assembleReport(project, win.key)));
    report.frozenAt = new Date();
    report.status = "In Review";
    report.submittedBy = req.user._id;
    report.submittedAt = new Date();
    report.reviewComment = "";
    report.history.push({ action: "submitted", by: req.user._id });
    await report.save();
    await notifyMany(req, await leadRecipients(), `SEO report for ${project.name} — ${win.label} is awaiting your approval`, { event: "report_awaiting_approval", link: `seo/reports?project=${project._id}&period=${win.key}` });
    res.json({ success: true, data: { status: report.status } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// POST /api/seo/projects/:id/reports/:periodKey/review   { action: "approve" | "changes", comment }
exports.reviewReport = async (req, res) => {
  try {
    const project = await loadReportProject(req, res);
    if (!project) return;
    const win = validMonth(req.params.periodKey, res);
    if (!win) return;
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can approve reports");
    const report = await SeoReport.findOne({ project: project._id, periodKey: win.key });
    if (!report) return fail(res, 404, "Report not found");
    if (report.status !== "In Review") return fail(res, 400, "Only a report that is in review can be approved or sent back");
    if (!seo.isAdminOrOm(req.user) && String(report.submittedBy) === String(req.user._id)) return fail(res, 403, "You cannot approve a report you submitted yourself");
    const comment = str(req.body.comment).slice(0, 1000);

    if (req.body.action === "approve") {
      report.status = "Approved";
      report.approvedBy = req.user._id;
      report.approvedAt = new Date();
      report.reviewComment = comment;
      report.history.push({ action: "approved", note: comment, by: req.user._id });
    } else if (req.body.action === "changes") {
      if (!comment) return fail(res, 400, "Tell the preparer what needs to change");
      report.status = "Changes Requested";
      report.frozen = null; // back to live data while it is being revised
      report.frozenAt = null;
      report.reviewComment = comment;
      report.history.push({ action: "changes_requested", note: comment, by: req.user._id });
    } else return fail(res, 400, "Choose approve or request changes");
    await report.save();
    await notifyMany(req, [report.submittedBy, report.preparedBy].filter(Boolean), report.status === "Approved" ? `Your SEO report for ${project.name} — ${win.label} was approved` : `Changes requested on your SEO report for ${project.name} — ${win.label}: ${comment}`, { event: "report_reviewed", link: `seo/reports?project=${project._id}&period=${win.key}` });
    res.json({ success: true, data: { status: report.status } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// GET /api/seo/projects/:id/reports/:periodKey/export  — approved reports only (CSV)
exports.exportReport = async (req, res) => {
  try {
    const project = await loadReportProject(req, res);
    if (!project) return;
    const win = validMonth(req.params.periodKey, res);
    if (!win) return;
    const report = await SeoReport.findOne({ project: project._id, periodKey: win.key }).populate(REPORT_POPULATE).lean();
    if (!report || report.status !== "Approved" || !report.frozen) return fail(res, 403, "Only approved reports can be exported");
    const d = report.frozen;
    const rows = [
      ["SEO Monthly Report", project.name, d.period.label],
      ["Approved by", report.approvedBy?.name || "", report.approvedAt ? new Date(report.approvedAt).toISOString().slice(0, 10) : ""],
      [],
      ["Executive summary"], [report.executiveSummary], [],
      ["Monthly commitments", "Committed", "Verified", "Remaining", "Overdue"],
      ...d.commitments.rows.map((r) => [r.name, r.committed, r.verified, r.remaining, r.overdue]),
      ["Total", d.commitments.totals.committed, d.commitments.totals.verified, d.commitments.totals.remaining, d.commitments.totals.overdue], [],
      ["Completed activities", "Category", "Qty", "By", "Completed"],
      ...d.activities.items.map((a) => [a.title, a.category, a.qty, a.by, a.completedAt ? new Date(a.completedAt).toISOString().slice(0, 10) : ""]), [],
      ["Keyword performance", "Location", "Start position", "End position", "Change"],
      ...d.keywords.all.map((k) => [k.keyword, k.location, k.startPosition ?? "", k.endPosition ?? "Not ranking", k.change ?? ""]), [],
      ["Organic performance", "This month", d.performance.previousLabel, "Change %", "Source"],
      ...(d.performance.available ? d.performance.fields.map((f) => [f.label, f.current ?? "No data", f.previous ?? "No data", f.changePct ?? "", f.source || ""]) : [["No performance data was recorded for this period"]]), [],
      ["Client goals", "Metric", "Baseline", "Target", "Actual", "Progress %", "Status"],
      ...d.goals.map((g) => [g.title, g.metric, g.baseline ?? "", g.target, g.actual ?? "No data", g.progress ?? "", g.status]), [],
      ["Technical issues identified"], ...d.issues.identified.map((i) => [i.title, i.severity, i.status]), [],
      ["Technical issues resolved"], ...d.issues.resolved.map((i) => [i.title, i.severity, i.status]), [],
      ["Outstanding issues"], ...d.issues.outstanding.map((i) => [i.title, i.severity, i.status]), [],
      ["Content optimisation"], [report.contentNotes], [],
      ["Local SEO"], [report.localNotes], [],
      ["Other outstanding items"], [report.outstandingNotes], [],
      ["Next-month recommendations"], [report.recommendations],
    ];
    const safe = `${project.name}-${win.key}`.replace(/[^a-z0-9-_]+/gi, "_");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="seo-report-${safe}.csv"`);
    res.send(`﻿${metrics.toCsv(rows)}`);
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// ───────────────────────── Task exemptions ─────────────────────────
// POST /api/seo/tasks/:id/exemption   { type, reason } | { clear: true }
exports.setExemption = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can approve a blocker or client delay");
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } }).select("seo status");
    if (!task) return fail(res, 404, "SEO task not found");
    if (req.body.clear) {
      await Task.updateOne({ _id: task._id }, { $unset: { "seo.exemption": 1 } });
      return res.json({ success: true, data: null });
    }
    if (!cfg.EXEMPTION_TYPES.includes(req.body.type)) return fail(res, 400, "Choose a reason type");
    const reason = str(req.body.reason).slice(0, 500);
    if (!reason) return fail(res, 400, "Explain the blocker or delay so the exemption can be audited");
    const exemption = { type: req.body.type, reason, by: req.user._id, at: new Date() };
    await Task.updateOne({ _id: task._id }, { $set: { "seo.exemption": exemption } });
    res.json({ success: true, data: exemption });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// ───────────────────────── Employee KPI ─────────────────────────
const loadKpiConfig = async () => {
  const doc = await SeoKpiConfig.findOne({ key: "global" }).lean();
  const d = cfg.KPI_DEFAULTS;
  return {
    profiles: { specialist: doc?.profiles?.specialist || d.profiles.specialist, lead: doc?.profiles?.lead || d.profiles.lead },
    errorPenaltyPerEntry: doc?.errorPenaltyPerEntry ?? d.errorPenaltyPerEntry,
    errorPenaltyCap: doc?.errorPenaltyCap ?? d.errorPenaltyCap,
    reportDueDay: doc?.reportDueDay ?? d.reportDueDay,
    updatedAt: doc?.updatedAt || null,
  };
};

const profileKeyFor = (user) => (/lead|head|manager/i.test(user.department || "") ? "lead" : "specialist");

const computeKpi = async (monthKey, users, conf) => {
  const win = metrics.periodWindow(monthKey);
  const start = monthStart(win.start);
  const end = planner.endOfIstDay(win.end);
  const today = istDate();
  const ids = users.map((u) => u._id);
  const nowMs = Date.now();

  const [tasks, issues, goals, errorLogs, checklists, reports, projects] = await Promise.all([
    Task.find({ assignedTo: { $in: ids }, "seo.project": { $exists: true }, "seo.taskKind": { $ne: "developer" }, dueDate: { $gte: start, $lte: end } })
      .select("assignedTo status dueDate completedAt seo.plannedQty seo.actualQty seo.commitment seo.exemption seo.review seo.completion.submittedAt").lean(),
    SeoIssue.find({ assignedTo: { $in: ids }, detectedAt: { $lte: end } }).select("assignedTo detectedAt isOpen status history verifiedAt").lean(),
    SeoGoal.find({ owner: { $in: ids }, countsForKpi: true, status: { $in: ["Active", "Achieved", "Missed"] }, actualValue: { $ne: null } }).select("owner periodKey baselineValue targetValue actualValue").lean(),
    QualityErrorLog.find({ $or: [{ employee: { $in: ids } }, { employees: { $in: ids } }], date: { $gte: start, $lte: end } }).select("employee employees").lean(),
    SeoDailyChecklist.find({ user: { $in: ids }, date: { $gte: win.start, $lte: today < win.end ? today : win.end } }).select("user items.done").lean(),
    SeoReport.find({ periodKey: metrics.previousPeriodKey(monthKey) }).select("project status submittedAt").lean(),
    SeoProject.find({ primarySpecialist: { $in: ids }, status: { $in: ["Active", "Onboarding", "Completed"] }, executionCycle: { $ne: "None" } }).select("primarySpecialist startDate endDate").lean(),
  ]);

  const prevKey = metrics.previousPeriodKey(monthKey);
  const prevWin = metrics.periodWindow(prevKey);
  const reportDueAt = reportDueDate(prevKey, conf.reportDueDay);
  const by = (arr, f) => arr.reduce((m, x) => { const k = String(x[f]); (m[k] ||= []).push(x); return m; }, {});
  const tasksBy = by(tasks, "assignedTo");
  const issuesBy = by(issues, "assignedTo");
  const goalsBy = by(goals, "owner");
  // One entry per responsible member (a log can name several people)
  const errBy = {};
  errorLogs.forEach((e) => {
    const who = new Set([e.employee, ...(e.employees || [])].filter(Boolean).map(String));
    who.forEach((k) => (errBy[k] ||= []).push(e));
  });
  const listBy = by(checklists, "user");
  const projBy = by(projects, "primarySpecialist");
  const reportByProject = new Map(reports.map((r) => [String(r.project), r]));

  return users.map((u) => {
    const key = String(u._id);
    const profileKey = profileKeyFor(u);
    const profile = conf.profiles[profileKey];
    const t = metrics.kpiTaskMetrics(tasksBy[key] || [], nowMs);

    // Quality: first-pass verification rate, minus Quality-module error-log entries
    const errCount = (errBy[key] || []).length;
    const penalty = Math.min(conf.errorPenaltyCap, errCount * conf.errorPenaltyPerEntry);
    const baseQ = t.quality.rawValue ?? (errCount > 0 ? 100 : null);
    const quality = { value: baseQ === null ? null : Math.max(0, metrics.round1(baseQ - penalty)), detail: { reviewed: t.quality.reviewed, firstPass: t.quality.firstPass, errorLogEntries: errCount, penalty } };

    // Technical issues assigned to the employee that existed during the month
    const relevant = (issuesBy[key] || []).filter((i) => {
      const h = (i.history || []).find((x) => x.status === "Fixed" || x.status === "Verified");
      const resolvedAt = h?.at || i.verifiedAt || null;
      return !resolvedAt || new Date(resolvedAt) >= start;
    });
    const resolved = relevant.filter((i) => {
      const h = (i.history || []).find((x) => x.status === "Fixed" || x.status === "Verified");
      const resolvedAt = h?.at || i.verifiedAt || null;
      return resolvedAt && new Date(resolvedAt) <= end;
    }).length;
    const issueMetric = { value: relevant.length ? metrics.round1((resolved / relevant.length) * 100) : null, detail: { assigned: relevant.length, resolved } };

    // Client outcomes: measured progress on goals the employee owns that cover this month
    const live = (goalsBy[key] || []).filter((g) => { const w = metrics.periodWindow(g.periodKey); return w && metrics.overlaps(w, win); });
    const progresses = live.map((g) => metrics.goalProgress(g)).filter((p) => p !== null);
    const outcomes = { value: progresses.length ? metrics.round1(progresses.reduce((a, p) => a + p, 0) / progresses.length) : null, detail: { goals: progresses.length } };

    // Process discipline: daily schedule completion on days the schedule was opened + reports on time
    const days = listBy[key] || [];
    const dayPcts = days.map((d) => (d.items.length ? (d.items.filter((i) => i.done).length / d.items.length) * 100 : null)).filter((p) => p !== null);
    const schedule = dayPcts.length ? metrics.round1(dayPcts.reduce((a, p) => a + p, 0) / dayPcts.length) : null;
    let reportsDue = 0;
    let reportsOnTime = 0;
    if (reportDueAt.getTime() <= nowMs) {
      for (const p of projBy[key] || []) {
        if (p.startDate && istDate(new Date(p.startDate)) > prevWin.end) continue;
        reportsDue += 1;
        const r = reportByProject.get(String(p._id));
        if (r && ["In Review", "Approved"].includes(r.status) && r.submittedAt && new Date(r.submittedAt) <= reportDueAt) reportsOnTime += 1;
      }
    }
    const reportPct = reportsDue ? metrics.round1((reportsOnTime / reportsDue) * 100) : null;
    const parts = [schedule, reportPct].filter((x) => x !== null);
    const discipline = { value: parts.length ? metrics.round1(parts.reduce((a, p) => a + p, 0) / parts.length) : null, detail: { scheduleDays: days.length, schedulePct: schedule, reportsDue, reportsOnTime } };

    const scored = metrics.scoreKpi({ commitment: { value: t.commitment.value, detail: { planned: t.commitment.planned, verified: t.commitment.verified } }, onTime: { value: t.onTime.value, detail: { onTime: t.onTime.onTime, counted: t.onTime.counted, exempt: t.onTime.exempt } }, quality, issues: issueMetric, outcomes, discipline }, profile);
    return { user: { _id: u._id, name: u.name, department: u.department, profile: u.profile }, profileKey, total: scored.total, coverage: scored.coverage, components: scored.components, exempt: t.onTime.exempt };
  });
};

// GET /api/seo/kpi?month=YYYY-MM
exports.getKpi = async (req, res) => {
  try {
    const monthKey = str(req.query.month) || thisMonthKey();
    const win = metrics.periodWindow(monthKey);
    if (!win || win.type !== "Monthly") return fail(res, 400, "Month must be YYYY-MM");
    if (win.start > istDate()) return fail(res, 400, "That month has not started yet");
    const lead = seo.isSeoLead(req.user);
    const q = { employmentStatus: { $ne: "relieved" }, accountStatus: { $ne: "inactive" }, department: SEO_DEPT_REGEX };
    if (!lead) q._id = req.user._id;
    const users = await User.find(q).select("name department profile").populate({ path: "profile", select: "profileImage" }).sort({ name: 1 }).lean();
    const conf = await loadKpiConfig();
    const employees = await computeKpi(win.key, users, conf);
    res.json({
      success: true,
      data: {
        month: win.key,
        label: win.label,
        partial: win.end >= istDate(),
        employees,
        config: conf,
        components: cfg.KPI_COMPONENTS,
        canConfigure: isAdmin(req.user),
        isLead: lead,
        notes: [
          "Scores use verified work only. Tasks with an approved client delay or blocker are left out of commitment and on-time calculations.",
          "A component with no data for the month is not scored and its weight is shared across the others.",
          "Attendance, leave, training and certifications are managed in the HRMS and are not used here.",
        ],
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// PUT /api/seo/kpi/config  (administrators only)
exports.saveKpiConfig = async (req, res) => {
  try {
    if (!isAdmin(req.user)) return fail(res, 403, "Only administrators can change KPI weights and targets");
    const b = req.body || {};
    const profiles = {};
    for (const k of ["specialist", "lead"]) {
      const err = metrics.kpiProfileError(b.profiles?.[k]);
      if (err) return fail(res, 400, `${k === "lead" ? "SEO Lead" : "SEO Specialist"}: ${err}`);
      profiles[k] = { weights: {}, targets: {} };
      cfg.KPI_COMPONENTS.forEach(({ key }) => {
        profiles[k].weights[key] = Number(b.profiles[k].weights[key]);
        profiles[k].targets[key] = Number(b.profiles[k].targets[key]);
      });
    }
    const num = (v, lo, hi, label) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < lo || n > hi) throw Object.assign(new Error(`${label} must be between ${lo} and ${hi}`), { status: 400 });
      return n;
    };
    const doc = {
      profiles,
      errorPenaltyPerEntry: num(b.errorPenaltyPerEntry, 0, 50, "Error-log penalty"),
      errorPenaltyCap: num(b.errorPenaltyCap, 0, 100, "Penalty cap"),
      reportDueDay: Math.round(num(b.reportDueDay, 1, 28, "Report due day")),
      updatedBy: req.user._id,
    };
    await SeoKpiConfig.findOneAndUpdate({ key: "global" }, { $set: doc }, { upsert: true, new: true });
    res.json({ success: true, data: await loadKpiConfig() });
  } catch (e) {
    fail(res, e.status || 500, e.message);
  }
};

// ───────────────────────── Alerts + performance overview ─────────────────────────
const SEVERITY_RANK = { high: 0, medium: 1, info: 2 };

// Is the project's current cycle in trouble? Verified work only. null when fine / nothing approved.
const commitmentRisk = async (p, today) => {
  if (p.executionCycle === "None") return null;
  const key = planner.cycleKeyFor(p, today);
  const win = planner.cycleWindow(key, p);
  if (!win) return null;
  const list = await SeoCommitment.find({ project: p._id, status: "Approved" }).lean();
  if (!list.length) return null;
  const stats = await cm.computeStats(list, key, win, await cm.loadCalendar(win));
  const tot = Object.values(stats).reduce((a, s) => ({ committed: a.committed + s.committed, verified: a.verified + s.verified, overdue: a.overdue + s.overdue }), { committed: 0, verified: 0, overdue: 0 });
  if (!tot.committed) return null;
  const span = Math.max(1, (Date.parse(win.end) - Date.parse(win.start)) / 86400000 + 1);
  const elapsed = Math.min(100, Math.max(0, ((Date.parse(today) - Date.parse(win.start)) / 86400000 + 1) / span * 100));
  const done = (tot.verified / tot.committed) * 100;
  if (tot.overdue > 0) return { severity: "high", cycleKey: key, label: win.label, message: `${tot.overdue} overdue unit(s) of commitment work in ${win.label}` };
  if (elapsed - done >= cfg.ALERT_RULES.commitmentGapPct) return { severity: "medium", cycleKey: key, label: win.label, message: `${Math.round(done)}% verified with ${Math.round(elapsed)}% of ${win.label} elapsed` };
  return null;
};

const buildAlerts = async (req, projects) => {
  const alerts = [];
  const ids = projects.map((p) => p._id);
  const lead = seo.isSeoLead(req.user);
  const today = istDate();
  const add = (a) => alerts.push(a);
  const pRef = (p) => ({ projectId: p._id, project: p.name, client: p.client?.companyName || "" });

  // Monthly report due (previous complete month)
  const lastKey = metrics.previousPeriodKey(thisMonthKey());
  const lastWin = metrics.periodWindow(lastKey);
  const conf = await SeoKpiConfig.findOne({ key: "global" }).select("reportDueDay").lean();
  const dueAt = reportDueDate(lastKey, conf?.reportDueDay || cfg.REPORT_DUE_DAY);
  const reports = await SeoReport.find({ project: { $in: ids }, periodKey: lastKey }).select("project status").lean();
  const rByP = new Map(reports.map((r) => [String(r.project), r]));
  const live = projects.filter((p) => ["Active", "Onboarding"].includes(p.status));
  for (const p of live) {
    if (p.startDate && istDate(new Date(p.startDate)) > lastWin.end) continue;
    const r = rByP.get(String(p._id));
    const overdue = dueAt < new Date();
    if (r?.status === "Approved") continue;
    if (r?.status === "In Review") {
      if (lead) add({ key: `report_review:${p._id}:${lastKey}`, type: "Report awaiting approval", severity: overdue ? "high" : "medium", ...pRef(p), message: `${lastWin.label} report is waiting for approval`, link: { page: "reports", projectId: p._id, periodKey: lastKey } });
      continue;
    }
    add({ key: `report_due:${p._id}:${lastKey}`, type: overdue ? "Report overdue" : "Report due", severity: overdue ? "high" : "medium", ...pRef(p), message: `${lastWin.label} report is ${r ? r.status.toLowerCase() : "not started"} — due ${dueAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`, link: { page: "reports", projectId: p._id, periodKey: lastKey } });
  }

  // Commitments at risk in the current cycle
  for (const p of live) {
    const risk = await commitmentRisk(p, today);
    if (risk) add({ key: `${risk.severity === "high" ? "commit_overdue" : "commit_pace"}:${p._id}:${risk.cycleKey}`, type: "Commitment at risk", severity: risk.severity, ...pRef(p), message: risk.message, link: { page: "tasks", projectId: p._id, tab: "commitments" } });
  }

  // Work waiting for verification
  if (lead) {
    const review = await Task.countDocuments({ "seo.project": { $in: ids }, "seo.taskKind": { $ne: "developer" }, status: "In Review" });
    if (review) add({ key: "awaiting_verification", type: "Awaiting verification", severity: "medium", message: `${review} SEO task(s) are waiting for your verification`, link: { page: "tasks", view: "review" } });
  }

  // Critical open issues
  const crit = await SeoIssue.aggregate([{ $match: { project: { $in: ids }, isOpen: true, severity: "Critical" } }, { $group: { _id: "$project", n: { $sum: 1 } } }]);
  const pById = new Map(projects.map((p) => [String(p._id), p]));
  crit.forEach((g) => { const p = pById.get(String(g._id)); if (p) add({ key: `critical:${p._id}`, type: "Critical issue", severity: "high", ...pRef(p), message: `${g.n} critical technical issue(s) open`, link: { page: "issues", projectId: p._id } }); });

  // Priority keywords that fell sharply
  const R = cfg.KEYWORD_RULES;
  const dropped = await SeoKeyword.find({ project: { $in: ids }, isActive: true, priority: "High", previousPosition: { $ne: null }, lastChecked: { $ne: null } }).select("project keyword previousPosition currentPosition").lean();
  const dropBy = {};
  dropped.forEach((k) => {
    const lost = k.currentPosition == null;
    if (lost || k.currentPosition - k.previousPosition >= R.significantDrop) (dropBy[String(k.project)] ||= []).push(k.keyword);
  });
  Object.entries(dropBy).forEach(([pid, list]) => { const p = pById.get(pid); if (p) add({ key: `kw_drop:${pid}`, type: "Performance decline", severity: "medium", ...pRef(p), message: `${list.length} high-priority keyword(s) fell ${R.significantDrop}+ positions or lost ranking (${list.slice(0, 2).join(", ")}${list.length > 2 ? "…" : ""})`, link: { page: "keywords", projectId: p._id } }); });

  return alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
};

// GET /api/seo/performance-overview  — organic totals, client table and alerts for the Overview page
exports.getPerformanceOverview = async (req, res) => {
  try {
    const projects = await SeoProject.find(projectScope(req.user))
      .select("name website status health executionCycle startDate client primarySpecialist")
      .populate({ path: "client", select: "companyName color icon" })
      .populate({ path: "primarySpecialist", select: "name department profile", populate: { path: "profile", select: "profileImage" } })
      .lean();
    const live = projects.filter((p) => ["Active", "Onboarding"].includes(p.status));
    const ids = live.map((p) => p._id);
    const today = istDate();

    const alerts = await buildAlerts(req, projects);

    // Latest month with figures per project (last 6 months)
    const floor = (() => { let k = thisMonthKey(); for (let i = 0; i < 5; i += 1) k = metrics.previousPeriodKey(k); return k; })();
    const snaps = await SeoMetricSnapshot.find({ project: { $in: ids }, periodKey: { $gte: floor } }).lean();
    const merged = new Map(); // project → { periodKey → merged }
    snaps.forEach((s) => {
      const m = merged.get(String(s.project)) || {};
      (m[s.periodKey] ||= []).push(s);
      merged.set(String(s.project), m);
    });
    const latestFor = (pid) => {
      const m = merged.get(String(pid));
      if (!m) return null;
      const key = Object.keys(m).sort().reverse().find((k) => Object.keys(perf.mergeSnapshots(m[k])).length);
      return key ? { periodKey: key, values: perf.mergeSnapshots(m[key]) } : null;
    };

    const critical = await SeoIssue.aggregate([{ $match: { project: { $in: ids }, isOpen: true, severity: "Critical" } }, { $group: { _id: "$project", n: { $sum: 1 } } }]);
    const critBy = new Map(critical.map((g) => [String(g._id), g.n]));

    const clients = [];
    for (const p of live) {
      let commitment = null;
      if (p.executionCycle !== "None") {
        const key = planner.cycleKeyFor(p, today);
        const win = planner.cycleWindow(key, p);
        const list = win ? await SeoCommitment.find({ project: p._id, status: "Approved" }).lean() : [];
        if (list.length) {
          const stats = await cm.computeStats(list, key, win, await cm.loadCalendar(win));
          const t = Object.values(stats).reduce((a, s) => ({ committed: a.committed + s.committed, verified: a.verified + s.verified }), { committed: 0, verified: 0 });
          if (t.committed) commitment = { ...t, percent: Math.round((t.verified / t.committed) * 100), label: win.label };
        }
      }
      const latest = latestFor(p._id);
      const mine = alerts.filter((a) => String(a.projectId) === String(p._id));
      clients.push({
        project: { _id: p._id, name: p.name, website: p.website, health: p.health, status: p.status },
        client: p.client,
        specialist: p.primarySpecialist,
        commitment,
        organic: latest ? { period: metrics.periodWindow(latest.periodKey).label, clicks: latest.values.clicks?.value ?? null, sessions: latest.values.sessions?.value ?? null, conversions: latest.values.conversions?.value ?? null } : null,
        criticalIssues: critBy.get(String(p._id)) || 0,
        nextAction: mine[0]?.message || (commitment ? "On track" : "Set up approved commitments"),
        nextActionLink: mine[0]?.link || { page: "projects" },
      });
    }

    // Totals for the last complete month — only projects that actually have figures for it
    const lastKey = metrics.previousPeriodKey(thisMonthKey());
    const totals = { clicks: null, sessions: null, conversions: null };
    let withData = 0;
    live.forEach((p) => {
      const m = merged.get(String(p._id))?.[lastKey];
      if (!m) return;
      const v = perf.mergeSnapshots(m);
      if (!Object.keys(v).length) return;
      withData += 1;
      ["clicks", "sessions", "conversions"].forEach((f) => { if (v[f]) totals[f] = (totals[f] || 0) + v[f].value; });
    });

    res.json({
      success: true,
      data: {
        alerts,
        clients,
        organic: { period: lastKey, label: metrics.periodWindow(lastKey).label, projectsWithData: withData, projectsTotal: live.length, ...totals },
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

exports.assembleReport = assembleReport;
exports.commitmentRisk = commitmentRisk;
exports.buildAlerts = buildAlerts;
exports.reportDueDate = reportDueDate;
