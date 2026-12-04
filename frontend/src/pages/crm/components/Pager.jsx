import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { pageList } from "./crmUi";

// Table footer: "Showing 1–10 of 232 leads" + compact page buttons.
const Pager = ({ page, totalPages, total, start, end, noun = "items", onPage }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
    <span>
      Showing{" "}
      <b className="text-slate-700 dark:text-slate-200">
        {start}–{end}
      </b>{" "}
      of <b className="text-slate-700 dark:text-slate-200">{total}</b> {noun}
    </span>
    {totalPages > 1 && (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(Math.max(1, page - 1))}
          title="Previous page"
          className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <FiChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="sm:hidden px-2.5 py-1 rounded-md bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
          {page} / {totalPages}
        </span>
        <div className="hidden sm:flex items-center gap-1">
          {pageList(page, totalPages).map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onPage(n)}
                className={`min-w-6 h-6 px-1.5 rounded-md text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                  n === page
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                }`}
              >
                {n}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPage(Math.min(totalPages, page + 1))}
          title="Next page"
          className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <FiChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    )}
  </div>
);

export default Pager;
