const mongoose = require("mongoose");
const Task = require("../models/Task");
const User = require("../models/User");
const OfficeSettings = require("../models/OfficeSettings");
const CalendarEvent = require("../models/CalendarEvent");
const SeoProject = require("../models/SeoProject");
const SeoTemplate = require("../models/SeoTemplate");
const SeoCommitment = require("../models/SeoCommitment");
const SeoCycle = require("../models/SeoCycle");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const seo = require("./seoController");
const seoNotify = require("../utils/seoNotify");

const { projectScope, fail, isId, str, escapeRe, SEO_DEPT_REGEX } = seo.helpers;

const FREQUENCIES = ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "Custom"];
const DEFAULT_QTY = { Daily: 20, Weekly: 4, Biweekly: 2, Monthly: 1, Quarterly: 1, Custom: 1 };
const CLOSED = ["Completed", "Rejected"];

const currentCycleKey = (project) => planner.cycleKeyFor(project, planner.istYmd(new Date()));

// Working days from Office Settings, holidays from the shared calendar (category "Holiday")
const loadCalendar = async (window) => {
  const [settings, events] = await Promise.all([
    OfficeSettings.findOne({ key: "global" }).select("workingDays").lean(),
    CalendarEvent.find({
      category: "Holiday",
      date: { $lte: planner.endOfIstDay(window.end) },
      $or: [{ endDate: { $gte: new Date(`${window.start}T00:00:00+05:30`) } }, { endDate: null, date: { $gte: new Date(`${window.start}T00:00:00+05:30`) } }],
    })
      .select("date endDate")
      .lean(),
  ]);
  const holidays = [];
  for (const e of events) {
    const from = planner.istYmd(e.date);
    const to = e.endDate ? planner.istYmd(e.endDate) : from;
    for (let d = from, i = 0; d <= to && i < 62; d = planner.addDays(d, 1), i += 1) holidays.push(d);
  }
  return planner.makeCalendar({ workingDays: settings?.workingDays?.length ? settings.workingDays : [1, 2, 3, 4, 5, 6], holidays });
};

const loadProject = async (req, res, { lead = false } = {}) => {
  if (!isId(req.params.id)) {
    fail(res, 400, "Invalid project id");
    return null;
  }
  if (lead && !seo.isSeoLead(req.user)) {
    fail(res, 403, "Only SEO leads and managers can do this");
    return null;
  }
  const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] });
  if (!project) fail(res, 404, "SEO project not found");
  return project;
};

const resolveCycle = (project, key, res) => {
  const k = key || currentCycleKey(project);
  const window = planner.cycleWindow(k, project);
  if (!window) {
    fail(res, 400, "Invalid cycle");
    return null;
  }
  // A recurring project's cycle keys must match its execution cycle
  if (project.executionCycle === "Monthly" && !/^\d{4}-\d{2}$/.test(k)) return (fail(res, 400, "This project runs monthly cycles (YYYY-MM)"), null);
  if (project.executionCycle === "Quarterly" && !/^\d{4}-Q[1-4]$/.test(k)) return (fail(res, 400, "This project runs quarterly cycles (YYYY-Qn)"), null);
  if (project.executionCycle === "None" && k !== "once") return (fail(res, 400, "This project has a single plan"), null);
  return window;
};

