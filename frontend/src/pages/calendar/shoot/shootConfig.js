import {
  LuCalendarCheck,
  LuCircleCheck,
  LuCircleX,
  LuClock,
  LuFilm,
  LuLock,
  LuPackageCheck,
  LuRefreshCw,
  LuCalendarDays,
  LuCalendarRange,
  LuLayoutList,
  LuTable2,
  LuSquareKanban,
  LuListChecks,
  LuCamera,
  LuSmartphone,
  LuVideo,
  LuClapperboard,
  LuPartyPopper,
  LuPackage,
  LuSparkles,
  LuCalendarPlus,
  LuCalendarClock,
  LuBadgeCheck,
  LuUsers,
  LuUserCheck,
  LuFileText,
  LuPlay,
  LuCircleCheckBig,
  LuPencil,
  LuFolderOpen,
  LuImages,
  LuClipboardList,
  LuClipboardCheck,
  LuShieldCheck,
  LuBookmark,
  LuBookmarkCheck,
  LuUndo2,
  LuSend,
  LuTriangleAlert,
  LuArchive,
  LuMessageSquare,
  LuLink,
} from "react-icons/lu";

/* Workflow ---------------------------------------------------------------- */

export const PRIMARY_STATUSES = [
  "Planning",
  "Confirmed",
  "Ready to Shoot",
  "In Progress",
  "Shoot Completed",
  "Post Production",
  "Delivered",
  "Closed",
];
export const EXCEPTION_STATUSES = ["Postponed", "Reshoot Required", "Cancelled"];
export const ALL_STATUSES = [...PRIMARY_STATUSES, ...EXCEPTION_STATUSES];
export const COMPLETED_STATUSES = ["Shoot Completed", "Post Production", "Delivered", "Closed"];
export const INACTIVE_STATUSES = ["Cancelled", "Postponed"];
export const CREW_STATUS_TARGETS = ["Ready to Shoot", "In Progress", "Post Production"];

// Tones are used for a small dot / tint only, always next to the status text.
export const STATUS_META = {
  Planning: { tone: "#e0605a", hint: "Awaiting client confirmation" },
  Confirmed: { tone: "#d9a006", hint: "Client has confirmed the shoot" },
  "Ready to Shoot": { tone: "#2f7de1", hint: "Team and kit are ready" },
  "In Progress": { tone: "#f07a1a", hint: "Shoot is happening now" },
  "Shoot Completed": { tone: "#2fb585", hint: "Shot - waiting for editing" },
  "Post Production": { tone: "#8b6fd6", hint: "Editing and QC in progress" },
  Delivered: { tone: "#0f9c9c", hint: "Deliverables shared with the client" },
  Closed: { tone: "#64748b", hint: "Shoot closed" },
  Postponed: { tone: "#ea580c", hint: "On hold until a new date is agreed" },
  "Reshoot Required": { tone: "#d6498a", hint: "Missing shots need a reshoot" },
  Cancelled: { tone: "#dc2626", hint: "Shoot will not happen" },
};

// Final colour codes per status: background / border / text & icon (light theme).
export const STATUS_PALETTE = {
  Total: { bg: "#E9E6DF", bd: "#D4CFC4", fg: "#635B4E" },
  Planning: { bg: "#FBE3E1", bd: "#F0B9B5", fg: "#B23A34" },
  Confirmed: { bg: "#FBEFC8", bd: "#EBD085", fg: "#8A6203" },
  "Ready to Shoot": { bg: "#DCEAFC", bd: "#A9C8F2", fg: "#1D5FB8" },
  "In Progress": { bg: "#FDE5D0", bd: "#F2BE92", fg: "#B2530A" },
  "Shoot Completed": { bg: "#D8F3E7", bd: "#A6DEC6", fg: "#1B7A58" },
  "Post Production": { bg: "#E8E1F8", bd: "#C9BCEC", fg: "#5E44A8" },
  Delivered: { bg: "#D5F0F0", bd: "#9FD6D6", fg: "#0B7373" },
  Closed: { bg: "#E3E7EC", bd: "#C3CBD5", fg: "#475569" },
  Postponed: { bg: "#FDE8D8", bd: "#F1C4A0", fg: "#B4480C" },
  "Reshoot Required": { bg: "#FADCEA", bd: "#EDB0CC", fg: "#A62B66" },
  Cancelled: { bg: "#FBD9D9", bd: "#EDA6A6", fg: "#B91C1C" },
};

// Same icons as the summary cards, so a shoot reads the same everywhere.
export const STATUS_ICONS = {
  Planning: LuClipboardList,
  Confirmed: LuCalendarCheck,
  "Ready to Shoot": LuVideo,
  "In Progress": LuClock,
  "Shoot Completed": LuCircleCheck,
  "Post Production": LuFilm,
  Delivered: LuPackageCheck,
  Closed: LuLock,
  Postponed: LuCalendarClock,
  "Reshoot Required": LuRefreshCw,
  Cancelled: LuCircleX,
};

