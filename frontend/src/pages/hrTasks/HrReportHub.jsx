import { useState } from "react";
import HrDailyReport from "./HrDailyReport";
import HrPeriodReport from "./HrPeriodReport";

const VIEWS = [
  { id: "daily", label: "Daily" },
  { id: "period", label: "Monthly & Quarterly" },
];

// HR Report tab: the daily day-reports plus the submitted Monthly & Quarterly checklists
const HrReportHub = () => {
  const [view, setView] = useState("daily");

  return (
    <div>
      <div className="px-3 sm:px-5 pt-3 max-w-5xl mx-auto">
        <div role="tablist" aria-label="Report type" className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#111927] border border-slate-200/80 dark:border-white/10">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setView(v.id)}
              className={`px-3 py-1 rounded-md text-[11.5px] font-bold cursor-pointer transition-colors ${
                view === v.id
                  ? "bg-white dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
      {view === "daily" ? (
        <HrDailyReport />
      ) : (
        <div className="p-3 sm:p-5 max-w-5xl mx-auto">
          <HrPeriodReport />
        </div>
      )}
    </div>
  );
};

export default HrReportHub;