// ───────────────────────── Progress (commitment accounting) ─────────────────────────
const qtyOf = (t) => Math.max(Number(t.seo?.plannedQty) || 0, 0);
const verifiedQtyOf = (t) => (t.seo?.actualQty != null ? Math.max(Number(t.seo.actualQty), 0) : qtyOf(t));
const normUrl = (u) => (u || "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

// Verified quantity with duplicate protection: several tasks pointing at the same URL
// for the same commitment+cycle count that deliverable once (the largest claim wins).
const dedupVerified = (tasks) => {
  const byUrl = new Map();
  let total = 0;
  for (const t of tasks) {
    const q = verifiedQtyOf(t);
    const url = normUrl(t.seo?.targetUrl);
    if (!url) {
      total += q;
      continue;
    }
    byUrl.set(url, Math.max(byUrl.get(url) || 0, q));
  }
  for (const q of byUrl.values()) total += q;
  return total;
};

const computeStats = async (commitments, cycleKey, window, cal) => {
  if (!commitments.length) return {};
  const ids = commitments.map((c) => c._id);
  const tasks = await Task.find({ "seo.commitment": { $in: ids } })
    .select("status dueDate seo.cycle seo.plannedQty seo.actualQty seo.targetUrl seo.commitment")
    .lean();
  const now = Date.now();
  const out = {};
  for (const c of commitments) {
    const mine = tasks.filter((t) => String(t.seo.commitment) === String(c._id));
    const inCycle = mine.filter((t) => t.seo.cycle === cycleKey);
    const live = inCycle.filter((t) => t.status !== "Rejected");
    const sum = (arr) => arr.reduce((a, t) => a + qtyOf(t), 0);
    const planned = sum(live.filter((t) => ["Not Started", "Pending", "On Hold", "Blocked"].includes(t.status)));
    const inProgress = sum(live.filter((t) => ["In Progress", "Correction"].includes(t.status)));
    const submitted = sum(live.filter((t) => t.status === "In Review"));
    const verified = dedupVerified(live.filter((t) => t.status === "Completed"));
    const overdue = sum(live.filter((t) => !CLOSED.includes(t.status) && t.dueDate && new Date(t.dueDate).getTime() < now));
    const dueThisCycle = live.length > 0 || (window && planner.planCommitment(c, window, cal).length > 0);
    const committed = dueThisCycle ? c.targetQty : 0;
    const backlog = mine.filter((t) => t.seo.cycle !== cycleKey && !CLOSED.includes(t.status));
    out[String(c._id)] = {
      committed,
      planned,
      inProgress,
      submitted,
      verified,
      remaining: Math.max(committed - verified, 0),
      unplanned: Math.max(committed - (planned + inProgress + submitted + verified), 0),
      overdue,
      taskCount: live.length,
      dueThisCycle,
      backlog: {
        tasks: backlog.length,
        qty: sum(backlog),
        overdue: backlog.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < now).length,
      },
    };
  }
  return out;
};
exports.computeStats = computeStats;

// ───────────────────────── Commitments CRUD ─────────────────────────
const COMMIT_POPULATE = [{ path: "assignedSpecialist", select: "name department" }];

