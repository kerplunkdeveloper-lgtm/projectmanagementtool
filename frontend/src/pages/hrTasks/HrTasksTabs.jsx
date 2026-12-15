import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import useHrRealtime from "../../hooks/useHrRealtime";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "framer-motion";
import { FiBriefcase, FiClipboard, FiFileText } from "react-icons/fi";
import { LuCalendarDays, LuCalendarRange, LuContact, LuMessageSquareText } from "react-icons/lu";
import HrTasks from "./HrTasks";
import { isHrLeadership, isHrMember } from "./dailyTask/hrDailyConfig";

// Lazy tabs keep their loader so the chunk can be fetched before the tab is opened
const loadDailyTask = () => import("./HrDailyTask");
const loadDailyReport = () => import("./HrReportHub"); // daily + monthly/quarterly reports
const loadPeriodTask = () => import("./HrPeriodTask");
const HrDailyTask = lazy(loadDailyTask);
const HrDailyReport = lazy(loadDailyReport);
const HrPeriodTask = lazy(loadPeriodTask);
const loadCandidates = () => import("./CandidateDatabase");
const CandidateDatabase = lazy(loadCandidates);
const loadFeedback = () => import("./InterviewFeedback");
const InterviewFeedback = lazy(loadFeedback);

const PILL_SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 };
const EASE_OUT = [0.22, 1, 0.36, 1];

// ---------- Loading placeholders (shimmer, same shape as the real page) ----------
const Skel = ({ className = "" }) => <div className={`skel ${className}`} />;

const DailyTaskSkeleton = () => (
  <div className="p-3 sm:p-4 lg:p-5 max-w-[1440px] mx-auto space-y-3 sm:space-y-4" aria-busy="true" aria-label="Loading">
    <Skel className="h-16 rounded-2xl" />
    <div className="flex flex-col gap-3 sm:gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-2 lg:order-1 order-2">
        <Skel className="h-12 rounded-2xl" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skel key={i} className={`${i === 1 ? "h-36" : "h-15"} rounded-2xl`} />
        ))}
      </div>
      <div className="space-y-3 lg:order-2 order-1">
        <Skel className="h-60 rounded-2xl" />
        <Skel className="h-40 rounded-2xl hidden lg:block" />
      </div>
    </div>
  </div>
);

const DailyReportSkeleton = () => (
  <div className="p-3 sm:p-5 max-w-5xl mx-auto space-y-3 sm:space-y-4" aria-busy="true" aria-label="Loading">
    <Skel className="h-16 rounded-2xl" />
    <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <Skel key={i} className="h-16 rounded-xl" />
      ))}
    </div>
    <div className="space-y-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <Skel key={i} className="h-14 rounded-xl" />
      ))}
    </div>
  </div>
);

// ---------- Placeholder for tabs that are not built yet ----------
const ComingSoon = ({ icon: Icon, title, description }) => (
  <div className="px-3 sm:px-4 lg:px-5 py-4">
    <div className="min-h-[60vh] flex items-center justify-center rounded-2xl border border-dashed border-slate-300/80 dark:border-white/10 bg-white/70 dark:bg-[#0c1220]/70">
      <div className="max-w-md px-6 py-12 text-center">
        <div className="relative mx-auto w-16 h-16">
          <span className="absolute inset-0 rounded-2xl bg-indigo-500/25 motion-safe:animate-ping [animation-duration:2.4s]" />
          <span className="relative w-16 h-16 rounded-2xl bg-linear-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <Icon size={28} />
          </span>
        </div>
        <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">{title}</p>
        <h2 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">Coming soon</h2>
        <p className="mt-2 text-[12.5px] text-slate-500 dark:text-slate-400">{description}</p>
      </div>
    </div>
  </div>
);

const HrWeeklyTask = () => (
  <ComingSoon
    icon={LuCalendarDays}
    title="HR Weekly Task"
    description="Weekly HR tasks will be planned and tracked here."
  />
);

// The tab lives in ?tab= so a refresh keeps it. "manual" is the default and has no ?tab=,
// so notification links like /hr-tasks?id=<task> still land on the manual task list.
// hrTeam: only Admin / Operation Manager and HR members (the HR daily schedule API allows only them)
const TABS = [
  { id: "manual", label: "HR Manual Task", icon: FiBriefcase, Component: HrTasks },
  {
    id: "daily-task",
    label: "HR Daily Tasks",
    icon: FiClipboard,
    Component: HrDailyTask,
    preload: loadDailyTask,
    fallback: DailyTaskSkeleton,
    hrTeam: true,
  },
  { id: "weekly-task", label: "HR Weekly Task", icon: LuCalendarDays, Component: HrWeeklyTask, hrTeam: true },
  {
    id: "monthly-task",
    label: "HR Monthly Task",
    icon: LuCalendarRange,
    Component: HrPeriodTask,
    preload: loadPeriodTask,
    fallback: DailyReportSkeleton,
    hrTeam: true,
  },
  {
    id: "daily-report",
    label: "HR Daily Report",
    icon: FiFileText,
    Component: HrDailyReport,
    preload: loadDailyReport,
    fallback: DailyReportSkeleton,
    hrTeam: true,
  },
  {
    id: "candidates",
    label: "Candidate Database",
    icon: LuContact,
    Component: CandidateDatabase,
    preload: loadCandidates,
    fallback: DailyReportSkeleton,
    hrTeam: true,
  },
  {
    id: "interview-feedback",
    label: "Interview Feedback",
    icon: LuMessageSquareText,
    Component: InterviewFeedback,
    preload: loadFeedback,
    fallback: DailyReportSkeleton,
    hrTeam: true,
  },
];

