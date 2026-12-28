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

// A slim glossy tube: icon, count, then what is being counted
const StatCard = ({ label, value, sub, Icon, tone, selected, onClick, title, extra }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    title={title}
    className={`group relative w-full h-12 flex items-center gap-2 sm:gap-2.5 overflow-hidden text-left rounded-full pl-1.5 pr-2.5 bg-linear-to-r ${TONES[tone]} text-[#fff] shadow-md inset-shadow-[0_-4px_8px_rgb(0_0_0/0.2)] transition-all duration-300 cursor-pointer hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fff] ${
      selected ? "ring-2 ring-inset ring-[#fff]/70" : ""
    }`}
  >
    {/* Light along the top of the tube */}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-5 top-0.5 h-2.5 rounded-full bg-linear-to-b from-[#fff]/40 to-transparent"
    />
    <span className="relative w-9 h-9 rounded-full bg-[#fff]/20 ring-1 ring-[#fff]/30 flex items-center justify-center shrink-0">
      <Icon size={16} />
    </span>
    <span className="relative text-xl font-extrabold leading-none tabular-nums shrink-0">{value}</span>
    <span className="relative min-w-0 flex-1 leading-tight">
      <span className="block text-[10px] font-bold uppercase tracking-wider truncate">{label}</span>
      <span className="block text-[11px] font-medium text-[#fff]/80 truncate">{sub}</span>
    </span>
    {extra ??
      (selected && (
        <span className="relative shrink-0 w-6 h-6 rounded-full bg-[#fff]/25 hidden sm:flex items-center justify-center">
          <FiCheck size={12} />
        </span>
      ))}
  </button>
);

const CardsSkeleton = () => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
    {[0, 1, 2, 3].map((i) => (
      <div
        key={i}
        className="h-12 flex items-center gap-2.5 rounded-full border border-slate-200 dark:border-white/5 bg-white dark:bg-[#111827] pl-1.5 pr-4"
      >
        <div className="skel w-9 h-9 rounded-full shrink-0" />
        <div className="skel h-5 w-7 rounded shrink-0" />
        <div className="skel h-2.5 w-20 rounded" />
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
            <span className="relative shrink-0 w-6 h-6 rounded-full bg-[#fff]/20 flex items-center justify-center">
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
