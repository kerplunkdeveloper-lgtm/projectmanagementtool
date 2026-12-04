import { FiCalendar, FiUsers, FiUserPlus, FiBookOpen, FiDollarSign, FiFileText, FiClipboard, FiMessageCircle } from "react-icons/fi";

// Daily 8-hour HR work split (9:30 – 6:15, lunch 1:45 – 2:30 excluded from productive hours).
// Keep in sync with HR_SLOTS in backend/controllers/hrDailyScheduleController.js
// (the backend copy is the source of truth; this copy gives an instant first paint).
const slot = (n, timeRange, startTime, endTime, title, minutes, items) => ({
  slotId: `slot-${n}`,
  timeRange,
  startTime,
  endTime,
  title,
  points: [],
  benchmark: `${minutes} min allotted`,
  subtasks: items.map((text, i) => ({ id: `slot-${n}-sub-${i + 1}`, text })),
});

export const HR_SLOTS = [
  slot(1, "9:30 – 10:30 AM", "09:30", "10:30", "Attendance & Workforce Monitoring", 60, [
    "Review absences, late punches and missed entries",
    "Check field-duty assignments and cinematographer split shifts",
    "Close outstanding attendance corrections",
    "Escalate exceptions to reporting managers",
  ]),
  slot(2, "10:30 – 11:15 AM", "10:30", "11:15", "Leave, Permissions & HR Requests", 45, [
    "Process leave and permission requests",
    "Respond to employee questions",
    "Follow up on unresolved cases and approvals",
  ]),
  slot(3, "11:15 AM – 12:45 PM", "11:15", "12:45", "Recruitment & Onboarding", 90, [
    "Review applications and screen candidates",
    "Coordinate interviews and update hiring stages",
    "Prepare offer or joining paperwork",
    "Workforce planning (when hiring is quiet)",
  ]),
  slot(4, "12:45 – 1:45 PM", "12:45", "13:45", "Employee Coordination & Engagement", 60, [
    "Check with team leads on staffing needs and employee concerns",
    "Support new joiners",
    "Handle engagement matters",
  ]),
  slot(5, "2:30 – 3:30 PM", "14:30", "15:30", "Performance & Training Follow-up", 60, [
    "Track role-specific KPIs and appraisal inputs",
    "Follow up on assigned courses and AI skill development",
    "Collect department-head feedback",
  ]),
  slot(6, "3:30 – 4:30 PM", "15:30", "16:30", "Payroll, Records & Compliance", 60, [
    "Review approved overtime and leave deductions",
    "Review compensatory offs and reimbursements",
    "Verify employee data and payroll input changes",
  ]),
  slot(7, "4:30 – 5:30 PM", "16:30", "17:30", "Policies, Processes & HR Projects", 60, [
    "Maintain SOPs, records and policy acknowledgements",
    "Update onboarding checklists",
    "Work on improvements to the Clocked HRMS",
  ]),
  slot(8, "5:30 – 6:15 PM", "17:30", "18:15", "Daily Reporting & Next-day Planning", 45, [
    "Summarise attendance exceptions and recruitment stages",
    "Summarise employee concerns and pending decisions",
    "Set the next day's three priorities",
  ]),
];

// Explicit class strings so Tailwind keeps them
export const HR_SLOT_ICONS = {
  "slot-1": {
    Icon: FiCalendar,
    iconColor: "text-blue-600 dark:text-blue-400",
    bgClass: "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/60",
  },
  "slot-2": {
    Icon: FiClipboard,
    iconColor: "text-sky-600 dark:text-sky-400",
    bgClass: "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/60",
  },
  "slot-3": {
    Icon: FiUserPlus,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    bgClass: "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60",
  },
  "slot-4": {
    Icon: FiMessageCircle,
    iconColor: "text-indigo-600 dark:text-indigo-400",
    bgClass: "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800/60",
  },
  "slot-5": {
    Icon: FiBookOpen,
    iconColor: "text-violet-600 dark:text-violet-400",
    bgClass: "bg-violet-50 dark:bg-violet-950/50 border-violet-200 dark:border-violet-800/60",
  },
  "slot-6": {
    Icon: FiDollarSign,
    iconColor: "text-amber-600 dark:text-amber-400",
    bgClass: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60",
  },
  "slot-7": {
    Icon: FiFileText,
    iconColor: "text-cyan-600 dark:text-cyan-400",
    bgClass: "bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200 dark:border-cyan-800/60",
  },
  "slot-8": {
    Icon: FiUsers,
    iconColor: "text-orange-600 dark:text-orange-400",
    bgClass: "bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800/60",
  },
};

const PHASES = [
  { maxSlot: 2, color: "#3b82f6" }, // Attendance & requests
  { maxSlot: 4, color: "#10b981" }, // People: hiring & coordination
  { maxSlot: 6, color: "#8b5cf6" }, // Development & payroll
  { maxSlot: Infinity, color: "#f59e0b" }, // Improvement & wrap-up
];

const slotNumber = (slotId) => parseInt((slotId || "").replace("slot-", ""), 10) || 1;
export const getHrSlotPhase = (slotId) => PHASES.find((p) => slotNumber(slotId) <= p.maxSlot);

const normRole = (u) => (u?.role || "").toLowerCase().replace(/[\s_]/g, "");

// Must match isLeadershipUser in backend/controllers/hrDailyScheduleController.js
export const isHrLeadership = (u) => {
  const role = normRole(u);
  return role === "admin" || role === "operationmanager";
};

export const isHrMember = (u) => {
  if (!u || u.employmentStatus === "relieved") return false;
  const role = normRole(u);
  const dept = (u.department || "").toLowerCase().trim();
  return role === "humanresource" || role === "hr" || dept === "hr" || dept.includes("human resource");
};

// Sunday is the weekly holiday: no checklist is shown or accepted
export const isSunday = (dateStr) => {
  const [y, m, d] = (dateStr || "").split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
};

export const getHrHoliday = (dateStr) =>
  isSunday(dateStr)
    ? {
        label: "Weekly Holiday",
        title: "Happy Sunday! It's a Holiday",
        message: "No HR tasks today. Recharge and see you on Monday.",
      }
    : null;

export const HR_DAILY_CONFIG = {
  getHoliday: getHrHoliday,
  api: "/hr-daily-schedule",
  summaryPath: "team-summary",
  slots: HR_SLOTS,
  totalSlots: HR_SLOTS.length,
  slotIcons: HR_SLOT_ICONS,
  getSlotPhase: getHrSlotPhase,
  isLeadership: isHrLeadership,
  isMember: isHrMember,
  title: "HR Daily Task",
  memberTitle: "HR Team",
  memberUnit: "HR members",
  memberFallback: "HR member",
  cacheScope: "hr",
  // Timeline + sticky side panel with collapsible slot cards
  layout: "split",
};
