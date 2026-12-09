// SEO project template management (spec §8).
// A template is only a blueprint: projects copy its checklist, commitments and milestones when they use it,
// so editing a template never changes work that already exists. Every edit bumps `version` and is logged.
const SeoTemplate = require("../models/SeoTemplate");
const SeoProject = require("../models/SeoProject");
const cfg = require("../config/seo");
const seo = require("./seoController");
const categories = require("../utils/seoCategories");
const SeoCategoryConfig = require("../models/SeoCategoryConfig");

const { fail, str } = seo.helpers;
const FREQUENCIES = ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "One-time"];

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v, lo, hi, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : fallback;
};
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// Pure: validates a template body. Returns { value } or { error }.
exports.readTemplate = (b = {}, cats = cfg.SEO_CATEGORIES) => {
  const name = clean(b.name, 100);
  if (!name) return { error: "Template name is required" };

  const services = (Array.isArray(b.services) ? b.services : []).filter((s) => cfg.SEO_SERVICES.includes(s));

  const checklist = [];
  const usedKeys = new Set();
  for (const raw of (Array.isArray(b.onboardingChecklist) ? b.onboardingChecklist : []).slice(0, 40)) {
    const label = clean(raw?.label, 200);
    if (!label) continue;
    // Keep an existing key when the item was only renamed so projects / reports keep matching it
    let key = slug(raw?.key) || slug(label) || "item";
    while (usedKeys.has(key)) key += "-2";
    usedKeys.add(key);
    checklist.push({ key, label });
  }

  const tasks = [];
  for (const raw of (Array.isArray(b.defaultTasks) ? b.defaultTasks : []).slice(0, 60)) {
    const title = clean(raw?.title, 200);
    if (!title) continue;
    const category = String(raw?.category || "");
    if (!cats[category]) return { error: `"${title}": choose a valid category` };
    const subcategory = clean(raw?.subcategory, 100);
    if (subcategory && !cats[category].includes(subcategory)) return { error: `"${title}": "${subcategory}" is not a ${category} subcategory` };
    const frequency = FREQUENCIES.includes(raw?.frequency) ? raw.frequency : "Monthly";
    tasks.push({
      title,
      category,
      subcategory,
      frequency,
      estimatedMinutes: int(raw?.estimatedMinutes, 5, 2400, 60),
      targetQty: int(raw?.targetQty, 0, 1000, 0),
      unit: clean(raw?.unit, 30),
      dueDay: int(raw?.dueDay, 0, 31, 0),
      completionRequirements: clean(raw?.completionRequirements, 500),
      evidenceRequired: !!raw?.evidenceRequired,
      qcRequirements: clean(raw?.qcRequirements, 500),
    });
  }
  const titles = tasks.map((t) => t.title.toLowerCase());
  const dup = titles.find((t, i) => titles.indexOf(t) !== i);
  if (dup) return { error: `Two default tasks are called "${dup}" — names must be unique` };

  const milestones = (Array.isArray(b.milestones) ? b.milestones : []).slice(0, 20)
    .map((m) => ({ title: clean(m?.title, 200), offsetDays: int(m?.offsetDays, 0, 1095, 0) }))
    .filter((m) => m.title);

  const suggestedGoals = (Array.isArray(b.suggestedGoals) ? b.suggestedGoals : []).slice(0, 20)
    .map((g) => ({ title: clean(g?.title, 200), category: cfg.GOAL_CATEGORIES.includes(g?.category) ? g.category : "", metric: clean(g?.metric, 100) }))
    .filter((g) => g.title);

  return { value: { name, description: clean(b.description, 500), services, onboardingChecklist: checklist, defaultTasks: tasks, milestones, suggestedGoals } };
};

const summarise = (before, after) => {
  const parts = [];
  if (before.name !== after.name) parts.push("renamed");
  if ((before.onboardingChecklist || []).length !== after.onboardingChecklist.length) parts.push(`checklist ${(before.onboardingChecklist || []).length}→${after.onboardingChecklist.length}`);
  if ((before.defaultTasks || []).length !== after.defaultTasks.length) parts.push(`tasks ${(before.defaultTasks || []).length}→${after.defaultTasks.length}`);
  if ((before.milestones || []).length !== after.milestones.length) parts.push(`milestones ${(before.milestones || []).length}→${after.milestones.length}`);
  return parts.join(", ") || "details updated";
};

const needLead = (req, res) => {
  if (seo.isSeoLead(req.user)) return true;
  fail(res, 403, "Only SEO leads and managers can manage templates");
  return false;
};

