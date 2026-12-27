// One place that every SEO notification goes through: honours the per-event switches,
// attaches an in-app link so each notification is actionable, and can de-duplicate.
const Notification = require("../models/Notification");
const SeoNotificationSetting = require("../models/SeoNotificationSetting");
const { SeoAlertLog } = SeoNotificationSetting;
const cfg = require("../config/seo");

const tenant = require("./tenant");
const caches = new Map(); // one per company
const TTL_MS = 30 * 1000;

const withDefaults = (doc) => ({
  events: { ...(doc?.events || {}) },
  dueSoonDays: doc?.dueSoonDays ?? cfg.NOTIFICATION_DEFAULTS.dueSoonDays,
  runHour: doc?.runHour ?? cfg.NOTIFICATION_DEFAULTS.runHour,
  awaitingReviewHours: doc?.awaitingReviewHours ?? cfg.NOTIFICATION_DEFAULTS.awaitingReviewHours,
  declinePct: doc?.declinePct ?? cfg.NOTIFICATION_DEFAULTS.declinePct,
  lastRunDate: doc?.lastRunDate || "",
  lastRunAt: doc?.lastRunAt || null,
  lastRunSummary: doc?.lastRunSummary || null,
});

const getSettings = async ({ fresh = false } = {}) => {
  const company = tenant.key();
  const hit = caches.get(company);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const doc = await SeoNotificationSetting.findOne({ key: "global" }).lean();
  const value = withDefaults(doc);
  caches.set(company, { at: Date.now(), value });
  return value;
};
const invalidate = () => { caches.delete(tenant.key()); };

// An event that is not mentioned is ON; no event name means "always send".
const isEnabled = async (event) => {
  if (!event) return true;
  const s = await getSettings();
  return s.events[event] !== false;
};

const emit = (io, recipient, n) => {
  if (!io) return;
  io.to(String(recipient)).emit("notification", n);
  io.to(String(recipient)).emit("new_notification", n);
};

// Send one notification. Returns the notification, or null when the event is switched off,
// the recipient is the sender (unless allowSelf) or creation failed (e.g. relieved user).
// A failed notification never throws — it must never break the workflow that triggered it.
const send = async ({ io, sender, recipient, message, event, link = "", extra = {}, allowSelf = false }) => {
  try {
    if (!recipient) return null;
    if (!allowSelf && sender && String(recipient) === String(sender)) return null;
    if (!(await isEnabled(event))) return null;
    const n = await Notification.create({ recipient, sender: sender || recipient, type: "seo_alert", message, link, ...extra });
    emit(io, recipient, n);
    return n;
  } catch (_) {
    return null;
  }
};

// Claim alert keys for a recipient. Returns only the keys that were NEW (not sent before).
// Writing the log row first, guarded by a unique index, makes concurrent runs safe.
const claimKeys = async (recipient, keys, event, { dryRun = false } = {}) => {
  const fresh = [];
  for (const key of keys) {
    if (dryRun) {
      if (!(await SeoAlertLog.exists({ recipient, key }))) fresh.push(key);
      continue;
    }
    try {
      await SeoAlertLog.create({ recipient, key, event });
      fresh.push(key);
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
  }
  return fresh;
};

// Send at most once per (recipient, dedupeKey).
const sendOnce = async ({ dedupeKey, ...opts }) => {
  if (!opts.recipient || !(await isEnabled(opts.event))) return null;
  const fresh = await claimKeys(opts.recipient, [dedupeKey], opts.event);
  return fresh.length ? send(opts) : null;
};

module.exports = { getSettings, invalidate, isEnabled, send, sendOnce, claimKeys, withDefaults };
