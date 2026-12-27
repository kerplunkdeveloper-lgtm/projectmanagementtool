// Daily SEO alert check. Finds situations that need someone's attention, sends ONE digest per
// person per event, and remembers what it sent (SeoAlertLog) so nothing repeats.
const Task = require("../models/Task");
const User = require("../models/User");
const SeoProject = require("../models/SeoProject");
const SeoIssue = require("../models/SeoIssue");
const SeoKeyword = require("../models/SeoKeyword");
const SeoReport = require("../models/SeoReport");
const { SeoKpiConfig } = SeoReport;
const SeoIntegration = require("../models/SeoIntegration");
const { SeoMetricSnapshot } = SeoIntegration;
const SeoNotificationSetting = require("../models/SeoNotificationSetting");
const cfg = require("../config/seo");
const planner = require("./seoPlanner");
const metrics = require("./seoMetrics");
const notify = require("./seoNotify");

const fmtDay = (ymd) => new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const uniq = (arr) => [...new Set(arr.filter(Boolean).map(String))];

// People who should hear about a project: owner, supporting team and the project manager
const peopleOf = (p, { supporting = true } = {}) =>
  uniq([p.primarySpecialist, p.projectManager, ...(supporting ? p.supportingSpecialists || [] : [])]);

const activeUser = { employmentStatus: { $ne: "relieved" }, accountStatus: { $ne: "inactive" } };

const seoLeadIds = async () => {
  const leads = await User.find({ ...activeUser, $and: [{ department: /\bseo\b|search engine/i }, { department: /lead|head|manager/i }] }).select("_id").lean();
  if (leads.length) return leads.map((u) => String(u._id));
  const mgmt = await User.find({ ...activeUser, role: { $in: ["admin", "operationmanager"] } }).select("_id").lean();
  return mgmt.map((u) => String(u._id));
};

