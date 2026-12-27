// SEO task categories = the built-in set (config/seo.js) + categories / subcategories managers have added.
const cfg = require("../config/seo");
const SeoCategoryConfig = require("../models/SeoCategoryConfig");

const TTL_MS = 30 * 1000;
const tenant = require("./tenant");
const caches = new Map(); // one per company

const MAX_NEW_CATEGORIES = 15;
const MAX_SUBS = 30;
const NAME_RE = /^[^.$\u0000]{2,60}$/; // "." and a leading "$" are not allowed in Mongo keys

const lc = (s) => String(s).toLowerCase();
const BUILT_IN = Object.keys(cfg.SEO_CATEGORIES);

// Pure: built-in categories followed by custom ones; extra subcategories are appended to built-in ones.
const merge = (custom = {}) => {
  const out = {};
  for (const [name, subs] of Object.entries(cfg.SEO_CATEGORIES)) out[name] = [...subs];
  for (const [name, subs] of Object.entries(custom || {})) {
    const list = out[name] || (out[name] = []);
    for (const s of Array.isArray(subs) ? subs : []) if (!list.some((x) => lc(x) === lc(s))) list.push(s);
  }
  return out;
};

// Pure: validates the custom map a manager submits. Returns { custom } | { error }.
const readCustom = (body) => {
  const raw = body && typeof body === "object" && !Array.isArray(body) ? body : null;
  if (!raw) return { error: "Send the categories as an object" };
  const custom = {};
  let created = 0;
  for (const [rawName, rawSubs] of Object.entries(raw)) {
    const typed = String(rawName).trim();
    const builtIn = BUILT_IN.find((b) => lc(b) === lc(typed));
    const name = builtIn || typed;
    if (!builtIn) {
      if (!NAME_RE.test(name) || name.startsWith("$")) return { error: `"${typed.slice(0, 40)}" is not a valid category name (2–60 characters, no dots)` };
      if (Object.keys(custom).some((c) => lc(c) === lc(name))) return { error: `Category "${name}" is listed twice` };
      created += 1;
      if (created > MAX_NEW_CATEGORIES) return { error: `You can add at most ${MAX_NEW_CATEGORIES} categories` };
    }
    const subs = [];
    for (const s of Array.isArray(rawSubs) ? rawSubs : []) {
      const sub = typeof s === "string" ? s.trim() : "";
      if (!sub) continue;
      if (sub.length > 80) return { error: `Subcategory "${sub.slice(0, 30)}…" is too long (80 characters max)` };
      if (builtIn && cfg.SEO_CATEGORIES[builtIn].some((x) => lc(x) === lc(sub))) continue; // already built in
      if (!subs.some((x) => lc(x) === lc(sub))) subs.push(sub);
    }
    if (subs.length > MAX_SUBS) return { error: `"${name}" can have at most ${MAX_SUBS} added subcategories` };
    if (builtIn && !subs.length) continue; // nothing added to a built-in category
    custom[name] = subs;
  }
  return { custom };
};

const loadCustom = async () => {
  const doc = await SeoCategoryConfig.findOne({ key: "global" }).select("custom").lean();
  return doc?.custom || {};
};

// { Category: [subcategories] } for validation and pickers
const get = async ({ fresh = false } = {}) => {
  const company = tenant.key();
  const hit = caches.get(company);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;
  let value;
  try {
    value = merge(await loadCustom());
  } catch (_) {
    value = hit?.value || merge({}); // a config read problem must never block task creation
  }
  caches.set(company, { at: Date.now(), value });
  return value;
};

const invalidate = () => { caches.delete(tenant.key()); };

module.exports = { get, merge, readCustom, loadCustom, invalidate, BUILT_IN, MAX_NEW_CATEGORIES, MAX_SUBS };
