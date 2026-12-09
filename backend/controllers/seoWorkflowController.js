const Task = require("../models/Task");
const User = require("../models/User");
const SeoProject = require("../models/SeoProject");
const SeoIssue = require("../models/SeoIssue");
const { SeoScheduleTemplate, SeoDailyChecklist } = require("../models/SeoSchedule");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const seo = require("./seoController");
const seoNotify = require("../utils/seoNotify");

const { projectScope, fail, isId, str, escapeRe, isMember, SEO_DEPT_REGEX } = seo.helpers;

// Every SEO notification goes through seoNotify: per-event on/off switch, an in-app link, optional de-duplication.
const notify = async (req, recipient, message, extra = {}, { event, link, onceKey } = {}) => {
  const args = { io: req.app?.get?.("io"), sender: req.user._id, recipient, message, event, link, extra };
  return onceKey ? seoNotify.sendOnce({ dedupeKey: onceKey, ...args }) : seoNotify.send(args);
};

// Re-use the existing task engine (time tracking, status history, review cycles) for status changes.
const runTaskUpdate = async (req, taskId, body) => {
  const { updateTask } = require("./taskController");
  const shim = {
    code: 200,
    body: null,
    status(c) { this.code = c; return this; },
    json(d) { this.body = d; return this; },
  };
  await updateTask({ user: req.user, params: { id: String(taskId) }, body, app: req.app, query: {} }, shim);
  return shim;
};

const loadSeoTask = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid task id"), null;
  const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } });
  if (!task) return fail(res, 404, "SEO task not found"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: task.seo.project }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "SEO task not found"), null;
  return { task, project };
};

const TASK_POPULATE = [
  { path: "client", select: "companyName color icon" },
  { path: "assignedTo", select: "name department profile", populate: { path: "profile", select: "profileImage" } },
  { path: "createdBy", select: "name department" },
  { path: "seo.review.by", select: "name" },
  { path: "seo.qcReviewer", select: "name" },
  { path: "attachments.uploadedBy", select: "name" },
];

