import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiChevronDown, FiSearch, FiCheck } from "react-icons/fi";

/**
 * Themed dropdown rendered in a portal (never clipped by modals/tables).
 * options: [{ value, label, sub?, dot?, icon?, iconClass?, count? }]
 *   icon: a react-icons component shown instead of the dot; iconClass tints it (not in pill mode,
 *   where the icon inherits the pill's text colour).
 * Pass onSearch for server-side search (options are then not filtered locally).
 */
const CustomSelect = ({
  onSearch,
  emptyText = "No results",
  invalid = false,
  disabled = false,
  value,
  onChange,
  options,
  placeholder = "Select…",
  searchable = false,
  compact = false,
  dense = false,
  pill = false,
  className = "",
  icon: LeadIcon,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState(null);
  const [hi, setHi] = useState(0);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const selected = options.find((o) => o.value === value);
  const SelectedIcon = selected?.icon;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (onSearch) return options;
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query, onSearch]);

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const menuH = Math.min(280, 56 + options.length * 36);
    const below = window.innerHeight - r.bottom;
    const up = below < menuH + 12 && r.top > below;
    setPos({
      left: r.left,
      width: Math.max(r.width, compact || pill ? 170 : 0),
      top: up ? undefined : r.bottom + 6,
      bottom: up ? window.innerHeight - r.top + 6 : undefined,
      maxH: Math.max(160, (up ? r.top : below) - 20),
    });
  }, [options.length, compact, pill]);

  const openMenu = () => {
    place();
    setQuery("");
    setHi(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      place();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place]);

  const pick = (opt) => {
    onChange(opt.value);
    setOpen(false);
    btnRef.current?.focus();
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (["ArrowDown", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[hi]) pick(filtered[hi]);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={
          pill
            ? `inline-flex items-center gap-1 text-left rounded-full border pl-2 pr-1.5 py-0.5 text-[10px] font-semibold transition-all cursor-pointer focus:outline-none ${
                open ? "ring-4 ring-emerald-500/10" : "hover:brightness-95"
              } ${className}`
            : `w-full flex items-center gap-2 text-left rounded-lg border bg-white dark:bg-[#1f1f1f] transition-all cursor-pointer focus:outline-none ${
                dense ? "px-2.5 py-1 text-[10px]" : compact ? "px-3 py-2 text-xs" : "px-3 py-2.5 text-xs"
              } ${
                open
                  ? "border-emerald-500 ring-4 ring-emerald-500/10"
                  : invalid
                    ? "border-rose-400 ring-4 ring-rose-500/10"
                    : "border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20"
              } ${disabled ? "opacity-60 cursor-not-allowed" : ""} ${className}`
        }
      >
        {/* The selected option's own icon replaces the generic leading icon */}
        {SelectedIcon ? (
          <SelectedIcon
            className={`shrink-0 ${pill ? "w-3 h-3" : `w-3.5 h-3.5 ${selected.iconClass || "text-slate-400"}`}`}
          />
        ) : (
          LeadIcon && <LeadIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
        {!SelectedIcon && selected?.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${selected.dot}`} />}
        <span
          className={`truncate ${pill ? "" : "flex-1"} ${
            pill
              ? ""
              : selected && selected.value !== ""
                ? "text-slate-900 dark:text-white font-medium"
                : "text-slate-400"
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        {selected?.count != null && (
          <span className="px-1.5 min-w-4.5 text-center rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300 shrink-0">
            {selected.count}
          </span>
        )}
        <FiChevronDown
          className={`shrink-0 transition-transform ${pill ? "w-3 h-3 opacity-60" : "w-3.5 h-3.5 text-slate-400"} ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              left: pos.left,
              width: pos.width,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: pos.maxH,
              zIndex: 9999,
            }}
            className="flex flex-col rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1c] shadow-2xl shadow-slate-900/15 overflow-hidden animate-[fadeIn_.12s_ease-out]"
          >
            {searchable && (
              <div className="p-2 border-b border-slate-100 dark:border-white/10">
                <div className="relative">
                  <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 z-10" />
                  <input
                    autoFocus
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setHi(0);
                      onSearch?.(e.target.value);
                    }}
                    onKeyDown={onKeyDown}
                    placeholder="Search…"
                    // The global `input { padding }` rule in index.css beats plain utilities, hence the `!`s;
                    // lead-field gives the themed white box + emerald focus ring used across CRM inputs.
                    className="lead-field w-full pl-8! pr-2.5! py-1.5! text-xs! rounded-lg! focus:outline-none text-slate-800 dark:text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}
            <div className="overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">{emptyText}</div>
              ) : (
                filtered.map((opt, i) => {
                  const isSel = opt.value === value;
                  return (
                    <button
                      key={opt.value || "__empty"}
                      type="button"
                      onMouseEnter={() => setHi(i)}
                      onClick={() => pick(opt)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                        i === hi ? "bg-slate-100 dark:bg-white/10" : ""
                      } ${
                        isSel
                          ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                          : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {opt.icon ? (
                        <opt.icon className={`w-3.5 h-3.5 shrink-0 ${opt.iconClass || "text-slate-400"}`} />
                      ) : (
                        opt.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dot}`} />
                      )}
                      <span className="flex-1 min-w-0">
                        <span className="block truncate">{opt.label}</span>
                        {opt.sub && (
                          <span className="block truncate text-[11px] font-normal text-slate-400">
                            {opt.sub}
                          </span>
                        )}
                      </span>
                      {opt.count != null && (
                        <span className="px-1.5 min-w-5 text-center rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300 shrink-0">
                          {opt.count}
                        </span>
                      )}
                      {isSel && <FiCheck className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default CustomSelect;
