import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiCalendar, FiChevronDown, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const pad2 = (n) => String(n).padStart(2, "0");
const toISO = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const lastDayOfMonth = (y, m) => new Date(y, m + 1, 0).getDate();

const formatShort = (iso) => {
  if (!iso) return "";
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const getDisplayLabel = (dateFrom, dateTo) => {
  if (!dateFrom && !dateTo) return "All Months";
  if (dateFrom && dateTo) {
    if (dateFrom === dateTo) return formatShort(dateFrom);
    const [y1, m1, d1] = dateFrom.split("-").map(Number);
    const [y2, m2, d2] = dateTo.split("-").map(Number);
    if (y1 === y2 && m1 === m2 && d1 === 1 && d2 === lastDayOfMonth(y1, m1 - 1)) {
      return `${MONTHS[m1 - 1]} ${y1}`;
    }
    return `${formatShort(dateFrom).slice(0, 6)} – ${formatShort(dateTo)}`;
  }
  if (dateFrom) return `From ${formatShort(dateFrom)}`;
  return `Until ${formatShort(dateTo)}`;
};

export default function CrmPeriodFilter({ dateFrom = "", dateTo = "", onChange }) {
  const rootRef = useRef(null);
  const now = new Date();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("month"); // "month" | "calendar"
  const [monthYear, setMonthYear] = useState(() =>
    dateFrom ? Number(dateFrom.slice(0, 4)) : now.getFullYear()
  );
  const [calYear, setCalYear] = useState(() =>
    dateFrom ? Number(dateFrom.slice(0, 4)) : now.getFullYear()
  );
  const [calMonth, setCalMonth] = useState(() =>
    dateFrom ? Number(dateFrom.slice(5, 7)) - 1 : now.getMonth()
  );
  const [draftStart, setDraftStart] = useState(dateFrom);
  const [draftEnd, setDraftEnd] = useState(dateTo);

  useEffect(() => {
    setDraftStart(dateFrom);
    setDraftEnd(dateTo);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("mousedown", onDocClick);
    return () => window.removeEventListener("mousedown", onDocClick);
  }, []);

  const label = useMemo(() => getDisplayLabel(dateFrom, dateTo), [dateFrom, dateTo]);
  const isFiltered = Boolean(dateFrom || dateTo);

  const applyRange = (from, to) => {
    onChange({ dateFrom: from, dateTo: to });
    setOpen(false);
  };

  const selectPreset = (preset) => {
    const t = new Date();
    const y = t.getFullYear();
    const m = t.getMonth();
    const d = t.getDate();

    if (preset === "all") return applyRange("", "");
    if (preset === "thisMonth") return applyRange(toISO(y, m, 1), toISO(y, m, lastDayOfMonth(y, m)));
    if (preset === "lastMonth") {
      const lm = m === 0 ? 11 : m - 1;
      const ly = m === 0 ? y - 1 : y;
      return applyRange(toISO(ly, lm, 1), toISO(ly, lm, lastDayOfMonth(ly, lm)));
    }
    if (preset === "today") {
      const iso = toISO(y, m, d);
      return applyRange(iso, iso);
    }
    if (preset === "last7") {
      const start = new Date(y, m, d - 6);
      return applyRange(
        toISO(start.getFullYear(), start.getMonth(), start.getDate()),
        toISO(y, m, d)
      );
    }
  };

  const selectMonth = (mIdx) => {
    applyRange(toISO(monthYear, mIdx, 1), toISO(monthYear, mIdx, lastDayOfMonth(monthYear, mIdx)));
  };

  const activeMonthKey = useMemo(() => {
    if (!dateFrom || !dateTo) return null;
    const [y1, m1, d1] = dateFrom.split("-").map(Number);
    const [y2, m2, d2] = dateTo.split("-").map(Number);
    if (y1 === y2 && m1 === m2 && d1 === 1 && d2 === lastDayOfMonth(y1, m1 - 1)) {
      return `${y1}-${m1 - 1}`;
    }
    return null;
  }, [dateFrom, dateTo]);

  const calendarDays = useMemo(() => {
    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const totalDays = lastDayOfMonth(calYear, calMonth);
    const cells = [];
    for (let i = 0; i < firstDow; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) cells.push(toISO(calYear, calMonth, d));
    return cells;
  }, [calYear, calMonth]);

  const handleDayClick = (iso) => {
    if (!draftStart || (draftStart && draftEnd && draftStart !== draftEnd)) {
      setDraftStart(iso);
      setDraftEnd(iso);
    } else if (iso < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(iso);
    } else {
      setDraftEnd(iso);
    }
  };

  const stepCalMonth = (delta) => {
    let nm = calMonth + delta;
    let ny = calYear;
    if (nm < 0) {
      nm = 11;
      ny -= 1;
    } else if (nm > 11) {
      nm = 0;
      ny += 1;
    }
    setCalMonth(nm);
    setCalYear(ny);
  };

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <div
        className={`inline-flex items-center rounded-lg border text-xs font-semibold transition-all ${
          isFiltered
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
            : "border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 cursor-pointer"
          title="Filter by Month or Calendar Date"
        >
          <FiCalendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="whitespace-nowrap">{label}</span>
          <FiChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {isFiltered && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              applyRange("", "");
            }}
            className="pr-2 pl-0.5 py-1.5 text-emerald-700/70 hover:text-rose-600 dark:text-emerald-300/70 dark:hover:text-rose-400 cursor-pointer"
            title="Reset to All Months"
          >
            <FiX className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[300px] sm:w-[320px] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1c1c1c] shadow-2xl p-3 z-50 space-y-3 text-xs">
          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5">
            {[
              ["all", "All Months"],
              ["thisMonth", "This Month"],
              ["lastMonth", "Last Month"],
              ["today", "Today"],
              ["last7", "Last 7 Days"],
            ].map(([key, text]) => (
              <button
                key={key}
                type="button"
                onClick={() => selectPreset(key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                  key === "all" && !isFiltered
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:border-emerald-400"
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-lg bg-slate-100 dark:bg-white/5 p-0.5 font-semibold text-[11px]">
            <button
              type="button"
              onClick={() => setTab("month")}
              className={`py-1.5 rounded-md transition-colors cursor-pointer ${
                tab === "month"
                  ? "bg-white dark:bg-[#2a2a2a] text-emerald-700 dark:text-emerald-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Month Picker
            </button>
            <button
              type="button"
              onClick={() => setTab("calendar")}
              className={`py-1.5 rounded-md transition-colors cursor-pointer ${
                tab === "calendar"
                  ? "bg-white dark:bg-[#2a2a2a] text-emerald-700 dark:text-emerald-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Calendar View
            </button>
          </div>

          {tab === "month" ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setMonthYear((y) => y - 1)}
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <FiChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-sm text-slate-900 dark:text-white">{monthYear}</span>
                <button
                  type="button"
                  onClick={() => setMonthYear((y) => y + 1)}
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <FiChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MONTHS.map((mName, idx) => {
                  const isActive = activeMonthKey === `${monthYear}-${idx}`;
                  return (
                    <button
                      key={mName}
                      type="button"
                      onClick={() => selectMonth(idx)}
                      className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300"
                      }`}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => stepCalMonth(-1)}
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <FiChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-xs text-slate-900 dark:text-white">
                  {MONTHS[calMonth]} {calYear}
                </span>
                <button
                  type="button"
                  onClick={() => stepCalMonth(1)}
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <FiChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {calendarDays.map((iso, i) => {
                  if (!iso) return <div key={`empty-${i}`} />;
                  const dayNum = Number(iso.slice(8, 10));
                  const isEdge = iso === draftStart || iso === draftEnd;
                  const inRange = draftStart && draftEnd && iso > draftStart && iso < draftEnd;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleDayClick(iso)}
                      className={`h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        isEdge
                          ? "bg-emerald-600 text-white"
                          : inRange
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>

              <div className="text-[10px] text-slate-400 text-center">
                Click a day for single date, or click start &amp; end for range
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => applyRange("", "")}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  All Months
                </button>
                <button
                  type="button"
                  disabled={!draftStart}
                  onClick={() => applyRange(draftStart, draftEnd || draftStart)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-40"
                >
                  Apply Date
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