export const statusTone = (status) => STATUS_META[status]?.tone || "#64748b";

// Inline CSS variables for a status (the stylesheet falls back to tone-derived tints when bg/border are absent).
export const paletteVars = (key, fallbackTone = "#64748b") => {
  const c = STATUS_PALETTE[key];
  if (!c) return { "--tone": fallbackTone };
  return { "--tone": c.fg, "--tone-bg": c.bg, "--tone-bd": c.bd, "--tone-fg": c.fg };
};
export const statusVars = (status) => paletteVars(status, STATUS_META[status]?.tone || "#64748b");

/* Shoot fields ------------------------------------------------------------ */

export const SHOOT_TYPES = ["DSLR", "Phone Shoot"];
export const SHOOT_TYPE_ICONS = {
  DSLR: LuCamera,
  "Phone Shoot": LuSmartphone,
  Photo: LuCamera,
  Video: LuVideo,
  "Photo and Video": LuClapperboard,
  Event: LuPartyPopper,
  Product: LuPackage,
  Other: LuSparkles,
};

export const CREW_ROLES = ["Videographer", "Photographer", "Editor", "Supporting Crew", "Additional"];
export const CREW_ROLE_LABELS = {
  Videographer: "Videographer",
  Photographer: "Photographer",
  Editor: "Editor",
  "Supporting Crew": "Supporting crew",
  Additional: "Additional member",
};

export const CONFIRMATION_STATUSES = ["Pending", "Confirmed", "Declined"];
export const CONFIRMATION_TONES = { Pending: "#f59e0b", Confirmed: "#10b981", Declined: "#ef4444" };

export const RESCHEDULE_REASONS = ["Client request", "Weather", "Team availability", "Location", "Internal", "Other"];

export const RESPONSE_TONES = { Pending: "#94a3b8", Available: "#10b981", Unavailable: "#ef4444" };

/* Availability check ------------------------------------------------------ */

export const AVAILABILITY_META = {
  free: { label: "Free", tone: "#10b981" },
  busy: { label: "Booked that day", tone: "#0ea5e9" },
  tight: { label: "Travel buffer clash", tone: "#f59e0b" },
  conflict: { label: "Overlapping shoot", tone: "#ef4444" },
};

/* Deliverables ------------------------------------------------------------ */

export const TASK_STATUS_TONES = {
  "Not Started": "#94a3b8",
  Pending: "#94a3b8",
  "In Progress": "#f59e0b",
  "In Review": "#6366f1",
  "On Hold": "#f97316",
  Correction: "#e11d48",
  Rejected: "#ef4444",
  Completed: "#10b981",
};
export const APPROVAL_TONES = {
  Approved: "#10b981",
  "In review": "#6366f1",
  "Changes requested": "#e11d48",
  "Not submitted": "#94a3b8",
};

/* Views ------------------------------------------------------------------- */

export const VIEWS = [
  { key: "month", label: "Month", icon: LuCalendarDays },
  { key: "week", label: "Week", icon: LuCalendarRange },
  { key: "agenda", label: "Agenda", icon: LuLayoutList },
  { key: "table", label: "Table", icon: LuTable2 },
  { key: "board", label: "Board", icon: LuSquareKanban },
  { key: "deliverables", label: "All Deliverables", icon: LuListChecks },
];
export const LIST_VIEWS = ["agenda", "table", "board", "deliverables"];

/* KPI strip --------------------------------------------------------------- */

// The first six are shown by default; the rest appear in the expanded summary.
export const KPI_DEFS = [
  { key: "total", label: "Total shoots", statuses: null },
  { key: "completed", label: "Shoot completed", statuses: ["Shoot Completed"] },
  { key: "awaiting", label: "Planning", statuses: ["Planning"] },
  { key: "confirmed", label: "Confirmed", statuses: ["Confirmed"] },
  { key: "ready", label: "Ready to shoot", statuses: ["Ready to Shoot"] },
  { key: "inProgress", label: "In progress", statuses: ["In Progress"] },
  { key: "post", label: "Post production", statuses: ["Post Production"] },
  { key: "reshoot", label: "Reshoots required", statuses: ["Reshoot Required"] },
  { key: "delivered", label: "Delivered", statuses: ["Delivered"] },
  { key: "cancelled", label: "Cancelled", statuses: ["Cancelled"] },
];
export const KPI_PRIMARY_COUNT = 6;

/* Dashboard: Monthly Performance (achieved) + Live Workflow (where now) ---- */

