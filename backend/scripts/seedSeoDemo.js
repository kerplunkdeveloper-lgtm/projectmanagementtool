/*
 * Demo data for the SEO module.
 *
 *   node scripts/seedSeoDemo.js --confirm      create demo data
 *   node scripts/seedSeoDemo.js --clear        remove ONLY the demo data created by this script
 *   node scripts/seedSeoDemo.js                dry run: shows the DB and what would happen
 *
 * Safety:
 *  - Nothing is written without --confirm / --clear, and the target DB host/name is printed first.
 *  - Uses EXISTING clients and EXISTING SEO-department users; it never creates clients or users.
 *  - Every demo project is named "[DEMO] ..." — that tag is how --clear finds and removes them
 *    (project + backing project + tasks, commitments, keywords, goals, issues, integrations, figures).
 *  - Figures are labelled demo in their notes; no integration is marked "Connected".
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");

const User = require("../models/User");
const Client = require("../models/Client");
const Project = require("../models/Project");
const Task = require("../models/Task");
const SeoProject = require("../models/SeoProject");
const SeoCommitment = require("../models/SeoCommitment");
const SeoKeyword = require("../models/SeoKeyword");
const { SeoKeywordHistory } = SeoKeyword;
const SeoGoal = require("../models/SeoGoal");
const SeoIssue = require("../models/SeoIssue");
const SeoIntegration = require("../models/SeoIntegration");
const { SeoMetricSnapshot } = SeoIntegration;
const SeoTemplate = require("../models/SeoTemplate");
const planner = require("../utils/seoPlanner");
const metrics = require("../utils/seoMetrics");

const TAG = "[DEMO]";
const args = new Set(process.argv.slice(2));
const day = (ymd, off = 0) => planner.endOfIstDay(planner.addDays(ymd, off));
const normTitle = (t) => (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const monthKeyBack = (ymd, back) => {
  const [y, m] = ymd.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

// One demo engagement per client — different shape each so every screen has something to show.
const BLUEPRINTS = [
  {
    name: `${TAG} Website SEO – Growth`, services: ["Website SEO", "Content SEO"], projectType: "Recurring", priority: "High",
    status: "Active", health: "On Track", phase: "Optimisation", objective: "Grow organic enquiries by 30% in 6 months",
    location: "Pondicherry", audience: "Homeowners looking for interior design", website: "https://demo-interiors.example.com",
    keywords: [
      ["interior designer in pondicherry", "Local", 18, 12, 14, 720, "High"],
      ["modular kitchen pondicherry", "Commercial", 31, 9, 14, 480, "High"],
      ["home interior cost", "Informational", 44, 22, 26, 2400, "Medium"],
      ["office interior design", "Commercial", null, 48, 55, 880, "Low"],
      ["false ceiling designs", "Informational", 15, 6, 6, 3600, "Medium"],
    ],
    issues: [
      ["Technical SEO", "Broken internal links on service pages", "High", "Detected", ["/services/kitchen", "/services/wardrobe"]],
      ["Technical SEO", "Missing canonical tags on blog archive", "Medium", "In Progress", ["/blog/page/2"]],
      ["On-page", "Duplicate meta titles on 14 pages", "Medium", "Verified", ["/projects"]],
    ],
  },
  {
    name: `${TAG} Local SEO – Clinic`, services: ["Local SEO"], projectType: "Recurring", priority: "Medium",
    status: "Active", health: "Needs Attention", phase: "Foundation", objective: "Rank in the local 3-pack for core treatments",
    location: "Chennai", audience: "Patients searching nearby clinics", website: "https://demo-clinic.example.com",
    keywords: [
      ["dentist near me chennai", "Local", 25, 7, 10, 5400, "High"],
      ["root canal cost chennai", "Transactional", 40, 17, 17, 1900, "High"],
      ["teeth whitening anna nagar", "Local", null, null, null, 320, "Medium"],
    ],
    issues: [["Local listing", "Inconsistent phone number across 5 citations", "High", "Assigned", []]],
  },
  {
    name: `${TAG} Technical Audit – Store`, services: ["E-commerce SEO", "Technical SEO"], projectType: "One-time Audit", priority: "Top High",
    status: "Onboarding", health: "At Risk", phase: "Foundation", objective: "Fix crawl and indexing problems before the sale season",
    location: "India", audience: "Online shoppers", website: "https://demo-store.example.com",
    keywords: [["handloom sarees online", "Transactional", 30, 21, 28, 9900, "High"]],
    issues: [
      ["Technical SEO", "Product pages blocked by robots.txt", "Critical", "Detected", ["/products/*"]],
      ["Technical SEO", "Core Web Vitals failing on mobile", "High", "Detected", ["/", "/collections/sarees"]],
    ],
  },
];

const mongoHost = () => {
  const u = process.env.MONGO_URI || process.env.MONGODB_URI || "";
  return u.replace(/\/\/[^@/]*@/, "//***@") || "(no MONGO_URI found in .env)";
};

const clearDemo = async () => {
  const projects = await SeoProject.find({ name: new RegExp(`^${TAG.replace(/[[\]]/g, "\\$&")}`) }).select("_id backingProject").lean();
  const ids = projects.map((p) => p._id);
  if (!ids.length) return console.log("No demo SEO projects found — nothing to remove.");
  const backing = projects.map((p) => p.backingProject).filter(Boolean);
  const kw = await SeoKeyword.find({ project: { $in: ids } }).select("_id").lean();
  const r = {
    tasks: (await Task.deleteMany({ "seo.project": { $in: ids } })).deletedCount,
    keywordHistory: (await SeoKeywordHistory.deleteMany({ keyword: { $in: kw.map((k) => k._id) } })).deletedCount,
    keywords: (await SeoKeyword.deleteMany({ project: { $in: ids } })).deletedCount,
    goals: (await SeoGoal.deleteMany({ project: { $in: ids } })).deletedCount,
    issues: (await SeoIssue.deleteMany({ project: { $in: ids } })).deletedCount,
    commitments: (await SeoCommitment.deleteMany({ project: { $in: ids } })).deletedCount,
    integrations: (await SeoIntegration.deleteMany({ project: { $in: ids } })).deletedCount,
    figures: (await SeoMetricSnapshot.deleteMany({ project: { $in: ids } })).deletedCount,
    backingProjects: (await Project.deleteMany({ _id: { $in: backing }, isSeo: true })).deletedCount,
    seoProjects: (await SeoProject.deleteMany({ _id: { $in: ids } })).deletedCount,
  };
  console.log("Removed demo data:", r);
};

const seed = async () => {
  const clients = await Client.find({}).sort({ createdAt: 1 }).limit(BLUEPRINTS.length).select("_id companyName").lean();
  if (!clients.length) throw new Error("No clients exist yet — add at least one client first (the seeder does not create clients).");
  const admin = await User.findOne({ role: { $in: ["admin", "operationmanager"] } }).select("_id name").lean();
  if (!admin) throw new Error("No admin / operation manager user found.");
  const seoUsers = await User.find({ role: "team", department: /\bseo\b|search engine/i }).select("_id name department").lean();
  const people = seoUsers.length ? seoUsers : [admin];
  if (!seoUsers.length) console.log("! No SEO-department users found — demo work is assigned to the admin instead.");

  const ymd = planner.istYmd(new Date());
  const month = ymd.slice(0, 7);
  const tpl = (await SeoTemplate.findOne({ key: "custom", active: true }).lean()) || { key: "custom", version: 1, onboardingChecklist: [], milestones: [] };

  let n = 0;
  for (let i = 0; i < clients.length; i++) {
    const bp = BLUEPRINTS[i];
    const client = clients[i];
    if (await SeoProject.exists({ client: client._id, name: bp.name })) { console.log(`- skip "${bp.name}" (already exists for ${client.companyName})`); continue; }
    const primary = people[i % people.length]._id;
    const support = people.length > 1 ? [people[(i + 1) % people.length]._id].filter((id) => String(id) !== String(primary)) : [];

    const backing = await Project.create({ name: `SEO · ${client.companyName} · ${bp.name}`, client: client._id, createdBy: admin._id, access: "Private", isSeo: true });
    const project = await SeoProject.create({
      client: client._id, name: bp.name, website: bp.website, projectType: bp.projectType, services: bp.services,
      primarySpecialist: primary, supportingSpecialists: support, projectManager: admin._id,
      startDate: new Date(`${planner.addDays(ymd, -75)}T12:00:00+05:30`),
      executionCycle: bp.projectType === "Recurring" ? "Monthly" : "None",
      template: tpl.key, templateVersion: tpl.version || 1, businessObjective: bp.objective, targetLocation: bp.location,
      targetAudience: bp.audience, priority: bp.priority, status: bp.status, health: bp.health, phase: bp.phase,
      notes: "Demo data created by scripts/seedSeoDemo.js — safe to delete with --clear.",
      onboardingChecklist: (tpl.onboardingChecklist || []).map((c, k) => ({ key: c.key, label: c.label, status: k < 3 ? "Done" : "Pending", completedBy: k < 3 ? admin._id : null, completedAt: k < 3 ? new Date() : null })),
      backingProject: backing._id, createdBy: admin._id,
      activity: [{ action: "created", detail: "Demo project seeded", user: admin._id }],
    });

    // ── Commitments (approved → they own the generated tasks) ──
    const mkCommit = (name, category, subcategory, qty, mins) => SeoCommitment.create({
      project: project._id, client: client._id, name, category, subcategory, targetQty: qty, unit: "task", frequency: "Monthly",
      assignedSpecialist: primary, estimatedMinutes: mins, evidenceRequired: true, startDate: project.startDate,
      status: "Approved", approvedBy: admin._id, approvedAt: new Date(), createdBy: admin._id,
    });
    const cBlog = await mkCommit("Publish SEO blog posts", "Content SEO", "Article creation", 4, 180);
    const cOnPage = await mkCommit("Optimise meta titles & descriptions", "On-Page SEO", "Meta titles", 6, 45);
    const cycle = planner.cycleKeyFor(project, ymd);

    // ── Tasks across every state the screens show ──
    const base = (title, c, due, status, extra = {}) => ({
      title, project: backing._id, client: client._id, assignedTo: primary, createdBy: admin._id,
      startDate: new Date(), dueDate: day(ymd, due), priority: "Medium", department: "SEO",
      workType: c.category, status,
      statusHistory: [{ status, startTime: new Date(), endTime: null, duration: 0, date: ymd, user: admin._id }],
      seo: {
        project: project._id, commitment: c._id, cycle, template: tpl.key, category: c.category, subcategory: c.subcategory,
        origin: "Monthly Commitment", plannedQty: 1, estimatedMinutes: c.estimatedMinutes, evidenceRequired: true, assignMode: "manager",
        qcReviewer: null, ...(extra.seo || {}),
      },
      ...(extra.top || {}),
    });
    const completion = (work, url) => ({
      workCompleted: work, actualQty: 1, affectedUrls: [url], implementationDate: new Date(), timeSpentMinutes: 150, evidenceKind: "links",
      evidenceLabels: ["Published URL"], evidenceRows: [{ values: [url] }], notes: "Demo evidence", submittedAt: new Date(), submittedBy: primary,
    });
    const rev = (action, comment = "") => ({ action, by: action === "submitted" ? primary : admin._id, at: new Date(), comment, qty: action === "verified" ? 1 : null });

    const tasks = [
      base("Blog: 10 questions to ask before hiring a designer", cBlog, -9, "Completed", { top: { completedAt: new Date() }, seo: { actualQty: 1, completion: completion("Published and indexed", `${bp.website}/blog/hiring-a-designer`), review: [rev("submitted"), rev("verified", "Looks good")] } }),
      base("Blog: Cost guide for modular kitchens", cBlog, -3, "Completed", { top: { completedAt: new Date() }, seo: { actualQty: 1, completion: completion("Published", `${bp.website}/blog/kitchen-cost-guide`), review: [rev("submitted"), rev("verified")] } }),
      base("Blog: Small-space false ceiling ideas", cBlog, 2, "In Review", { seo: { completion: completion("Draft published, awaiting QC", `${bp.website}/blog/false-ceiling-ideas`), review: [rev("submitted")] } }),
      base("Blog: Pondicherry home trends", cBlog, 8, "In Progress"),
      base("Meta titles for 6 service pages", cOnPage, -1, "Correction", { seo: { completion: completion("Updated 4 of 6", `${bp.website}/services`), review: [rev("submitted"), rev("changes_requested", "Two titles exceed 60 characters")] } }),
      base("Meta descriptions for category pages", cOnPage, 5, "Not Started"),
      base("Meta titles for new landing pages", cOnPage, 11, "On Hold", { seo: { blocker: { kind: "Client", blockedBy: "Client", reason: "Waiting for the client to approve the final page copy", blockedAt: new Date(), nextAction: "Follow up on call" } } }),
      base("Overdue: image alt text sweep", cOnPage, -6, "In Progress"),
    ].map((t) => ({ ...t, seo: { ...t.seo, generationKey: `${TAG}:${project._id}:${t.title}` } }));
    for (const t of tasks) await Task.create(t);

    // ── Keywords + rank history ──
    for (const [kw, intent, , cur, prev, volume, pri] of bp.keywords) {
      const rec = { keyword: kw, location: bp.location, device: "Mobile", searchEngine: "Google" };
      const k = await SeoKeyword.create({
        ...rec, project: project._id, client: client._id, intent, group: intent, targetUrl: bp.website, searchVolume: volume, priority: pri,
        baselinePosition: prev ? prev + 8 : null, currentPosition: cur, previousPosition: prev, dataSource: "Manual",
        lastChecked: new Date(), fingerprint: metrics.keywordFingerprint(rec), createdBy: admin._id, updatedBy: admin._id,
      });
      const trail = [prev ? prev + 8 : null, prev, cur];
      for (let s = 0; s < trail.length; s++) await SeoKeywordHistory.create({ keyword: k._id, project: project._id, position: trail[s], searchVolume: volume, checkedAt: new Date(Date.now() - (trail.length - 1 - s) * 14 * 86400000), by: admin._id, note: "Demo rank check" });
    }

    // ── Goals ──
    const goals = [
      ["Grow organic clicks", "Organic traffic growth", "Organic clicks", "clicks", 1200, 1500, 1320],
      ["Reach top 10 for priority keywords", "Keyword improvement", "Keywords in top 10", "keywords", 3, 8, 5],
    ];
    for (const [title, category, metric, unit, base0, target, actual] of goals) {
      await SeoGoal.create({
        project: project._id, client: client._id, title, category, metric, unit,
        baselineValue: base0, targetValue: target, actualValue: actual, period: "Monthly", periodKey: month, dataSource: "Manual",
        owner: primary, status: "Active", approvedBy: admin._id, approvedAt: new Date(), createdBy: admin._id,
        valueHistory: [{ value: actual, by: admin._id, note: "Demo figure" }],
      });
    }

    // ── Technical issues ──
    for (const [category, title, severity, status, urls] of bp.issues) {
      const open = status !== "Verified";
      await SeoIssue.create({
        project: project._id, client: client._id, title, category, severity, status, affectedUrls: urls.map((u) => (u.startsWith("/") ? bp.website + u : u)),
        detectionSource: "Manual review", businessImpact: "Demo: affects crawl efficiency and rankings", recommendedSolution: "Demo: see audit notes",
        assignedTo: status === "Detected" ? null : primary, fingerprint: `${category}|${normTitle(title)}`, isOpen: open,
        verifiedBy: open ? null : admin._id, verifiedAt: open ? null : new Date(), createdBy: admin._id,
        history: [{ status: "Detected", note: "Logged", by: admin._id }, ...(status !== "Detected" ? [{ status, note: "", by: admin._id }] : [])],
      });
    }

    // ── Integrations (mapped only — nothing is shown as Connected) + 3 months of manual figures ──
    await SeoIntegration.create({ project: project._id, client: client._id, provider: "gsc", propertyId: `sc-domain:${bp.website.replace(/^https?:\/\//, "")}`, status: "Property Mapped", mappedBy: admin._id, mappedAt: new Date(), history: [{ status: "Property Mapped", note: "Demo", by: admin._id }] });
    await SeoIntegration.create({ project: project._id, client: client._id, provider: "pagespeed", propertyId: bp.website, status: "Property Mapped", mappedBy: admin._id, mappedAt: new Date(), history: [{ status: "Property Mapped", note: "Demo — press Sync now to run a real test", by: admin._id }] });
    for (let back = 1; back <= 3; back++) {
      const grow = 4 - back;
      await SeoMetricSnapshot.create({
        project: project._id, client: client._id, periodKey: monthKeyBack(ymd, back), source: "Manual entry",
        metrics: { clicks: 900 + grow * 140, impressions: 21000 + grow * 3200, avgPosition: Number((19 - grow * 1.4).toFixed(1)), sessions: 1100 + grow * 150, conversions: 18 + grow * 4, pageSpeedMobile: 54 + grow * 4, pageSpeedDesktop: 78 + grow * 3 },
        note: "Demo figures — not real client data", enteredBy: admin._id,
      });
    }
    n++;
    console.log(`+ ${bp.name} → ${client.companyName} (${tasks.length} tasks, ${bp.keywords.length} keywords, ${bp.issues.length} issues)`);
  }
  console.log(`\nDone. ${n} demo project(s) created. Remove them any time with: node scripts/seedSeoDemo.js --clear`);
};

(async () => {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  console.log("Target DB:", mongoHost());
  if (!args.has("--confirm") && !args.has("--clear")) {
    console.log("\nDry run — nothing written. Re-run with --confirm to seed, or --clear to remove demo data.");
    return;
  }
  if (!uri) throw new Error("MONGO_URI is not set in backend/.env");
  await mongoose.connect(uri);
  console.log("Connected to database:", mongoose.connection.name);
  if (args.has("--clear")) await clearDemo(); else await seed();
})()
  .catch((e) => { console.error("Seeder failed:", e.message); process.exitCode = 1; })
  .finally(async () => { try { await mongoose.disconnect(); } catch { /* not connected */ } });
