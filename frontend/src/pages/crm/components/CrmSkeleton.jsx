// Shimmer skeletons for the CRM pages (Leads, Sales Pipeline, Deals, Contacts).
// Uses the global .skel shimmer from index.css; respects prefers-reduced-motion.

// Varied widths so rows don't look like a barcode
const WIDTHS = ["w-16", "w-24", "w-20", "w-28", "w-14", "w-24", "w-32", "w-12", "w-20", "w-16"];
const widthAt = (r, c) => WIDTHS[(r * 3 + c * 7) % WIDTHS.length];

const Bar = ({ className = "" }) => <div className={`skel h-2.5 rounded-full ${className}`} />;

/**
 * <tr> rows for a table body while it loads.
 * cols: number of <td>; checkbox: first cell is a checkbox; avatar: second cell shows an avatar + 2 lines;
 * actions: last cell shows icon buttons.
 */
export const TableSkeleton = ({ rows = 8, cols = 8, checkbox = false, avatar = false, actions = true }) =>
  Array.from({ length: rows }).map((_, r) => (
    <tr key={r} className="crm-skel-row" style={{ animationDelay: `${r * 45}ms` }} aria-hidden="true">
      {Array.from({ length: cols }).map((__, c) => {
        const isCheck = checkbox && c === 0;
        const isAvatar = avatar && c === (checkbox ? 1 : 0);
        const isActions = actions && c === cols - 1;
        return (
          <td key={c} className={`py-3 ${c === 0 ? "pl-3 pr-1.5" : "px-2.5"}`}>
            {isCheck ? (
              <div className="skel w-3.5 h-3.5 rounded" />
            ) : isAvatar ? (
              <div className="flex items-center gap-2.5">
                <div className="skel w-7 h-7 rounded-full shrink-0" />
                <div className="space-y-1.5">
                  <Bar className="w-24" />
                  <Bar className="w-16 h-2 skel-soft" />
                </div>
              </div>
            ) : isActions ? (
              <div className="flex justify-end gap-1.5">
                <div className="skel w-6 h-6 rounded-md" />
                <div className="skel w-6 h-6 rounded-md" />
                <div className="skel w-6 h-6 rounded-md" />
              </div>
            ) : (
              <Bar className={widthAt(r, c)} />
            )}
          </td>
        );
      })}
    </tr>
  ));

// Kanban board placeholder: column header + a few deal cards per column
export const BoardSkeleton = ({ columns = 6 }) => (
  <div className="overflow-x-auto pb-2" aria-busy="true" aria-label="Loading pipeline">
    <div className="grid gap-3 min-w-[1140px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {Array.from({ length: columns }).map((_, c) => (
        <div
          key={c}
          className="crm-skel-row rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 space-y-2.5"
          style={{ animationDelay: `${c * 60}ms` }}
        >
          <div className="flex items-center justify-between px-1 pb-1">
            <div className="flex items-center gap-2">
              <div className="skel w-2 h-2 rounded-full" />
              <Bar className="w-20" />
            </div>
            <div className="skel w-6 h-4 rounded-full" />
          </div>
          <Bar className="w-16 h-2 skel-soft mx-1" />
          {Array.from({ length: 3 - (c % 2) }).map((__, k) => (
            <div
              key={k}
              className="rounded-lg border border-slate-200/70 dark:border-white/10 bg-white dark:bg-[#181818] p-3 space-y-2.5"
            >
              <Bar className={k % 2 ? "w-28" : "w-32"} />
              <Bar className="w-20 h-2 skel-soft" />
              <div className="flex items-center justify-between pt-1">
                <Bar className="w-14" />
                <div className="skel w-6 h-6 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  </div>
);

// Activity / follow-up list inside a drawer
export const ActivitySkeleton = ({ rows = 3 }) => (
  <div className="space-y-2.5" aria-busy="true">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="crm-skel-row flex gap-3 rounded-xl border border-slate-200/70 dark:border-white/10 p-3"
        style={{ animationDelay: `${i * 60}ms` }}
      >
        <div className="skel w-8 h-8 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2 pt-0.5">
          <Bar className="w-3/5" />
          <Bar className="w-2/5 h-2 skel-soft" />
        </div>
      </div>
    ))}
  </div>
);