// GET /api/seo/projects/:id/commitments?cycle=
exports.listCommitments = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const window = resolveCycle(project, req.query.cycle, res);
    if (!window) return;

    const [commitments, cycleDoc, cal] = await Promise.all([
      SeoCommitment.find({ project: project._id }).populate(COMMIT_POPULATE).sort({ createdAt: 1 }).lean(),
      SeoCycle.findOne({ project: project._id, key: window.key }).populate({ path: "planApprovedBy", select: "name" }).lean(),
      loadCalendar(window),
    ]);
    const stats = await computeStats(commitments.filter((c) => c.status !== "Draft"), window.key, window, cal);

    const rows = commitments.map((c) => ({ ...c, stats: stats[String(c._id)] || null }));
    const active = rows.filter((r) => r.stats);
    const totals = active.reduce(
      (a, r) => {
        ["committed", "planned", "inProgress", "submitted", "verified", "remaining", "overdue", "unplanned"].forEach((k) => (a[k] += r.stats[k]));
        a.backlogTasks += r.stats.backlog.tasks;
        return a;
      },
      { committed: 0, planned: 0, inProgress: 0, submitted: 0, verified: 0, remaining: 0, overdue: 0, unplanned: 0, backlogTasks: 0 }
    );

    res.json({
      success: true,
      data: {
        project: { _id: project._id, name: project.name, status: project.status, executionCycle: project.executionCycle, template: project.template },
        cycle: { ...window, planApprovedAt: cycleDoc?.planApprovedAt || null, planApprovedBy: cycleDoc?.planApprovedBy || null, generatedTaskCount: cycleDoc?.generatedTaskCount || 0 },
        commitments: rows,
        totals,
      },
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

const validateAssignee = async (id) => {
  if (!id) return null;
  if (!isId(id)) return "Invalid specialist";
  const u = await User.findOne({
    _id: id,
    department: SEO_DEPT_REGEX,
    employmentStatus: { $ne: "relieved" },
    accountStatus: { $ne: "inactive" },
  })
    .select("_id")
    .lean();
  return u ? null : "Assigned specialist must be an active SEO department member";
};

// Validates + normalises writable commitment fields; returns { data } or { error }
const readCommitmentBody = async (b, existing) => {
  const data = {};
  const has = (k) => b[k] !== undefined;
  if (has("name")) {
    data.name = str(b.name);
    if (!data.name) return { error: "Commitment name is required" };
  }
  if (has("category")) {
    if (!(await require("../utils/seoCategories").get())[b.category]) return { error: "Valid SEO category is required" };
    data.category = b.category;
  }
  if (has("subcategory")) data.subcategory = str(b.subcategory);
  if (has("targetQty")) {
    const q = Math.floor(Number(b.targetQty));
    if (!Number.isFinite(q) || q < 1) return { error: "Target quantity must be at least 1" };
    data.targetQty = q;
  }
  if (has("unit")) data.unit = str(b.unit) || "task";
  if (has("frequency")) {
    if (!FREQUENCIES.includes(b.frequency)) return { error: "Invalid frequency" };
    data.frequency = b.frequency;
  }
  const freq = data.frequency || existing?.frequency;
  if (freq === "Custom") {
    const n = Math.floor(Number(has("customIntervalDays") ? b.customIntervalDays : existing?.customIntervalDays));
    if (!Number.isFinite(n) || n < 1) return { error: "Custom interval must be at least 1 day" };
    data.customIntervalDays = n;
  } else if (has("frequency")) data.customIntervalDays = 0;
  if (has("dueDay")) data.dueDay = Math.min(Math.max(Math.floor(Number(b.dueDay)) || 0, 0), 31);
  if (has("estimatedMinutes")) data.estimatedMinutes = Math.max(Math.floor(Number(b.estimatedMinutes)) || 0, 0);
  if (has("completionRequirements")) data.completionRequirements = str(b.completionRequirements);
  if (has("evidenceRequired")) data.evidenceRequired = !!b.evidenceRequired;
  if (has("startDate")) data.startDate = b.startDate || null;
  if (has("endDate")) data.endDate = b.endDate || null;
  const s = data.startDate !== undefined ? data.startDate : existing?.startDate;
  const e = data.endDate !== undefined ? data.endDate : existing?.endDate;
  if (s && e && new Date(e) < new Date(s)) return { error: "End date cannot be before start date" };
  if (has("assignedSpecialist")) {
    const err = await validateAssignee(b.assignedSpecialist);
    if (err) return { error: err };
    data.assignedSpecialist = b.assignedSpecialist || null;
  }
  return { data };
};

// POST /api/seo/projects/:id/commitments
exports.createCommitment = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    const b = req.body || {};
    const { data, error } = await readCommitmentBody({ frequency: "Monthly", unit: "task", ...b });
    if (error) return fail(res, 400, error);
    for (const k of ["name", "category", "targetQty"]) if (data[k] === undefined) return fail(res, 400, `${k} is required`);

    const dup = await SeoCommitment.exists({ project: project._id, status: { $ne: "Ended" }, name: new RegExp(`^${escapeRe(data.name)}$`, "i") });
    if (dup) return fail(res, 409, "This project already has a commitment with that name");

    const approve = b.approve === true;
    const c = await SeoCommitment.create({
      ...data,
      project: project._id,
      client: project.client,
      status: approve ? "Approved" : "Draft",
      approvedBy: approve ? req.user._id : null,
      approvedAt: approve ? new Date() : null,
      createdBy: req.user._id,
    });
    project.activity.push({ action: "commitment", detail: `Commitment "${c.name}" added (${c.status})`, user: req.user._id });
    await project.save();
    res.status(201).json({ success: true, data: await SeoCommitment.findById(c._id).populate(COMMIT_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

const loadCommitment = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid commitment id"), null;
  if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can do this"), null;
  const c = await SeoCommitment.findById(req.params.id);
  if (!c) return fail(res, 404, "Commitment not found"), null;
  const project = await SeoProject.findById(c.project);
  if (!project) return fail(res, 404, "SEO project not found"), null;
  return { c, project };
};

// PUT /api/seo/commitments/:id — edits never rewrite tasks that were already generated
exports.updateCommitment = async (req, res) => {
  try {
    const loaded = await loadCommitment(req, res);
    if (!loaded) return;
    const { c, project } = loaded;
    const { data, error } = await readCommitmentBody(req.body || {}, c);
    if (error) return fail(res, 400, error);
    if (data.name && data.name.toLowerCase() !== c.name.toLowerCase()) {
      const dup = await SeoCommitment.exists({ _id: { $ne: c._id }, project: c.project, status: { $ne: "Ended" }, name: new RegExp(`^${escapeRe(data.name)}$`, "i") });
      if (dup) return fail(res, 409, "This project already has a commitment with that name");
    }
    Object.assign(c, data);
    await c.save();
    project.activity.push({ action: "commitment", detail: `Commitment "${c.name}" updated`, user: req.user._id });
    await project.save();
    res.json({ success: true, data: await SeoCommitment.findById(c._id).populate(COMMIT_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

const TRANSITIONS = { Draft: ["Approved", "Ended"], Approved: ["Paused", "Ended"], Paused: ["Approved", "Ended"], Ended: [] };

// POST /api/seo/commitments/:id/status { status }
exports.setCommitmentStatus = async (req, res) => {
  try {
    const loaded = await loadCommitment(req, res);
    if (!loaded) return;
    const { c, project } = loaded;
    const next = req.body?.status;
    if (!TRANSITIONS[c.status]?.includes(next)) return fail(res, 400, `Cannot change a ${c.status} commitment to ${next}`);
    c.status = next;
    if (next === "Approved") {
      c.approvedBy = req.user._id;
      c.approvedAt = new Date();
    }
    await c.save();
    project.activity.push({ action: "commitment", detail: `Commitment "${c.name}" → ${next}`, user: req.user._id });
    await project.save();
    res.json({ success: true, data: await SeoCommitment.findById(c._id).populate(COMMIT_POPULATE).lean() });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/projects/:id/commitments/from-template — idempotent (skips names that exist)
exports.importFromTemplate = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    const tpl = await SeoTemplate.findOne({ key: project.template }).lean();
    if (!tpl || !tpl.defaultTasks?.length) return fail(res, 400, "This template has no suggested commitments");

    const existing = await SeoCommitment.find({ project: project._id, status: { $ne: "Ended" } }).select("name").lean();
    const names = new Set(existing.map((e) => e.name.toLowerCase()));
    let created = 0;
    for (const t of tpl.defaultTasks) {
      if (names.has(t.title.toLowerCase())) continue;
      const frequency = FREQUENCIES.includes(t.frequency) ? t.frequency : "Monthly"; // "One-time" → single occurrence
      await SeoCommitment.create({
        project: project._id,
        client: project.client,
        name: t.title,
        category: t.category,
        subcategory: t.subcategory || "",
        targetQty: t.targetQty > 0 ? t.targetQty : DEFAULT_QTY[frequency] || 1,
        unit: t.unit || "task",
        frequency,
        dueDay: t.dueDay || 0,
        completionRequirements: [t.completionRequirements, t.qcRequirements && `QC: ${t.qcRequirements}`].filter(Boolean).join("\n"),
        evidenceRequired: !!t.evidenceRequired,
        estimatedMinutes: t.estimatedMinutes || 60,
        assignedSpecialist: project.primarySpecialist || null,
        template: tpl.key,
        status: "Draft",
        createdBy: req.user._id,
      });
      created += 1;
    }
    if (created) {
      project.activity.push({ action: "commitment", detail: `${created} suggested commitment(s) imported from "${tpl.name}"`, user: req.user._id });
      await project.save();
    }
    res.json({ success: true, data: { created, skipped: tpl.defaultTasks.length - created } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Monthly plan: preview → approve → generate ─────────────────────────
const buildPlan = async (project, window) => {
  const [commitments, cal] = await Promise.all([
    SeoCommitment.find({ project: project._id, status: "Approved" }).populate(COMMIT_POPULATE).sort({ createdAt: 1 }).lean(),
    loadCalendar(window),
  ]);
  const items = [];
  const notices = [];
  for (const c of commitments) {
    const plan = planner.planCommitment(c, window, cal);
    if (!plan.length) {
      notices.push({ commitment: c.name, message: "No due date falls in this cycle (frequency, start/end date or holidays)." });
      continue;
    }
    const assignee = c.assignedSpecialist || null;
    for (const p of plan) {
      items.push({
        key: planner.generationKey(c._id, window.key, p.dueYmd),
        commitmentId: c._id,
        commitmentName: c.name,
        category: c.category,
        subcategory: c.subcategory,
        title: p.total > 1 ? `${c.name} (${p.index}/${p.total}) – ${window.label}` : `${c.name} – ${window.label}`,
        dueYmd: p.dueYmd,
        qty: p.qty,
        unit: c.unit,
        estimatedMinutes: c.estimatedMinutes,
        assignee: assignee ? { _id: assignee._id, name: assignee.name } : null,
        completionRequirements: c.completionRequirements,
        evidenceRequired: c.evidenceRequired,
      });
    }
    if (!assignee && !project.primarySpecialist) notices.push({ commitment: c.name, message: "No specialist set — tasks go to the open pool." });
  }
  const existing = items.length ? await Task.find({ "seo.generationKey": { $in: items.map((i) => i.key) } }).select("seo.generationKey").lean() : [];
  const have = new Set(existing.map((t) => t.seo.generationKey));
  items.forEach((i) => (i.exists = have.has(i.key)));
  return { items, notices, commitments };
};

// GET /api/seo/projects/:id/plan?cycle=  — read-only preview
exports.previewPlan = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const window = resolveCycle(project, req.query.cycle, res);
    if (!window) return;
    const { items, notices } = await buildPlan(project, window);
    res.json({
      success: true,
      data: {
        cycle: window,
        canGenerate: ["Onboarding", "Active"].includes(project.status),
        projectStatus: project.status,
        items,
        notices,
        summary: { total: items.length, new: items.filter((i) => !i.exists).length, existing: items.filter((i) => i.exists).length },
      },
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// POST /api/seo/projects/:id/plan/generate { cycle, exclude: [key] }
// Idempotent: tasks are keyed commitment:cycle:date under a unique index, so re-running never duplicates.
exports.generatePlan = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    if (!["Onboarding", "Active"].includes(project.status)) return fail(res, 400, `Tasks cannot be generated for a project that is ${project.status}`);
    const window = resolveCycle(project, req.body?.cycle, res);
    if (!window) return;

    const exclude = new Set(Array.isArray(req.body?.exclude) ? req.body.exclude.map(String) : []);
    const { items } = await buildPlan(project, window);
    const todo = items.filter((i) => !i.exists && !exclude.has(i.key));

    const now = new Date();
    const todayStr = planner.istYmd(now);
    let created = 0;
    let skipped = items.filter((i) => i.exists).length;
    const byAssignee = {};

    for (const i of todo) {
      const assigneeId = i.assignee?._id || project.primarySpecialist || null;
      try {
        await Task.create({
          title: i.title,
          project: project.backingProject,
          client: project.client,
          assignedTo: assigneeId,
          createdBy: req.user._id,
          startDate: now,
          dueDate: planner.endOfIstDay(i.dueYmd),
          priority: project.priority || "Medium",
          department: "SEO",
          workType: i.category,
          status: "Not Started",
          statusHistory: [{ status: "Not Started", startTime: now, endTime: null, duration: 0, date: todayStr, user: req.user._id }],
          seo: {
            project: project._id,
            category: i.category,
            subcategory: i.subcategory || "",
            origin: "Monthly Commitment",
            plannedQty: i.qty,
            estimatedMinutes: i.estimatedMinutes || 0,
            completionCriteria: i.completionRequirements || "",
            evidenceRequired: !!i.evidenceRequired,
            assignMode: assigneeId ? "manager" : "",
            commitment: i.commitmentId,
            cycle: window.key,
            template: project.template,
            generationKey: i.key,
          },
        });
        created += 1;
        if (assigneeId) byAssignee[String(assigneeId)] = (byAssignee[String(assigneeId)] || 0) + 1;
      } catch (e) {
        if (e.code === 11000) skipped += 1; // another run created it first
        else throw e;
      }
    }

    await SeoCycle.findOneAndUpdate(
      { project: project._id, key: window.key },
      {
        $setOnInsert: { client: project.client, label: window.label, startDate: new Date(`${window.start}T00:00:00+05:30`), endDate: planner.endOfIstDay(window.end) },
        $set: { planApprovedBy: req.user._id, planApprovedAt: now },
        $inc: { generatedTaskCount: created },
        $push: { generationRuns: { at: now, by: req.user._id, created, skippedExisting: skipped } },
      },
      { upsert: true }
    );

    project.activity.push({ action: "plan", detail: `${window.label}: ${created} task(s) generated, ${skipped} already existed`, user: req.user._id });
    await project.save();

    // One notification per specialist, not one per task
    for (const [uid, n] of Object.entries(byAssignee)) {
      await seoNotify.send({
        io: req.app.get("io"),
        sender: req.user._id,
        recipient: uid,
        message: `${n} SEO task${n > 1 ? "s" : ""} generated for ${project.name} (${window.label}).`,
        event: "task_assigned",
        link: `seo/tasks?view=mine&project=${project._id}`,
        extra: { project: project.backingProject, client: project.client },
      });
    }

    res.json({ success: true, data: { created, skippedExisting: skipped, excluded: items.filter((i) => !i.exists && exclude.has(i.key)).length, cycle: window.key } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Carry-forward ─────────────────────────
// POST /api/seo/tasks/:id/carry-forward { dueDate, reason }
// Unfinished work is never silently reset: the task keeps its original cycle (so the commitment
// still shows it as remaining) and the approved move is recorded in its history.
exports.carryForward = async (req, res) => {
  try {
    if (!seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can carry work forward");
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } });
    if (!task) return fail(res, 404, "SEO task not found");
    if (CLOSED.includes(task.status)) return fail(res, 400, "Completed tasks cannot be carried forward");

    const ymd = str(req.body?.dueDate).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || isNaN(new Date(ymd))) return fail(res, 400, "New due date is required");
    if (ymd < planner.istYmd(new Date())) return fail(res, 400, "New due date cannot be in the past");

    const toDue = planner.endOfIstDay(ymd);
    task.seo.carryForwards.push({ fromDue: task.dueDate, toDue, reason: str(req.body?.reason), by: req.user._id });
    task.dueDate = toDue;
    await task.save();

    const populated = await Task.findById(task._id)
      .populate([{ path: "client", select: "companyName color icon" }, { path: "assignedTo", select: "name department" }, { path: "createdBy", select: "name department" }])
      .lean();
    res.json({ success: true, data: populated });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

exports.loadCalendar = loadCalendar;