// ───────────────────────── Completion report ─────────────────────────
const cleanStr = (v, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Pure: validates + normalises a completion report body. Returns { report } or { error }.
const readCompletion = (b, task) => {
  const spec = cfg.evidenceSpecFor(task.seo.subcategory);
  const workCompleted = cleanStr(b.workCompleted);
  if (!workCompleted) return { error: "Describe the work completed" };

  const actualQty = Number(b.actualQty);
  if (!Number.isFinite(actualQty) || actualQty < 0) return { error: "Actual quantity completed must be 0 or more" };
  const timeSpentMinutes = Math.floor(Number(b.timeSpentMinutes));
  if (!Number.isFinite(timeSpentMinutes) || timeSpentMinutes < 1) return { error: "Enter the time spent" };

  const affectedUrls = (Array.isArray(b.affectedUrls) ? b.affectedUrls : []).map((u) => cleanStr(u, 500)).filter(Boolean).slice(0, 100);

  const rows = [];
  for (const raw of (Array.isArray(b.evidenceRows) ? b.evidenceRows : []).slice(0, 100)) {
    const values = (Array.isArray(raw) ? raw : raw?.values || []).slice(0, spec.labels.length).map((v) => cleanStr(v, 1000));
    while (values.length < spec.labels.length) values.push("");
    if (!values.some(Boolean)) continue;
    if ((spec.kind === "before_after" || spec.kind === "url_list" || spec.kind === "link") && !values[0]) {
      return { error: `Evidence: "${spec.labels[0]}" is required for each row` };
    }
    rows.push({ values });
  }
  const evidenceNeeded = task.seo.evidenceRequired || spec.required;
  if (evidenceNeeded && rows.length === 0) return { error: `Evidence is required for this task (${spec.labels.join(" / ")})` };

  let implementationDate = new Date();
  if (b.implementationDate) {
    implementationDate = new Date(b.implementationDate);
    if (isNaN(implementationDate)) return { error: "Implementation date is invalid" };
    if (implementationDate.getTime() > Date.now() + 86400000) return { error: "Implementation date cannot be in the future" };
  }

  return {
    report: {
      workCompleted,
      actualQty,
      affectedUrls,
      implementationDate,
      timeSpentMinutes,
      evidenceKind: spec.kind,
      evidenceLabels: spec.labels,
      evidenceRows: rows,
      notes: cleanStr(b.notes),
      remainingIssues: cleanStr(b.remainingIssues),
      furtherAction: cleanStr(b.furtherAction),
    },
  };
};
exports.readCompletion = readCompletion;

// POST /api/seo/tasks/:id/submit — save the completion report, then move the task to In Review.
exports.submitTask = async (req, res) => {
  try {
    const loaded = await loadSeoTask(req, res);
    if (!loaded) return;
    const { task } = loaded;
    if (task.seo.taskKind === "developer") return fail(res, 400, "Developer tasks are completed from the normal task screen");
    if (!seo.isAdminOrOm(req.user) && String(task.assignedTo || "") !== String(req.user._id)) {
      return fail(res, 403, "Only the assigned specialist can submit this task");
    }
    if (task.status === "In Review") return fail(res, 400, "This task is already awaiting review");
    if (["Completed", "Rejected"].includes(task.status)) return fail(res, 400, `A ${task.status.toLowerCase()} task cannot be submitted`);

    const { report, error } = readCompletion(req.body || {}, task);
    if (error) return fail(res, 400, error);

    const now = new Date();
    const backup = task.seo.completion ? JSON.parse(JSON.stringify(task.seo.completion)) : null;
    task.seo.completion = { ...report, submittedAt: now, submittedBy: req.user._id };
    task.seo.review.push({ action: "submitted", by: req.user._id, at: now, comment: report.workCompleted.slice(0, 200), qty: report.actualQty });
    await task.save();

    const result = await runTaskUpdate(req, task._id, { status: "In Review" });
    if (result.code >= 400) {
      // Status change refused (e.g. task never started) — undo the submission marker
      const fresh = await Task.findById(task._id);
      fresh.seo.completion = backup || undefined;
      fresh.seo.review.pop();
      await fresh.save();
      return res.status(result.code).json(result.body || { success: false, message: "Could not submit the task" });
    }

    const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
    const project = loaded.project;
    // Tell the lead / project manager there is something to verify
    // A designated QC reviewer (plus the project manager) is asked first; otherwise every SEO lead is
    const designated = String(task.seo.qcReviewer || "");
    const reviewers = designated ? new Set([designated, String(project.projectManager || "")]) : new Set([String(project.projectManager || ""), ...(await User.find({ department: /seo/i, role: { $ne: "admin" } }).select("_id department").lean()).filter((u) => /lead|head|manager/i.test(u.department || "")).map((u) => String(u._id))]);
    for (const r of reviewers) if (r) await notify(req, r, `"${task.title}" is awaiting your verification.`, { task: task._id, project: task.project, client: task.client }, { event: "task_awaiting_verification", link: `seo/tasks?view=review&project=${task.seo.project}` });

    res.json({ success: true, data: populated });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/tasks/:id/review { decision: "verify" | "changes", comment, qty }
exports.reviewTask = async (req, res) => {
  try {
    const loaded = await loadSeoTask(req, res);
    if (!loaded) return;
    const { task } = loaded;
    const isDesignated = !!task.seo.qcReviewer && String(task.seo.qcReviewer) === String(req.user._id);
    if (!seo.isSeoLead(req.user) && !isDesignated) return fail(res, 403, "Only SEO leads, managers or this task's QC reviewer can review SEO tasks");
    if (task.status !== "In Review") return fail(res, 400, "This task is not awaiting review");
    const err = seo.verificationError(req.user, task);
    if (err) return fail(res, 403, err);

    const { decision } = req.body || {};
    const comment = cleanStr(req.body?.comment, 1000);
    const now = new Date();

    if (decision === "verify") {
      const qty = req.body?.qty === undefined || req.body.qty === "" ? task.seo.completion.actualQty : Number(req.body.qty);
      if (!Number.isFinite(qty) || qty < 0) return fail(res, 400, "Verified quantity must be 0 or more");
      task.seo.actualQty = qty;
      task.seo.review.push({ action: "verified", by: req.user._id, at: now, comment, qty });
      await task.save();
      const result = await runTaskUpdate(req, task._id, { status: "Completed" });
      if (result.code >= 400) {
        const fresh = await Task.findById(task._id);
        fresh.seo.actualQty = null;
        fresh.seo.review.pop();
        await fresh.save();
        return res.status(result.code).json(result.body || { success: false, message: "Could not complete the task" });
      }
      await notify(req, task.assignedTo, `"${task.title}" was verified (${qty} counted).`, { task: task._id, project: task.project, client: task.client }, { link: "seo/tasks?view=mine" });
    } else if (decision === "changes") {
      if (!comment) return fail(res, 400, "Tell the specialist what needs to change");
      task.seo.completion.submittedAt = null; // a fresh report is needed for the next submission
      task.seo.review.push({ action: "changes_requested", by: req.user._id, at: now, comment });
      await task.save();
      const result = await runTaskUpdate(req, task._id, { status: "Correction", correctionReason: comment });
      if (result.code >= 400) {
        const fresh = await Task.findById(task._id);
        fresh.seo.completion.submittedAt = now;
        fresh.seo.review.pop();
        await fresh.save();
        return res.status(result.code).json(result.body || { success: false, message: "Could not request changes" });
      }
      await notify(req, task.assignedTo, `Changes requested on "${task.title}": ${comment}`, { task: task._id, project: task.project, client: task.client }, { event: "changes_requested", link: "seo/tasks?view=mine" });
    } else {
      return fail(res, 400, "Decision must be verify or changes");
    }

    res.json({ success: true, data: await Task.findById(task._id).populate(TASK_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Technical issues ─────────────────────────
const SEV_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const normTitle = (t) => (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const fingerprintOf = (category, title) => `${category}|${normTitle(title)}`;
const normUrl = (u) => (u || "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
const cleanUrls = (arr) => [...new Set((Array.isArray(arr) ? arr : []).map((u) => cleanStr(u, 500)).filter(Boolean))].slice(0, 200);

const ISSUE_POPULATE = [
  { path: "assignedTo", select: "name department" },
  { path: "project", select: "name website" },
  { path: "client", select: "companyName color" },
  { path: "linkedTask", select: "title status dueDate assignedTo seo.taskKind", populate: { path: "assignedTo", select: "name department" } },
  { path: "history.by", select: "name" },
];

// Another OPEN issue in the project describing the same problem (same title, or same category + shared URL)
const findDuplicate = async (projectId, category, title, urls, ignoreId) => {
  const open = await SeoIssue.find({ project: projectId, isOpen: true, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) })
    .select("title category affectedUrls")
    .lean();
  const fp = fingerprintOf(category, title);
  const mine = new Set(urls.map(normUrl).filter(Boolean));
  return open.find((i) => fingerprintOf(i.category, i.title) === fp || (i.category === category && (i.affectedUrls || []).some((u) => mine.has(normUrl(u)))));
};

const loadIssue = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid issue id"), null;
  const issue = await SeoIssue.findById(req.params.id);
  if (!issue) return fail(res, 404, "Issue not found"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: issue.project }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "Issue not found"), null;
  return { issue, project };
};

// GET /api/seo/issues
exports.listIssues = async (req, res) => {
  try {
    const scope = await SeoProject.find(projectScope(req.user)).select("_id").lean();
    const and = [{ project: { $in: scope.map((p) => p._id) } }];
    const { project, client, severity, status, assignedTo, open, search } = req.query;
    if (project && isId(project)) and.push({ project });
    if (client && isId(client)) and.push({ client });
    if (severity) and.push({ severity });
    if (status) and.push({ status });
    if (assignedTo && isId(assignedTo)) and.push({ assignedTo });
    if (open === "true") and.push({ isOpen: true });
    if (search) and.push({ title: new RegExp(escapeRe(search), "i") });
    const issues = await SeoIssue.find({ $and: and }).populate(ISSUE_POPULATE).lean();
    issues.sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || SEV_RANK[a.severity] - SEV_RANK[b.severity] || new Date(b.detectedAt) - new Date(a.detectedAt));
    res.json({ success: true, count: issues.length, data: issues });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

const validateOwner = async (id) => {
  if (!id) return null;
  if (!isId(id)) return "Invalid assignee";
  const u = await User.findOne({ _id: id, department: SEO_DEPT_REGEX, employmentStatus: { $ne: "relieved" }, accountStatus: { $ne: "inactive" } }).select("_id").lean();
  return u ? null : "Issue owner must be an active SEO department member";
};

// POST /api/seo/issues
exports.createIssue = async (req, res) => {
  try {
    const b = req.body || {};
    if (!isId(b.project)) return fail(res, 400, "SEO project is required");
    const project = await SeoProject.findOne({ $and: [{ _id: b.project }, projectScope(req.user)] });
    if (!project) return fail(res, 404, "SEO project not found");
    if (!seo.isSeoLead(req.user) && !isMember(project, req.user._id)) return fail(res, 403, "You are not assigned to this SEO project");

    const title = cleanStr(b.title, 200);
    if (!title) return fail(res, 400, "Issue title is required");
    if (!cfg.ISSUE_CATEGORIES.includes(b.category)) return fail(res, 400, "Valid issue category is required");
    if (b.severity && !cfg.ISSUE_SEVERITIES.includes(b.severity)) return fail(res, 400, "Invalid severity");
    if (b.detectionSource && !cfg.ISSUE_SOURCES.includes(b.detectionSource)) return fail(res, 400, "Invalid detection source");
    const ownerErr = await validateOwner(b.assignedTo);
    if (ownerErr) return fail(res, 400, ownerErr);

    const urls = cleanUrls(b.affectedUrls);
    const dup = await findDuplicate(project._id, b.category, title, urls);
    if (dup) return res.status(409).json({ success: false, message: `An open issue already covers this: "${dup.title}"`, duplicateOf: dup._id });

    const now = new Date();
    const assigned = b.assignedTo || null;
    const issue = await SeoIssue.create({
      project: project._id,
      client: project.client,
      title,
      category: b.category,
      detectedAt: b.detectedAt && !isNaN(new Date(b.detectedAt)) ? new Date(b.detectedAt) : now,
      detectionSource: b.detectionSource || "Manual review",
      affectedUrls: urls,
      severity: b.severity || "Medium",
      businessImpact: cleanStr(b.businessImpact),
      recommendedSolution: cleanStr(b.recommendedSolution),
      assignedTo: assigned,
      status: assigned ? "Assigned" : "Detected",
      fingerprint: fingerprintOf(b.category, title),
      createdBy: req.user._id,
      history: [{ status: assigned ? "Assigned" : "Detected", note: "Issue registered", by: req.user._id, at: now }],
    });
    if (assigned) await notify(req, assigned, `You own the new ${issue.severity} issue "${title}".`, { project: project.backingProject, client: project.client }, issue.severity === "Critical" ? { event: "critical_issue", link: `seo/issues?project=${project._id}`, onceKey: `critical_issue:${issue._id}` } : { link: `seo/issues?project=${project._id}` });

    res.status(201).json({ success: true, data: await SeoIssue.findById(issue._id).populate(ISSUE_POPULATE).lean() });
  } catch (err) {
    if (err.code === 11000) return fail(res, 409, "An open issue for this problem already exists");
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/issues/:id — edit details (not status)
exports.updateIssue = async (req, res) => {
  try {
    const loaded = await loadIssue(req, res);
    if (!loaded) return;
    const { issue, project } = loaded;
    if (!seo.isSeoLead(req.user) && !isMember(project, req.user._id)) return fail(res, 403, "You are not assigned to this SEO project");
    if (!issue.isOpen) return fail(res, 400, "Verified issues are kept as a historical record and cannot be edited");
    const b = req.body || {};

    if (b.title !== undefined) {
      const t = cleanStr(b.title, 200);
      if (!t) return fail(res, 400, "Issue title is required");
      issue.title = t;
    }
    if (b.category !== undefined) {
      if (!cfg.ISSUE_CATEGORIES.includes(b.category)) return fail(res, 400, "Invalid issue category");
      issue.category = b.category;
    }
    if (b.severity !== undefined) {
      if (!cfg.ISSUE_SEVERITIES.includes(b.severity)) return fail(res, 400, "Invalid severity");
      issue.severity = b.severity;
    }
    if (b.detectionSource !== undefined) {
      if (!cfg.ISSUE_SOURCES.includes(b.detectionSource)) return fail(res, 400, "Invalid detection source");
      issue.detectionSource = b.detectionSource;
    }
    if (b.affectedUrls !== undefined) issue.affectedUrls = cleanUrls(b.affectedUrls);
    if (b.businessImpact !== undefined) issue.businessImpact = cleanStr(b.businessImpact);
    if (b.recommendedSolution !== undefined) issue.recommendedSolution = cleanStr(b.recommendedSolution);
    if (b.assignedTo !== undefined) {
      const ownerErr = await validateOwner(b.assignedTo);
      if (ownerErr) return fail(res, 400, ownerErr);
      const changed = String(issue.assignedTo || "") !== String(b.assignedTo || "");
      issue.assignedTo = b.assignedTo || null;
      if (changed && issue.assignedTo && issue.status === "Detected") {
        issue.status = "Assigned";
        issue.history.push({ status: "Assigned", note: "Owner assigned", by: req.user._id });
      }
      if (changed && issue.assignedTo) await notify(req, issue.assignedTo, `You now own the issue "${issue.title}".`, { project: project.backingProject, client: project.client }, { link: `seo/issues?project=${project._id}` });
    }

    if (issue.isModified("title") || issue.isModified("category") || issue.isModified("affectedUrls")) {
      const dup = await findDuplicate(project._id, issue.category, issue.title, issue.affectedUrls, issue._id);
      if (dup) return res.status(409).json({ success: false, message: `An open issue already covers this: "${dup.title}"`, duplicateOf: dup._id });
      issue.fingerprint = fingerprintOf(issue.category, issue.title);
    }
    await issue.save();
    res.json({ success: true, data: await SeoIssue.findById(issue._id).populate(ISSUE_POPULATE).lean() });
  } catch (err) {
    if (err.code === 11000) return fail(res, 409, "An open issue for this problem already exists");
    fail(res, 400, err.message);
  }
};

// POST /api/seo/issues/:id/status { status, note }
exports.setIssueStatus = async (req, res) => {
  try {
    const loaded = await loadIssue(req, res);
    if (!loaded) return;
    const { issue, project } = loaded;
    if (!seo.isSeoLead(req.user) && !isMember(project, req.user._id)) return fail(res, 403, "You are not assigned to this SEO project");
    const next = req.body?.status;
    if (!cfg.ISSUE_TRANSITIONS[issue.status]?.includes(next)) return fail(res, 400, `An issue that is ${issue.status} cannot move to ${next}`);
    if (next === "Assigned" && !issue.assignedTo) return fail(res, 400, "Choose an owner before assigning the issue");
    if (next === "In Progress" && !issue.assignedTo) return fail(res, 400, "Assign an owner before starting work");

    if (next === "Verified") {
      if (!seo.isSeoDept(req.user) && !seo.isAdminOrOm(req.user)) return fail(res, 403, "Only the SEO team can verify a fix");
      // A developer's correction task must be finished before verification
      if (issue.linkedTask) {
        const lt = await Task.findById(issue.linkedTask).select("status").lean();
        if (lt && !["Completed", "In Review"].includes(lt.status)) return fail(res, 400, "The linked correction task is not finished yet");
      }
      issue.verifiedBy = req.user._id;
      issue.verifiedAt = new Date();
      issue.isOpen = false;
    }
    issue.status = next;
    issue.history.push({ status: next, note: cleanStr(req.body?.note, 500), by: req.user._id });
    await issue.save();
    res.json({ success: true, data: await SeoIssue.findById(issue._id).populate(ISSUE_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/issues/:id/task { assignedTo, dueDate, title?, estimatedMinutes? }
// Creates the correction task — typically for a web developer — directly from the issue.
exports.createIssueTask = async (req, res) => {
  try {
    const loaded = await loadIssue(req, res);
    if (!loaded) return;
    const { issue, project } = loaded;
    if (!seo.isSeoLead(req.user) && !isMember(project, req.user._id)) return fail(res, 403, "You are not assigned to this SEO project");
    if (!issue.isOpen) return fail(res, 400, "This issue is already verified");
    const b = req.body || {};

    if (issue.linkedTask) {
      const existing = await Task.findById(issue.linkedTask).select("status").lean();
      if (existing && !["Completed", "Rejected"].includes(existing.status)) return fail(res, 409, "A correction task is already open for this issue");
    }
    if (!isId(b.assignedTo)) return fail(res, 400, "Choose who should fix this");
    const assignee = await User.findOne({ _id: b.assignedTo, employmentStatus: { $ne: "relieved" }, accountStatus: { $ne: "inactive" } }).select("name department").lean();
    const isDev = assignee && cfg.DEVELOPER_DEPT_REGEX.test(assignee.department || "") && !SEO_DEPT_REGEX.test(assignee.department || "");
    const isSeoUser = assignee && SEO_DEPT_REGEX.test(assignee.department || "");
    if (!isDev && !isSeoUser) return fail(res, 400, "Assignee must be a web developer or an SEO team member");
    if (!b.dueDate || isNaN(new Date(b.dueDate))) return fail(res, 400, "Due date is required");

    const dueYmd = /^\d{4}-\d{2}-\d{2}/.test(String(b.dueDate)) ? String(b.dueDate).slice(0, 10) : planner.istYmd(b.dueDate);
    const now = new Date();
    const description = [
      `Issue: ${issue.title} (${issue.severity})`,
      issue.businessImpact && `Impact: ${issue.businessImpact}`,
      issue.recommendedSolution && `Recommended fix: ${issue.recommendedSolution}`,
      issue.affectedUrls.length && `Affected URLs:\n${issue.affectedUrls.join("\n")}`,
    ].filter(Boolean).join("\n\n");

    const task = await Task.create({
      title: cleanStr(b.title, 200) || `Fix: ${issue.title}`,
      project: project.backingProject,
      client: project.client,
      assignedTo: assignee._id,
      createdBy: req.user._id,
      startDate: now,
      dueDate: planner.endOfIstDay(dueYmd),
      priority: issue.severity === "Critical" ? "Top High" : issue.severity === "High" ? "High" : "Medium",
      department: isDev ? assignee.department : "SEO",
      workType: "Technical SEO",
      contentCopy: description,
      status: "Not Started",
      statusHistory: [{ status: "Not Started", startTime: now, endTime: null, duration: 0, date: planner.istYmd(now), user: req.user._id }],
      seo: {
        project: project._id,
        category: "Technical SEO",
        subcategory: cfg.SEO_CATEGORIES["Technical SEO"].includes(issue.category) ? issue.category : "",
        targetUrl: issue.affectedUrls[0] || "",
        origin: "Audit Issue",
        plannedQty: Math.max(issue.affectedUrls.length, 1),
        estimatedMinutes: Math.max(Math.floor(Number(b.estimatedMinutes)) || 0, 0),
        assignMode: "manager",
        template: project.template || "",
        issue: issue._id,
        taskKind: isDev ? "developer" : "seo",
      },
    });

    issue.linkedTask = task._id;
    if (issue.status === "Detected") {
      issue.status = "Assigned";
      issue.history.push({ status: "Assigned", note: `Correction task created for ${assignee.name}`, by: req.user._id });
    } else {
      issue.history.push({ status: issue.status, note: `Correction task created for ${assignee.name}`, by: req.user._id });
    }
    await issue.save();

    await notify(req, assignee._id, `You have been assigned "${task.title}" (${issue.severity} SEO issue).`, { task: task._id, project: project.backingProject, client: project.client }, { event: "task_assigned", link: "seo/tasks?view=mine" });
    res.status(201).json({ success: true, data: await SeoIssue.findById(issue._id).populate(ISSUE_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// Called from taskController.updateTask after an SEO task changes status.
// Keeps the issue in step and tells the SEO owner when a developer finishes the fix.
exports.onSeoTaskStatusChange = async (task, previousStatus, req) => {
  try {
    if (!task.seo?.issue) return;
    const issue = await SeoIssue.findById(task.seo.issue);
    if (!issue || !issue.isOpen) return;
    const who = req.user._id;
    if (task.status === "In Progress" && ["Detected", "Assigned"].includes(issue.status)) {
      issue.status = "In Progress";
      issue.history.push({ status: "In Progress", note: "Correction work started", by: who });
      await issue.save();
    } else if (task.status === "Completed" && ["Detected", "Assigned", "In Progress"].includes(issue.status)) {
      issue.status = "Fixed";
      issue.history.push({ status: "Fixed", note: "Correction task completed", by: who });
      await issue.save();
      await notify(req, issue.assignedTo, `The fix for "${issue.title}" is done — please verify it on the website.`, { task: task._id, project: task.project, client: task.client }, { event: "developer_task_completed", link: `seo/issues?project=${issue.project}` });
    } else if (task.status === "Correction" && issue.status === "Fixed") {
      issue.status = "In Progress";
      issue.history.push({ status: "In Progress", note: "Reopened — changes requested on correction task", by: who });
      await issue.save();
    }
  } catch (_) {
    /* the hook must never break a task update */
  }
};

// ───────────────────────── Daily work schedule ─────────────────────────
const istToday = () => planner.istYmd(new Date());
const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(new Date(`${s}T00:00:00+05:30`));

const ensureScheduleTemplate = async () => {
  let tpl = await SeoScheduleTemplate.findOne({ key: "global" }).lean();
  if (!tpl) {
    await SeoScheduleTemplate.updateOne({ key: "global" }, { $setOnInsert: { sections: cfg.DEFAULT_SCHEDULE_SECTIONS } }, { upsert: true });
    tpl = await SeoScheduleTemplate.findOne({ key: "global" }).lean();
  }
  return tpl;
};

const flatten = (tpl) => tpl.sections.flatMap((s) => s.items.map((i) => ({ section: s.key, sectionTitle: s.title, key: i.key, label: i.label, done: false, doneAt: null })));
const summarize = (doc) => {
  const total = doc?.items?.length || 0;
  const done = doc?.items?.filter((i) => i.done).length || 0;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
};

// GET /api/seo/schedule?date=&user=
exports.getSchedule = async (req, res) => {
  try {
    const date = req.query.date || istToday();
    if (!isYmd(date)) return fail(res, 400, "Invalid date");
    if (date > istToday()) return fail(res, 400, "That day has not started yet");

    let userId = req.user._id;
    if (req.query.user && String(req.query.user) !== String(req.user._id)) {
      if (!seo.isSeoLead(req.user)) return fail(res, 403, "You can only view your own schedule");
      if (!isId(req.query.user)) return fail(res, 400, "Invalid user");
      userId = req.query.user;
    } else if (!seo.isSeoDept(req.user)) {
      return fail(res, 400, "Daily schedules are for SEO specialists. Pick a specialist to view.");
    }

    const [{ loadCalendar }, tpl] = [require("./seoCommitmentController"), await ensureScheduleTemplate()];
    const cal = await loadCalendar({ start: date, end: date });
    const owner = await User.findById(userId).select("name department").lean();
    const isOwn = String(userId) === String(req.user._id);

    if (!cal.isWorking(date)) {
      return res.json({ success: true, data: { date, isWorkingDay: false, owner, editable: false, sections: [], summary: summarize(null) } });
    }

    let doc = await SeoDailyChecklist.findOne({ user: userId, date }).lean();
    // Checklists are generated lazily, only for today and only for the owner (never fabricated for past days)
    if (!doc && date === istToday() && isOwn) {
      doc = await SeoDailyChecklist.findOneAndUpdate({ user: userId, date }, { $setOnInsert: { items: flatten(tpl) } }, { upsert: true, new: true }).lean();
    }

    const sections = [];
    for (const it of doc?.items || []) {
      let s = sections.find((x) => x.key === it.section);
      if (!s) sections.push((s = { key: it.section, title: it.sectionTitle, items: [] }));
      s.items.push({ key: it.key, label: it.label, done: it.done, doneAt: it.doneAt });
    }
    res.json({ success: true, data: { date, isWorkingDay: true, owner, editable: isOwn && date === istToday(), notGenerated: !doc, sections, summary: summarize(doc) } });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// POST /api/seo/schedule/toggle { date, key, done }
exports.toggleScheduleItem = async (req, res) => {
  try {
    if (!seo.isSeoDept(req.user)) return fail(res, 403, "Only SEO specialists keep a daily schedule");
    const { date, key, done } = req.body || {};
    if (date !== istToday()) return fail(res, 400, "Only today's checklist can be updated");
    if (typeof key !== "string" || typeof done !== "boolean") return fail(res, 400, "Invalid item");
    const doc = await SeoDailyChecklist.findOneAndUpdate(
      { user: req.user._id, date, "items.key": key },
      { $set: { "items.$.done": done, "items.$.doneAt": done ? new Date() : null } },
      { new: true }
    ).lean();
    if (!doc) return fail(res, 404, "Checklist item not found");
    res.json({ success: true, data: { key, done, summary: summarize(doc) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// GET /api/seo/schedule/template
exports.getScheduleTemplate = async (req, res) => {
  try {
    res.json({ success: true, data: (await ensureScheduleTemplate()).sections });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// PUT /api/seo/schedule/template { sections } — lead only; only affects days generated afterwards
exports.updateScheduleTemplate = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can edit the schedule");
    const input = req.body?.sections;
    if (!Array.isArray(input) || input.length < 1 || input.length > 10) return fail(res, 400, "A schedule needs 1 to 10 sections");
    const seen = new Set();
    const uid = (prefix) => {
      let k;
      do k = `${prefix}_${Math.random().toString(36).slice(2, 8)}`; while (seen.has(k));
      return k;
    };
    const sections = [];
    for (const s of input) {
      const title = cleanStr(s?.title, 80);
      if (!title) return fail(res, 400, "Every section needs a title");
      let skey = cleanStr(s.key, 40);
      if (!skey || seen.has(skey)) skey = uid("sec");
      seen.add(skey);
      const items = [];
      for (const it of (Array.isArray(s.items) ? s.items : []).slice(0, 30)) {
        const label = cleanStr(it?.label, 120);
        if (!label) continue;
        let ikey = cleanStr(it.key, 40);
        if (!ikey || seen.has(ikey)) ikey = uid("item");
        seen.add(ikey);
        items.push({ key: ikey, label });
      }
      if (!items.length) return fail(res, 400, `Section "${title}" needs at least one checklist item`);
      sections.push({ key: skey, title, items });
    }
    await ensureScheduleTemplate();
    await SeoScheduleTemplate.updateOne({ key: "global" }, { $set: { sections, updatedBy: req.user._id } });
    res.json({ success: true, data: sections });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// GET /api/seo/schedule/team?days=7 — lead view of process discipline
exports.teamSchedule = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can view team discipline");
    const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 31);
    const to = istToday();
    const from = planner.addDays(to, -(days - 1));
    const users = await User.find({ department: SEO_DEPT_REGEX, employmentStatus: { $ne: "relieved" }, accountStatus: { $ne: "inactive" } }).select("name department").sort({ name: 1 }).lean();
    const docs = await SeoDailyChecklist.find({ user: { $in: users.map((u) => u._id) }, date: { $gte: from, $lte: to } }).lean();
    const data = users.map((u) => {
      const mine = docs.filter((d) => String(d.user) === String(u._id));
      const totals = mine.reduce((a, d) => { const s = summarize(d); return { done: a.done + s.done, total: a.total + s.total }; }, { done: 0, total: 0 });
      return {
        user: u,
        daysOpened: mine.length,
        days: mine.sort((a, b) => (a.date < b.date ? 1 : -1)).map((d) => ({ date: d.date, ...summarize(d) })),
        percent: totals.total ? Math.round((totals.done / totals.total) * 100) : null,
      };
    });
    res.json({ success: true, data: { from, to, users: data } });
  } catch (err) {
    fail(res, 500, err.message);
  }
};
