import { memo, useEffect, useMemo, useRef, useState } from "react";
import { FiUsers, FiGrid, FiUserCheck, FiUserX, FiChevronDown, FiCheck } from "react-icons/fi";

// Fixed hex stops (not theme tokens) so the gradients look the same in every accent theme / dark mode
const TONES = {
  blue: "from-[#2563eb] via-[#3b5bf0] to-[#4f46e5] shadow-[#2563eb]/25",
  violet: "from-[#7c3aed] via-[#9333ea] to-[#c026d3] shadow-[#7c3aed]/25",
  emerald: "from-[#059669] via-[#0d9488] to-[#0f766e] shadow-[#059669]/25",
  rose: "from-[#e11d48] via-[#f43f5e] to-[#ea580c] shadow-[#e11d48]/25",
};

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const StatCard = ({ label, value, sub, Icon, tone, selected, onClick, title, extra }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    title={title}
    className={`group relative w-full overflow-hidden text-left rounded-2xl p-4 sm:p-5 bg-linear-to-br ${TONES[tone]} text-[#fff] shadow-lg transition-all duration-300 cursor-pointer hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none ${
      selected ? "ring-2 ring-inset ring-[#fff]/70 -translate-y-0.5 shadow-xl" : ""
    }`}
  >
    {/* Decorative light shapes */}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -right-8 -top-12 w-32 h-32 rounded-full bg-[#fff]/10 transition-transform duration-500 group-hover:scale-110"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute right-10 -bottom-16 w-28 h-28 rounded-full bg-[#fff]/[0.07]"
    />

    <span className="relative flex items-start justify-between gap-2">
      <span className="min-w-0">
        <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#fff]/80 truncate">
          {label}
        </span>
        <span className="block mt-1.5 text-2xl sm:text-[28px] font-extrabold leading-none tabular-nums">
          {value}
        </span>
      </span>
      <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#fff]/20 ring-1 ring-[#fff]/25 flex items-center justify-center shrink-0">
        <Icon size={18} />
      </span>
    </span>

    <span className="relative mt-3 flex items-center justify-between gap-2 min-h-5">
      <span className="text-[11px] sm:text-xs font-medium text-[#fff]/85 truncate">{sub}</span>
      {extra ??
        (selected && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#fff]/25 px-2 py-0.5 text-[10px] font-bold">
            <FiCheck size={10} />
            <span className="hidden sm:inline">Showing</span>
          </span>
        ))}
    </span>
  </button>
);

const CardsSkeleton = () => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
    {[0, 1, 2, 3].map((i) => (
      <div
        key={i}
        className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#111827] p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-2">
            <div className="skel h-2.5 w-16 rounded" />
            <div className="skel h-6 w-12 rounded" />
          </div>
          <div className="skel w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0" />
        </div>
        <div className="skel h-2.5 w-24 rounded mt-3.5" />
      </div>
    ))}
  </div>
);

/**
 * Summary cards above the user filters. Counts follow search / department / location;
 * Active, Relieved and Total double as the status filter, and the Departments card
 * opens a per-department breakdown that filters the table on click.
 */
const UserStatsCards = ({
  stats,
  loading,
  refreshing,
  status,
  onStatusChange,
  filterDept,
  onDeptChange,
}) => {
  const [deptMenuOpen, setDeptMenuOpen] = useState(false);
  const deptWrapRef = useRef(null);

  useEffect(() => {
    if (!deptMenuOpen) return;
    const close = (e) => {
      if (deptWrapRef.current && !deptWrapRef.current.contains(e.target)) setDeptMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setDeptMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [deptMenuOpen]);

  // Departments that have users in the selected status
  const deptRows = useMemo(() => {
    const key = status === "relieved" ? "relieved" : status === "all" ? "total" : "active";
    return (stats?.departments || [])
      .map((d) => ({ name: d.name, count: d[key] || 0 }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [stats, status]);

  // Skeleton only while the first load runs — a failed load (or a server without stats) hides the cards
  if (!stats) return loading ? <CardsSkeleton /> : null;

  const { total = 0, active = 0, relieved = 0 } = stats;
  const statusWord = status === "relieved" ? "relieved" : status === "all" ? "" : "active";
  const deptSub = filterDept
    ? filterDept
    : deptRows[0]
      ? `Top: ${deptRows[0].name} (${deptRows[0].count})`
      : "No departments";

  return (
    <div
      className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-4 transition-opacity duration-200 ${
        refreshing ? "opacity-60" : "opacity-100"
      }`}
    >
      <StatCard
        label="Total Users"
        value={total}
        sub={`${active} active · ${relieved} relieved`}
        Icon={FiUsers}
        tone="blue"
        selected={status === "all"}
        onClick={() => onStatusChange("all")}
        title="Show all users"
      />

      <div ref={deptWrapRef} className="relative">
        <StatCard
          label="Departments"
          value={deptRows.length}
          sub={deptSub}
          Icon={FiGrid}
          tone="violet"
          selected={Boolean(filterDept) || deptMenuOpen}
          onClick={() => setDeptMenuOpen((o) => !o)}
          title="Department breakdown"
          extra={
            <span className="shrink-0 w-6 h-6 rounded-full bg-[#fff]/20 flex items-center justify-center">
              <FiChevronDown
                size={14}
                className={`transition-transform duration-200 ${deptMenuOpen ? "rotate-180" : ""}`}
              />
            </span>
          }
        />

        {deptMenuOpen && (
          <div className="absolute right-0 top-full mt-2 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] shadow-xl overflow-hidden">
            <div className="px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-white/5">
              {statusWord ? `${statusWord} users by department` : "Users by department"}
            </div>
            <div className="max-h-72 overflow-y-auto py-1">
              {filterDept && (
                <button
                  type="button"
                  onClick={() => {
                    onDeptChange("");
                    setDeptMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  All Departments
                </button>
              )}
              {deptRows.length === 0 ? (
                <p className="px-3.5 py-3 text-xs text-slate-400">No departments in this view</p>
              ) : (
                deptRows.map((d) => {
                  const isCurrent = d.name === filterDept;
                  return (
                    <button
                      key={d.name}
                      type="button"
                      onClick={() => {
                        onDeptChange(isCurrent ? "" : d.name);
                        setDeptMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                        isCurrent
                          ? "bg-violet-500/10 text-violet-700 dark:text-violet-300 font-bold"
                          : "text-slate-700 hover:bg-slate-50 dark:hover:bg-white/5 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isCurrent && <FiCheck size={12} className="shrink-0" />}
                        <span className="truncate">{d.name}</span>
                      </span>
                      <span className="shrink-0 min-w-6.5 text-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[11px] font-bold tabular-nums text-slate-600">
                        {d.count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      <StatCard
        label="Active Users"
        value={active}
        sub={`${percent(active, total)}% of total`}
        Icon={FiUserCheck}
        tone="emerald"
        selected={status === "active"}
        onClick={() => onStatusChange("active")}
        title="Show active users"
      />

      <StatCard
        label="Relieved Users"
        value={relieved}
        sub={`${percent(relieved, total)}% of total`}
        Icon={FiUserX}
        tone="rose"
        selected={status === "relieved"}
        onClick={() => onStatusChange("relieved")}
        title="Show relieved users"
      />
    </div>
  );
};

export default memo(UserStatsCards);
