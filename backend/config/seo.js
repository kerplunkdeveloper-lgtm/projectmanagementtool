// Static SEO module configuration (categories, enums, default templates).

const SEO_CATEGORIES = {
  "Keyword Research": ["Keyword discovery", "Search intent research", "Keyword mapping", "Keyword gap analysis", "Long-tail keyword research"],
  "On-Page SEO": ["Meta titles", "Meta descriptions", "Heading optimisation", "Internal linking", "Image alt text", "Content optimisation", "URL structure"],
  "Technical SEO": ["Indexing issues", "Crawlability", "Sitemap", "Robots.txt", "Canonical tags", "Redirects", "Broken links", "Structured data", "Core Web Vitals", "Mobile usability"],
  "Content SEO": ["Blog research", "Content brief", "Article creation", "Existing content refresh", "Content publishing", "Content quality review"],
  "Off-Page SEO": ["Backlink analysis", "Relevant outreach", "Business citations", "Link monitoring", "Competitor backlink research"],
  "Local SEO": ["Google Business Profile optimisation", "Business information verification", "Local keyword research", "Business listings", "Review monitoring", "Profile updates"],
  "Competitor Analysis": ["Competitor keyword research", "Content gap analysis", "Competitor visibility", "Competitor website analysis"],
  Monitoring: ["Search Console monitoring", "Organic traffic analysis", "Keyword movement", "Conversion monitoring", "Technical alerts"],
  Reporting: ["Weekly progress update", "Monthly SEO report", "Client strategy", "Next-month planning"],
};

const SEO_SERVICES = [
  "Website SEO",
  "Local SEO",
  "E-commerce SEO",
  "Technical SEO",
  "B2B SEO",
  "Content SEO",
  "Full SEO Management",
  "Custom SEO Service",
];

const PROJECT_TYPES = ["Recurring", "Fixed Duration", "One-time Audit", "Website Migration", "Additional Optimisation"];
const PROJECT_STATUSES = ["Draft", "Onboarding", "Active", "On Hold", "Completed", "Cancelled"];
const PROJECT_HEALTH = ["On Track", "Needs Attention", "At Risk"];
const PROJECT_PHASES = ["Foundation", "Optimisation", "Growth", "Expansion", "Maintenance"];
const TASK_ORIGINS = [
  "Monthly Commitment",
  "Recurring SOP",
  "Manual Task",
  "Manager Assigned",
  "Client Request",
  "Audit Issue",
  "Keyword Opportunity",
  "Performance Alert",
  "Carry Forward",
];

const cl = (key, label) => ({ key, label });
const CL = {
  access: cl("website_access", "Website access collected"),
  gsc: cl("gsc_access", "Google Search Console access confirmed"),
  ga: cl("ga_access", "Google Analytics access confirmed"),
  gbp: cl("gbp_access", "Google Business Profile access confirmed"),
  crawl: cl("initial_crawl", "Initial website crawl"),
  audit: cl("tech_audit", "Technical SEO audit"),
  kwBase: cl("keyword_baseline", "Existing keyword baseline recorded"),
  trafficBase: cl("traffic_baseline", "Organic traffic baseline recorded"),
  conv: cl("conversion_tracking", "Conversion tracking verified"),
  comp: cl("competitors", "Competitor identification"),
  kwRes: cl("keyword_research", "Keyword research"),
  kwMap: cl("keyword_mapping", "Keyword mapping"),
  strategy: cl("strategy", "Initial SEO strategy prepared"),
  commit: cl("commitments", "Monthly commitments configured"),
  goals: cl("goals_approved", "Client goals approved"),
};

const t = (title, category, subcategory, frequency, estimatedMinutes) => ({ title, category, subcategory, frequency, estimatedMinutes });

