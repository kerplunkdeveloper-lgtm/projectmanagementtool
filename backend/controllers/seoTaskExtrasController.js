// Slice 6 — blockers, task dependencies, bulk task creation and project milestones.
const Task = require("../models/Task");
const SeoProject = require("../models/SeoProject");
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const seoNotify = require("../utils/seoNotify");
const seo = require("./seoController");

const { projectScope, fail, isId, str, istDate, isMember } = seo.helpers;
const { isSeoLead, isSeoDept } = seo;

const clean = (v, max = 1000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const YMD = /^\d{4}-\d{2}-\d{2}$/;

// ───────────────────────── Blockers ─────────────────────────
// Called from taskController.updateTask BEFORE the status change is applied.
// Returns an error message (the update is refused) or null.
//  • Moving to Blocked needs the full blocker record — the existing task engine only keeps a reason.
//  • Leaving Blocked archives the blocker into blockerHistory (nothing is ever lost).
exports.beforeStatusChange = (task, req, now = new Date()) => {
  const next = req.body?.status;
  const block = req.body?.seoBlocker;
  delete req.body.seoBlocker;
  if (!task.seo || !next || next === task.status) return null;

  if (next === "Blocked") {
    const b = block || {};
    const kind = cfg.BLOCKER_TYPES.includes(b.kind) ? b.kind : null;
    const reason = clean(b.reason);
    const blockedBy = clean(b.blockedBy, 200);
    const nextAction = clean(b.nextAction, 500);
    const expected = String(b.expectedResolution || "").slice(0, 10);
    if (!kind) return "Choose who or what is blocking the task";
    if (!reason) return "Explain the blocker";
    if (!blockedBy) return "Name the person or department that is blocking the work";
    if (!YMD.test(expected) || Number.isNaN(new Date(`${expected}T00:00:00+05:30`).getTime())) return "Enter the date the blocker is expected to be resolved";
    if (expected < istDate(now)) return "The expected resolution date cannot be in the past";
    if (!nextAction) return "Write the next action that will unblock the task";

    task.seo.blocker = { kind, blockedBy, reason, blockedAt: now, expectedResolution: planner.endOfIstDay(expected), nextAction, by: req.user._id };
    // Keeps the shared task engine's status history readable too
    req.body.reason = reason;
    req.body.blockerType = kind;
    req.body.blockedBy = blockedBy;
    req.body.comment = nextAction;
    return null;
  }

  if (task.status === "Blocked" && task.seo.blocker) {
    const cur = task.seo.blocker.toObject ? task.seo.blocker.toObject() : task.seo.blocker;
    task.seo.blockerHistory.push({ ...cur, resolvedAt: now, resolvedBy: req.user._id });
    task.seo.blocker = undefined;
  }
  return null;
};

// Called from taskController.updateTask AFTER a successful save when the status changed. Never throws.
exports.afterStatusChange = async (task, previousStatus, req) => {
  try {
    if (!task.seo) return;
    const io = req.app?.get?.("io");
    const actor = req.user._id;

    // Tell the people who run the project that work is stuck
    if (task.status === "Blocked" && task.seo.blocker) {
      const project = await SeoProject.findById(task.seo.project).select("name projectManager primarySpecialist").lean();
      const b = task.seo.blocker;
      const when = b.expectedResolution ? ` Expected resolution: ${istDate(new Date(b.expectedResolution))}.` : "";
      const recipients = new Set([project?.projectManager, project?.primarySpecialist].filter(Boolean).map(String));
      recipients.delete(String(actor));
      for (const r of recipients) {
        await seoNotify.send({
          io, sender: actor, recipient: r, event: "task_blocked",
          message: `"${task.title}" is blocked by ${b.blockedBy} (${b.kind}): ${b.reason}.${when}`,
          link: `seo/tasks?view=all&project=${task.seo.project}`,
          extra: { task: task._id, project: task.project, client: task.client },
        });
      }
    }

    // Anyone waiting on this task can move on
    if (task.status === "Completed" && previousStatus !== "Completed") {
      const waiting = await Task.find({
        "seo.dependencies": task._id,
        status: { $nin: seo.helpers.CLOSED_FOR_DEPENDENCY },
        assignedTo: { $ne: null },
      }).select("title assignedTo seo project client status").lean();
      if (!waiting.length) return;
      const withInfo = await seo.helpers.attachDependencyInfo(waiting);
      for (const w of withInfo) {
        const ready = w.waitingOn === 0;
        await seoNotify.sendOnce({
          dedupeKey: `dep_ready:${w._id}:${task._id}`,
          io, sender: actor, recipient: w.assignedTo, event: "dependency_ready",
          message: ready
            ? `"${w.title}" can start — "${task.title}" and everything else it was waiting on is complete.`
            : `"${task.title}" is complete. "${w.title}" is still waiting on ${w.waitingOn} other task(s).`,
          link: `seo/tasks?view=mine&project=${w.seo.project}`,
          extra: { task: w._id, project: w.project, client: w.client },
        });
      }
    }
  } catch (_) {
    /* a notification problem must never break a task update */
  }
};

// ───────────────────────── Dependencies ─────────────────────────
// PUT /api/seo/tasks/:id/dependencies   { taskIds: [] }
exports.setDependencies = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid task id");
    const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } });
    if (!task) return fail(res, 404, "SEO task not found");
    const project = await SeoProject.findOne({ $and: [{ _id: task.seo.project }, projectScope(req.user)] });
    if (!project) return fail(res, 404, "SEO task not found");
    const lead = isSeoLead(req.user);
    if (!lead && String(task.assignedTo || "") !== String(req.user._id)) return fail(res, 403, "Only the assignee or an SEO lead can change dependencies");
    if (["Completed", "Rejected"].includes(task.status)) return fail(res, 400, `A ${task.status.toLowerCase()} task cannot change dependencies`);

    const deps = await seo.helpers.resolveDependencies(project, req.body?.taskIds, task._id);
    if (deps.error) return fail(res, 400, deps.error);
    task.seo.dependencies = deps.ids;
    await task.save();

    const [withInfo] = await seo.helpers.attachDependencyInfo([task.toObject()]);
    res.json({ success: true, data: { dependencies: withInfo.dependencyInfo, waitingOn: withInfo.waitingOn } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Bulk creation ─────────────────────────
const shortUrl = (u) => {
  try {
    const x = new URL(u);
    const p = `${x.pathname}${x.search}`.replace(/\/$/, "");
    return p && p !== "/" ? p : x.host;
  } catch (_) {
    return u;
  }
};
const validUrl = (u) => {
  if (/^\//.test(u)) return true; // site-relative path
  try {
    const x = new URL(u);
    return ["http:", "https:"].includes(x.protocol);
  } catch (_) {
    return false;
  }
};

// POST /api/seo/tasks/bulk
//   { requestId, base: {...single-task fields}, projects: [id], urls: ["https://…"] }
//   • urls     → one task per URL in ONE project (title gets the URL path, targetUrl is set)
//   • projects → the same task in several projects (leads only); each goes to the project's primary
//                specialist unless base.assignedTo is set
// requestId makes the call idempotent: sending the same request twice creates nothing the second time.
exports.bulkCreate = async (req, res) => {
  try {
    const user = req.user;
    if (!isSeoLead(user) && !isSeoDept(user)) return fail(res, 403, "Only the SEO team can create SEO tasks");
    const b = req.body || {};
    const requestId = clean(b.requestId, 80);
    if (requestId.length < 8) return fail(res, 400, "Missing request id");
    const base = { ...(b.base || {}) };
    delete base.dependencies; // dependencies between brand-new sibling tasks make no sense
    delete base.targetUrl;

    const projectIds = [...new Set((Array.isArray(b.projects) ? b.projects : [base.project]).map(String).filter(Boolean))];
    if (!projectIds.length || projectIds.some((p) => !isId(p))) return fail(res, 400, "Select at least one SEO project");
    if (projectIds.length > cfg.BULK_LIMITS.projects) return fail(res, 400, `Select at most ${cfg.BULK_LIMITS.projects} projects at a time`);

    const urls = [...new Set((Array.isArray(b.urls) ? b.urls : []).map((u) => clean(u, 500)).filter(Boolean))];
    if (urls.length > cfg.BULK_LIMITS.urls) return fail(res, 400, `Add at most ${cfg.BULK_LIMITS.urls} URLs at a time`);
    const badUrl = urls.find((u) => !validUrl(u));
    if (badUrl) return fail(res, 400, `"${badUrl.slice(0, 60)}" is not a valid URL`);
    if (projectIds.length > 1 && urls.length) return fail(res, 400, "Use either several projects or several URLs, not both");
    if (projectIds.length > 1 && !isSeoLead(user)) return fail(res, 403, "Only SEO leads can create the same task for several projects");
    if (projectIds.length === 1 && !urls.length) return fail(res, 400, "Add at least one URL, or select more than one project");

    const baseTitle = clean(base.title, 200);
    if (!baseTitle) return fail(res, 400, "Task name is required");

    const projects = await SeoProject.find({ _id: { $in: projectIds } }).select("name primarySpecialist").lean();
    const pById = new Map(projects.map((p) => [String(p._id), p]));

    const jobs = projectIds.length > 1
      ? projectIds.map((pid) => ({ project: pid, url: "" }))
      : urls.map((u) => ({ project: projectIds[0], url: u }));

    const created = [];
    const failed = [];
    let skipped = 0;
    for (let i = 0; i < jobs.length; i += 1) {
      const job = jobs[i];
      const p = pById.get(job.project);
      const body = { ...base, project: job.project, title: job.url ? `${baseTitle} — ${shortUrl(job.url)}` : baseTitle };
      if (job.url) body.targetUrl = job.url;
      if (projectIds.length > 1 && !base.assignedTo && p?.primarySpecialist) body.assignedTo = String(p.primarySpecialist);
      // Several projects, no assignee chosen and no primary specialist → open pool

      const r = await seo.createOne(req, body, { generationKey: `bulk:${requestId}:${job.project}:${i}`, quiet: true });
      if (r.duplicate) skipped += 1;
      else if (r.error) failed.push({ project: p?.name || job.project, url: job.url, message: r.error[1] });
      else created.push(r);
    }

    if (!created.length && !skipped && failed.length) return fail(res, 400, failed[0].message);

    // One summary notification per assignee instead of one per task
    const per = new Map();
    for (const c of created) {
      const id = c.assignee && String(c.assignee) !== String(user._id) ? String(c.assignee) : null;
      if (id) per.set(id, [...(per.get(id) || []), c]);
    }
    for (const [recipient, list] of per) {
      await seoNotify.send({
        io: req.app.get("io"), sender: user._id, recipient, event: "task_assigned",
        message: list.length === 1 ? `You have been assigned the SEO task "${list[0].data.title}".` : `You have been assigned ${list.length} SEO tasks ("${baseTitle}").`,
        link: `seo/tasks?view=mine${projectIds.length === 1 ? `&project=${projectIds[0]}` : ""}`,
        extra: { project: list[0].seoProject.backingProject, client: list[0].seoProject.client },
      });
    }

    res.status(201).json({ success: true, data: { created: created.length, skipped, failed, tasks: created.map((c) => c.data) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Project milestones ─────────────────────────
const loadProject = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid project id"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "SEO project not found"), null;
  return project;
};

const readDate = (v) => {
  const ymd = String(v || "").slice(0, 10);
  if (!YMD.test(ymd) || Number.isNaN(new Date(`${ymd}T00:00:00+05:30`).getTime())) return null;
  return planner.endOfIstDay(ymd);
};

// GET /api/seo/projects/:id/milestones
exports.listMilestones = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const now = Date.now();
    const data = [...project.milestones].sort((a, b) => a.dueDate - b.dueDate).map((m) => ({ ...m.toObject(), overdue: m.status === "Pending" && m.dueDate.getTime() < now }));
    res.json({ success: true, data: { milestones: data, completionCriteria: project.completionCriteria } });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// POST /api/seo/projects/:id/milestones   { title, dueDate, notes }  — leads
exports.addMilestone = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can add milestones");
    const project = await loadProject(req, res);
    if (!project) return;
    const title = clean(req.body?.title, 200);
    if (!title) return fail(res, 400, "Milestone title is required");
    const dueDate = readDate(req.body?.dueDate);
    if (!dueDate) return fail(res, 400, "Milestone date is required");
    if (project.milestones.length >= 50) return fail(res, 400, "A project can have at most 50 milestones");
    project.milestones.push({ title, dueDate, notes: clean(req.body?.notes), source: "manual" });
    project.activity.push({ action: "milestone", detail: `Milestone added: ${title}`, user: req.user._id });
    await project.save();
    res.status(201).json({ success: true, data: project.milestones[project.milestones.length - 1] });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/projects/:id/milestones/:mid   { title?, dueDate?, notes?, status? }
// Leads edit anything; project members can only tick a milestone done / pending.
exports.updateMilestone = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const m = project.milestones.id(req.params.mid);
    if (!m) return fail(res, 404, "Milestone not found");
    const lead = isSeoLead(req.user);
    const b = req.body || {};
    if (!lead && !isMember(project, req.user._id)) return fail(res, 403, "You are not on this SEO project");
    if (!lead && (b.title !== undefined || b.dueDate !== undefined || b.notes !== undefined)) return fail(res, 403, "Only SEO leads can edit milestone details");

    if (b.title !== undefined) {
      const title = clean(b.title, 200);
      if (!title) return fail(res, 400, "Milestone title is required");
      m.title = title;
    }
    if (b.dueDate !== undefined) {
      const d = readDate(b.dueDate);
      if (!d) return fail(res, 400, "Milestone date is invalid");
      m.dueDate = d;
    }
    if (b.notes !== undefined) m.notes = clean(b.notes);
    if (b.status !== undefined) {
      if (!["Pending", "Done"].includes(b.status)) return fail(res, 400, "Invalid milestone status");
      if (m.status !== b.status) {
        m.status = b.status;
        m.doneAt = b.status === "Done" ? new Date() : null;
        m.doneBy = b.status === "Done" ? req.user._id : null;
        project.activity.push({ action: "milestone", detail: `Milestone "${m.title}": ${b.status}`, user: req.user._id });
      }
    }
    await project.save();
    res.json({ success: true, data: m });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// DELETE /api/seo/projects/:id/milestones/:mid — leads
exports.deleteMilestone = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can remove milestones");
    const project = await loadProject(req, res);
    if (!project) return;
    const m = project.milestones.id(req.params.mid);
    if (!m) return fail(res, 404, "Milestone not found");
    project.activity.push({ action: "milestone", detail: `Milestone removed: ${m.title}`, user: req.user._id });
    m.deleteOne();
    await project.save();
    res.json({ success: true });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// ───────────────────────── Slice 8: attachments, QC reviewer, repeating tasks ─────────────────────────
const CLOSED_TASK = ["Completed", "Rejected"];
const { decorateTask, TASK_POPULATE, resolveQcReviewer } = seo.helpers;

// Storage is looked up lazily (and can be swapped in tests) so this file loads without S3 settings
exports.media = {
  upload: (file, folder) => require("../config/s3").uploadMedia(file, folder),
  remove: (media) => require("../config/s3").deleteMedia(media),
};

// The SEO task + its project, only when the caller may see that project
const loadSeoTask = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid task id"), null;
  const task = await Task.findOne({ _id: req.params.id, "seo.project": { $exists: true } });
  if (!task) return fail(res, 404, "SEO task not found"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: task.seo.project }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "SEO task not found"), null;
  return { task, project };
};

const attachmentList = (taskId) => Task.findById(taskId).select("attachments").populate("attachments.uploadedBy", "name").lean().then((t) => t?.attachments || []);

// POST /api/seo/tasks/:id/attachments   (multipart, field "file")
// Who: the assignee, whoever created the task, or an SEO lead. A closed task can only be changed by a lead.
exports.addAttachment = async (req, res) => {
  const file = req.file;
  try {
    if (!file) return fail(res, 400, "Choose a file to upload");
    const loaded = await loadSeoTask(req, res);
    if (!loaded) return;
    const { task } = loaded;
    const lead = isSeoLead(req.user);
    const me = String(req.user._id);
    if (!lead && String(task.assignedTo || "") !== me && String(task.createdBy || "") !== me) {
      return fail(res, 403, "Only the assignee, the person who created the task or an SEO lead can add files");
    }
    if (CLOSED_TASK.includes(task.status) && !lead) return fail(res, 400, "This task is closed. Ask an SEO lead to add the file.");
    const max = cfg.ATTACHMENTS.maxFiles;
    if ((task.attachments || []).length >= max) return fail(res, 400, `A task can hold at most ${max} files`);

    let uploaded;
    try {
      uploaded = await exports.media.upload(file, "seo_tasks");
    } catch (e) {
      return fail(res, 502, `File upload failed: ${e.message || "storage error"}`);
    }

    // The guard on attachments[max-1] keeps the cap exact even if two uploads land at the same moment
    const updated = await Task.findOneAndUpdate(
      { _id: task._id, [`attachments.${max - 1}`]: { $exists: false } },
      { $push: { attachments: { url: uploaded.secure_url || uploaded.url, filename: String(file.originalname || "file").slice(0, 150), fileType: file.mimetype || "", uploadedBy: req.user._id, uploadedAt: new Date() } } },
      { new: true }
    );
    if (!updated) {
      await exports.media.remove({ url: uploaded.secure_url || uploaded.url, public_id: uploaded.public_id });
      return fail(res, 400, `A task can hold at most ${max} files`);
    }
    res.status(201).json({ success: true, data: await attachmentList(task._id) });
  } catch (err) {
    fail(res, 400, err.message);
  } finally {
    if (file?.path) require("fs").unlink(file.path, () => {}); // staged copy (already gone after a successful upload)
  }
};

// DELETE /api/seo/tasks/:id/attachments/:attId — the uploader or an SEO lead
exports.deleteAttachment = async (req, res) => {
  try {
    const loaded = await loadSeoTask(req, res);
    if (!loaded) return;
    const { task } = loaded;
    if (!isId(req.params.attId)) return fail(res, 400, "Invalid file");
    const att = (task.attachments || []).find((a) => String(a._id) === String(req.params.attId));
    if (!att) return fail(res, 404, "File not found");
    const lead = isSeoLead(req.user);
    if (!lead && String(att.uploadedBy || "") !== String(req.user._id)) return fail(res, 403, "You can only remove files you uploaded");
    if (CLOSED_TASK.includes(task.status) && !lead) return fail(res, 400, "This task is closed. Ask an SEO lead to remove the file.");

    await Task.updateOne({ _id: task._id }, { $pull: { attachments: { _id: att._id } } });
    await exports.media.remove({ url: att.url }); // never throws — a failed storage delete must not block the user
    res.json({ success: true, data: await attachmentList(task._id) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/tasks/:id/qc-reviewer   { reviewer }   (reviewer "" clears it) — leads only
exports.setQcReviewer = async (req, res) => {
  try {
    if (!isSeoLead(req.user)) return fail(res, 403, "Only SEO leads can choose the QC reviewer");
    const loaded = await loadSeoTask(req, res);
    if (!loaded) return;
    const { task, project } = loaded;
    if (task.seo.taskKind === "developer") return fail(res, 400, "Developer tasks are verified through their technical issue");
    if (CLOSED_TASK.includes(task.status)) return fail(res, 400, "A closed task cannot get a new reviewer");

    const r = await resolveQcReviewer(project, req.body?.reviewer, task.assignedTo, req.user);
    if (r.error) return fail(res, r.status, r.error);
    const changed = String(task.seo.qcReviewer || "") !== String(r.id || "");
    task.seo.qcReviewer = r.id;
    await task.save();

    // Already waiting for review? Tell the new reviewer straight away.
    if (changed && r.id && task.status === "In Review") {
      await seoNotify.send({
        io: req.app.get("io"), sender: req.user._id, recipient: r.id, event: "task_awaiting_verification",
        message: `"${task.title}" is awaiting your verification.`,
        link: `seo/tasks?view=review&project=${task.seo.project}`,
        extra: { task: task._id, project: task.project, client: task.client },
      });
    }
    const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
    res.json({ success: true, data: decorateTask(populated, { [String(project._id)]: project.name }) });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/tasks/recurring
//   { requestId, every: "weekly"|"biweekly"|"monthly", count, base: {...single-task fields} }
// Creates the whole series now — one ordinary task per date, due dates counted from base.dueDate, each marked
// origin "Recurring SOP". requestId makes a repeated request create nothing the second time.
exports.createRecurring = async (req, res) => {
  try {
    const user = req.user;
    if (!isSeoLead(user) && !isSeoDept(user)) return fail(res, 403, "Only the SEO team can create SEO tasks");
    const b = req.body || {};
    const requestId = clean(b.requestId, 80);
    if (requestId.length < 8) return fail(res, 400, "Missing request id");

    const rule = cfg.RECURRENCE[b.every];
    if (!rule) return fail(res, 400, "Choose how often the task repeats");
    const count = Number(b.count);
    if (!Number.isInteger(count) || count < 2 || count > rule.max) return fail(res, 400, `A ${rule.label.toLowerCase()} task can repeat 2 to ${rule.max} times`);

    const base = { ...(b.base || {}) };
    delete base.dependencies; // a series of look-alike tasks should not all wait on the same task
    if (!isId(base.project)) return fail(res, 400, "SEO project is required");
    const startYmd = String(base.dueDate || "").slice(0, 10);
    if (!YMD.test(startYmd) || Number.isNaN(new Date(`${startYmd}T00:00:00+05:30`).getTime())) return fail(res, 400, "Due date is required");

    const dates = planner.recurrenceDates(startYmd, rule, count);
    const project = await SeoProject.findById(base.project).select("endDate").lean();
    if (project?.endDate) {
      const endYmd = planner.istYmd(project.endDate);
      if (dates[dates.length - 1] > endYmd) return fail(res, 400, `The last repeat (${dates[dates.length - 1]}) falls after the project end date (${endYmd}). Use fewer repeats.`);
    }

    const created = [];
    const failed = [];
    let skipped = 0;
    for (let i = 0; i < dates.length; i += 1) {
      const r = await seo.createOne(req, { ...base, dueDate: dates[i], origin: "Recurring SOP" }, {
        generationKey: `rec:${requestId}:${i}`,
        quiet: true,
        series: { id: requestId, index: i + 1, total: count, every: b.every },
      });
      if (r.duplicate) skipped += 1;
      else if (r.error) {
        // A problem with the form itself shows up on the first task — stop there instead of failing N times
        if (i === 0) return fail(res, r.error[0], r.error[1]);
        failed.push({ date: dates[i], message: r.error[1] });
      } else created.push(r);
    }

    // One summary notification for the assignee instead of one per occurrence
    const first = created[0];
    if (first && first.assignee && String(first.assignee) !== String(user._id)) {
      await seoNotify.send({
        io: req.app.get("io"), sender: user._id, recipient: first.assignee, event: "task_assigned",
        message: `You have been assigned a repeating SEO task "${first.data.title}" (${created.length} × ${rule.label.toLowerCase()}).`,
        link: `seo/tasks?view=mine&project=${first.seoProject._id}`,
        extra: { project: first.seoProject.backingProject, client: first.seoProject.client },
      });
    }

    res.status(201).json({ success: true, data: { created: created.length, skipped, failed, tasks: created.map((c) => c.data) } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

exports.helpers = { shortUrl, validUrl };
