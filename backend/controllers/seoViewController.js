// Saved filters / views on the SEO Projects, Tasks and Issues pages (spec §3).
const SeoSavedView = require("../models/SeoSavedView");
const seo = require("./seoController");

const { fail, isId } = seo.helpers;
const MAX_PER_SCOPE = 25;

// Only these filter keys are stored for each page — a saved view can never carry arbitrary data.
const FILTER_KEYS = {
  projects: ["search", "status", "health", "projectType", "specialist", "client", "service", "month", "location"],
  tasks: ["search", "project", "category", "assignedTo", "unassigned"],
  issues: ["search", "project", "severity", "status", "open"],
};
const VIEW_TABS = ["all", "mine", "today", "upcoming", "overdue", "review", "completed"];
const LAYOUTS = ["table", "cards", "board"];

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Pure: returns { name, shared, state } or { error }
exports.readView = (b = {}, user) => {
  const scope = String(b.scope || "");
  if (!FILTER_KEYS[scope]) return { error: "Unknown page" };
  const name = text(b.name, 60);
  if (!name) return { error: "Give the view a name" };

  const src = b.state && typeof b.state === "object" ? b.state : {};
  const filters = {};
  for (const k of FILTER_KEYS[scope]) {
    const v = text(src.filters?.[k], 200);
    if (v) filters[k] = v;
  }
  const state = { filters };
  if (scope === "tasks" && VIEW_TABS.includes(src.view)) state.view = src.view;
  if (LAYOUTS.includes(src.layout)) state.layout = src.layout;
  if (scope === "tasks" && Array.isArray(src.cols)) state.cols = src.cols.map((c) => text(c, 30)).filter(Boolean).slice(0, 30);

  return { scope, name, shared: !!b.shared && seo.isSeoLead(user), state };
};

// GET /api/seo/views?scope=projects — my views first, then views leads shared with the team
exports.listViews = async (req, res) => {
  try {
    const scope = String(req.query.scope || "");
    if (!FILTER_KEYS[scope]) return fail(res, 400, "Unknown page");
    const rows = await SeoSavedView.find({ scope, $or: [{ user: req.user._id }, { shared: true }] })
      .populate({ path: "user", select: "name" })
      .sort({ name: 1 })
      .lean();
    const me = String(req.user._id);
    const data = rows
      .map((v) => ({ _id: v._id, name: v.name, scope: v.scope, shared: v.shared, state: v.state, mine: String(v.user?._id || v.user) === me, owner: v.user?.name || "" }))
      .sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name));
    res.json({ success: true, data });
  } catch (err) {
    fail(res, 500, err.message);
  }
};

// POST /api/seo/views   { scope, name, shared, state } — saving under an existing name replaces that view
exports.saveView = async (req, res) => {
  try {
    if (!seo.isSeoDept(req.user) && !seo.isSeoLead(req.user)) return fail(res, 403, "Only the SEO team can save views");
    const r = exports.readView(req.body, req.user);
    if (r.error) return fail(res, 400, r.error);
    const exists = await SeoSavedView.exists({ user: req.user._id, scope: r.scope, name: r.name });
    if (!exists && (await SeoSavedView.countDocuments({ user: req.user._id, scope: r.scope })) >= MAX_PER_SCOPE) {
      return fail(res, 400, `You can keep ${MAX_PER_SCOPE} saved views per page — delete one first`);
    }
    const doc = await SeoSavedView.findOneAndUpdate(
      { user: req.user._id, scope: r.scope, name: r.name },
      { $set: { shared: r.shared, state: r.state } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    res.status(201).json({ success: true, data: { _id: doc._id, name: doc.name, scope: doc.scope, shared: doc.shared, state: doc.state, mine: true, owner: req.user.name || "" } });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// DELETE /api/seo/views/:id — the owner, or an SEO lead for a shared view
exports.deleteView = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 400, "Invalid view");
    const view = await SeoSavedView.findById(req.params.id).select("user shared").lean();
    if (!view) return fail(res, 404, "View not found");
    const owner = String(view.user) === String(req.user._id);
    if (!owner && !(view.shared && seo.isSeoLead(req.user))) return fail(res, 403, "You can only delete your own views");
    await SeoSavedView.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    fail(res, 500, err.message);
  }
};
