const mongoose = require("mongoose");
const Client = require("../models/Client");
const Project = require("../models/Project");
const Task = require("../models/Task");
const User = require("../models/User");
const SeoProject = require("../models/SeoProject");
const SeoTemplate = require("../models/SeoTemplate");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const SeoCommitment = require("../models/SeoCommitment");
const SeoCycle = require("../models/SeoCycle");
const SeoGoal = require("../models/SeoGoal");
const SeoIssue = require("../models/SeoIssue");
const SeoReport = require("../models/SeoReport");
const SeoIntegration = require("../models/SeoIntegration");
const { SeoMetricSnapshot } = SeoIntegration;
const SeoKeyword = require("../models/SeoKeyword");
const { SeoKeywordHistory } = SeoKeyword;
const seoNotify = require("../utils/seoNotify");
const categories = require("../utils/seoCategories");

const isId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));
const str = (v) => (typeof v === "string" ? v.trim() : "");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const istDate = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// ───────────────────────── Access helpers ─────────────────────────
const isAdminOrOm = (u) => ["admin", "operationmanager"].includes((u?.role || "").toLowerCase());
const isSeoDept = (u) => /\bseo\b|search engine/i.test(u?.department || "");
// SEO Lead = SEO department with a lead / head / manager title (admin & OM count as managers)
const isSeoLead = (u) => isAdminOrOm(u) || (isSeoDept(u) && /lead|head|manager/i.test(u?.department || ""));
const SEO_DEPT_REGEX = /\bseo\b|search engine/i;

exports.isAdminOrOm = isAdminOrOm;
exports.isSeoDept = isSeoDept;
exports.isSeoLead = isSeoLead;

const isMember = (project, userId) => {
  const id = String(userId);
  return (
    String(project.primarySpecialist?._id || project.primarySpecialist || "") === id ||
    String(project.projectManager?._id || project.projectManager || "") === id ||
    (project.supportingSpecialists || []).some((s) => String(s?._id || s) === id)
  );
};

// Projects a user can see: managers see all; SEO staff see only projects they belong to.
const projectScope = (user) => {
  if (isSeoLead(user)) return {};
  return {
    $or: [
      { primarySpecialist: user._id },
      { supportingSpecialists: user._id },
      { projectManager: user._id },
    ],
  };
};

const fail = (res, code, message) => res.status(code).json({ success: false, message });

const activeSeoUsers = async (extra = {}) =>
  User.find({
    employmentStatus: { $ne: "relieved" },
    accountStatus: { $ne: "inactive" },
    ...extra,
  })
    .select("name email role department profile")
    .populate({ path: "profile", select: "profileImage" })
    .sort({ name: 1 })
    .lean();

const ensureTemplates = async () => {
  const count = await SeoTemplate.countDocuments({ isDefault: true });
  if (count >= cfg.DEFAULT_TEMPLATES.length) return;
  for (const tpl of cfg.DEFAULT_TEMPLATES) {
    // $setOnInsert: never overwrite a template a manager has customised
    await SeoTemplate.updateOne({ key: tpl.key }, { $setOnInsert: { ...tpl, isDefault: true } }, { upsert: true });
  }
};

const checklistProgress = (items = []) => {
  const applicable = items.filter((i) => i.status !== "Not Applicable");
  if (applicable.length === 0) return 100;
  return Math.round((applicable.filter((i) => i.status === "Done").length / applicable.length) * 100);
};

const decorateProject = (p) => ({
  ...p,
  checklistProgress: checklistProgress(p.onboardingChecklist),
});

const PROJECT_POPULATE = [
  { path: "client", select: "companyName color icon status industry assignedTo branch" },
  { path: "primarySpecialist", select: "name department profile", populate: { path: "profile", select: "profileImage" } },
  { path: "supportingSpecialists", select: "name department" },
  { path: "projectManager", select: "name department" },
];