// Run the check. dryRun=true reports what WOULD be sent without sending or remembering anything.
const runDailyCheck = async ({ app, dryRun = false, now = new Date() } = {}) => {
  const settings = await notify.getSettings({ fresh: true });
  const io = app?.get?.("io");
  const today = planner.istYmd(now);
  const summary = {};
  const preview = [];

  const projects = await SeoProject.find({ status: { $in: ["Active", "Onboarding"] } })
    .select("name client primarySpecialist supportingSpecialists projectManager executionCycle startDate")
    .populate({ path: "client", select: "companyName" })
    .lean();
  const pMap = new Map(projects.map((p) => [String(p._id), p]));
  const clientOf = (p) => p?.client?.companyName || p?.name || "Client";
  const sender = (await User.findOne({ role: "admin", ...activeUser }).select("_id").lean())?._id || null;

  // items: [{ key, text, project }]  — one digest per recipient, built from the NEW keys only
  const deliver = async (event, recipient, items, { headline, link }) => {
    if (!recipient || !items.length) return;
    if (settings.events[event] === false) return; // switched off — don't consume the keys, so turning it on later still notifies
    const fresh = await notify.claimKeys(recipient, items.map((i) => i.key), event, { dryRun });
    if (!fresh.length) return;
    const mine = items.filter((i) => fresh.includes(i.key));
    const s = (summary[event] ||= { items: 0, notifications: 0 });
    s.items += mine.length;
    s.notifications += 1;
    const projectIds = uniq(mine.map((i) => i.project));
    const message = mine.length === 1 ? mine[0].text : `${mine.length} ${headline}: ${mine.slice(0, 2).map((i) => i.text).join("; ")}${mine.length > 2 ? ` and ${mine.length - 2} more` : ""}`;
    const to = link(projectIds.length === 1 ? projectIds[0] : null);
    if (dryRun) { preview.push({ event, recipient: String(recipient), message, link: to }); return; }
    await notify.send({ io, sender, recipient, message, event, link: to, allowSelf: true });
  };
  const group = (list, keyFn) => list.reduce((m, x) => { const k = keyFn(x); if (k) (m[k] ||= []).push(x); return m; }, {});
  const withProject = (base, pid, extra = "") => `${base}${pid ? `${base.includes("?") ? "&" : "?"}project=${pid}` : ""}${extra}`;

  // 1. Task deadlines — per assignee, only tasks not already announced for their current due date
  const cutoff = planner.endOfIstDay(planner.addDays(today, settings.dueSoonDays));
  const tasks = await Task.find({
    "seo.project": { $exists: true },
    assignedTo: { $ne: null },
    status: { $nin: ["Completed", "Rejected"] },
    dueDate: { $ne: null, $lte: cutoff },
  }).select("title assignedTo dueDate seo.project").lean();
  for (const [assignee, list] of Object.entries(group(tasks, (t) => String(t.assignedTo)))) {
    const late = list.filter((t) => new Date(t.dueDate) < now);
    const soon = list.filter((t) => new Date(t.dueDate) >= now);
    await deliver("task_overdue", assignee, late.map((t) => ({ key: `task_overdue:${t._id}:${planner.istYmd(t.dueDate)}`, project: String(t.seo.project), text: `"${t.title}" is overdue — it was due ${fmtDay(planner.istYmd(t.dueDate))}` })), { headline: "SEO tasks are overdue", link: (pid) => withProject("seo/tasks?view=overdue", pid) });
    await deliver("task_due_soon", assignee, soon.map((t) => {
      const d = planner.istYmd(t.dueDate);
      const when = d === today ? "today" : d === planner.addDays(today, 1) ? "tomorrow" : fmtDay(d);
      return { key: `task_due:${t._id}:${d}`, project: String(t.seo.project), text: `"${t.title}" is due ${when}` };
    }), { headline: "SEO tasks are due soon", link: (pid) => withProject("seo/tasks?view=mine", pid) });
  }

  // 1b. Blockers that outlived their expected resolution date — the assignee and the project manager hear once per date
  const stuck = await Task.find({
    "seo.project": { $exists: true },
    status: "Blocked",
    "seo.blocker.expectedResolution": { $ne: null, $lt: now },
  }).select("title assignedTo seo.project seo.blocker").lean();
  const stuckBy = {};
  for (const t of stuck) {
    if (!t.seo?.blocker?.expectedResolution) continue;
    const p = pMap.get(String(t.seo.project));
    const ymd = planner.istYmd(t.seo.blocker.expectedResolution);
    const item = { key: `blocker_overdue:${t._id}:${ymd}`, project: String(t.seo.project), text: `"${t.title}" is still blocked by ${t.seo.blocker.blockedBy} — expected resolution was ${fmtDay(ymd)}` };
    for (const r of uniq([t.assignedTo, p?.projectManager].filter(Boolean).map(String))) (stuckBy[r] ||= []).push(item);
  }
  for (const [r, items] of Object.entries(stuckBy)) await deliver("blocker_overdue", r, items, { headline: "blocked tasks are past their expected resolution", link: (pid) => withProject("seo/tasks?view=all", pid) });

  // 2. Critical issues still open
  const issues = await SeoIssue.find({ isOpen: true, severity: "Critical" }).select("title project assignedTo").lean();
  const critBy = {};
  for (const i of issues) {
    const p = pMap.get(String(i.project));
    if (!p) continue;
    for (const r of uniq([i.assignedTo, p.primarySpecialist, p.projectManager])) (critBy[r] ||= []).push({ key: `critical_issue:${i._id}`, project: String(p._id), text: `Critical issue open for ${clientOf(p)}: "${i.title}"` });
  }
  for (const [r, items] of Object.entries(critBy)) await deliver("critical_issue", r, items, { headline: "critical SEO issues are open", link: (pid) => withProject("seo/issues", pid) });

  // 3. Work waiting for verification — a daily digest to the reviewers
  const waiting = await Task.find({ "seo.project": { $exists: true }, "seo.taskKind": { $ne: "developer" }, status: "In Review", updatedAt: { $lte: new Date(now.getTime() - settings.awaitingReviewHours * 3600000) } }).select("title seo.project").lean();
  if (waiting.length) {
    const leads = await seoLeadIds();
    const managers = uniq(waiting.map((t) => pMap.get(String(t.seo.project))?.projectManager));
    for (const r of uniq([...leads, ...managers])) {
      const mine = leads.includes(r) ? waiting : waiting.filter((t) => String(pMap.get(String(t.seo.project))?.projectManager) === r);
      if (!mine.length) continue;
      await deliver("task_awaiting_verification", r, [{ key: `awaiting_verification:${r}:${today}`, project: null, text: `${mine.length} SEO task${mine.length > 1 ? "s have" : " has"} been waiting for verification for over ${settings.awaitingReviewHours}h` }], { headline: "verification reminders", link: () => "seo/tasks?view=review" });
    }
  }

  // 4. Commitments at risk (cycle + severity, so an escalation notifies once more)
  const { commitmentRisk, reportDueDate } = require("../controllers/seoReportController");
  for (const p of projects) {
    const risk = await commitmentRisk(p, today);
    if (!risk) continue;
    for (const r of peopleOf(p)) await deliver("commitment_at_risk", r, [{ key: `commit_risk:${p._id}:${risk.cycleKey}:${risk.severity}`, project: String(p._id), text: `${clientOf(p)} — ${risk.message}` }], { headline: "commitments are at risk", link: (pid) => (pid ? `seo/projects/${pid}/commitments` : "seo/projects") });
  }

  // 5. Monthly report due / overdue (previous complete month)
  const lastKey = metrics.previousPeriodKey(today.slice(0, 7));
  const lastWin = metrics.periodWindow(lastKey);
  const conf = await SeoKpiConfig.findOne({ key: "global" }).select("reportDueDay").lean();
  const dueAt = reportDueDate(lastKey, conf?.reportDueDay || cfg.REPORT_DUE_DAY);
  const reports = await SeoReport.find({ periodKey: lastKey }).select("project status").lean();
  const repBy = new Map(reports.map((r) => [String(r.project), r]));
  const kind = dueAt < now ? "overdue" : "due";
  for (const p of projects) {
    if (p.startDate && planner.istYmd(p.startDate) > lastWin.end) continue;
    const r = repBy.get(String(p._id));
    if (r && ["Approved", "In Review"].includes(r.status)) continue;
    const state = r ? r.status.toLowerCase() : "not started";
    for (const to of uniq([p.primarySpecialist, p.projectManager])) {
      await deliver("report_due", to, [{ key: `report_due:${p._id}:${lastKey}:${kind}`, project: String(p._id), text: kind === "overdue" ? `${clientOf(p)} — ${lastWin.label} report is overdue (${state})` : `${clientOf(p)} — ${lastWin.label} report is ${state}, due ${fmtDay(planner.istYmd(dueAt))}` }], { headline: "monthly reports need attention", link: (pid) => (pid ? `seo/reports?project=${pid}&period=${lastKey}` : "seo/reports") });
    }
  }

  // 6. Integrations that dropped
  const broken = await SeoIntegration.find({ status: { $in: ["Error", "Disconnected"] } }).select("project provider status lastError updatedAt").lean();
  for (const i of broken) {
    const p = pMap.get(String(i.project));
    if (!p) continue;
    const label = cfg.INTEGRATION_PROVIDERS.find((x) => x.key === i.provider)?.label || i.provider;
    for (const r of peopleOf(p)) await deliver("integration_disconnected", r, [{ key: `integration:${i._id}:${i.status}:${planner.istYmd(i.updatedAt)}`, project: String(p._id), text: `${label} for ${clientOf(p)} is ${i.status.toLowerCase()}${i.lastError ? ` — ${i.lastError}` : ""}` }], { headline: "integrations need attention", link: (pid) => withProject("seo/integrations", pid) });
  }

  // 7. Significant performance decline: priority keywords + organic traffic month over month
  const declines = {}; // recipient → items
  const pushDecline = (p, item) => peopleOf(p).forEach((r) => (declines[r] ||= []).push({ ...item, project: String(p._id) }));
  const recentFrom = new Date(now.getTime() - 7 * 86400000);
  const kws = await SeoKeyword.find({ isActive: true, priority: "High", previousPosition: { $ne: null }, lastChecked: { $gte: recentFrom } }).select("project keyword previousPosition currentPosition lastChecked").lean();
  for (const k of kws) {
    const p = pMap.get(String(k.project));
    if (!p) continue;
    const lost = k.currentPosition == null;
    if (lost || k.currentPosition - k.previousPosition >= cfg.KEYWORD_RULES.significantDrop) {
      pushDecline(p, { key: `kw_drop:${k._id}:${planner.istYmd(k.lastChecked)}`, text: `${clientOf(p)} — "${k.keyword}" ${lost ? `lost its ranking (was ${k.previousPosition})` : `fell from ${k.previousPosition} to ${k.currentPosition}`}` });
    }
  }
  const prevKey = metrics.previousPeriodKey(lastKey);
  const snaps = await SeoMetricSnapshot.find({ project: { $in: projects.map((p) => p._id) }, periodKey: { $in: [lastKey, prevKey] } }).lean();
  const { mergeSnapshots } = require("../controllers/seoPerformanceController");
  for (const p of projects) {
    const mine = snaps.filter((s) => String(s.project) === String(p._id));
    const cur = mergeSnapshots(mine.filter((s) => s.periodKey === lastKey));
    const prev = mergeSnapshots(mine.filter((s) => s.periodKey === prevKey));
    for (const f of ["clicks", "sessions"]) {
      const pct = metrics.pctChange(cur[f]?.value, prev[f]?.value);
      if (pct !== null && pct <= -settings.declinePct) pushDecline(p, { key: `metric_drop:${p._id}:${lastKey}:${f}`, text: `${clientOf(p)} — organic ${f} down ${Math.abs(pct)}% in ${lastWin.label}` });
    }
  }
  for (const [r, items] of Object.entries(declines)) await deliver("performance_decline", r, items, { headline: "performance declines", link: (pid) => withProject("seo/keywords", pid) });

  return { ranAt: now, dryRun, events: summary, ...(dryRun ? { preview: preview.slice(0, 50) } : {}) };
};