// GET /api/seo/templates   — leads see archived templates too, with how many projects use each
exports.listTemplates = async (req, res) => {
  try {
    const lead = seo.isSeoLead(req.user);
    const templates = await SeoTemplate.find(lead ? {} : { active: true }).sort({ createdAt: 1 }).lean();
    const usage = await SeoProject.aggregate([{ $group: { _id: "$template", n: { $sum: 1 } } }]);
    const used = Object.fromEntries(usage.map((u) => [u._id, u.n]));
    res.json({ success: true, data: templates.map((t) => ({ ...t, projectCount: used[t.key] || 0 })) });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// POST /api/seo/templates
exports.createTemplate = async (req, res) => {
  try {
    if (!needLead(req, res)) return;
    const r = exports.readTemplate(req.body, await categories.get());
    if (r.error) return fail(res, 400, r.error);
    let key = slug(r.value.name) || "template";
    let n = 2;
    while (await SeoTemplate.exists({ key })) key = `${slug(r.value.name) || "template"}-${n++}`;
    const doc = await SeoTemplate.create({ ...r.value, key, isDefault: false, updatedBy: req.user._id, changeLog: [{ version: 1, summary: "created", by: req.user._id }] });
    res.status(201).json({ success: true, data: { ...doc.toObject(), projectCount: 0 } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// PUT /api/seo/templates/:key
exports.updateTemplate = async (req, res) => {
  try {
    if (!needLead(req, res)) return;
    const tpl = await SeoTemplate.findOne({ key: req.params.key });
    if (!tpl) return fail(res, 404, "Template not found");
    const r = exports.readTemplate(req.body, await categories.get());
    if (r.error) return fail(res, 400, r.error);

    const summary = summarise(tpl.toObject(), r.value);
    tpl.set(r.value);
    tpl.version = (tpl.version || 1) + 1;
    tpl.changeLog.push({ version: tpl.version, summary, by: req.user._id });
    tpl.updatedBy = req.user._id;
    await tpl.save();
    const projectCount = await SeoProject.countDocuments({ template: tpl.key });
    res.json({ success: true, data: { ...tpl.toObject(), projectCount } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/templates/:key/duplicate
exports.duplicateTemplate = async (req, res) => {
  try {
    if (!needLead(req, res)) return;
    const tpl = await SeoTemplate.findOne({ key: req.params.key }).lean();
    if (!tpl) return fail(res, 404, "Template not found");
    const r = exports.readTemplate({ ...tpl, name: str(req.body?.name) || `${tpl.name} (copy)` }, await categories.get());
    if (r.error) return fail(res, 400, r.error);
    let key = slug(r.value.name);
    let n = 2;
    while (await SeoTemplate.exists({ key })) key = `${slug(r.value.name)}-${n++}`;
    const doc = await SeoTemplate.create({ ...r.value, key, isDefault: false, updatedBy: req.user._id, changeLog: [{ version: 1, summary: `copied from ${tpl.name}`, by: req.user._id }] });
    res.status(201).json({ success: true, data: { ...doc.toObject(), projectCount: 0 } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/seo/templates/:key/active   { active }  — archive / restore. Existing projects are unaffected.
exports.setTemplateActive = async (req, res) => {
  try {
    if (!needLead(req, res)) return;
    const active = req.body?.active !== false;
    if (!active && req.params.key === "custom") return fail(res, 400, "The Custom SEO Project template is always available");
    const tpl = await SeoTemplate.findOneAndUpdate({ key: req.params.key }, { $set: { active, updatedBy: req.user._id } }, { new: true }).lean();
    if (!tpl) return fail(res, 404, "Template not found");
    res.json({ success: true, data: tpl });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// GET /api/seo/categories — what the pickers show, and which entries are built in vs added by a manager
exports.getCategories = async (req, res) => {
  try {
    const custom = await categories.loadCustom();
    const merged = categories.merge(custom);
    res.json({ success: true, data: { categories: merged, builtIn: cfg.SEO_CATEGORIES, custom } });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// PUT /api/seo/categories   { custom: { "Category": ["Subcategory"] } } — leads add categories / subcategories.
// Built-in ones can never be removed or renamed, and tasks that already use a removed entry keep it.
exports.saveCategories = async (req, res) => {
  try {
    if (!needLead(req, res)) return;
    const r = categories.readCustom(req.body?.custom);
    if (r.error) return fail(res, 400, r.error);
    await SeoCategoryConfig.findOneAndUpdate({ key: "global" }, { $set: { custom: r.custom, updatedBy: req.user._id } }, { upsert: true, setDefaultsOnInsert: true });
    categories.invalidate();
    res.json({ success: true, data: { categories: await categories.get({ fresh: true }), builtIn: cfg.SEO_CATEGORIES, custom: r.custom } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};