// ───────────────────────── Meta & lookups ─────────────────────────
// GET /api/seo/meta
exports.getMeta = async (req, res) => {
  try {
    await ensureTemplates();
    const [templates, seoUsers, managerUsers, developers] = await Promise.all([
      SeoTemplate.find({ active: true }).select("key name description services onboardingChecklist defaultTasks milestones suggestedGoals version").sort({ createdAt: 1 }).lean(),
      activeSeoUsers({ department: SEO_DEPT_REGEX }),
      activeSeoUsers({ role: { $in: ["admin", "operationmanager"] } }),
      activeSeoUsers({ department: cfg.DEVELOPER_DEPT_REGEX }),
    ]);
    const leads = seoUsers.filter((u) => /lead|head|manager/i.test(u.department || ""));
    const managers = [...managerUsers, ...leads].filter((u, i, a) => a.findIndex((x) => String(x._id) === String(u._id)) === i);

    res.json({
      success: true,
      data: {
        categories: await categories.get(),
        services: cfg.SEO_SERVICES,
        projectTypes: cfg.PROJECT_TYPES,
        projectStatuses: cfg.PROJECT_STATUSES,
        health: cfg.PROJECT_HEALTH,
        phases: cfg.PROJECT_PHASES,
        taskOrigins: cfg.TASK_ORIGINS,
        templates,
        evidenceSpecs: cfg.EVIDENCE_SPECS,
        defaultEvidenceSpec: cfg.DEFAULT_EVIDENCE_SPEC,
        blockerTypes: cfg.BLOCKER_TYPES,
        limits: cfg.BULK_LIMITS,
        recurrence: Object.fromEntries(Object.entries(cfg.RECURRENCE).map(([k, v]) => [k, { label: v.label, max: v.max, days: v.days || 0, months: v.months || 0 }])),
        attachmentRules: { maxFiles: cfg.ATTACHMENTS.maxFiles, maxMb: Math.round(cfg.ATTACHMENTS.maxBytes / 1024 / 1024), extensions: cfg.ATTACHMENTS.extensions },
        issue: { categories: cfg.ISSUE_CATEGORIES, severities: cfg.ISSUE_SEVERITIES, sources: cfg.ISSUE_SOURCES, statuses: cfg.ISSUE_STATUSES },
        keyword: { intents: cfg.KEYWORD_INTENTS, devices: cfg.KEYWORD_DEVICES, engines: cfg.KEYWORD_ENGINES, priorities: cfg.KEYWORD_PRIORITIES, rules: cfg.KEYWORD_RULES },
        goal: { categories: cfg.GOAL_CATEGORIES, periods: cfg.GOAL_PERIODS, statuses: cfg.GOAL_STATUSES, sources: cfg.GOAL_SOURCES, metricSuggestions: cfg.GOAL_METRIC_SUGGESTIONS },
        metricFields: cfg.METRIC_FIELDS,
        exemptionTypes: cfg.EXEMPTION_TYPES,
        reportDueDay: cfg.REPORT_DUE_DAY,
        developers: developers.filter((u) => !SEO_DEPT_REGEX.test(u.department || "")),
        specialists: seoUsers,
        managers,
        permissions: {
          isLead: isSeoLead(req.user),
          isSeoDept: isSeoDept(req.user),
          isAdminOrOm: isAdminOrOm(req.user),
        },
      },
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// GET /api/seo/eligible-clients — clients with an SEO service. Never duplicates the Client Master.
exports.getEligibleClients = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can register SEO projects");
    const filter = { status: { $ne: "Inactive" } };
    if (req.query.all !== "true") filter.service = "SEO";
    const clients = await Client.find(filter)
      .select("companyName color icon industry service serviceDetails branch locationLink")
      .sort({ companyName: 1 })
      .lean();

    const used = await SeoProject.aggregate([
      { $match: { status: { $ne: "Cancelled" } } },
      { $group: { _id: "$client", count: { $sum: 1 } } },
    ]);
    const usedMap = {};
    used.forEach((u) => (usedMap[String(u._id)] = u.count));

    res.json({
      success: true,
      data: clients.map((c) => ({
        ...c,
        hasSeoService: (c.service || []).includes("SEO"),
        seoProjectCount: usedMap[String(c._id)] || 0,
        seoServiceDetail: (c.serviceDetails || []).find((s) => s.name === "SEO") || null,
      })),
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// ───────────────────────── SEO Projects ─────────────────────────
// GET /api/seo/projects
exports.listProjects = async (req, res) => {
  try {
    const q = projectScope(req.user);
    const { client, specialist, projectType, status, health, search, service, month, location } = req.query;
    const and = [q];
    if (client && isId(client)) and.push({ client });
    if (specialist && isId(specialist)) and.push({ $or: [{ primarySpecialist: specialist }, { supportingSpecialists: specialist }] });
    if (projectType) and.push({ projectType });
    if (status) and.push({ status });
    if (health) and.push({ health });
    if (service) and.push({ services: service });
    if (search) and.push({ name: new RegExp(escapeRe(search), "i") });
    if (location) and.push({ targetLocation: new RegExp(escapeRe(String(location).slice(0, 100)), "i") });
    // Month (YYYY-MM): projects whose start..end window overlaps that month (no end date = still running)
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ""))) {
      const [y, m] = month.split("-").map(Number);
      const monthStart = new Date(`${month}-01T00:00:00+05:30`);
      const monthEnd = new Date(Date.UTC(y, m, 1) - 330 * 60000); // start of the next month, IST
      and.push({ startDate: { $lt: monthEnd } }, { $or: [{ endDate: null }, { endDate: { $gte: monthStart } }] });
    }

    const projects = await SeoProject.find({ $and: and }).populate(PROJECT_POPULATE).sort({ updatedAt: -1 }).lean();

    // Task counts per project (open / overdue) from the shared Task collection
    const ids = projects.map((p) => p._id);
    const now = new Date();
    const stats = ids.length
      ? await Task.aggregate([
          { $match: { "seo.project": { $in: ids } } },
          {
            $group: {
              _id: "$seo.project",
              total: { $sum: 1 },
              completed: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } },
              overdue: {
                $sum: {
                  $cond: [{ $and: [{ $ne: ["$status", "Completed"] }, { $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] }, 1, 0],
                },
              },
            },
          },
        ])
      : [];
    const sMap = {};
    stats.forEach((s) => (sMap[String(s._id)] = s));

    res.json({
      success: true,
      count: projects.length,
      data: projects.map((p) => ({
        ...decorateProject(p),
        taskStats: sMap[String(p._id)] || { total: 0, completed: 0, overdue: 0 },
      })),
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// GET /api/seo/projects/:id
exports.getProject = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid project id");
    const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] })
      .populate(PROJECT_POPULATE)
      .populate({ path: "activity.user", select: "name" })
      .lean();
    if (!project) return fail(res, 404, "SEO project not found");
    res.json({ success: true, data: decorateProject(project) });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

const pickIds = (arr) => (Array.isArray(arr) ? arr.filter(isId).map(String) : []);

// Validates that every given user id is an active SEO-department user
const validateSeoUsers = async (ids) => {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return null;
  const found = await User.find({
    _id: { $in: unique },
    department: SEO_DEPT_REGEX,
    employmentStatus: { $ne: "relieved" },
    accountStatus: { $ne: "inactive" },
  })
    .select("_id")
    .lean();
  return found.length === unique.length ? null : "Specialists must be active members of the SEO department";
};

// POST /api/seo/projects
exports.createProject = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can register SEO projects");
    const b = req.body || {};

    if (!isId(b.client)) return fail(res, 400, "Client is required");
    const name = str(b.name);
    if (!name) return fail(res, 400, "Project name is required");
    if (b.projectType && !cfg.PROJECT_TYPES.includes(b.projectType)) return fail(res, 400, "Invalid project type");

    const client = await Client.findById(b.client).select("companyName status").lean();
    if (!client) return fail(res, 404, "Client not found");
    if (client.status === "Inactive") return fail(res, 400, "Client is inactive");

    const duplicate = await SeoProject.exists({
      client: b.client,
      status: { $ne: "Cancelled" },
      name: new RegExp(`^${escapeRe(name)}$`, "i"),
    });
    if (duplicate) return fail(res, 409, "This client already has an SEO project with the same name");

    const primary = isId(b.primarySpecialist) ? String(b.primarySpecialist) : null;
    const supporting = pickIds(b.supportingSpecialists).filter((id) => id !== primary);
    const userErr = await validateSeoUsers([primary, ...supporting]);
    if (userErr) return fail(res, 400, userErr);
    const manager = isId(b.projectManager) ? b.projectManager : null;

    await ensureTemplates();
    const tplKey = str(b.template) || "custom";
    const tpl = await SeoTemplate.findOne({ key: tplKey, active: true }).lean();
    if (!tpl) return fail(res, 400, "Selected SEO template not found");

    const services = (Array.isArray(b.services) ? b.services : []).filter((s) => cfg.SEO_SERVICES.includes(s));
    const status = ["Draft", "Onboarding", "Active"].includes(b.status) ? b.status : "Onboarding";
    const isFixed = ["Fixed Duration", "One-time Audit", "Website Migration"].includes(b.projectType);
    if (isFixed && b.endDate && b.startDate && new Date(b.endDate) < new Date(b.startDate)) {
      return fail(res, 400, "End date cannot be before start date");
    }

    const backing = await Project.create({
      name: `SEO · ${client.companyName} · ${name}`,
      client: client._id,
      createdBy: req.user._id,
      access: "Private",
      isSeo: true,
    });

    // Template milestones become real, dated project milestones (copies — later template edits never move them)
    const startYmd = planner.istYmd(b.startDate ? new Date(b.startDate) : new Date());
    const templateMilestones = (tpl.milestones || []).map((m) => ({
      title: m.title,
      dueDate: planner.endOfIstDay(planner.addDays(startYmd, Math.max(Number(m.offsetDays) || 0, 0))),
      source: "template",
    }));

    let project;
    try {
      project = await SeoProject.create({
        client: client._id,
        name,
        website: str(b.website),
        projectType: b.projectType || "Recurring",
        services,
        primarySpecialist: primary,
        supportingSpecialists: supporting,
        projectManager: manager,
        startDate: b.startDate || new Date(),
        endDate: isFixed || b.endDate ? b.endDate || null : null,
        executionCycle: b.projectType === "Recurring" ? b.executionCycle || "Monthly" : "None",
        template: tpl.key,
        businessObjective: str(b.businessObjective),
        targetLocation: str(b.targetLocation),
        targetAudience: str(b.targetAudience),
        priority: ["Low", "Medium", "High", "Top High"].includes(b.priority) ? b.priority : "Medium",
        referenceLink: str(b.referenceLink),
        notes: str(b.notes),
        completionCriteria: str(b.completionCriteria),
        milestones: templateMilestones,
        templateVersion: tpl.version || 1,
        status,
        // Checklist is a copy — later template edits never rewrite it
        onboardingChecklist: status === "Draft" ? [] : tpl.onboardingChecklist.map((i) => ({ key: i.key, label: i.label })),
        backingProject: backing._id,
        createdBy: req.user._id,
        activity: [{ action: "created", detail: `Project registered from template "${tpl.name}"`, user: req.user._id }],
      });
    } catch (e) {
      await Project.deleteOne({ _id: backing._id });
      throw e;
    }

    const populated = await SeoProject.findById(project._id).populate(PROJECT_POPULATE).lean();

    // Tell the assigned specialists
    const notify = [primary, ...supporting].filter(Boolean).filter((id) => id !== String(req.user._id));
    for (const rid of notify) {
      await seoNotify.send({
        io: req.app.get("io"),
        sender: req.user._id,
        recipient: rid,
        message: `You have been added to the SEO project "${name}" for ${client.companyName}.`,
        link: `seo/projects/${project._id}`,
        extra: { project: backing._id, client: client._id, clientName: client.companyName },
      });
    }

    res.status(201).json({ success: true, data: decorateProject(populated) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/projects/:id
exports.updateProject = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can edit SEO projects");
    if (!isId(req.params.id)) return fail(res, 400, "Invalid project id");
    const project = await SeoProject.findById(req.params.id);
    if (!project) return fail(res, 404, "SEO project not found");
    const b = req.body || {};
    const changes = [];

    const setIf = (field, val, allowed) => {
      if (val === undefined) return;
      if (allowed && !allowed.includes(val)) throw new Error(`Invalid ${field}`);
      if (String(project[field] ?? "") !== String(val ?? "")) {
        changes.push(`${field}: ${project[field] ?? "—"} → ${val ?? "—"}`);
        project[field] = val;
      }
    };

    ["name", "website", "businessObjective", "targetLocation", "targetAudience", "referenceLink", "notes", "completionCriteria"].forEach((f) => {
      if (b[f] !== undefined) setIf(f, str(b[f]));
    });
    if (project.name === "") return fail(res, 400, "Project name is required");
    setIf("status", b.status, cfg.PROJECT_STATUSES);
    setIf("health", b.health, cfg.PROJECT_HEALTH);
    setIf("phase", b.phase, cfg.PROJECT_PHASES);
    setIf("priority", b.priority, ["Low", "Medium", "High", "Top High"]);
    setIf("projectType", b.projectType, cfg.PROJECT_TYPES);
    if (b.startDate !== undefined) project.startDate = b.startDate || project.startDate;
    if (b.endDate !== undefined) project.endDate = b.endDate || null;
    if (project.endDate && project.startDate && project.endDate < project.startDate) {
      return fail(res, 400, "End date cannot be before start date");
    }
    if (Array.isArray(b.services)) project.services = b.services.filter((s) => cfg.SEO_SERVICES.includes(s));

    if (b.primarySpecialist !== undefined || b.supportingSpecialists !== undefined) {
      const primary = b.primarySpecialist !== undefined ? (isId(b.primarySpecialist) ? String(b.primarySpecialist) : null) : String(project.primarySpecialist || "") || null;
      const supporting = (b.supportingSpecialists !== undefined ? pickIds(b.supportingSpecialists) : project.supportingSpecialists.map(String)).filter((id) => id !== primary);
      const userErr = await validateSeoUsers([primary, ...supporting]);
      if (userErr) return fail(res, 400, userErr);
      project.primarySpecialist = primary;
      project.supportingSpecialists = supporting;
      changes.push("team updated");
    }
    if (b.projectManager !== undefined) project.projectManager = isId(b.projectManager) ? b.projectManager : null;

    // Generate onboarding checklist the first time a Draft project leaves Draft
    if (project.status !== "Draft" && project.onboardingChecklist.length === 0) {
      const tpl = await SeoTemplate.findOne({ key: project.template }).lean();
      if (tpl) project.onboardingChecklist = tpl.onboardingChecklist.map((i) => ({ key: i.key, label: i.label }));
    }

    if (changes.length) project.activity.push({ action: "updated", detail: changes.join("; ").slice(0, 500), user: req.user._id });
    await project.save();

    // Keep the backing project's status roughly in step so existing screens don't show stale state
    if (project.backingProject && b.status !== undefined) {
      const map = { Completed: "Completed", Cancelled: "Inactive", "On Hold": "On Hold" };
      await Project.updateOne({ _id: project.backingProject }, { status: map[project.status] || "Active" });
    }

    const populated = await SeoProject.findById(project._id).populate(PROJECT_POPULATE).lean();
    res.json({ success: true, data: decorateProject(populated) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// DELETE /api/seo/projects/:id
exports.deleteProject = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can delete SEO projects");
    if (!isId(req.params.id)) return fail(res, 400, "Invalid project id");

    const project = await SeoProject.findById(req.params.id);
    if (!project) return fail(res, 404, "SEO project not found");

    const pid = project._id;
    await Promise.all([
      SeoCommitment.deleteMany({ project: pid }),
      SeoCycle.deleteMany({ project: pid }),
      SeoGoal.deleteMany({ project: pid }),
      SeoIssue.deleteMany({ project: pid }),
      SeoReport.deleteMany({ project: pid }),
      SeoIntegration.deleteMany({ project: pid }),
      SeoMetricSnapshot.deleteMany({ project: pid }),
      SeoKeyword.deleteMany({ project: pid }),
      SeoKeywordHistory.deleteMany({ project: pid }),
      Task.deleteMany({ "seo.project": pid }),
      project.backingProject ? Project.deleteOne({ _id: project.backingProject }) : Promise.resolve(),
    ]);

    await SeoProject.deleteOne({ _id: pid });
    res.json({ success: true, data: { deleted: true, id: String(pid) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PATCH /api/seo/projects/:id/checklist/:itemId   { status }
exports.updateChecklistItem = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid project id");
    const status = req.body?.status;
    if (!["Pending", "Done", "Not Applicable"].includes(status)) return fail(res, 400, "Invalid checklist status");

    const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] });
    if (!project) return fail(res, 404, "SEO project not found");
    if (status === "Not Applicable" && !isSeoLead(req.user)) return fail(res, 403, "Only leads can mark an item Not Applicable");

    const item = project.onboardingChecklist.id(req.params.itemId);
    if (!item) return fail(res, 404, "Checklist item not found");
    item.status = status;
    item.completedBy = status === "Done" ? req.user._id : null;
    item.completedAt = status === "Done" ? new Date() : null;
    project.activity.push({ action: "checklist", detail: `${item.label}: ${status}`, user: req.user._id });
    await project.save();

    res.json({ success: true, data: { checklist: project.onboardingChecklist, checklistProgress: checklistProgress(project.onboardingChecklist) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── SEO Tasks ─────────────────────────
const TASK_POPULATE = [
  { path: "client", select: "companyName color icon" },
  { path: "assignedTo", select: "name department profile", populate: { path: "profile", select: "profileImage" } },
  { path: "createdBy", select: "name department" },
  { path: "seo.review.by", select: "name" },
  { path: "seo.blocker.by", select: "name" },
  { path: "seo.qcReviewer", select: "name" },
  { path: "attachments.uploadedBy", select: "name" },
];

const decorateTask = (t, seoProjectMap) => {
  const now = Date.now();
  const closed = ["Completed", "Rejected"].includes(t.status);
  return {
    ...t,
    isOverdue: !closed && !!t.dueDate && new Date(t.dueDate).getTime() < now,
    seoProjectName: seoProjectMap?.[String(t.seo?.project)] || "",
  };
};

// ───────────────────────── Task dependencies ─────────────────────────
const CLOSED_FOR_DEPENDENCY = ["Completed", "Rejected", "Cancelled"];

// Validates a list of task ids a task depends on. All must be tasks of the same SEO project.
// `selfId` (editing an existing task) additionally blocks circular chains.
// Returns { ids } or { error }.
const resolveDependencies = async (seoProject, raw, selfId) => {
  const wanted = [...new Set((Array.isArray(raw) ? raw : []).map(String).filter(Boolean))];
  if (!wanted.length) return { ids: [] };
  if (wanted.length > cfg.BULK_LIMITS.dependencies) return { error: `A task can depend on at most ${cfg.BULK_LIMITS.dependencies} other tasks` };
  if (wanted.some((id) => !isId(id))) return { error: "Invalid dependency" };
  if (selfId && wanted.includes(String(selfId))) return { error: "A task cannot depend on itself" };

  const found = await Task.find({ _id: { $in: wanted }, "seo.project": seoProject._id }).select("seo.dependencies").lean();
  if (found.length !== wanted.length) return { error: "Dependencies must be other tasks of the same SEO project" };

  if (selfId) {
    // Walk the existing chains: if any dependency already (transitively) waits on this task, adding it would loop.
    const seen = new Set();
    let frontier = found;
    for (let depth = 0; depth < 20 && frontier.length; depth += 1) {
      const next = [];
      for (const t of frontier) {
        for (const dep of t.seo?.dependencies || []) {
          const key = String(dep);
          if (key === String(selfId)) return { error: "That would create a circular dependency" };
          if (!seen.has(key)) { seen.add(key); next.push(key); }
        }
      }
      frontier = next.length ? await Task.find({ _id: { $in: next } }).select("seo.dependencies").lean() : [];
    }
  }
  return { ids: wanted };
};

// Adds dependencyInfo / waitingOn to lean tasks (one extra query for the whole list)
const attachDependencyInfo = async (tasks) => {
  const ids = [...new Set(tasks.flatMap((t) => (t.seo?.dependencies || []).map(String)))];
  if (!ids.length) return tasks.map((t) => ({ ...t, dependencyInfo: [], waitingOn: 0 }));
  const deps = await Task.find({ _id: { $in: ids } }).select("title status assignedTo seo.taskKind").populate({ path: "assignedTo", select: "name" }).lean();
  const byId = new Map(deps.map((d) => [String(d._id), d]));
  return tasks.map((t) => {
    const info = (t.seo?.dependencies || []).map((id) => byId.get(String(id))).filter(Boolean).map((d) => ({
      _id: d._id, title: d.title, status: d.status, assignedTo: d.assignedTo?.name || "", kind: d.seo?.taskKind || "seo",
    }));
    return { ...t, dependencyInfo: info, waitingOn: info.filter((d) => !CLOSED_FOR_DEPENDENCY.includes(d.status)).length };
  });
};

// GET /api/seo/tasks?view=all|mine|today|upcoming|overdue|review|completed&project=&client=&assignedTo=&category=&status=&search=
exports.listTasks = async (req, res) => {
  try {
    const user = req.user;
    const scope = await SeoProject.find(projectScope(user)).select("_id name").lean();
    const scopeIds = scope.map((p) => p._id);
    const nameMap = {};
    scope.forEach((p) => (nameMap[String(p._id)] = p.name));

    const and = [{ "seo.project": { $in: scopeIds } }];
    const { view = "all", project, client, assignedTo, category, status, search, unassigned } = req.query;

    if (project && isId(project)) and.push({ "seo.project": new mongoose.Types.ObjectId(project) });
    if (client && isId(client)) and.push({ client: new mongoose.Types.ObjectId(client) });
    if (assignedTo && isId(assignedTo)) and.push({ assignedTo: new mongoose.Types.ObjectId(assignedTo) });
    if (unassigned === "true") and.push({ assignedTo: null });
    if (category) and.push({ "seo.category": category });
    if (status) and.push({ status });
    if (search) and.push({ title: new RegExp(escapeRe(search), "i") });
    if (req.query.commitment && isId(req.query.commitment)) and.push({ "seo.commitment": new mongoose.Types.ObjectId(req.query.commitment) });
    if (req.query.cycle) and.push({ "seo.cycle": String(req.query.cycle) });

    const now = new Date();
    const startOfToday = new Date(`${istDate()}T00:00:00+05:30`);
    const endOfToday = new Date(startOfToday.getTime() + 86400000 - 1);
    const open = { status: { $nin: ["Completed", "Rejected"] } };

    switch (view) {
      case "mine":
        and.push({ assignedTo: user._id });
        break;
      case "today":
        and.push(open, { dueDate: { $gte: startOfToday, $lte: endOfToday } });
        break;
      case "upcoming":
        and.push(open, { dueDate: { $gt: endOfToday } });
        break;
      case "overdue":
        and.push(open, { dueDate: { $lt: now } });
        break;
      case "review":
        and.push({ status: "In Review" });
        break;
      case "completed":
        and.push({ status: "Completed" });
        break;
      default:
        break;
    }

    const limit = Math.min(Number(req.query.limit) || 500, 1000);
    const tasks = await Task.find({ $and: and })
      .select("title status priority dueDate startDate assignedTo createdBy client seo attachments totalTrackedTime completedAt createdAt updatedAt")
      .populate(TASK_POPULATE)
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(limit)
      .lean();

    const withDeps = await attachDependencyInfo(tasks);
    res.json({ success: true, count: tasks.length, data: withDeps.map((t) => decorateTask(t, nameMap)) });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// QC reviewer = the person who verifies this task instead of "any SEO lead".
//   • Only a lead can choose one; it must be an active SEO team member or manager, and never the person doing the task.
//   • A reviewer who is not a lead and not on the project is added as a supporting specialist, so they can open the task.
// Returns { id } (null = no designated reviewer) or { error, status }.
const resolveQcReviewer = async (seoProject, raw, assigneeId, user) => {
  if (raw === undefined || raw === null || raw === "") return { id: null };
  if (!isSeoLead(user)) return { error: "Only an SEO lead can choose the QC reviewer", status: 403 };
  if (!isId(raw)) return { error: "Invalid QC reviewer", status: 400 };
  if (assigneeId && String(raw) === String(assigneeId)) return { error: "The QC reviewer cannot be the person doing the task", status: 400 };
  const u = await User.findOne({
    _id: raw,
    $or: [{ department: SEO_DEPT_REGEX }, { role: { $in: ["admin", "operationmanager"] } }],
    employmentStatus: { $ne: "relieved" },
    accountStatus: { $ne: "inactive" },
  })
    .select("_id name role department")
    .lean();
  if (!u) return { error: "QC reviewer must be an active SEO team member or manager", status: 400 };
  if (!isSeoLead(u) && !isMember(seoProject, u._id)) {
    seoProject.supportingSpecialists.push(u._id);
    seoProject.activity.push({ action: "team", detail: `${u.name} added as supporting specialist (QC reviewer)`, user: user._id });
    await seoProject.save();
  }
  return { id: u._id };
};

// POST /api/seo/tasks
// Assignment rules:
//   • Lead / manager: assign to any active SEO specialist, or leave unassigned (open pool).
//   • Specialist: can only create work for themselves (self-assign) in projects they belong to.
// Creates one SEO task. Returns { data } | { error: [status, message] } | { duplicate: true } (never sends a response),
// so the single-task endpoint and bulk creation share exactly the same rules.
const createOne = async (req, b, opts = {}) => {
  try {
    const user = req.user;
    if (!isSeoLead(user) && !isSeoDept(user)) return { error: [403, "Only the SEO team can create SEO tasks"] };

    if (!isId(b.project)) return { error: [400, "SEO project is required"] };
    const title = str(b.title);
    if (!title) return { error: [400, "Task name is required"] };
    if (!b.category || !(await categories.get())[b.category]) return { error: [400, "Valid SEO category is required"] };
    if (!b.dueDate || isNaN(new Date(b.dueDate))) return { error: [400, "Due date is required"] };

    const seoProject = await SeoProject.findById(b.project);
    if (!seoProject) return { error: [404, "SEO project not found"] };
    if (["Completed", "Cancelled"].includes(seoProject.status)) return { error: [400, `Cannot add tasks to a ${seoProject.status.toLowerCase()} project`] };

    const lead = isSeoLead(user);
    if (!lead && !isMember(seoProject, user._id)) return { error: [403, "You are not assigned to this SEO project"] };

    const deps = await resolveDependencies(seoProject, b.dependencies, null);
    if (deps.error) return { error: [400, deps.error] };

    let assignee = null;
    let assignMode = "";
    if (lead) {
      if (b.assignedTo) {
        if (!isId(b.assignedTo)) return { error: [400, "Invalid assignee"] };
        const target = await User.findOne({
          _id: b.assignedTo,
          department: SEO_DEPT_REGEX,
          employmentStatus: { $ne: "relieved" },
          accountStatus: { $ne: "inactive" },
        })
          .select("_id name")
          .lean();
        if (!target) return { error: [400, "Assignee must be an active SEO department member"] };
        assignee = target._id;
        assignMode = String(target._id) === String(user._id) ? "self" : "manager";
        // Assigning someone outside the team adds them as supporting specialist
        if (!isMember(seoProject, assignee)) {
          seoProject.supportingSpecialists.push(assignee);
          seoProject.activity.push({ action: "team", detail: `${target.name} added as supporting specialist via task assignment`, user: user._id });
          await seoProject.save();
        }
      }
    } else {
      // Specialist: always self
      assignee = user._id;
      assignMode = "self";
      if (b.assignedTo && String(b.assignedTo) !== String(user._id)) {
        return { error: [403, "You can only assign SEO tasks to yourself. Ask a lead to assign it to someone else."] };
      }
    }

    const qc = await resolveQcReviewer(seoProject, b.qcReviewer, assignee, user);
    if (qc.error) return { error: [qc.status, qc.error] };

    // Due dates are end-of-day IST so "due today" only becomes overdue tomorrow
    const dueYmd = /^\d{4}-\d{2}-\d{2}/.test(String(b.dueDate)) ? String(b.dueDate).slice(0, 10) : planner.istYmd(b.dueDate);
    const dueDate = planner.endOfIstDay(dueYmd);

    // Optional link to an approved commitment of the same project
    let commitment = null;
    if (b.commitment) {
      if (!isId(b.commitment)) return { error: [400, "Invalid commitment"] };
      commitment = await SeoCommitment.findOne({ _id: b.commitment, project: seoProject._id, status: "Approved" }).select("_id").lean();
      if (!commitment) return { error: [400, "Linked commitment must be an approved commitment of this project"] };
    }

    const now = new Date();
    const seo = {
      project: seoProject._id,
      commitment: commitment ? commitment._id : null,
      cycle: commitment ? planner.cycleKeyFor(seoProject, dueYmd) : "",
      template: seoProject.template || "",
      category: b.category,
      subcategory: str(b.subcategory),
      targetKeyword: str(b.targetKeyword),
      targetUrl: str(b.targetUrl),
      origin: cfg.TASK_ORIGINS.includes(b.origin) ? b.origin : lead && assignee && String(assignee) !== String(user._id) ? "Manager Assigned" : "Manual Task",
      plannedQty: Math.max(Number(b.plannedQty) || 1, 0),
      estimatedMinutes: Math.max(Number(b.estimatedMinutes) || 0, 0),
      referenceLink: str(b.referenceLink),
      completionCriteria: str(b.completionCriteria),
      evidenceRequired: !!b.evidenceRequired,
      assignMode: assignee ? assignMode : "",
      dependencies: deps.ids,
    };
    // Bulk creation sends a key per task so a repeated request can never create the same task twice
    if (opts.generationKey) seo.generationKey = opts.generationKey;
    seo.qcReviewer = qc.id;
    if (opts.series) seo.series = opts.series; // repeating-task series info

    const task = await Task.create({
      title,
      project: seoProject.backingProject,
      client: seoProject.client,
      assignedTo: assignee,
      createdBy: user._id,
      startDate: now,
      dueDate,
      priority: ["Low", "Medium", "High", "Top High"].includes(b.priority) ? b.priority : "Medium",
      department: "SEO",
      workType: seo.category,
      contentCopy: str(b.description),
      status: "Not Started",
      statusHistory: [{ status: "Not Started", startTime: now, endTime: null, duration: 0, date: istDate(now), user: user._id }],
      seo,
    });

    // Notify assignee if somebody else assigned it (bulk creation sends one summary instead)
    if (!opts.quiet && assignee && String(assignee) !== String(user._id)) {
      await seoNotify.send({
        io: req.app.get("io"),
        sender: user._id,
        recipient: assignee,
        message: `You have been assigned the SEO task "${title}".`,
        event: "task_assigned",
        link: `seo/tasks?view=mine&project=${seoProject._id}`,
        extra: { task: task._id, project: seoProject.backingProject, client: seoProject.client },
      });
    }

    const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
    const io = req.app.get("io");
    if (io) io.emit("task_created", { taskId: task._id, task: populated });
    return { data: decorateTask(populated, { [String(seoProject._id)]: seoProject.name }), assignee, seoProject };
  } catch (err) {
    if (err.code === 11000 && opts.generationKey) return { duplicate: true };
    return { error: [400, err.message] };
  }
};

exports.createOne = createOne;
exports.createTask = async (req, res) => {
  const r = await createOne(req, req.body || {});
  if (r.error) return fail(res, r.error[0], r.error[1]);
  res.status(201).json({ success: true, data: r.data });
};



// PUT /api/seo/tasks/:id
exports.updateTask = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    const task = await Task.findById(req.params.id);
    if (!task || !task.seo?.project) return fail(res, 404, "SEO task not found");

    const seoProject = await SeoProject.findById(task.seo.project);
    if (!seoProject) return fail(res, 404, "SEO project not found");

    const lead = isSeoLead(req.user);
    const uid = String(req.user._id);
    const isOwner = String(task.createdBy) === uid || String(task.assignedTo) === uid;
    if (!lead && (!isOwner || !isMember(seoProject, uid))) {
      return fail(res, 403, "You do not have permission to edit this SEO task");
    }
    if (!lead && ["Completed", "In Review"].includes(task.status)) {
      return fail(res, 403, "Tasks in review or completed can only be edited by an SEO lead");
    }

    const b = req.body || {};
    if (b.title !== undefined) {
      const title = str(b.title);
      if (!title) return fail(res, 400, "Task title is required");
      task.title = title;
    }

    if (b.category !== undefined) {
      const catMap = await categories.get();
      if (!catMap[b.category]) return fail(res, 400, "Unknown SEO category");
      task.seo.category = b.category;
      task.workType = b.category;
    }
    if (b.subcategory !== undefined) task.seo.subcategory = str(b.subcategory);
    if (b.priority !== undefined) {
      if (!["Low", "Medium", "High", "Top High"].includes(b.priority)) return fail(res, 400, "Invalid priority");
      task.priority = b.priority;
    }
    if (b.dueDate !== undefined) {
      const dueYmd = /^\d{4}-\d{2}-\d{2}/.test(String(b.dueDate)) ? String(b.dueDate).slice(0, 10) : planner.istYmd(b.dueDate);
      task.dueDate = planner.endOfIstDay(dueYmd);
      if (task.seo.commitment) task.seo.cycle = planner.cycleKeyFor(seoProject, dueYmd);
    }
    if (b.plannedQty !== undefined) task.seo.plannedQty = Math.max(Number(b.plannedQty) || 0, 0);
    if (b.estimatedMinutes !== undefined) task.seo.estimatedMinutes = Math.max(Number(b.estimatedMinutes) || 0, 0);
    if (b.targetKeyword !== undefined) task.seo.targetKeyword = str(b.targetKeyword);
    if (b.targetUrl !== undefined) task.seo.targetUrl = str(b.targetUrl);
    if (b.referenceLink !== undefined) task.seo.referenceLink = str(b.referenceLink);
    if (b.completionCriteria !== undefined) task.seo.completionCriteria = str(b.completionCriteria);
    if (b.description !== undefined) task.contentCopy = str(b.description);
    if (b.evidenceRequired !== undefined) task.seo.evidenceRequired = !!b.evidenceRequired;

    if (b.commitment !== undefined) {
      if (!b.commitment) {
        task.seo.commitment = null;
        task.seo.cycle = "";
      } else {
        if (!isId(b.commitment)) return fail(res, 400, "Invalid commitment");
        const cm = await SeoCommitment.findOne({ _id: b.commitment, project: seoProject._id, status: "Approved" }).select("_id").lean();
        if (!cm) return fail(res, 400, "Linked commitment must be an approved commitment of this project");
        task.seo.commitment = cm._id;
        const dueYmd = planner.istYmd(task.dueDate);
        task.seo.cycle = planner.cycleKeyFor(seoProject, dueYmd);
      }
    }

    let reassignedTo = null;
    if (b.assignedTo !== undefined && lead) {
      const prevAssignee = String(task.assignedTo || "");
      const nextAssignee = b.assignedTo ? String(b.assignedTo) : null;
      if (nextAssignee !== prevAssignee) {
        if (nextAssignee) {
          if (!isId(nextAssignee)) return fail(res, 400, "Invalid assignee");
          const target = await User.findOne({ _id: nextAssignee, isActive: true, department: SEO_DEPT_REGEX }).select("_id name");
          if (!target) return fail(res, 400, "Assignee must be an active SEO department user");
          task.assignedTo = target._id;
          task.seo.assignMode = String(target._id) === uid ? "self" : "manager";
          if (!isMember(seoProject, target._id)) {
            seoProject.supportingSpecialists.push(target._id);
            seoProject.activity.push({ action: "team", detail: `${target.name} added as supporting specialist via task edit`, user: req.user._id });
            await seoProject.save();
          }
          if (String(target._id) !== uid) reassignedTo = target._id;
        } else {
          task.assignedTo = null;
          task.seo.assignMode = "";
        }
      }
    }

    task.markModified("seo");
    await task.save();

    if (reassignedTo) {
      await seoNotify.send({
        io: req.app.get("io"),
        sender: req.user._id,
        recipient: reassignedTo,
        message: `You have been assigned the SEO task "${task.title}".`,
        event: "task_assigned",
        link: `seo/tasks?view=mine&project=${seoProject._id}`,
        extra: { task: task._id, project: seoProject.backingProject, client: seoProject.client },
      });
    }

    const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
    const io = req.app.get("io");
    if (io) io.emit("task_updated", { taskId: task._id, task: populated });
    res.json({ success: true, data: decorateTask(populated, { [String(seoProject._id)]: seoProject.name }) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// DELETE /api/seo/tasks/:id
exports.deleteTask = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    const task = await Task.findById(req.params.id);
    if (!task || !task.seo?.project) return fail(res, 404, "SEO task not found");

    const lead = isSeoLead(req.user);
    const uid = String(req.user._id);
    const isCreator = String(task.createdBy) === uid;
    if (!lead && (!isCreator || ["Completed", "In Review"].includes(task.status))) {
      return fail(res, 403, "Only SEO leads can delete this task");
    }

    const tid = task._id;
    await Promise.all([
      Task.updateMany({ "seo.dependencies": tid }, { $pull: { "seo.dependencies": tid } }),
      SeoIssue.updateMany({ linkedTask: tid }, { $set: { linkedTask: null } }),
    ]);
    await Task.deleteOne({ _id: tid });

    const io = req.app.get("io");
    if (io) io.emit("task_deleted", { taskId: tid });
    res.json({ success: true, data: { deleted: true, id: String(tid) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/tasks/:id/claim — specialist takes an unassigned task from the open pool.
// Atomic: two people clicking at once → only one wins.
exports.claimTask = async (req, res) => {
  try {
    const user = req.user;
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    if (!isSeoDept(user) && !isSeoLead(user)) return fail(res, 403, "Only the SEO team can claim SEO tasks");

    const existing = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } }).select("seo assignedTo").lean();
    if (!existing) return fail(res, 404, "SEO task not found");
    const seoProject = await SeoProject.findById(existing.seo.project);
    if (!seoProject) return fail(res, 404, "SEO project not found");
    if (!isSeoLead(user) && !isMember(seoProject, user._id)) return fail(res, 403, "You are not assigned to this SEO project");

    if (String(existing.seo.qcReviewer || "") === String(user._id)) return fail(res, 409, "You are the QC reviewer for this task, so you cannot pick it up.");

    const claimed = await Task.findOneAndUpdate(
      { _id: req.params.id, assignedTo: null },
      { $set: { assignedTo: user._id, "seo.assignMode": "pool" } },
      { new: true }
    )
      .populate(TASK_POPULATE)
      .lean();
    if (!claimed) return fail(res, 409, "This task is already assigned");

    res.json({ success: true, data: decorateTask(claimed, { [String(seoProject._id)]: seoProject.name }) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/tasks/:id/assign   { assignedTo }  — lead only (reassign / unassign)
exports.assignTask = async (req, res) => {
  try {
    const user = req.user;
    if (!isSeoLead(user)) return fail(res, 403, "Only SEO leads and managers can reassign tasks");
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");

    const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } });
    if (!task) return fail(res, 404, "SEO task not found");
    if (["Completed", "Rejected"].includes(task.status)) return fail(res, 400, "Completed tasks cannot be reassigned");

    const target = req.body?.assignedTo;
    let assignee = null;
    if (target) {
      if (!isId(target)) return fail(res, 400, "Invalid assignee");
      const u = await User.findOne({
        _id: target,
        department: SEO_DEPT_REGEX,
        employmentStatus: { $ne: "relieved" },
        accountStatus: { $ne: "inactive" },
      })
        .select("_id name")
        .lean();
      if (!u) return fail(res, 400, "Assignee must be an active SEO department member");
      assignee = u._id;
      if (String(task.seo.qcReviewer || "") === String(assignee)) return fail(res, 400, "That person is this task's QC reviewer. Change the QC reviewer first.");
      const seoProject = await SeoProject.findById(task.seo.project);
      if (seoProject && !isMember(seoProject, assignee)) {
        seoProject.supportingSpecialists.push(assignee);
        seoProject.activity.push({ action: "team", detail: `${u.name} added as supporting specialist via task assignment`, user: user._id });
        await seoProject.save();
      }
    }

    task.assignedTo = assignee;
    task.seo.assignMode = assignee ? (String(assignee) === String(user._id) ? "self" : "manager") : "";
    await task.save();

    if (assignee && String(assignee) !== String(user._id)) {
      await seoNotify.send({
        io: req.app.get("io"),
        sender: user._id,
        recipient: assignee,
        message: `You have been assigned the SEO task "${task.title}".`,
        event: "task_assigned",
        link: `seo/tasks?view=mine&project=${task.seo.project}`,
        extra: { task: task._id, project: task.project, client: task.client },
      });
    }

    const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
    res.json({ success: true, data: decorateTask(populated) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Overview ─────────────────────────
// GET /api/seo/overview — real counts only; nothing is estimated or faked.
exports.getOverview = async (req, res) => {
  try {
    const scope = await SeoProject.find(projectScope(req.user)).select("_id status health client primarySpecialist supportingSpecialists executionCycle startDate endDate").lean();
    const ids = scope.map((p) => p._id);
    const active = scope.filter((p) => ["Active", "Onboarding"].includes(p.status));
    const now = new Date();

    const openMatch = { "seo.project": { $in: ids }, status: { $nin: ["Completed", "Rejected"] } };
    const [taskTotals, workload] = await Promise.all([
      Task.aggregate([
        { $match: { "seo.project": { $in: ids } } },
        {
          $group: {
            _id: null,
            pending: { $sum: { $cond: [{ $in: ["$status", ["Completed", "Rejected"]] }, 0, 1] } },
            overdue: {
              $sum: {
                $cond: [{ $and: [{ $not: [{ $in: ["$status", ["Completed", "Rejected"]] }] }, { $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] }, 1, 0],
              },
            },
            review: { $sum: { $cond: [{ $eq: ["$status", "In Review"] }, 1, 0] } },
            unassigned: { $sum: { $cond: [{ $and: [{ $eq: ["$assignedTo", null] }, { $not: [{ $in: ["$status", ["Completed", "Rejected"]] }] }] }, 1, 0] } },
          },
        },
      ]),
      isSeoLead(req.user)
        ? Task.aggregate([
            { $match: { ...openMatch, assignedTo: { $ne: null }, "seo.taskKind": { $ne: "developer" } } },
            {
              $group: {
                _id: "$assignedTo",
                tasks: { $sum: 1 },
                estimatedMinutes: { $sum: "$seo.estimatedMinutes" },
                overdue: { $sum: { $cond: [{ $and: [{ $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] }, 1, 0] } },
              },
            },
          ])
        : Promise.resolve([]),
    ]);

    // Workload = estimated minutes vs a standard 8h × 22 working-day month.
    const CAPACITY_MIN = 8 * 60 * 22;
    const users = await User.find({ _id: { $in: workload.map((w) => w._id) } }).select("name department").lean();
    const uMap = {};
    users.forEach((u) => (uMap[String(u._id)] = u));
    const clientsByUser = {};
    scope.forEach((p) => {
      [p.primarySpecialist, ...(p.supportingSpecialists || [])].filter(Boolean).forEach((uid) => {
        (clientsByUser[String(uid)] ||= new Set()).add(String(p.client));
      });
    });

    const t0 = taskTotals[0] || { pending: 0, overdue: 0, review: 0, unassigned: 0 };

    const issueAgg = await require("../models/SeoIssue").aggregate([
      { $match: { project: { $in: ids }, isOpen: true } },
      { $group: { _id: "$severity", n: { $sum: 1 } } },
    ]);
    const issueCount = (sev) => issueAgg.filter((g) => !sev || g._id === sev).reduce((a, g) => a + g.n, 0);

    // Commitment delivery for the current cycle of recurring projects — verified work only
    const { computeStats } = require("./seoCommitmentController");
    const commitmentTotals = { committed: 0, verified: 0, remaining: 0, overdue: 0 };
    const recurring = scope.filter((p) => ["Active", "Onboarding"].includes(p.status) && p.executionCycle !== "None");
    for (const p of recurring) {
      const key = planner.cycleKeyFor(p, planner.istYmd(new Date()));
      const win = planner.cycleWindow(key, p);
      const list = await SeoCommitment.find({ project: p._id, status: "Approved" }).lean();
      if (!list.length) continue;
      const st = await computeStats(list, key, win, planner.makeCalendar({}));
      Object.values(st).forEach((v) => {
        commitmentTotals.committed += v.committed;
        commitmentTotals.verified += v.verified;
        commitmentTotals.remaining += v.remaining;
        commitmentTotals.overdue += v.overdue;
      });
    }
    res.json({
      success: true,
      data: {
        activeProjects: active.length,
        activeClients: new Set(active.map((p) => String(p.client))).size,
        projectsAtRisk: scope.filter((p) => p.health === "At Risk" && !["Completed", "Cancelled"].includes(p.status)).length,
        pendingTasks: t0.pending,
        overdueTasks: t0.overdue,
        awaitingReview: t0.review,
        unassignedTasks: t0.unassigned,
        commitments: commitmentTotals,
        openIssues: issueCount(),
        criticalIssues: issueCount("Critical"),
        workload: workload
          .map((w) => ({
            user: uMap[String(w._id)] || { _id: w._id, name: "Unknown" },
            assignedClients: clientsByUser[String(w._id)]?.size || 0,
            assignedTasks: w.tasks,
            estimatedHours: Math.round((w.estimatedMinutes / 60) * 10) / 10,
            availableHours: Math.max(Math.round(((CAPACITY_MIN - w.estimatedMinutes) / 60) * 10) / 10, 0),
            overdue: w.overdue,
            workloadPercent: Math.round((w.estimatedMinutes / CAPACITY_MIN) * 100),
          }))
          .sort((a, b) => b.workloadPercent - a.workloadPercent),
        // Not available until integrations exist (Slice 3) — the UI shows "Not Connected".
        analytics: null,
      },
    });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// Shared with the commitment controller
exports.helpers = { projectScope, fail, isId, str, escapeRe, istDate, isMember, SEO_DEPT_REGEX, resolveDependencies, attachDependencyInfo, decorateTask, TASK_POPULATE, CLOSED_FOR_DEPENDENCY, resolveQcReviewer };

// Completion of an SEO task = verification. Returns an error message, or null when allowed.
exports.verificationError = (user, task) => {
  // Developer correction tasks: the developer (or a lead) completes them; SEO verifies the *issue* afterwards.
  if (task.seo?.taskKind === "developer") {
    return isSeoLead(user) || String(task.assignedTo || "") === String(user._id) ? null : "Only the assigned developer or an SEO lead can complete this task.";
  }
  if (!task.seo?.completion?.submittedAt) return "This task has no completion report. The specialist must submit one before it can be verified.";
  if (isAdminOrOm(user)) return null;
  const designated = !!task.seo?.qcReviewer && String(task.seo.qcReviewer?._id || task.seo.qcReviewer) === String(user._id);
  if (!isSeoLead(user) && !designated) return "Only an SEO lead or this task's QC reviewer can verify and complete SEO tasks. Submit it for review instead.";
  if (task.status !== "In Review") return "The task must be submitted for review before it can be verified.";
  if (String(task.assignedTo || "") === String(user._id)) return "You cannot verify your own task.";
  return null;
};

// Moving an SEO task to In Review requires a completion report (developer tasks are exempt).
exports.submissionError = (task) => {
  if (task.seo?.taskKind === "developer") return null;
  return task.seo?.completion?.submittedAt ? null : "Submit the completion report (work done, time spent, evidence) to send this task for review.";
};