// Atomically claim today's run so two server instances never both send.
const claimRun = async (today) => {
  try {
    await SeoNotificationSetting.findOneAndUpdate({ key: "global", lastRunDate: { $ne: today } }, { $set: { lastRunDate: today } }, { upsert: true });
    return true;
  } catch (e) {
    if (e.code === 11000) return false; // already claimed today
    throw e;
  }
};

const tick = async (app) => {
  try {
    const now = new Date();
    const settings = await notify.getSettings({ fresh: true });
    const today = planner.istYmd(now);
    const hour = new Date(now.getTime() + 330 * 60000).getUTCHours();
    if (hour < settings.runHour || settings.lastRunDate === today) return;
    // Quiet on non-working days and holidays — the next working day catches up (nothing is lost, keys are not consumed)
    const { loadCalendar } = require("../controllers/seoCommitmentController");
    const cal = await loadCalendar({ start: today, end: today });
    if (!cal.isWorking(today)) return;
    if (!(await claimRun(today))) return;
    const summary = await runDailyCheck({ app, now });
    await SeoNotificationSetting.updateOne({ key: "global" }, { $set: { lastRunAt: now, lastRunSummary: summary } });
    notify.invalidate();
    const total = Object.values(summary.events).reduce((a, e) => a + e.notifications, 0);
    if (total) console.log(`[SeoNotifications] sent ${total} notification(s)`);
  } catch (err) {
    console.error("[SeoNotifications] daily check failed:", err.message);
  }
};

function startSeoNotificationScheduler(app) {
  const { forEachOrg } = require("./tenant");
  const all = () => forEachOrg(() => tick(app)).catch((err) => console.error("[SeoNotifications]", err.message));
  setTimeout(all, 90 * 1000);
  setInterval(all, 30 * 60 * 1000);
}

module.exports = { runDailyCheck, startSeoNotificationScheduler, claimRun };