// Monthly cards count milestones reached; `milestone` is also the card filter key.
export const MONTHLY_DEFS = [
  { key: "total", label: "Total Shoots", hint: "Unique shoots scheduled this month", tone: "Total" },
  { key: "completed", label: "Shoots Completed", hint: "Shoot finished (cumulative)", tone: "Shoot Completed" },
  { key: "pending", label: "Shoots Pending", hint: "Not shot yet", tone: "In Progress" },
  { key: "delivered", label: "Delivered", hint: "Delivered to client (incl. closed)", tone: "Delivered" },
  { key: "cancelled", label: "Cancelled", hint: "Currently cancelled", tone: "Cancelled" },
];

// Live cards = exactly one current status each.
export const LIVE_FLOW = [
  { status: "Planning", label: "Planning" },
  { status: "Confirmed", label: "Confirmed" },
  { status: "Ready to Shoot", label: "Ready to Shoot" },
  { status: "In Progress", label: "In Progress" },
  { status: "Shoot Completed", label: "Awaiting Editing" },
  { status: "Post Production", label: "Post Production" },
  { status: "Delivered", label: "Delivered" },
  { status: "Closed", label: "Closed" },
];
export const LIVE_EXCEPTIONS = [
  { status: "Reshoot Required", label: "Reshoot Required" },
  { status: "Postponed", label: "Postponed" },
  { status: "Cancelled", label: "Cancelled" },
];
// Display name for a status ("Shoot Completed" is shown as Awaiting Editing on the dashboard).
export const STATUS_LABELS = { "Shoot Completed": "Awaiting Editing" };

// status -> milestone field written by the backend
export const MILESTONE_FIELDS = {
  Planning: "planning_at",
  Confirmed: "confirmed_at",
  "Ready to Shoot": "ready_to_shoot_at",
  "In Progress": "shoot_started_at",
  "Shoot Completed": "shoot_completed_at",
  "Post Production": "post_production_at",
  Delivered: "delivered_at",
  Closed: "closed_at",
  Cancelled: "cancelled_at",
};

/* Activity timeline ------------------------------------------------------- */

export const ACTIVITY_META = {
  created: { label: "Shoot created", icon: LuCalendarPlus, tone: "#10b981" },
  updated: { label: "Details updated", icon: LuPencil, tone: "#64748b" },
  date_changed: { label: "Date changed", icon: LuCalendarClock, tone: "#f97316" },
  status_changed: { label: "Status changed", icon: LuRefreshCw, tone: "#6366f1" },
  client_confirmed: { label: "Client confirmation", icon: LuBadgeCheck, tone: "#10b981" },
  team_assigned: { label: "Team assigned", icon: LuUsers, tone: "#0ea5e9" },
  availability: { label: "Availability", icon: LuUserCheck, tone: "#0ea5e9" },
  brief_added: { label: "Brief link added", icon: LuFileText, tone: "#64748b" },
  shoot_started: { label: "Shoot started", icon: LuPlay, tone: "#f59e0b" },
  shoot_completed: { label: "Shoot completed", icon: LuCircleCheckBig, tone: "#10b981" },
  report_updated: { label: "Report updated", icon: LuClipboardList, tone: "#64748b" },
  footage_added: { label: "Footage link added", icon: LuFolderOpen, tone: "#0ea5e9" },
  media_updated: { label: "Media inventory updated", icon: LuImages, tone: "#a855f7" },
  deliverable_created: { label: "Editing task created", icon: LuClipboardList, tone: "#6366f1" },
  deliverable_updated: { label: "Deliverable updated", icon: LuClipboardList, tone: "#64748b" },
  qc_completed: { label: "QC completed", icon: LuShieldCheck, tone: "#10b981" },
  asset_reserved: { label: "Asset reserved", icon: LuBookmark, tone: "#6366f1" },
  asset_released: { label: "Reservation released", icon: LuUndo2, tone: "#64748b" },
  asset_published: { label: "Asset published", icon: LuSend, tone: "#14b8a6" },
  asset_corrected: { label: "Authorised correction", icon: LuTriangleAlert, tone: "#e11d48" },
  shoot_closed: { label: "Shoot closed", icon: LuArchive, tone: "#71717a" },
  note: { label: "Update", icon: LuMessageSquare, tone: "#64748b" },
  link: { label: "Link added", icon: LuLink, tone: "#64748b" },
};
export const ACTIVITY_FALLBACK = { label: "Update", icon: LuBookmarkCheck, tone: "#64748b" };
export const REPORT_ICON = LuClipboardCheck;

/* Misc -------------------------------------------------------------------- */

export const STORAGE_KEYS = {
  view: "sorted.shootCalendar.view",
  kpiExpanded: "sorted.shootCalendar.kpiExpanded",
  density: "sorted.shootCalendar.density",
};

export const EMPTY_FILTERS = {
  q: "",
  client: "",
  smm: "",
  cinematographer: "",
  member: "",
  shootType: "",
  pubShoot: "",
  location: "",
  statuses: [],
  milestone: "",
};
