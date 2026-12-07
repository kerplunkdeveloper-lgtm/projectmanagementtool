import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiChevronDown, FiCheck, FiX, FiPlus } from "react-icons/fi";

// `base` plus a typed custom value (or the existing option it matches, any case), in option order
const addTyped = (allOptions, base, typed) => {
  const name = String(typed || "").trim().replace(/\s+/g, " ");
  if (!name) return { next: base, added: null };
  const existing = allOptions.find((o) => o.toLowerCase() === name.toLowerCase());
  const val = existing || name;
  const opts = existing ? allOptions : [...allOptions, name];
  const merged = base.includes(val) ? base : [...base, val];
  return { next: opts.filter((o) => merged.includes(o)), added: existing ? null : name };
};

/**
 * Themed multi-select (checkbox list) rendered in a portal, matching CustomSelect.
 * value: string[] · options: string[] · onChange(string[])
 * commitOnClose: call onChange once when the menu closes (table cells: one save per edit)
 * compact: small trigger for table rows (every selected value as a small chip)
 * allowCustom: adds a "Custom" row at the end of the menu to type and select a new value
 */
const MultiSelect = ({
  value = [],
  options,
  onChange,
  placeholder = "Select…",
  icon: LeadIcon,
  iconClass = "text-slate-400",
  compact = false,
  commitOnClose = false,
  allowCustom = false,
  customPlaceholder = "Type a custom value",
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [draft, setDraft] = useState(value);
  const [extra, setExtra] = useState([]); // custom values typed while the menu is open
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState("");
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const current = commitOnClose && open ? draft : value;
  // Saved values that are no longer in the option list (and custom ones just typed) stay visible and removable
  const allOptions = useMemo(
    () => [...new Set([...options, ...value, ...current, ...extra].filter(Boolean))],
    [options, value, current, extra]
  );

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const menuH = Math.min(320, 56 + allOptions.length * 34 + (allowCustom ? 44 : 0));
    const below = window.innerHeight - r.bottom;
    const up = below < menuH + 12 && r.top > below;
    setPos({
      left: r.left,
      width: Math.max(r.width, 220),
      top: up ? undefined : r.bottom + 6,
      bottom: up ? window.innerHeight - r.top + 6 : undefined,
      maxH: Math.max(160, (up ? r.top : below) - 20),
    });
  }, [allOptions.length, allowCustom]);

  // Closing (Done / click outside) also keeps a custom value that was typed but not yet added; Esc drops it
  const close = useCallback(
    (keepTyped = true) => {
      setOpen(false);
      const pending = keepTyped && allowCustom ? customText : "";
      setCustomText("");
      setCustomOpen(false);
      if (commitOnClose) {
        const final = addTyped(allOptions, draft, pending).next;
        const changed = final.length !== value.length || final.some((v) => !value.includes(v));
        if (changed) onChange(final);
      } else if (pending.trim()) {
        onChange(addTyped(allOptions, value, pending).next);
      }
    },
    [allowCustom, customText, commitOnClose, allOptions, draft, value, onChange]
  );

  const openMenu = () => {
    setDraft(value);
    setExtra([]);
    setCustomOpen(false);
    setCustomText("");
    place();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(false);
      }
    };
    const onScroll = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      place();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place, close]);

  const toggle = (opt) => {
    const next = current.includes(opt) ? current.filter((v) => v !== opt) : [...current, opt];
    // Keep the option-list order so the saved array is stable
    const ordered = allOptions.filter((o) => next.includes(o));
    if (commitOnClose) setDraft(ordered);
    else onChange(ordered);
  };

  const clearAll = () => (commitOnClose ? setDraft([]) : onChange([]));

  // Select a typed value; if it matches an existing option (any case) that option is used instead
  const addCustom = () => {
    if (!customText.trim()) return;
    const { next, added } = addTyped(allOptions, current, customText);
    if (added) setExtra((e) => [...e, added]);
    if (commitOnClose) setDraft(next);
    else onChange(next);
    setCustomText("");
    setCustomOpen(false);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? close() : openMenu())}
        className={`w-full flex items-center gap-1.5 text-left rounded-lg border bg-white dark:bg-[#1f1f1f] transition-all cursor-pointer focus:outline-none ${
          compact ? "px-2.5 py-1 text-[10px] min-h-[26px]" : "px-3 py-1.5 text-xs min-h-[38px]"
        } ${
          open
            ? "border-emerald-500 ring-4 ring-emerald-500/10"
            : "border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20"
        } ${className}`}
      >
        {LeadIcon && <LeadIcon className={`w-3.5 h-3.5 shrink-0 ${current.length ? iconClass : "text-slate-400"}`} />}
        {current.length === 0 ? (
          <span className="flex-1 truncate text-slate-400">{placeholder}</span>
        ) : compact ? (
          <span className="flex-1 flex flex-wrap gap-1 py-0.5">
            {current.map((v) => (
              <span
                key={v}
                className="px-1.5 py-px rounded-md text-[10px] font-medium whitespace-nowrap bg-teal-50 text-teal-700 ring-1 ring-teal-600/15 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20"
              >
                {v}
              </span>
            ))}
          </span>
        ) : (
          <span className="flex-1 flex flex-wrap gap-1 py-0.5">
            {current.map((v) => (
              <span
                key={v}
                className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md text-[11px] font-medium bg-teal-50 text-teal-700 ring-1 ring-teal-600/15 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20"
              >
                {v}
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Remove ${v}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(v);
                  }}
                  className="p-0.5 rounded hover:bg-teal-100 dark:hover:bg-teal-500/20"
                >
                  <FiX className="w-2.5 h-2.5" />
                </span>
              </span>
            ))}
          </span>
        )}
        <FiChevronDown className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, zIndex: 9999 }}
            className="flex flex-col rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1c] shadow-2xl shadow-slate-900/15 overflow-hidden animate-[fadeIn_.12s_ease-out]"
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-white/10 text-[11px]">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                {current.length ? `${current.length} selected` : "Select one or more"}
              </span>
              {current.length > 0 && (
                <button type="button" onClick={clearAll} className="font-semibold text-rose-500 hover:text-rose-600 cursor-pointer">
                  Clear
                </button>
              )}
            </div>
            <div className="overflow-y-auto p-1.5" style={{ maxHeight: Math.min(300, pos.maxH) }}>
              {allOptions.map((opt) => {
                const on = current.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(opt)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                      on
                        ? "bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-500/10 dark:text-emerald-300"
                        : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 shrink-0 rounded border flex items-center justify-center transition-colors ${
                        on ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 dark:border-white/20"
                      }`}
                    >
                      {on && <FiCheck className="w-3 h-3" />}
                    </span>
                    <span className="flex-1 truncate">{opt}</span>
                  </button>
                );
              })}
            </div>
            {allowCustom && (
              <div className="p-1.5 border-t border-slate-100 dark:border-white/10">
                {customOpen ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      autoFocus
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault(); // don't submit the surrounding form
                          addCustom();
                        }
                      }}
                      placeholder={customPlaceholder}
                      // The global `input { padding }` rule in index.css beats plain utilities, hence the `!`s
                      className="lead-field flex-1 min-w-0 h-8! px-2.5! py-1! text-xs! rounded-lg! focus:outline-none text-slate-800 dark:text-white placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={addCustom}
                      disabled={!customText.trim()}
                      title="Add"
                      className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <FiCheck className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomOpen(false);
                        setCustomText("");
                      }}
                      title="Cancel"
                      className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <FiX className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCustomOpen(true)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                  >
                    <span className="w-4 h-4 shrink-0 rounded border border-dashed border-emerald-500 flex items-center justify-center">
                      <FiPlus className="w-3 h-3" />
                    </span>
                    Custom
                  </button>
                )}
              </div>
            )}
            {commitOnClose && (
              <div className="p-1.5 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => close()}
                  className="w-full h-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

export default MultiSelect;
