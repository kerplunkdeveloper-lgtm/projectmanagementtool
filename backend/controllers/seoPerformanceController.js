// Keyword tracking, client goals, integrations and performance metrics for SEO projects.
const User = require("../models/User");
const SeoProject = require("../models/SeoProject");
const SeoKeyword = require("../models/SeoKeyword");
const { SeoKeywordHistory } = SeoKeyword;
const SeoGoal = require("../models/SeoGoal");
const SeoIntegration = require("../models/SeoIntegration");
const { SeoMetricSnapshot } = SeoIntegration;
const cfg = require("../config/seo");
const planner = require("../utils/seoPlanner");
const metrics = require("../utils/seoMetrics");
const seo = require("./seoController");
const pageSpeed = require("../utils/seoPageSpeed");

const { projectScope, fail, isId, str, istDate } = seo.helpers;

// ───────────────────────── Shared ─────────────────────────
const loadProject = async (req, res, { lead = false } = {}) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid project id"), null;
  if (lead && !seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can do this"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: req.params.id }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "SEO project not found"), null;
  return project;
};

const logActivity = async (project, req, action, detail) => {
  project.activity.push({ action, detail: String(detail).slice(0, 500), user: req.user._id });
  await project.save();
};

// "YYYY-MM-DD" → a timestamp at noon IST (never slips a day in any server timezone). Returns null if invalid / future.
const checkDate = (ymd) => {
  if (!ymd) return new Date();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || Number.isNaN(Date.parse(`${ymd}T00:00:00Z`))) return undefined;
  if (ymd > istDate()) return null;
  return new Date(`${ymd}T12:00:00+05:30`);
};

// ───────────────────────── Keywords ─────────────────────────
const decorateKeyword = (k) => ({
  ...k,
  change: metrics.positionChange(k.previousPosition, k.currentPosition),
  sinceBaseline: metrics.positionChange(k.baselinePosition, k.currentPosition),
  movement: metrics.movement(k.previousPosition, k.currentPosition, !!k.lastChecked),
});

// Apply one rank check to a keyword document and return the history row to store.
// An older check (back-filled data) is recorded in history without moving "current".
const applyCheck = (kw, { position, searchVolume, checkedAt, source, by, note }) => {
  const entry = { keyword: kw._id, project: kw.project, position, searchVolume: searchVolume ?? null, source, checkedAt, note: note || "", by };
  if (!kw.lastChecked || checkedAt >= kw.lastChecked) {
    const sameDay = kw.lastChecked && planner.istYmd(kw.lastChecked) === planner.istYmd(checkedAt);
    if (!sameDay) kw.previousPosition = kw.lastChecked ? kw.currentPosition : null; // same-day re-check = correction
    kw.currentPosition = position;
    kw.lastChecked = checkedAt;
    kw.dataSource = source;
    if (kw.baselinePosition == null && position != null) kw.baselinePosition = position;
  }
  if (searchVolume != null) kw.searchVolume = searchVolume;
  return entry;
};

const readPosition = (v) => {
  if (v === null || v === undefined || v === "") return { value: null, ok: true };
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 1000) return { ok: false };
  return { value: n, ok: true };
};
const readVolume = (v) => {
  if (v === null || v === undefined || v === "") return { value: null, ok: true };
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return { ok: false };
  return { value: Math.round(n), ok: true };
};
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);

const keywordSummary = (list) => {
  const ranked = list.filter((k) => k.currentPosition != null);
  const moved = list.filter((k) => k.change != null);
  return {
    total: list.length,
    ranking: ranked.length,
    top3: ranked.filter((k) => k.currentPosition <= 3).length,
    top10: ranked.filter((k) => k.currentPosition <= 10).length,
    avgPosition: ranked.length ? metrics.round1(ranked.reduce((a, k) => a + k.currentPosition, 0) / ranked.length) : null,
    improved: moved.filter((k) => k.change > 0).length,
    declined: moved.filter((k) => k.change < 0).length,
    unchanged: moved.filter((k) => k.change === 0).length,
    notChecked: list.filter((k) => !k.lastChecked).length,
  };
};