const DEFAULT_TEMPLATES = [
  {
    key: "local-seo",
    name: "Local SEO",
    description: "Google Business Profile, citations and local keyword visibility.",
    services: ["Local SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.gbp, CL.kwBase, CL.trafficBase, CL.comp, CL.kwRes, CL.strategy, CL.commit, CL.goals],
    defaultTasks: [
      t("Google Business Profile update", "Local SEO", "Profile updates", "Weekly", 45),
      t("Review monitoring", "Local SEO", "Review monitoring", "Weekly", 30),
      t("Business listings check", "Local SEO", "Business listings", "Monthly", 90),
      t("Monthly SEO report", "Reporting", "Monthly SEO report", "Monthly", 120),
    ],
  },
  {
    key: "website-seo",
    name: "Website SEO",
    description: "On-page optimisation and content for a business website.",
    services: ["Website SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.crawl, CL.audit, CL.kwBase, CL.trafficBase, CL.conv, CL.comp, CL.kwRes, CL.kwMap, CL.strategy, CL.commit, CL.goals],
    defaultTasks: [
      t("On-page optimisation of priority pages", "On-Page SEO", "Content optimisation", "Monthly", 240),
      t("Keyword performance review", "Monitoring", "Keyword movement", "Monthly", 60),
      t("Search Console monitoring", "Monitoring", "Search Console monitoring", "Weekly", 30),
      t("Monthly SEO report", "Reporting", "Monthly SEO report", "Monthly", 120),
    ],
  },
  {
    key: "ecommerce-seo",
    name: "E-commerce SEO",
    description: "Category and product page SEO, technical health and structured data.",
    services: ["E-commerce SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.crawl, CL.audit, CL.kwBase, CL.trafficBase, CL.conv, CL.comp, CL.kwRes, CL.kwMap, CL.strategy, CL.commit, CL.goals],
    defaultTasks: [
      t("Category page optimisation", "On-Page SEO", "Content optimisation", "Monthly", 240),
      t("Product page meta optimisation", "On-Page SEO", "Meta titles", "Monthly", 180),
      t("Structured data check", "Technical SEO", "Structured data", "Monthly", 60),
      t("Monthly SEO report", "Reporting", "Monthly SEO report", "Monthly", 120),
    ],
  },
  {
    key: "b2b-industrial-seo",
    name: "B2B and Industrial SEO",
    description: "Long-cycle lead generation: technical content, product pages and relevant outreach.",
    services: ["B2B SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.crawl, CL.audit, CL.kwBase, CL.trafficBase, CL.conv, CL.comp, CL.kwRes, CL.kwMap, CL.strategy, CL.commit, CL.goals],
    defaultTasks: [
      t("Long-tail keyword research", "Keyword Research", "Long-tail keyword research", "Monthly", 120),
      t("Blog / article creation", "Content SEO", "Article creation", "Monthly", 240),
      t("Relevant backlink outreach", "Off-Page SEO", "Relevant outreach", "Monthly", 180),
      t("Monthly SEO report", "Reporting", "Monthly SEO report", "Monthly", 120),
    ],
  },
  {
    key: "technical-seo-audit",
    name: "Technical SEO Audit",
    description: "One-time technical audit with prioritised issue list.",
    services: ["Technical SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.crawl, CL.audit, CL.trafficBase],
    defaultTasks: [
      t("Full website crawl", "Technical SEO", "Crawlability", "One-time", 120),
      t("Indexing and sitemap review", "Technical SEO", "Indexing issues", "One-time", 90),
      t("Core Web Vitals review", "Technical SEO", "Core Web Vitals", "One-time", 90),
      t("Audit report and recommendations", "Reporting", "Client strategy", "One-time", 180),
    ],
  },
  {
    key: "full-seo-management",
    name: "Full SEO Management",
    description: "End-to-end monthly SEO: technical, on-page, content, off-page, monitoring and reporting.",
    services: ["Full SEO Management"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.gbp, CL.crawl, CL.audit, CL.kwBase, CL.trafficBase, CL.conv, CL.comp, CL.kwRes, CL.kwMap, CL.strategy, CL.commit, CL.goals],
    defaultTasks: [
      t("Technical issue review", "Technical SEO", "Crawlability", "Monthly", 90),
      t("On-page optimisation", "On-Page SEO", "Content optimisation", "Monthly", 240),
      t("Blog creation / refresh", "Content SEO", "Article creation", "Monthly", 240),
      t("Relevant backlink outreach", "Off-Page SEO", "Relevant outreach", "Monthly", 180),
      t("Competitor research", "Competitor Analysis", "Competitor keyword research", "Monthly", 90),
      t("Keyword performance review", "Monitoring", "Keyword movement", "Monthly", 60),
      t("Weekly progress update", "Reporting", "Weekly progress update", "Weekly", 30),
      t("Monthly SEO report", "Reporting", "Monthly SEO report", "Monthly", 120),
    ],
  },
  {
    key: "website-migration-seo",
    name: "Website Migration SEO",
    description: "Pre-launch redirect mapping, post-launch monitoring and recovery.",
    services: ["Technical SEO"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.crawl, CL.kwBase, CL.trafficBase, CL.conv, CL.strategy],
    defaultTasks: [
      t("Crawl of existing site and URL inventory", "Technical SEO", "Crawlability", "One-time", 120),
      t("Redirect map", "Technical SEO", "Redirects", "One-time", 180),
      t("Post-launch indexing and error check", "Monitoring", "Technical alerts", "One-time", 90),
      t("Post-migration traffic comparison", "Monitoring", "Organic traffic analysis", "One-time", 90),
    ],
  },
  {
    key: "custom",
    name: "Custom SEO Project",
    description: "Start with an empty plan and build the checklist yourself.",
    services: ["Custom SEO Service"],
    onboardingChecklist: [CL.access, CL.gsc, CL.ga, CL.strategy, CL.commit],
    defaultTasks: [],
  },
];

module.exports = {
  SEO_CATEGORIES,
  SEO_SERVICES,
  PROJECT_TYPES,
  PROJECT_STATUSES,
  PROJECT_HEALTH,
  PROJECT_PHASES,
  TASK_ORIGINS,
  DEFAULT_TEMPLATES,
};

// ───────────────────────── Completion evidence ─────────────────────────
// Category-specific evidence. `kind`:
//   before_after → rows of labelled columns (URL, before, after…)
//   url_list     → one URL per row
//   link         → a document / reference link
//   note         → free evidence link or note
// `required` = evidence must be supplied before submitting, unless the task says otherwise.
const ba = (labels, required = true) => ({ kind: "before_after", labels, required });
const EVIDENCE_SPECS = {
  "Meta titles": ba(["Page URL", "Previous title", "Updated title"]),
  "Meta descriptions": ba(["Page URL", "Previous description", "Updated description"]),
  "Heading optimisation": ba(["Page URL", "Previous heading", "Updated heading"]),
  "Image alt text": ba(["Page URL", "Previous alt text", "Updated alt text"]),
  "Canonical tags": ba(["Page URL", "Previous canonical", "Updated canonical"]),
  "Redirects": ba(["Source URL", "Previous behaviour", "Redirect target / result"]),
  "Broken links": ba(["Affected URL", "Original issue", "Correction"]),
  "Internal linking": ba(["Page URL", "Link added (anchor → target)", "Notes"], true),
  "Content optimisation": { kind: "url_list", labels: ["Updated page URL"], required: true },
  "Existing content refresh": { kind: "url_list", labels: ["Updated article URL"], required: true },
  "Article creation": { kind: "url_list", labels: ["Published article URL"], required: true },
  "Content publishing": { kind: "url_list", labels: ["Published article URL"], required: true },
  "Google Business Profile optimisation": { kind: "link", labels: ["Profile update reference / screenshot link"], required: true },
  "Profile updates": { kind: "link", labels: ["Profile update reference / screenshot link"], required: true },
  "Keyword discovery": { kind: "link", labels: ["Research document or keyword sheet link"], required: true },
  "Long-tail keyword research": { kind: "link", labels: ["Research document or keyword sheet link"], required: true },
  "Keyword mapping": { kind: "link", labels: ["Keyword mapping document link"], required: true },
  "Keyword gap analysis": { kind: "link", labels: ["Research document link"], required: true },
  "Local keyword research": { kind: "link", labels: ["Research document or keyword sheet link"], required: true },
  "Competitor keyword research": { kind: "link", labels: ["Research document link"], required: true },
  "Monthly SEO report": { kind: "link", labels: ["Report link"], required: true },
};
const DEFAULT_EVIDENCE_SPEC = { kind: "note", labels: ["Evidence link or note"], required: false };
const evidenceSpecFor = (subcategory) => EVIDENCE_SPECS[subcategory] || DEFAULT_EVIDENCE_SPEC;

// ───────────────────────── Technical issues ─────────────────────────
const ISSUE_CATEGORIES = [...SEO_CATEGORIES["Technical SEO"], "On-page", "Content", "Local listing", "Other"];
const ISSUE_SEVERITIES = ["Critical", "High", "Medium", "Low"];
const ISSUE_SOURCES = ["Manual review", "Site crawl", "Search Console", "PageSpeed Insights", "Audit provider", "Client report", "Rank / traffic drop"];
const ISSUE_STATUSES = ["Detected", "Assigned", "In Progress", "Fixed", "Verified"];
const ISSUE_TRANSITIONS = {
  Detected: ["Assigned"],
  Assigned: ["In Progress", "Detected"],
  "In Progress": ["Fixed", "Assigned"],
  Fixed: ["Verified", "In Progress"],
  Verified: [],
};
const DEVELOPER_DEPT_REGEX = /develop|web|full[\s_-]*stack|engineer|programmer/i;

// ───────────────────────── Daily work schedule ─────────────────────────
const DEFAULT_SCHEDULE_SECTIONS = [
  {
    key: "morning",
    title: "Morning Review",
    items: ["Review assigned tasks", "Check important performance alerts", "Check critical website issues", "Review pending approvals and dependencies"],
  },
  {
    key: "execution",
    title: "SEO Execution",
    items: ["Complete planned optimisation work", "Conduct keyword or competitor research", "Implement technical fixes", "Optimise content", "Coordinate with web developers"],
  },
  {
    key: "eod",
    title: "End-of-Day Review",
    items: ["Update task statuses", "Submit completion evidence", "Record unresolved blockers", "Review upcoming deadlines", "Prepare next-day priorities"],
  },
].map((s) => ({ ...s, items: s.items.map((label, i) => ({ key: `${s.key}_${i + 1}`, label })) }));

Object.assign(module.exports, {
  EVIDENCE_SPECS, DEFAULT_EVIDENCE_SPEC, evidenceSpecFor,
  ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_SOURCES, ISSUE_STATUSES, ISSUE_TRANSITIONS, DEVELOPER_DEPT_REGEX,
  DEFAULT_SCHEDULE_SECTIONS,
});

// ───────────────────────── Slice 4: keywords, goals, integrations, reports, KPI ─────────────────────────
const KEYWORD_INTENTS = ["Informational", "Commercial", "Transactional", "Navigational", "Local"];
const KEYWORD_DEVICES = ["Desktop", "Mobile"];
const KEYWORD_ENGINES = ["Google", "Bing", "Yahoo", "DuckDuckGo", "Other"];
const KEYWORD_PRIORITIES = ["High", "Medium", "Low"];
// Exact, location-specific rank checks only. Search Console "average position" is a different
// measure and is stored in metric snapshots, never mixed into keyword positions.
const KEYWORD_SOURCES = ["Manual", "CSV Import", "Rank Tracker"];
// Keyword movement alert / opportunity thresholds
const KEYWORD_RULES = { strikingMin: 4, strikingMax: 20, significantDrop: 5, staleDays: 30 };

const GOAL_CATEGORIES = [
  "Organic traffic growth",
  "Search visibility",
  "Keyword improvement",
  "Organic conversions",
  "Local visibility",
  "Technical website health",
  "Content performance",
  "Organic revenue",
];
const GOAL_PERIODS = ["Monthly", "Quarterly", "Annual"];
const GOAL_STATUSES = ["Draft", "Active", "Achieved", "Missed", "Cancelled"];
const GOAL_SOURCES = ["Manual", "Google Search Console", "Google Analytics 4", "Google Business Profile", "Rank Tracker", "Website Audit", "Client Report"];
// Suggested metrics only — the manager decides the target; nothing is guaranteed or hardcoded.
const GOAL_METRIC_SUGGESTIONS = {
  "Organic traffic growth": ["Organic sessions", "Organic users"],
  "Search visibility": ["Impressions", "Organic clicks", "Average position (Search Console)"],
  "Keyword improvement": ["Keywords in top 10", "Keywords in top 3", "Average tracked position"],
  "Organic conversions": ["Organic conversions", "Organic leads", "Conversion rate"],
  "Local visibility": ["Profile views", "Profile calls", "Direction requests"],
  "Technical website health": ["Critical issues open", "PageSpeed score", "Indexed pages"],
  "Content performance": ["Pages ranking in top 10", "Organic clicks to content", "Published articles"],
  "Organic revenue": ["Organic revenue"],
};
// Metrics where a LOWER value is better (progress runs downward from baseline to target)
const LOWER_IS_BETTER = ["average position", "critical issues open", "average tracked position"];

// Performance metrics that can be entered per month (all optional — null means "no data")
const METRIC_FIELDS = [
  { key: "clicks", label: "Organic clicks", group: "Search Console" },
  { key: "impressions", label: "Impressions", group: "Search Console" },
  { key: "avgPosition", label: "Avg. position (Search Console)", group: "Search Console", decimals: true, lowerIsBetter: true },
  { key: "sessions", label: "Organic sessions", group: "Analytics" },
  { key: "conversions", label: "Organic conversions", group: "Analytics" },
  { key: "revenue", label: "Organic revenue", group: "Analytics", decimals: true },
  { key: "gbpViews", label: "Profile views", group: "Business Profile" },
  { key: "gbpCalls", label: "Profile calls", group: "Business Profile" },
  { key: "gbpDirections", label: "Direction requests", group: "Business Profile" },
  { key: "pageSpeedMobile", label: "PageSpeed (mobile)", group: "PageSpeed" },
  { key: "pageSpeedDesktop", label: "PageSpeed (desktop)", group: "PageSpeed" },
];

// Providers a client can be connected to. `connector` says whether this server can sync automatically.
// No provider connector is implemented yet, so nothing is ever shown as "Connected" and no analytics
// are fabricated — managers record the mapped property and enter reported figures manually.
const INTEGRATION_PROVIDERS = [
  { key: "gsc", label: "Google Search Console", propertyLabel: "Property (URL or sc-domain:)", metrics: ["clicks", "impressions", "avgPosition"] },
  { key: "ga4", label: "Google Analytics 4", propertyLabel: "GA4 property ID", metrics: ["sessions", "conversions", "revenue"] },
  { key: "gbp", label: "Google Business Profile", propertyLabel: "Location / profile ID", metrics: ["gbpViews", "gbpCalls", "gbpDirections"] },
  { key: "pagespeed", label: "PageSpeed Insights", propertyLabel: "Tested URL", metrics: ["pageSpeedMobile", "pageSpeedDesktop"] },
  { key: "rank_tracker", label: "Rank tracking provider", propertyLabel: "Provider project / campaign ID", metrics: [] },
  { key: "site_audit", label: "Website audit provider", propertyLabel: "Provider project ID", metrics: [] },
  { key: "drive", label: "Google Drive / document storage", propertyLabel: "Folder URL", metrics: [] },
];
const INTEGRATION_STATUSES = ["Not Connected", "Property Mapped", "Connected", "Error", "Disconnected"];

const REPORT_STATUSES = ["Draft", "In Review", "Changes Requested", "Approved"];
const REPORT_DUE_DAY = 5; // a month's report is due by the 5th of the next month

// Employee KPI — defaults, configurable by an administrator per profile
const KPI_COMPONENTS = [
  { key: "commitment", label: "Monthly commitment completion" },
  { key: "onTime", label: "On-time task delivery" },
  { key: "quality", label: "Implementation quality" },
  { key: "issues", label: "Technical issue resolution" },
  { key: "outcomes", label: "Client-specific SEO outcomes" },
  { key: "discipline", label: "Reporting & process discipline" },
];
const KPI_DEFAULT_PROFILE = {
  weights: { commitment: 25, onTime: 20, quality: 20, issues: 10, outcomes: 15, discipline: 10 },
  targets: { commitment: 90, onTime: 85, quality: 85, issues: 80, outcomes: 70, discipline: 90 },
};
const KPI_DEFAULTS = {
  profiles: { specialist: KPI_DEFAULT_PROFILE, lead: KPI_DEFAULT_PROFILE },
  errorPenaltyPerEntry: 5, // quality points removed per Quality-module error-log entry (cap below)
  errorPenaltyCap: 30,
  reportDueDay: REPORT_DUE_DAY,
};
const EXEMPTION_TYPES = ["Client delay", "Approved blocker", "Access pending", "Dependency on developer", "Other"];

// Alert thresholds
const ALERT_RULES = { commitmentGapPct: 30 };

Object.assign(module.exports, {
  KEYWORD_INTENTS, KEYWORD_DEVICES, KEYWORD_ENGINES, KEYWORD_PRIORITIES, KEYWORD_SOURCES, KEYWORD_RULES,
  GOAL_CATEGORIES, GOAL_PERIODS, GOAL_STATUSES, GOAL_SOURCES, GOAL_METRIC_SUGGESTIONS, LOWER_IS_BETTER,
  METRIC_FIELDS, INTEGRATION_PROVIDERS, INTEGRATION_STATUSES,
  REPORT_STATUSES, REPORT_DUE_DAY, KPI_COMPONENTS, KPI_DEFAULT_PROFILE, KPI_DEFAULTS, EXEMPTION_TYPES, ALERT_RULES,
});

// ───────────────────────── Slice 5: notifications ─────────────────────────
// `mode`: instant = sent when it happens; scheduled = found by the daily check; both = either path.
// "Client approval pending" from the spec is not here — there is no client-approval step in the module yet.
const NOTIFICATION_EVENTS = [
  { key: "task_assigned", label: "New task assignment", mode: "instant" },
  { key: "task_due_soon", label: "Upcoming task deadline", mode: "scheduled" },
  { key: "task_overdue", label: "Overdue task", mode: "scheduled" },
  { key: "critical_issue", label: "Critical SEO issue", mode: "both" },
  { key: "task_awaiting_verification", label: "Task awaiting verification", mode: "both" },
  { key: "changes_requested", label: "Changes requested", mode: "instant" },
  { key: "developer_task_completed", label: "Developer task completed", mode: "instant" },
  { key: "commitment_at_risk", label: "Monthly commitment at risk", mode: "scheduled" },
  { key: "report_due", label: "Monthly report due", mode: "scheduled" },
  { key: "report_awaiting_approval", label: "Report awaiting approval", mode: "instant" },
  { key: "report_reviewed", label: "Report approved / changes requested", mode: "instant" },
  { key: "integration_disconnected", label: "Integration disconnected", mode: "scheduled" },
  { key: "performance_decline", label: "Significant performance decline", mode: "scheduled" },
  { key: "task_blocked", label: "Task blocked", mode: "instant" },
  { key: "blocker_overdue", label: "Blocker past its expected resolution", mode: "scheduled" },
  { key: "dependency_ready", label: "Task you were waiting on is complete", mode: "instant" },
];
const NOTIFICATION_DEFAULTS = {
  dueSoonDays: 1, // remind about work due today or within this many days
  runHour: 9, // IST hour after which the daily check runs
  awaitingReviewHours: 24, // verification reminders start once a task has waited this long
  declinePct: 30, // organic clicks / sessions drop that counts as a significant decline
};
Object.assign(module.exports, { NOTIFICATION_EVENTS, NOTIFICATION_DEFAULTS });

// ───────────────────────── Slice 6: blockers, bulk creation, templates ─────────────────────────
const BLOCKER_TYPES = ["Client", "Web developer", "Content writer", "Designer", "Internal team", "Third party", "Other"];
const BULK_LIMITS = { urls: 100, projects: 25, dependencies: 10 };
Object.assign(module.exports, { BLOCKER_TYPES, BULK_LIMITS });

// ───────────────────────── Slice 8: recurrence, attachments, QC reviewer ─────────────────────────
// A repeating task is created up-front as a series of ordinary tasks (idempotent, one per date).
const RECURRENCE = {
  weekly: { label: "Every week", days: 7, max: 26 },
  biweekly: { label: "Every 2 weeks", days: 14, max: 13 },
  monthly: { label: "Every month", months: 1, max: 12 },
};
// Files on a task: documents, spreadsheets and images only (no HTML / SVG / scripts / archives).
const ATTACHMENTS = {
  maxFiles: 20,
  maxBytes: 15 * 1024 * 1024,
  extensions: ["png", "jpg", "jpeg", "gif", "webp", "pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "ppt", "pptx"],
};
Object.assign(module.exports, { RECURRENCE, ATTACHMENTS });
