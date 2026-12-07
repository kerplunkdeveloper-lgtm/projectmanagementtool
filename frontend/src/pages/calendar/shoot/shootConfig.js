import {
  LuCalendarDays,
  LuCalendarRange,
  LuLayoutList,
  LuTable2,
  LuSquareKanban,
  LuLayers,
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
  LuRefreshCw,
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
  Planning: { tone: "#64748b", hint: "Awaiting client confirmation" },
  Confirmed: { tone: "#6366f1", hint: "Client has confirmed the shoot" },
  "Ready to Shoot": { tone: "#0ea5e9", hint: "Team and kit are ready" },
  "In Progress": { tone: "#f59e0b", hint: "Shoot is happening now" },
  "Shoot Completed": { tone: "#10b981", hint: "Completion report submitted" },
  "Post Production": { tone: "#a855f7", hint: "Editing and QC in progress" },
  Delivered: { tone: "#06b6d4", hint: "Deliverables shared with the client" },
  Closed: { tone: "#475569", hint: "Shoot closed" },
  Postponed: { tone: "#f97316", hint: "On hold until a new date is agreed" },
  "Reshoot Required": { tone: "#e11d48", hint: "Missing shots need a reshoot" },
  Cancelled: { tone: "#ef4444", hint: "Shoot will not happen" },
};

export const statusTone = (status) => STATUS_META[status]?.tone || "#64748b";

/* Shoot fields ------------------------------------------------------------ */

export const SHOOT_TYPES = ["Photo", "Video", "Photo and Video", "DSLR", "Phone Shoot", "Event", "Product", "Other"];
export const SHOOT_TYPE_ICONS = {
  Photo: LuCamera,
  Video: LuVideo,
  "Photo and Video": LuClapperboard,
  DSLR: LuCamera,
  "Phone Shoot": LuSmartphone,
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

/* Media ------------------------------------------------------------------- */

export const MEDIA_TYPES = [
  "Reel concept",
  "Edited reel",
  "Photograph",
  "Photo set",
  "Raw video",
  "B-roll",
  "Story clip",
  "Product image",
  "Other",
];
export const MEDIA_CLASS_BY_TYPE = {
  "Reel concept": "reel",
  "Edited reel": "reel",
  Photograph: "photo",
  "Photo set": "photo",
  "Product image": "photo",
  "Story clip": "story",
  "Raw video": "raw",
  "B-roll": "raw",
  Other: "other",
};
export const MEDIA_CLASSES = [
  { key: "reel", label: "Reels" },
  { key: "photo", label: "Photos" },
  { key: "story", label: "Stories" },
  { key: "raw", label: "Raw & B-roll" },
  { key: "other", label: "Other" },
];

export const USAGE_STATUSES = ["Available", "Reserved", "Used", "Unusable"];
export const USAGE_META = {
  Available: { tone: "#10b981", hint: "Usable and not allocated" },
  Reserved: { tone: "#6366f1", hint: "Allocated to an upcoming content task" },
  Used: { tone: "#64748b", hint: "Published or delivered" },
  Unusable: { tone: "#ef4444", hint: "Rejected or unsuitable" },
};

export const HEALTH_META = {
  red: { label: "Needs shoot", tone: "#ef4444" },
  amber: { label: "Running low", tone: "#f59e0b" },
  green: { label: "Healthy", tone: "#10b981" },
  none: { label: "No plan set", tone: "#94a3b8" },
};

/* Deliverables ------------------------------------------------------------ */

export const DELIVERABLE_TEMPLATES = [
  "Reel editing",
  "Photo editing",
  "Thumbnail design",
  "Story assets",
  "QC review",
  "Client approval",
  "Final delivery",
];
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
  { key: "inventory", label: "Inventory", icon: LuLayers },
];
export const LIST_VIEWS = ["agenda", "table", "board"];

/* KPI strip --------------------------------------------------------------- */

// The first six are shown by default; the rest appear in the expanded summary.
export const KPI_DEFS = [
  { key: "total", label: "Total shoots", statuses: null },
  { key: "awaiting", label: "Awaiting confirmation", statuses: ["Planning"] },
  { key: "confirmed", label: "Confirmed", statuses: ["Confirmed"] },
  { key: "inProgress", label: "In progress", statuses: ["In Progress"] },
  { key: "post", label: "Post production", statuses: ["Post Production"] },
  { key: "reshoot", label: "Reshoots required", statuses: ["Reshoot Required"] },
  { key: "ready", label: "Ready to shoot", statuses: ["Ready to Shoot"] },
  { key: "completed", label: "Shoot completed", statuses: ["Shoot Completed"] },
  { key: "delivered", label: "Delivered", statuses: ["Delivered"] },
  { key: "cancelled", label: "Cancelled", statuses: ["Cancelled"] },
];
export const KPI_PRIMARY_COUNT = 6;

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
  inventoryLayout: "sorted.shootCalendar.inventoryLayout",
};

export const EMPTY_FILTERS = {
  q: "",
  client: "",
  smm: "",
  cinematographer: "",
  member: "",
  shootType: "",
  location: "",
  statuses: [],
};
