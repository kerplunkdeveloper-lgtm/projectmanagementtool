import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCalendar, FiArrowUp, FiArrowDown, FiChevronDown } from "react-icons/fi";

const toYmd = (d) => {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

const DATE_PRESETS = [
  { key: "today", label: "Today", range: () => { const t = new Date(); return [toYmd(t), toYmd(t)]; } },
  { key: "yesterday", label: "Yesterday", range: () => { const t = new Date(); t.setDate(t.getDate() - 1); return [toYmd(t), toYmd(t)]; } },
  { key: "7d", label: "Last 7 days", range: () => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 6); return [toYmd(f), toYmd(t)]; } },
  { key: "30d", label: "Last 30 days", range: () => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 29); return [toYmd(f), toYmd(t)]; } },
  { key: "thisMonth", label: "This month", range: () => { const t = new Date(); return [toYmd(new Date(t.getFullYear(), t.getMonth(), 1)), toYmd(t)]; } },
  { key: "lastMonth", label: "Last month", range: () => { const t = new Date(); return [toYmd(new Date(t.getFullYear(), t.getMonth() - 1, 1)), toYmd(new Date(t.getFullYear(), t.getMonth(), 0))]; } },
];

const fmtShort = (ymd) =>
  ymd ? new Date(`${ymd}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "";

// Date range + optional sort popover. Pass `sort` ("asc" | "desc") to show the sort switch.
const DateFilter = ({ from, to, sort, onChange }) => {
  const sortable = sort !== undefined;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const popRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, maxHeight: 480 });

  // Popover is portaled to <body> with fixed coords so the table card's overflow-hidden can't clip it.
  const place = useCallback(() => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const W = 320;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - W - 8);
    const top = r.bottom + 8;
    setPos({ top, left, maxHeight: Math.max(240, window.innerHeight - top - 12) });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  const activePreset = DATE_PRESETS.find((p) => {
    const [f, t] = p.range();
    return f === from && t === to;
  });
  const hasRange = Boolean(from || to);
  const label = !hasRange
    ? "All dates"
    : activePreset
      ? activePreset.label
      : from && to
        ? from === to ? fmtShort(from) : `${fmtShort(from)} – ${fmtShort(to)}`
        : from ? `From ${fmtShort(from)}` : `Until ${fmtShort(to)}`;

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => { place(); setOpen((o) => !o); }}
        className={`inline-flex items-center gap-1.5 h-6 pl-2 pr-1.5 rounded-full border text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
          hasRange
            ? "border-emerald-500/60 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-[#222] dark:text-slate-200"
        }`}
      >
        <FiCalendar className="w-3 h-3" />
        <span>{label}</span>
        {sortable &&
          (sort === "asc" ? <FiArrowUp className="w-3 h-3 opacity-70" /> : <FiArrowDown className="w-3 h-3 opacity-70" />)}
        <FiChevronDown className={`w-3 h-3 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        createPortal(
        <div
          ref={popRef}
          style={{ position: "fixed", top: pos.top, left: pos.left, maxHeight: pos.maxHeight }}
          className="lead-modal-card z-[60] w-[320px] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181818] shadow-2xl p-4 space-y-4"
        >
          {sortable && (
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Sort by date</p>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
              {[
                { key: "desc", label: "Newest first", icon: FiArrowDown },
                { key: "asc", label: "Oldest first", icon: FiArrowUp },
              ].map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => onChange({ sort: o.key })}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    sort === o.key
                      ? "bg-white text-emerald-700 shadow-sm dark:bg-white/15 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <o.icon className="w-3.5 h-3.5" />
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          )}

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Quick range</p>
            <div className="flex flex-wrap gap-1.5">
              {DATE_PRESETS.map((p) => {
                const on = activePreset?.key === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      const [f, t] = p.range();
                      onChange({ from: f, to: t });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      on
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Custom range</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => onChange({ from: e.target.value })}
                  className="lead-field w-full px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => onChange({ to: e.target.value })}
                  className="lead-field w-full px-2.5 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={!hasRange}
              onClick={() => onChange({ from: "", to: "" })}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40 disabled:hover:text-slate-500 cursor-pointer"
            >
              Clear dates
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default DateFilter;
