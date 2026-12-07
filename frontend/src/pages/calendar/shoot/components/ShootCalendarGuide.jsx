import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FiBookOpen,
  FiX,
  FiSearch,
  FiChevronDown,
  FiZap,
  FiSliders,
  FiUsers,
  FiActivity,
  FiClipboard,
  FiLayers,
  FiShield,
  FiCheckCircle,
  FiAlertTriangle,
  FiInfo,
} from "react-icons/fi";
import {
  CREW_ROLE_LABELS,
  DELIVERABLE_TEMPLATES,
  EXCEPTION_STATUSES,
  KPI_DEFS,
  KPI_PRIMARY_COUNT,
  PRIMARY_STATUSES,
  SHOOT_TYPES,
} from "../shootConfig";

const SEEN_KEY = "shootCalendarGuideSeen_v1";

// ─── Guide content ──────────────────────────────────────────────────────────
// Each item: { q: title, a: [lines], tone?: "rule" | "warn" | "tip" }
const SECTIONS = [
  {
    id: "start",
    label: "Quick start",
    icon: FiZap,
    items: [
      {
        q: "6 Calendar & Production Views",
        a: [
          "Month: Full monthly grid with shoot pills, conflict badges, and a + button on every day.",
          "Week: Time-slotted weekly timeline with a live 'now' line and click-to-schedule time slots.",
          "Agenda: Chronological day-by-day list for quick daily shoot prep.",
          "Table: Compact rows for scanning shoot codes, clients, dates, crew, and status.",
          "Board: Kanban columns grouped by status — drag shoot cards between columns to update status.",
          "Inventory: Client-by-client media stock, coverage health, and SLA/buffer settings.",
        ],
        tone: "tip",
      },
      {
        q: "Schedule a new shoot",
        a: [
          "Click 'Schedule shoot' in the top-right header (or '+ Schedule' on mobile).",
          "In Month view, hover any day cell and click + to pre-fill that date.",
          "In Week view, click any time slot to pre-fill both the date and start time.",
        ],
        tone: "tip",
      },
      {
        q: "Period navigation & Today",
        a: [
          "Use the < and > arrows at the top left to move backward or forward by month or week.",
          "Click Today to jump straight back to the current date and highlight today's cell.",
          "In Agenda, Table, and Board views, use the date range picker in the filter bar for presets or custom dates.",
        ],
      },
      {
        q: "Open, drag & reschedule a shoot",
        a: [
          "Click any shoot pill, row, or card to open the Shoot Detail Drawer on the right.",
          "Drag and drop a shoot onto another date in Month view (or another day/time slot in Week view) to reschedule it — duration is preserved and crew availability is checked automatically.",
          "From the detail drawer you can also edit details, update status, submit a completion report, manage media, create editing deliverables, or view the activity timeline.",
        ],
        tone: "tip",
      },
    ],
  },
  {
    id: "filters",
    label: "Filters & KPIs",
    icon: FiSliders,
    items: [
      {
        q: "Clickable KPI summary strip",
        a: [
          `Shows ${KPI_PRIMARY_COUNT} key metrics by default (Total shoots, Awaiting confirmation, Confirmed, In progress, Post production, Reshoots required).`,
          `Click 'All ${KPI_DEFS.length} metrics' to expand Ready to shoot, Shoot completed, Delivered, and Cancelled.`,
          "Click any KPI card to filter the current view to that status; click Total shoots (or click again) to clear.",
        ],
        tone: "tip",
      },
      {
        q: "Search & multi-field filters",
        a: [
          "Search matches shoot code (e.g. SH-...), shoot title, client name, or location.",
          "Filter by Client, SMM, Cinematographer, Any crew member, Shoot type, Location, or multiple Statuses.",
          "Use 'My shoots' to quickly view only shoots assigned to you.",
          "Active filter chips appear below the bar — click × on a chip or 'Clear' to reset.",
        ],
      },
      {
        q: "Supported shoot types",
        a: [
          `Available types: ${SHOOT_TYPES.join(", ")}.`,
          "Each shoot gets an auto-generated code and colour-coded status dot for quick scanning.",
        ],
      },
    ],
  },
  {
    id: "crew",
    label: "Crew & conflicts",
    icon: FiUsers,
    items: [
      {
        q: "Crew roles & live availability",
        a: [
          `Assign an SMM plus crew across roles: ${Object.values(CREW_ROLE_LABELS).join(", ")}.`,
          "When you pick a date and time in the Schedule Drawer, every team member's availability is checked automatically.",
        ],
      },
      {
        q: "Conflict & travel buffer detection",
        a: [
          "Overlapping shoot (Red): Crew member is already booked at an overlapping time on that date.",
          "Travel buffer clash (Amber): Crew member has another shoot at a different location within the configured travel buffer minutes.",
          "Booked that day (Blue): Crew member has another shoot on the same day without a time overlap.",
          "Conflict badges also appear on calendar cards so coordinators can spot clashes early.",
        ],
        tone: "warn",
      },
      {
        q: "Crew & client confirmations",
        a: [
          "Assigned crew members can mark their response as Available or Unavailable in the Shoot Detail Drawer.",
          "Client confirmation tracks whether the client is Pending, Confirmed, or Declined.",
          "Add a Brief link (Google Doc / Notion / Drive) in the schedule so the crew has everything before shoot day.",
        ],
        tone: "rule",
      },
    ],
  },
  {
    id: "status",
    label: "Status flow",
    icon: FiActivity,
    items: [
      {
        q: "Primary shoot lifecycle",
        a: [
          PRIMARY_STATUSES.join(" → "),
          "In Board view, drag and drop a shoot card between columns to move its status immediately.",
        ],
      },
      {
        q: "Exception statuses",
        a: [
          `Exception statuses: ${EXCEPTION_STATUSES.join(", ")}.`,
          "Postponed: Shoot is on hold until a new date is agreed (requires a reason).",
          "Reshoot Required: Missing shots need a follow-up shoot — launch a linked Reshoot from the detail drawer.",
          "Cancelled: Shoot will not happen (requires a reason).",
        ],
        tone: "warn",
      },
      {
        q: "Delete vs Cancel rule",
        a: [
          "A shoot can only be deleted if it has no registered media assets and no completion report.",
          "Once media or a completion report exists, deletion is blocked — cancel the shoot instead to preserve history.",
        ],
        tone: "rule",
      },
    ],
  },
  {
    id: "reports",
    label: "Reports & tasks",
    icon: FiClipboard,
    items: [
      {
        q: "Completion report & Media handover SLA",
        a: [
          "After a shoot finishes, submit the Completion Report (raw footage link, shot count, notes, and any issues).",
          "Submitting a completion report automatically marks the shoot as Shoot Completed.",
          "If a report isn't submitted within the configured Media handover SLA hours after the shoot day, it counts as overdue.",
        ],
        tone: "rule",
      },
      {
        q: "Reschedule & Reshoot",
        a: [
          "Reschedule: Pick a new date/time and choose a reason (Client request, Weather, Team availability, Location, Internal, Other). Every date change is logged.",
          "Reshoot: Creates a linked follow-up shoot pre-filled with the client, shoot type, location, and crew.",
        ],
      },
      {
        q: "Deliverables & editing tasks",
        a: [
          `Create editing tasks from templates (${DELIVERABLE_TEMPLATES.join(", ")}) or custom titles.`,
          "Track task status (Not Started → In Progress → In Review → Completed) and client approval (Not submitted, In review, Approved, Changes requested).",
        ],
      },
      {
        q: "Activity timeline",
        a: [
          "Every action — creation, date changes, status moves, team assignments, brief/footage links, media updates, QC, and notes — is logged chronologically in the Activity tab.",
        ],
      },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: FiLayers,
    items: [
      {
        q: "Media classes & usage statuses",
        a: [
          "Media is grouped into Reels, Photos, Stories, Raw & B-roll, and Other.",
          "Available (Green): Usable and not allocated to a task.",
          "Reserved (Indigo): Allocated to an upcoming content task.",
          "Used (Slate): Published or delivered.",
          "Unusable (Red): Rejected or unsuitable.",
        ],
      },
      {
        q: "Client coverage health",
        a: [
          "Healthy (Green): Available stock covers beyond the lead time + amber buffer.",
          "Running low (Amber): Stock is within the amber buffer window — plan a shoot soon.",
          "Needs shoot (Red): Coverage days are below the client's shoot lead time or below minimum reels/photos.",
          "No plan set (Grey): Client has no deliverable plan configured yet.",
        ],
        tone: "rule",
      },
      {
        q: "Inventory & SLA settings",
        a: [
          "Per-client thresholds: Shoot lead time (days), Amber buffer (days), Minimum available reels, and Minimum available photos.",
          "Global settings: Travel buffer (minutes between shoots at different locations) and Media handover SLA (hours after shoot day).",
          "Click 'Schedule' on any client row in Inventory to book a shoot for that client immediately.",
        ],
        tone: "tip",
      },
    ],
  },
  {
    id: "access",
    label: "Access & sync",
    icon: FiShield,
    items: [
      {
        q: "Live real-time sync",
        a: [
          "The Shoot Calendar updates automatically over WebSockets when shoots, statuses, media, or activity change.",
          "Your last selected view and KPI expanded state are saved in your browser.",
        ],
        tone: "tip",
      },
      {
        q: "Permissions & view-only mode",
        a: [
          "Scheduling, editing, status changes, and deleting depend on your role permissions.",
          "In view-only mode, Schedule buttons are hidden and shoot details open as read-only.",
        ],
        tone: "rule",
      },
    ],
  },
];

const TONE = {
  rule: {
    icon: FiCheckCircle,
    chip: "Rule",
    cls: "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900/60",
  },
  warn: {
    icon: FiAlertTriangle,
    chip: "Important",
    cls: "text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/60",
  },
  tip: {
    icon: FiInfo,
    chip: "Tip",
    cls: "text-sky-700 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/40 dark:border-sky-900/60",
  },
};

export function ShootCalendarGuide({ isReadOnly = false, hasFab = false }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("start");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState("start-0");
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      return true;
    }
  });
  const searchRef = useRef(null);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleOpen = () => {
    setOpen((v) => !v);
    if (!seen) {
      setSeen(true);
      try {
        localStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* storage unavailable */
      }
    }
  };

  // Search across every section
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const out = [];
    SECTIONS.forEach((s) =>
      s.items.forEach((it, i) => {
        const hay = (s.label + " " + it.q + " " + it.a.join(" ")).toLowerCase();
        if (hay.includes(q)) out.push({ ...it, key: `${s.id}-${i}`, section: s.label });
      })
    );
    return out;
  }, [query]);

  const current = SECTIONS.find((s) => s.id === active) || SECTIONS[0];
  const list = results ?? current.items.map((it, i) => ({ ...it, key: `${current.id}-${i}` }));

  return (
    <>
      {/* ================= FLOATING LAUNCHER ================= */}
      <motion.button
        type="button"
        onClick={handleOpen}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.4 }}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        aria-expanded={open}
        aria-label={open ? "Close Shoot Calendar guide" : "Open Shoot Calendar guide"}
        className={`fixed ${
          hasFab ? "bottom-20 right-4 md:bottom-6 md:right-6" : "bottom-5 right-5 sm:bottom-6 sm:right-6"
        } z-[45] group flex items-center gap-2 h-12 pl-3.5 pr-4 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_12px_30px_-8px_rgba(16,185,129,0.65)] hover:shadow-[0_16px_36px_-8px_rgba(16,185,129,0.8)] transition-shadow cursor-pointer`}
      >
        {!seen && !open && (
          <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-amber-400 border-2 border-white" />
          </span>
        )}
        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-white/20">
          {open ? <FiX size={16} /> : <FiBookOpen size={15} />}
        </span>
        <span className="text-[13px] font-bold tracking-wide hidden sm:inline">
          {open ? "Close" : "Guide"}
        </span>
      </motion.button>

      {/* ================= GUIDE PANEL ================= */}
      <AnimatePresence>
        {open && (
          <>
            {/* mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[44] bg-slate-900/40 backdrop-blur-[2px] sm:hidden"
            />
            <motion.aside
              role="dialog"
              aria-label="Shoot Calendar user guide"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => searchRef.current?.focus({ preventScroll: true })}
              className={`fixed z-[45] inset-x-3 ${
                hasFab ? "bottom-36 md:bottom-[88px]" : "bottom-20 sm:bottom-[88px]"
              } sm:inset-x-auto sm:right-6 sm:w-[400px] max-h-[72vh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-[#1e2a40] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] origin-bottom-right`}
            >
              {/* Header */}
              <div className="relative px-5 pt-5 pb-4 bg-gradient-to-br from-emerald-500 to-emerald-700 text-white">
                <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/10 pointer-events-none" />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-100">User guide</p>
                    <h2 className="text-[17px] font-extrabold leading-tight mt-0.5">Shoot Calendar — rules & help</h2>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isReadOnly ? "bg-white/15 border-white/30" : "bg-white text-emerald-700 border-white"
                    }`}
                  >
                    {isReadOnly ? "View only" : "Full access"}
                  </span>
                </div>
                {/* Search */}
                <div className="relative mt-3.5">
                  <FiSearch
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search rules, e.g. “conflict”, “inventory”, “SLA”"
                    className="w-full h-9 pl-9 pr-8 rounded-xl bg-white text-[12.5px] text-slate-800 placeholder:text-slate-400 border-0 outline-none focus:ring-2 focus:ring-white/60"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <FiX size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Section tabs */}
              {!results && (
                <div className="flex gap-1.5 px-4 py-3 overflow-x-auto border-b border-slate-100 dark:border-[#1e2a40] [scrollbar-width:none]">
                  {SECTIONS.map((s) => {
                    const Icon = s.icon;
                    const isActive = s.id === active;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setActive(s.id);
                          setExpanded(`${s.id}-0`);
                        }}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold border transition-colors cursor-pointer ${
                          isActive
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-slate-50 dark:bg-[#131d31] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1e2a40] hover:border-emerald-400"
                        }`}
                      >
                        <Icon size={12} />
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Items */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                {results && (
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 pb-1">
                    {results.length} result{results.length === 1 ? "" : "s"} for “{query}”
                  </p>
                )}
                {list.length === 0 && (
                  <div className="py-10 text-center text-[12px] text-slate-500 dark:text-slate-400">
                    No matching rules. Try another word.
                  </div>
                )}
                {list.map((it) => {
                  const isOpen = results ? true : expanded === it.key;
                  const tone = it.tone ? TONE[it.tone] : null;
                  const ToneIcon = tone?.icon;
                  return (
                    <div
                      key={it.key}
                      className={`rounded-xl border transition-colors ${
                        isOpen
                          ? "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/10"
                          : "border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0f172a]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => !results && setExpanded(isOpen ? "" : it.key)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left cursor-pointer"
                      >
                        {ToneIcon ? (
                          <ToneIcon className={`shrink-0 ${tone.cls.split(" ")[0]}`} size={14} />
                        ) : (
                          <span className="w-1.5 h-1.5 mx-[4px] rounded-full bg-emerald-500 shrink-0" />
                        )}
                        <span className="flex-1 text-[12.5px] font-bold text-slate-800 dark:text-slate-100">{it.q}</span>
                        {results && (
                          <span className="text-[9.5px] font-semibold text-slate-400 shrink-0">{it.section}</span>
                        )}
                        {!results && (
                          <FiChevronDown
                            size={15}
                            className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                          />
                        )}
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-3.5 pb-3.5 -mt-0.5">
                              {tone && (
                                <span
                                  className={`inline-block mb-2 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wider border ${tone.cls}`}
                                >
                                  {tone.chip}
                                </span>
                              )}
                              <ul className="space-y-1.5">
                                {it.a.map((line, li) => (
                                  <li key={li} className="flex gap-2 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">
                                    <span className="mt-[7px] w-1 h-1 rounded-full bg-slate-400 shrink-0" />
                                    <span>{line}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-slate-100 dark:border-[#1e2a40] bg-slate-50/70 dark:bg-[#0f172a] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Press Esc to close</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Sorted · Shoot Calendar</span>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