// GET /api/seo/projects/:id/keywords
exports.listKeywords = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const archived = req.query.archived === "1";
    const list = (await SeoKeyword.find({ project: project._id, isActive: !archived }).sort({ priority: 1, keyword: 1 }).lean()).map(decorateKeyword);
    const order = { High: 0, Medium: 1, Low: 2 };
    list.sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1) || a.keyword.localeCompare(b.keyword));
    res.json({
      success: true,
      data: {
        keywords: list,
        groups: [...new Set(list.map((k) => k.group).filter(Boolean))].sort(),
        summary: keywordSummary(list),
        opportunities: archived ? [] : metrics.keywordOpportunities(list).slice(0, 60),
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

const keywordFields = (body, existing = {}) => {
  const out = {};
  const errors = [];
  if (body.keyword !== undefined) {
    const k = str(body.keyword);
    if (!k) errors.push("Keyword is required");
    else if (k.length > 200) errors.push("Keyword is longer than 200 characters");
    else out.keyword = k;
  }
  if (body.group !== undefined) out.group = str(body.group).slice(0, 80);
  if (body.intent !== undefined) {
    if (body.intent && !cfg.KEYWORD_INTENTS.includes(body.intent)) errors.push("Unknown search intent");
    else out.intent = body.intent || "";
  }
  if (body.targetUrl !== undefined) out.targetUrl = str(body.targetUrl).slice(0, 500);
  if (body.location !== undefined) out.location = str(body.location).slice(0, 120);
  if (body.device !== undefined) {
    if (!cfg.KEYWORD_DEVICES.includes(body.device)) errors.push("Unknown device");
    else out.device = body.device;
  }
  if (body.searchEngine !== undefined) {
    if (!cfg.KEYWORD_ENGINES.includes(body.searchEngine)) errors.push("Unknown search engine");
    else out.searchEngine = body.searchEngine;
  }
  if (body.priority !== undefined) {
    if (!cfg.KEYWORD_PRIORITIES.includes(body.priority)) errors.push("Unknown priority");
    else out.priority = body.priority;
  }
  if (body.searchVolume !== undefined) {
    const v = readVolume(body.searchVolume);
    if (!v.ok) errors.push("Search volume must be a number");
    else out.searchVolume = v.value;
  }
  if (body.baselinePosition !== undefined) {
    const p = readPosition(body.baselinePosition);
    if (!p.ok) errors.push("Baseline position must be a whole number from 1 to 1000");
    else out.baselinePosition = p.value;
  }
  return { out, errors, merged: { ...existing, ...out } };
};

// POST /api/seo/projects/:id/keywords
exports.createKeyword = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    if (!str(req.body.keyword)) return fail(res, 400, "Keyword is required");
    const { out, errors } = keywordFields(req.body);
    if (errors.length) return fail(res, 400, errors[0]);

    const pos = readPosition(req.body.position);
    if (!pos.ok) return fail(res, 400, "Position must be a whole number from 1 to 1000");
    const at = checkDate(str(req.body.checkedAt));
    if (at === undefined) return fail(res, 400, "Check date must be YYYY-MM-DD");
    if (at === null) return fail(res, 400, "Check date cannot be in the future");

    const fingerprint = metrics.keywordFingerprint(out);
    if (await SeoKeyword.exists({ project: project._id, fingerprint, isActive: true })) {
      return fail(res, 409, "This keyword is already tracked for the same location, device and search engine");
    }
    const kw = new SeoKeyword({ ...out, project: project._id, client: project.client, fingerprint, createdBy: req.user._id, updatedBy: req.user._id });
    const hasCheck = req.body.position !== undefined && req.body.position !== "" || req.body.notRanking === true;
    let entry = null;
    if (hasCheck) entry = applyCheck(kw, { position: pos.value, searchVolume: out.searchVolume, checkedAt: at, source: "Manual", by: req.user._id });
    await kw.save();
    if (entry) await SeoKeywordHistory.create({ ...entry, keyword: kw._id });
    res.status(201).json({ success: true, data: decorateKeyword(kw.toObject()) });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, "This keyword is already tracked");
    fail(res, 500, e.message);
  }
};

const loadKeyword = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid keyword id"), null;
  const kw = await SeoKeyword.findById(req.params.id);
  if (!kw) return fail(res, 404, "Keyword not found"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: kw.project }, projectScope(req.user)] }).select("_id client").lean();
  if (!project) return fail(res, 404, "Keyword not found"), null;
  return kw;
};