const HrTasksTabs = () => {
  const user = useSelector((state) => state.auth?.user);
  const [searchParams, setSearchParams] = useSearchParams();

  const isHrTeam = isHrLeadership(user) || isHrMember(user);
  const tabs = isHrTeam ? TABS : TABS.filter((t) => !t.hrTeam);

  const active = tabs.find((t) => t.id === searchParams.get("tab")) || tabs[0];
  const ActiveComponent = active.Component;
  const Fallback = active.fallback || DailyTaskSkeleton;

  // Fetch the lazy tabs' code once the browser is idle, so switching tabs is instant
  useEffect(() => {
    if (!isHrTeam) return undefined;
    const preloadAll = () => TABS.forEach((t) => t.preload?.());
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(preloadAll, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preloadAll, 1500);
    return () => clearTimeout(id);
  }, [isHrTeam]);

  // Live "new" counters for tabs that are not open (Candidate Database / Interview Feedback)
  const [fresh, setFresh] = useState({});
  const KIND_TAB = { candidate: "candidates", feedback: "interview-feedback" };

  const onRealtime = useCallback(
    (e) => {
      const tabId = KIND_TAB[e?.kind];
      if (!tabId || e.action !== "created" || e.actor === String(user?._id)) return;
      if (tabId === active.id) return; // the open tab refreshes itself
      setFresh((f) => ({ ...f, [tabId]: (f[tabId] || 0) + 1 }));
      toast.custom(
        (t) => (
          <button
            type="button"
            onClick={() => {
              toast.dismiss(t.id);
              setSearchParams({ tab: tabId }, { replace: true });
            }}
            className={`${t.visible ? "animate-enter" : "opacity-0"} flex items-center gap-3 rounded-xl border border-emerald-200 dark:border-emerald-400/20 bg-white dark:bg-[#131316] shadow-xl px-4 py-3 text-left cursor-pointer`}
          >
            <span className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[11px] font-bold">NEW</span>
            <span>
              <span className="block text-[13px] font-semibold text-zinc-900 dark:text-white">
                {e.kind === "candidate" ? "New candidate registered" : "New interview feedback"}
              </span>
              <span className="block text-[12px] text-zinc-500">
                {e.name || ""}{e.kind === "feedback" && e.rating ? ` · ${e.rating}/5 stars` : ""} · tap to view
              </span>
            </span>
          </button>
        ),
        { duration: 6000, position: "top-right", id: `hr-new-${e.id || Date.now()}` }
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active.id, user?._id]
  );
  useHrRealtime(onRealtime);

  // Opening a tab clears its "new" counter
  useEffect(() => {
    setFresh((f) => (f[active.id] ? { ...f, [active.id]: 0 } : f));
  }, [active.id]);

  const selectTab = (id) => {
    if (id === active.id) return;
    // Start the new tab clean (drops e.g. ?id= that opens a manual task)
    setSearchParams(id === "manual" ? {} : { tab: id }, { replace: true });
  };

  return (
    // reducedMotion="user": no sliding / movement for people who turned motion off
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 dark:bg-[#070b13]">
        {tabs.length > 1 && (
          <div className="px-3 sm:px-4 lg:px-5 pt-3 sm:pt-4">
            <LayoutGroup id="hr-tasks-tabs">
              <div
                role="tablist"
                aria-label="HR task views"
                className="max-w-full inline-flex items-center p-0.5 bg-slate-100/90 dark:bg-[#111927] rounded-lg border border-slate-200/80 dark:border-white/10 gap-0.5 shadow-2xs overflow-x-auto"
                style={{ scrollbarWidth: "none" }}
              >
                {tabs.map(({ id, label, icon: Icon, preload }) => {
                  const isActive = id === active.id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => selectTab(id)}
                      onPointerEnter={preload}
                      onFocus={preload}
                      className={`group relative shrink-0 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-transparent text-[11px] font-bold tracking-tight cursor-pointer transition-colors duration-200 active:scale-[0.97] ${
                        isActive
                          ? "text-indigo-800 dark:text-indigo-300"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5"
                      }`}
                    >
                      {/* One shared background that slides to the selected tab */}
                      {isActive && (
                        <motion.span
                          layoutId="hr-tasks-active-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-400 dark:border-indigo-500/60 shadow-2xs"
                        />
                      )}
                      <Icon
                        size={12}
                        className={`relative stroke-[2.5] transition-colors duration-200 ${
                          isActive
                            ? "text-indigo-600 dark:text-indigo-400"
                            : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300"
                        }`}
                      />
                      <span className="relative whitespace-nowrap">{label}</span>
                      {fresh[id] > 0 && (
                        <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                          <span className="absolute inset-0 rounded-full bg-rose-500 opacity-60 motion-safe:animate-ping" />
                          <span className="relative">{fresh[id] > 99 ? "99+" : fresh[id]}</span>
                        </span>
                      )}
                      {/* Dot space is always reserved so tab widths never jump */}
                      <motion.span
                        initial={false}
                        animate={{ scale: isActive ? 1 : 0, opacity: isActive ? 1 : 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="relative w-2 h-2 rounded-full bg-indigo-500 shrink-0 inline-block ml-0.5"
                      />
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        )}

        {/* Old tab fades out, then the new one fades in. Only opacity and a small
            y offset are animated: the transform ends as "none", so the fixed
            drawers / modals inside the tabs still position against the viewport. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12, ease: "easeIn" } }}
          >
            <Suspense fallback={<Fallback />}>
              <ActiveComponent />
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default HrTasksTabs;