// PUT /api/seo/keywords/:id  (attributes only — positions change through /check so history stays complete)
exports.updateKeyword = async (req, res) => {
  try {
    const kw = await loadKeyword(req, res);
    if (!kw) return;
    if (req.body.baselinePosition !== undefined && kw.baselinePosition != null && Number(req.body.baselinePosition) !== kw.baselinePosition && !seo.isSeoLead(req.user)) {
      return fail(res, 403, "Only SEO leads can change a recorded baseline");
    }
    const { out, errors, merged } = keywordFields(req.body, kw.toObject());
    if (errors.length) return fail(res, 400, errors[0]);
    const fingerprint = metrics.keywordFingerprint(merged);
    if (fingerprint !== kw.fingerprint && (await SeoKeyword.exists({ _id: { $ne: kw._id }, project: kw.project, fingerprint, isActive: true }))) {
      return fail(res, 409, "Another tracked keyword already uses this keyword, location, device and engine");
    }
    Object.assign(kw, out, { fingerprint, updatedBy: req.user._id });
    await kw.save();
    res.json({ success: true, data: decorateKeyword(kw.toObject()) });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, "A tracked keyword with the same details already exists");
    fail(res, 500, e.message);
  }
};

// POST /api/seo/keywords/:id/check   { position|null, searchVolume, checkedAt, note }
exports.recordCheck = async (req, res) => {
  try {
    const kw = await loadKeyword(req, res);
    if (!kw) return;
    if (!kw.isActive) return fail(res, 400, "Restore this keyword before recording a check");
    const pos = readPosition(req.body.position);
    if (!pos.ok) return fail(res, 400, "Position must be a whole number from 1 to 1000, or empty for not ranking");
    const vol = readVolume(req.body.searchVolume);
    if (!vol.ok) return fail(res, 400, "Search volume must be a number");
    const at = checkDate(str(req.body.checkedAt));
    if (at === undefined) return fail(res, 400, "Check date must be YYYY-MM-DD");
    if (at === null) return fail(res, 400, "Check date cannot be in the future");
    const source = pick(req.body.source, cfg.KEYWORD_SOURCES, "Manual");
    const entry = applyCheck(kw, { position: pos.value, searchVolume: vol.value, checkedAt: at, source, by: req.user._id, note: str(req.body.note).slice(0, 300) });
    kw.updatedBy = req.user._id;
    await kw.save();
    await SeoKeywordHistory.create(entry);
    res.json({ success: true, data: decorateKeyword(kw.toObject()) });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// GET /api/seo/keywords/:id/history
exports.keywordHistory = async (req, res) => {
  try {
    const kw = await loadKeyword(req, res);
    if (!kw) return;
    const rows = await SeoKeywordHistory.find({ keyword: kw._id }).sort({ checkedAt: -1 }).limit(365).populate({ path: "by", select: "name" }).lean();
    res.json({ success: true, data: { keyword: decorateKeyword(kw.toObject()), history: rows.reverse() } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// POST /api/seo/keywords/:id/archive | /restore
exports.setKeywordActive = (active) => async (req, res) => {
  try {
    const kw = await loadKeyword(req, res);
    if (!kw) return;
    if (kw.isActive === active) return res.json({ success: true, data: decorateKeyword(kw.toObject()) });
    if (active && (await SeoKeyword.exists({ _id: { $ne: kw._id }, project: kw.project, fingerprint: kw.fingerprint, isActive: true }))) {
      return fail(res, 409, "The same keyword is already being tracked, so this one cannot be restored");
    }
    kw.isActive = active;
    kw.updatedBy = req.user._id;
    await kw.save();
    res.json({ success: true, data: decorateKeyword(kw.toObject()) });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// POST /api/seo/projects/:id/keywords/import   { csv, apply }
// apply=false → dry run (what would be created / updated / rejected). apply=true → write it.
exports.importKeywords = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const text = typeof req.body.csv === "string" ? req.body.csv : "";
    if (!text.trim()) return fail(res, 400, "Paste or upload CSV content first");
    if (text.length > 1_500_000) return fail(res, 400, "File is too large");

    const parsed = metrics.parseKeywordCsv(text);
    const existing = await SeoKeyword.find({ project: project._id, isActive: true });
    const byFp = new Map(existing.map((k) => [k.fingerprint, k]));

    const plan = parsed.rows.map((r) => {
      const fingerprint = metrics.keywordFingerprint(r);
      return { r, fingerprint, kw: byFp.get(fingerprint) || null };
    });
    const creates = plan.filter((p) => !p.kw).length;
    const updates = plan.length - creates;
    const preview = {
      toCreate: creates,
      toUpdate: updates,
      errors: parsed.errors,
      sample: plan.slice(0, 15).map((p) => ({ line: p.r.line, keyword: p.r.keyword, location: p.r.location, position: p.r.position, action: p.kw ? "update" : "create" })),
    };
    if (!req.body.apply) return res.json({ success: true, data: { applied: false, ...preview } });
    if (!plan.length) return fail(res, 400, parsed.errors[0]?.message || "No valid rows to import");

    const now = new Date();
    const history = [];
    const newDocs = [];
    const writeErrors = [];
    for (const { r, fingerprint, kw } of plan) {
      const at = r.checkedAt ? new Date(`${r.checkedAt}T12:00:00+05:30`) : now;
      if (at > now) { writeErrors.push({ line: r.line, message: "Date is in the future" }); continue; }
      const target = kw || new SeoKeyword({ project: project._id, client: project.client, keyword: r.keyword, location: r.location, device: r.device, searchEngine: r.searchEngine, fingerprint, createdBy: req.user._id });
      if (r.group) target.group = r.group;
      if (r.intent) target.intent = r.intent;
      if (r.targetUrl) target.targetUrl = r.targetUrl;
      if (r.priority && (!kw || r.priority !== "Medium")) target.priority = r.priority;
      if (r.baselinePosition != null && target.baselinePosition == null) target.baselinePosition = r.baselinePosition;
      if (r.searchVolume != null) target.searchVolume = r.searchVolume;
      target.updatedBy = req.user._id;
      if (r.hasPosition) history.push(applyCheck(target, { position: r.position, searchVolume: r.searchVolume, checkedAt: at, source: "CSV Import", by: req.user._id }));
      if (kw) await target.save();
      else newDocs.push(target);
    }
    let created = 0;
    if (newDocs.length) {
      try {
        await SeoKeyword.insertMany(newDocs, { ordered: false });
        created = newDocs.length;
      } catch (e) {
        // a concurrent import may have inserted some of the same keywords — report, never double-count
        created = e.insertedDocs?.length ?? 0;
        (e.writeErrors || []).forEach((w) => writeErrors.push({ line: 0, message: `Skipped duplicate: ${w.err?.op?.keyword || "keyword"}` }));
      }
    }
    if (history.length) await SeoKeywordHistory.insertMany(history, { ordered: false }).catch(() => {});
    await logActivity(project, req, "keywords", `CSV import: ${created} added, ${updates} updated`);
    res.json({ success: true, data: { applied: true, ...preview, created, updated: updates, errors: [...parsed.errors, ...writeErrors] } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// ───────────────────────── Goals ─────────────────────────
const decorateGoal = (g) => ({
  ...g,
  progress: metrics.goalProgress(g),
  lowerIsBetter: Number.isFinite(g.baselineValue) && Number.isFinite(g.targetValue) ? g.targetValue < g.baselineValue : false,
  overdue: !!g.deadline && !["Achieved", "Missed", "Cancelled"].includes(g.status) && new Date(g.deadline) < new Date(),
});

const GOAL_POPULATE = [
  { path: "owner", select: "name department profile", populate: { path: "profile", select: "profileImage" } },
  { path: "approvedBy", select: "name" },
  { path: "actualUpdatedBy", select: "name" },
  { path: "valueHistory.by", select: "name" },
];

// GET /api/seo/projects/:id/goals?periodKey=&status=
exports.listGoals = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const q = { project: project._id };
    if (req.query.periodKey) q.periodKey = String(req.query.periodKey);
    if (req.query.period && cfg.GOAL_PERIODS.includes(req.query.period)) q.period = req.query.period;
    if (req.query.status) q.status = String(req.query.status);
    const goals = (await SeoGoal.find(q).populate(GOAL_POPULATE).sort({ periodKey: -1, createdAt: -1 }).lean()).map(decorateGoal);
    const active = goals.filter((g) => g.status === "Active");
    res.json({
      success: true,
      data: {
        goals,
        summary: {
          total: goals.length,
          active: active.length,
          achieved: goals.filter((g) => g.status === "Achieved").length,
          missed: goals.filter((g) => g.status === "Missed").length,
          noData: active.filter((g) => g.actualValue == null).length,
          avgProgress: (() => {
            const measured = active.filter((g) => g.progress != null);
            return measured.length ? metrics.round1(measured.reduce((a, g) => a + g.progress, 0) / measured.length) : null;
          })(),
        },
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

const readGoal = async (body, { partial = false } = {}) => {
  const out = {};
  const e = [];
  const has = (k) => body[k] !== undefined;
  if (!partial || has("title")) { const t = str(body.title); if (!t) e.push("Goal title is required"); else out.title = t.slice(0, 200); }
  if (!partial || has("category")) { if (!cfg.GOAL_CATEGORIES.includes(body.category)) e.push("Choose a goal category"); else out.category = body.category; }
  if (!partial || has("metric")) { const m = str(body.metric); if (!m) e.push("Metric is required"); else out.metric = m.slice(0, 120); }
  if (has("businessObjective")) out.businessObjective = str(body.businessObjective).slice(0, 1000);
  if (has("unit")) out.unit = str(body.unit).slice(0, 30);
  if (has("notes")) out.notes = str(body.notes).slice(0, 2000);
  for (const f of ["baselineValue", "targetValue"]) {
    if (partial && !has(f)) continue;
    const n = metrics.numOrNull(body[f]);
    if (f === "targetValue" && n === null) e.push("Target value is required");
    else if (body[f] !== null && body[f] !== "" && body[f] !== undefined && n === null) e.push(`${f === "baselineValue" ? "Baseline" : "Target"} value must be a number`);
    else out[f] = n;
  }
  if (!partial || has("period") || has("periodKey")) {
    const period = body.period;
    if (!cfg.GOAL_PERIODS.includes(period)) e.push("Choose a measurement period");
    else {
      const win = metrics.periodWindow(str(body.periodKey));
      if (!win || win.type !== period) e.push(`Period key must match a ${period.toLowerCase()} period`);
      else { out.period = period; out.periodKey = win.key; }
    }
  }
  if (has("dataSource")) { if (!cfg.GOAL_SOURCES.includes(body.dataSource)) e.push("Unknown data source"); else out.dataSource = body.dataSource; }
  if (has("deadline")) {
    if (!body.deadline) out.deadline = null;
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(body.deadline) || Number.isNaN(Date.parse(body.deadline))) e.push("Deadline must be YYYY-MM-DD");
    else out.deadline = planner.endOfIstDay(body.deadline);
  }
  if (has("owner")) {
    if (!body.owner) out.owner = null;
    else if (!isId(body.owner)) e.push("Invalid responsible employee");
    else {
      const u = await User.findById(body.owner).select("role department employmentStatus").lean();
      if (!u || u.employmentStatus === "relieved") e.push("Responsible employee not found");
      else if (!seo.isSeoDept(u) && !seo.isAdminOrOm(u)) e.push("Responsible employee must be in the SEO department");
      else out.owner = u._id;
    }
  }
  if (has("countsForKpi")) out.countsForKpi = body.countsForKpi !== false;
  if (has("kpiExclusionReason")) out.kpiExclusionReason = str(body.kpiExclusionReason).slice(0, 300);
  if (out.countsForKpi === false && (!partial || has("kpiExclusionReason")) && !str(body.kpiExclusionReason)) e.push("Give a reason for excluding this goal from KPI scoring");
  return { out, errors: e };
};

// POST /api/seo/projects/:id/goals  (lead / manager)
exports.createGoal = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    const { out, errors } = await readGoal(req.body);
    if (errors.length) return fail(res, 400, errors[0]);
    if (out.owner === undefined) out.owner = project.primarySpecialist || null;
    const approve = req.body.approve === true;
    const goal = await SeoGoal.create({
      ...out,
      project: project._id,
      client: project.client,
      status: approve ? "Active" : "Draft",
      approvedBy: approve ? req.user._id : null,
      approvedAt: approve ? new Date() : null,
      createdBy: req.user._id,
    });
    await logActivity(project, req, "goal", `Goal ${approve ? "approved" : "drafted"}: ${goal.title} (${goal.periodKey})`);
    const full = await SeoGoal.findById(goal._id).populate(GOAL_POPULATE).lean();
    res.status(201).json({ success: true, data: decorateGoal(full) });
  } catch (e) {
    fail(res, e.name === "ValidationError" ? 400 : 500, e.message);
  }
};

const loadGoal = async (req, res, { lead = false } = {}) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid goal id"), null;
  if (lead && !seo.isSeoLead(req.user)) return fail(res, 403, "Only SEO leads and managers can do this"), null;
  const goal = await SeoGoal.findById(req.params.id);
  if (!goal) return fail(res, 404, "Goal not found"), null;
  const project = await SeoProject.findOne({ $and: [{ _id: goal.project }, projectScope(req.user)] });
  if (!project) return fail(res, 404, "Goal not found"), null;
  return { goal, project };
};

const GOAL_TRANSITIONS = {
  Draft: ["Active", "Cancelled"],
  Active: ["Achieved", "Missed", "Cancelled", "Draft"],
  Achieved: ["Active"],
  Missed: ["Active"],
  Cancelled: ["Draft"],
};

// PUT /api/seo/goals/:id  (lead / manager) — definition + status. The measured value is changed via /actual.
exports.updateGoal = async (req, res) => {
  try {
    const found = await loadGoal(req, res, { lead: true });
    if (!found) return;
    const { goal, project } = found;
    const { out, errors } = await readGoal(req.body, { partial: true });
    if (errors.length) return fail(res, 400, errors[0]);
    // Changing the target / baseline on a goal that already has measurements is allowed but recorded
    const changed = ["targetValue", "baselineValue"].filter((f) => out[f] !== undefined && out[f] !== goal[f]);
    Object.assign(goal, out);
    if (req.body.status && req.body.status !== goal.status) {
      if (!(GOAL_TRANSITIONS[goal.status] || []).includes(req.body.status)) return fail(res, 400, `A ${goal.status} goal cannot move to ${req.body.status}`);
      goal.status = req.body.status;
      if (goal.status === "Active" && !goal.approvedAt) { goal.approvedBy = req.user._id; goal.approvedAt = new Date(); }
    }
    await goal.save();
    await logActivity(project, req, "goal", `Goal updated: ${goal.title}${changed.length ? ` (${changed.join(", ")} changed)` : ""}`);
    const full = await SeoGoal.findById(goal._id).populate(GOAL_POPULATE).lean();
    res.json({ success: true, data: decorateGoal(full) });
  } catch (e) {
    fail(res, e.name === "ValidationError" ? 400 : 500, e.message);
  }
};

// POST /api/seo/goals/:id/actual   { value, note, source }  (project members + leads)
exports.recordGoalActual = async (req, res) => {
  try {
    const found = await loadGoal(req, res);
    if (!found) return;
    const { goal } = found;
    if (goal.status !== "Active") return fail(res, 400, "Only active goals can be measured");
    const value = metrics.numOrNull(req.body.value);
    if (value === null) return fail(res, 400, "Enter the measured value as a number");
    const source = pick(req.body.source, cfg.GOAL_SOURCES, goal.dataSource);
    goal.actualValue = value;
    goal.actualUpdatedAt = new Date();
    goal.actualUpdatedBy = req.user._id;
    goal.valueHistory.push({ value, by: req.user._id, note: str(req.body.note).slice(0, 300), source });
    await goal.save();
    const full = await SeoGoal.findById(goal._id).populate(GOAL_POPULATE).lean();
    res.json({ success: true, data: decorateGoal(full) });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// DELETE /api/seo/goals/:id — only an untouched draft; everything else is cancelled to preserve history
exports.deleteGoal = async (req, res) => {
  try {
    const found = await loadGoal(req, res, { lead: true });
    if (!found) return;
    const { goal } = found;
    if (goal.status !== "Draft" || goal.valueHistory.length) return fail(res, 400, "Only an untouched draft goal can be deleted — cancel it instead to keep the history");
    await goal.deleteOne();
    res.json({ success: true });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// ───────────────────────── Integrations & metrics ─────────────────────────
// Only PageSpeed Insights (public API, no OAuth) can sync automatically; every other provider stays manual.
const CONNECTORS = { pagespeed: "Runs a real Google PageSpeed test (mobile + desktop) on the tested URL and stores this month’s scores." };
const connectorState = (provider) => CONNECTORS[provider]
  ? { available: true, reason: CONNECTORS[provider] }
  : { available: false, reason: "Automatic sync is not enabled for this provider yet. Record the property and enter reported figures manually." };

const clampMetric = (key, v) => {
  if (v === null) return { ok: true, value: null };
  if (key === "avgPosition" && (v < 1 || v > 1000)) return { ok: false, message: "Average position must be between 1 and 1000" };
  if (key.startsWith("pageSpeed") && (v < 0 || v > 100)) return { ok: false, message: "PageSpeed scores run from 0 to 100" };
  if (v < 0) return { ok: false, message: "Figures cannot be negative" };
  return { ok: true, value: v };
};

// Several snapshots for one month (manual + connector) collapse to one value per metric, connector first.
const mergeSnapshots = (snaps) => {
  const out = {};
  const ordered = [...snaps].sort((a, b) => (a.source === "Manual entry" ? 1 : 0) - (b.source === "Manual entry" ? 1 : 0));
  for (const m of cfg.METRIC_FIELDS) {
    for (const s of ordered) {
      const v = s.metrics?.[m.key];
      if (v !== null && v !== undefined) { out[m.key] = { value: v, source: s.source }; break; }
    }
  }
  return out;
};
exports.mergeSnapshots = mergeSnapshots;

// GET /api/seo/projects/:id/integrations
exports.listIntegrations = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const [records, snaps] = await Promise.all([
      SeoIntegration.find({ project: project._id }).populate({ path: "mappedBy", select: "name" }).lean(),
      SeoMetricSnapshot.find({ project: project._id }).select("periodKey metrics source").lean(),
    ]);
    const byProvider = new Map(records.map((r) => [r.provider, r]));
    const integrations = cfg.INTEGRATION_PROVIDERS.map((p) => {
      const rec = byProvider.get(p.key);
      const months = [...new Set(snaps.filter((s) => p.metrics.some((m) => s.metrics?.[m] != null)).map((s) => s.periodKey))].sort();
      return {
        provider: p.key,
        label: p.label,
        propertyLabel: p.propertyLabel,
        metrics: p.metrics,
        status: rec?.status || "Not Connected",
        propertyId: rec?.propertyId || "",
        lastSyncAt: rec?.lastSyncAt || null,
        lastError: rec?.lastError || "",
        notes: rec?.notes || "",
        mappedBy: rec?.mappedBy || null,
        mappedAt: rec?.mappedAt || null,
        history: (rec?.history || []).slice(-10),
        dataAvailability: p.metrics.length ? { months: months.length, latest: months[months.length - 1] || null, manualOnly: !snaps.some((s) => s.source !== "Manual entry" && p.metrics.some((m) => s.metrics?.[m] != null)) } : null,
        connector: connectorState(p.key),
      };
    });
    res.json({ success: true, data: { integrations, canManage: seo.isSeoLead(req.user) } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// PUT /api/seo/projects/:id/integrations/:provider   { propertyId, notes }  (lead / manager)
exports.mapIntegration = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    const def = cfg.INTEGRATION_PROVIDERS.find((p) => p.key === req.params.provider);
    if (!def) return fail(res, 404, "Unknown integration");
    const propertyId = str(req.body.propertyId).slice(0, 300);
    const rec = (await SeoIntegration.findOne({ project: project._id, provider: def.key })) || new SeoIntegration({ project: project._id, client: project.client, provider: def.key });
    rec.propertyId = propertyId;
    rec.notes = str(req.body.notes).slice(0, 500);
    rec.status = propertyId ? "Property Mapped" : "Not Connected";
    rec.lastError = "";
    rec.mappedBy = req.user._id;
    rec.mappedAt = new Date();
    rec.history.push({ status: rec.status, note: propertyId ? `Property recorded: ${propertyId}` : "Property cleared", by: req.user._id });
    await rec.save();
    await logActivity(project, req, "integration", `${def.label}: ${propertyId ? "property recorded" : "mapping cleared"}`);
    res.json({ success: true, data: { provider: def.key, status: rec.status, propertyId: rec.propertyId } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// POST /api/seo/projects/:id/integrations/pagespeed/sync   (lead / manager)
// Runs a real PageSpeed test on the mapped URL and stores the scores as this month's connector snapshot.
// On total failure the integration is marked Error with the real reason; nothing is written as zero.
exports.syncPageSpeed = async (req, res) => {
  try {
    const project = await loadProject(req, res, { lead: true });
    if (!project) return;
    const rec = await SeoIntegration.findOne({ project: project._id, provider: "pagespeed" });
    if (!rec || !rec.propertyId) return fail(res, 400, "Map the tested URL first, then sync.");
    if (!pageSpeed.normalizeUrl(rec.propertyId)) return fail(res, 400, "The mapped value is not a valid website URL.");

    let result;
    try {
      result = await pageSpeed.runPageSpeed(rec.propertyId);
    } catch (e) {
      result = { url: null, scores: {}, errors: [e.message] };
    }
    const got = Object.keys(result.scores).length;
    if (!got) {
      rec.status = "Error";
      rec.lastError = result.errors.join(" · ").slice(0, 300);
      rec.history.push({ status: "Error", note: rec.lastError, by: req.user._id });
      await rec.save();
      await logActivity(project, req, "integration", "PageSpeed Insights sync failed");
      return fail(res, 502, rec.lastError || "PageSpeed sync failed");
    }

    const periodKey = istDate().slice(0, 7);
    const SRC = "PageSpeed Insights";
    const snap = (await SeoMetricSnapshot.findOne({ project: project._id, periodKey, source: SRC })) ||
      new SeoMetricSnapshot({ project: project._id, client: project.client, periodKey, source: SRC });
    if (snap.revisions.length >= 30) snap.revisions.shift();
    snap.revisions.push({ by: req.user._id, metrics: snap.isNew ? null : JSON.parse(JSON.stringify(snap.metrics || {})) });
    if (result.scores.mobile != null) snap.metrics.pageSpeedMobile = result.scores.mobile;
    if (result.scores.desktop != null) snap.metrics.pageSpeedDesktop = result.scores.desktop;
    snap.note = `Lighthouse performance score for ${result.url}, tested ${istDate()}`;
    snap.enteredBy = req.user._id;
    snap.markModified("metrics");
    await snap.save();

    const partial = result.errors.length > 0;
    rec.status = "Connected";
    rec.lastSyncAt = new Date();
    rec.lastError = partial ? result.errors.join(" · ").slice(0, 300) : "";
    rec.history.push({ status: "Connected", note: `Synced${partial ? " (partial)" : ""}: ${Object.entries(result.scores).map(([k, v]) => `${k} ${v}`).join(", ")}`, by: req.user._id });
    if (rec.history.length > 50) rec.history = rec.history.slice(-50);
    await rec.save();
    await logActivity(project, req, "integration", `PageSpeed Insights synced (${Object.entries(result.scores).map(([k, v]) => `${k} ${v}`).join(", ")})`);
    res.json({ success: true, data: { scores: result.scores, partial, errors: result.errors, periodKey } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// GET /api/seo/projects/:id/metrics
exports.listMetrics = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const snaps = await SeoMetricSnapshot.find({ project: project._id }).populate({ path: "enteredBy", select: "name" }).sort({ periodKey: -1 }).lean();
    const periods = [...new Set(snaps.map((s) => s.periodKey))].sort().reverse().slice(0, 24);
    res.json({
      success: true,
      data: {
        fields: cfg.METRIC_FIELDS,
        periods: periods.map((k) => {
          const mine = snaps.filter((s) => s.periodKey === k);
          return { periodKey: k, label: metrics.periodWindow(k)?.label || k, merged: mergeSnapshots(mine), note: mine.find((s) => s.source === "Manual entry")?.note || "", enteredBy: mine.find((s) => s.source === "Manual entry")?.enteredBy || null };
        }),
      },
    });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

// PUT /api/seo/projects/:id/metrics/:periodKey   { metrics: { clicks: 123, … }, note }
exports.saveMetrics = async (req, res) => {
  try {
    const project = await loadProject(req, res);
    if (!project) return;
    const win = metrics.periodWindow(req.params.periodKey);
    if (!win || win.type !== "Monthly") return fail(res, 400, "Period must be a month (YYYY-MM)");
    if (win.start > istDate()) return fail(res, 400, "Figures cannot be entered for a future month");
    const input = req.body.metrics && typeof req.body.metrics === "object" ? req.body.metrics : {};
    const next = {};
    for (const f of cfg.METRIC_FIELDS) {
      if (!(f.key in input)) continue;
      const raw = input[f.key];
      const n = raw === "" || raw === null ? null : Number(raw);
      if (n !== null && !Number.isFinite(n)) return fail(res, 400, `${f.label} must be a number`);
      const chk = clampMetric(f.key, n);
      if (!chk.ok) return fail(res, 400, chk.message);
      next[f.key] = f.decimals ? chk.value : chk.value === null ? null : Math.round(chk.value);
    }
    const snap = (await SeoMetricSnapshot.findOne({ project: project._id, periodKey: win.key, source: "Manual entry" })) ||
      new SeoMetricSnapshot({ project: project._id, client: project.client, periodKey: win.key, source: "Manual entry" });
    if (snap.revisions.length >= 30) snap.revisions.shift();
    snap.revisions.push({ by: req.user._id, metrics: snap.isNew ? null : JSON.parse(JSON.stringify(snap.metrics || {})) });
    Object.entries(next).forEach(([k, v]) => { snap.metrics[k] = v; });
    if (req.body.note !== undefined) snap.note = str(req.body.note).slice(0, 500);
    snap.enteredBy = req.user._id;
    snap.markModified("metrics");
    await snap.save();
    await logActivity(project, req, "metrics", `Performance figures entered for ${win.label}`);
    res.json({ success: true, data: { periodKey: win.key } });
  } catch (e) {
    fail(res, 500, e.message);
  }
};

exports.decorateKeyword = decorateKeyword;
exports.decorateGoal = decorateGoal;
