import React from "react";
import { Link } from "react-router-dom";
import { FiInbox } from "react-icons/fi";
import { useSeoEmbed } from "./seoEmbed";
import { Drawer } from "./seoDrawer";
import { GuideButton } from "./SeoGuide";

export { Drawer, GuideButton };

// ───────────────────────── Design tokens ─────────────────────────
// One place for the SEO module's look: emerald/teal brand accent, soft tinted surfaces, rounded-2xl cards,
// generous type. Every SEO page builds on these, so changing them restyles the whole module.

const TONES = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-white/10 dark:text-slate-300 dark:ring-white/15",
};

const VALUE_TONE = {
  // project status
  Draft: "slate", Onboarding: "blue", Active: "green", "On Hold": "amber", Completed: "green", Cancelled: "slate",
  // health
  "On Track": "green", "Needs Attention": "amber", "At Risk": "red",
  // task status
  "Not Started": "slate", "In Progress": "blue", "In Review": "violet", Blocked: "red", Correction: "amber", Rejected: "red", Pending: "slate",
  // priority
  Low: "slate", Medium: "blue", High: "amber", "Top High": "red", Urgent: "red",
  // issues
  Critical: "red", Detected: "slate", Assigned: "blue", Fixed: "violet", Verified: "green",
  // goals / reports / keywords
  Achieved: "green", Missed: "red", "Changes Requested": "amber", Approved: "green", Up: "green", Down: "red",
};

export const Badge = ({ value, tone, children }) => {
  const urgent = value === "Urgent" && !tone;
  return (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ring-inset ${TONES[tone || VALUE_TONE[value] || "slate"]} ${urgent ? "animate-pulse motion-reduce:animate-none" : ""}`}>
    <span className={`h-1.5 w-1.5 rounded-full bg-current ${urgent ? "" : "opacity-60"}`} aria-hidden="true" />
    {children || value}
  </span>
  );
};

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const inputCls =
  "w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-800 dark:text-slate-100 placeholder-slate-400 shadow-sm transition focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 disabled:opacity-60 disabled:bg-slate-50 dark:disabled:bg-white/5";

// Surfaces
export const cardCls =
  "rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.22)]";

export const Field = ({ label, required, hint, children, full }) => (
  <label className={`block ${full ? "col-span-2" : ""}`}>
    <span className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
      {label}
      {required && <span className="text-rose-500"> *</span>}
    </span>
    {children}
    {hint && <span className="block text-xs text-slate-400 mt-1.5 leading-relaxed">{hint}</span>}
  </label>
);

export const Avatar = ({ user, size = 24 }) => {
  if (!user) return <span className="text-slate-400 text-xs italic">Unassigned</span>;
  const img = user.profile?.profileImage;
  const initials = (user.name || "?").split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className="inline-flex items-center gap-2">
      {img ? (
        <img src={img} alt="" style={{ width: size, height: size }} className="rounded-full object-cover ring-2 ring-white dark:ring-[#161616]" />
      ) : (
        <span
          style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) }}
          className="rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#161616] shrink-0"
        >
          {initials}
        </span>
      )}
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{user.name}</span>
    </span>
  );
};

// Right-side drawer is defined in ./seoDrawer and re-exported above.

export const PrimaryBtn = ({ className = "", ...p }) => (
  <button
    {...p}
    className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 shadow-md shadow-emerald-600/25 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30 ${className}`}
  />
);
export const GhostBtn = ({ className = "", ...p }) => (
  <button
    {...p}
    className={`px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 hover:border-slate-300 dark:hover:bg-white/10 active:translate-y-px disabled:opacity-50 transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${className}`}
  />
);

// Page frame: a branded header band (icon, title, actions), then the content. Inside a project workspace tab
// the workspace already has its own header, so only the actions and content are drawn.
export const PageShell = ({ title, subtitle, actions, icon: Icon, guide, compact = false, children }) => {
  const embed = useSeoEmbed();
  const guideBtn = guide ? <GuideButton guide={guide} /> : null;
  if (embed) {
    return (
      <div className={compact ? "space-y-3.5" : "space-y-5"}>
        {(actions || guideBtn) && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {actions}
            {guideBtn}
          </div>
        )}
        {children}
      </div>
    );
  }
  return (
    <div className={`${compact ? "p-3 md:p-4 lg:p-5 space-y-4" : "p-4 md:p-6 lg:p-8 space-y-6"} max-w-[1680px] mx-auto`}>
      <header className={`relative overflow-hidden border border-emerald-100/80 dark:border-white/10 bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-emerald-500/10 dark:via-[#161616] dark:to-sky-500/5 shadow-sm ${compact ? "rounded-2xl px-4 py-3.5" : "rounded-3xl px-5 py-5 md:px-7 md:py-6"}`}>
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/25 blur-3xl dark:bg-emerald-500/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-10 -bottom-24 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/5" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className={`flex items-center min-w-0 ${compact ? "gap-3" : "gap-4"}`}>
            {Icon && (
              <span className={`shrink-0 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center ${compact ? "h-9 w-9 rounded-xl" : "h-12 w-12 md:h-14 md:w-14 rounded-2xl"}`}>
                <Icon size={compact ? 18 : 24} />
              </span>
            )}
            <div className="min-w-0">
              <p className={`font-bold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400 ${compact ? "text-[10px]" : "text-xs"}`}>SEO workspace</p>
              <h1 className={`font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white ${compact ? "text-lg md:text-xl" : "text-2xl md:text-3xl"}`}>{title}</h1>
              {subtitle && <p className={`text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed ${compact ? "text-xs mt-0.5" : "text-sm md:text-[15px] mt-1"}`}>{subtitle}</p>}
            </div>
          </div>
          {(actions || guideBtn) && (
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              {guideBtn}
            </div>
          )}
        </div>
      </header>
      {children}
    </div>
  );
};

export const Empty = ({ children, icon: Icon = FiInbox, compact = false }) => (
  <div className={`${compact ? "py-7 px-4" : "py-16 px-6"} text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02]`}>
    <span className={`mx-auto ${compact ? "mb-2 h-9 w-9 rounded-xl" : "mb-3 h-12 w-12 rounded-2xl"} bg-white dark:bg-white/10 shadow-sm ring-1 ring-slate-200 dark:ring-white/10 flex items-center justify-center text-slate-400`}>
      <Icon size={compact ? 17 : 22} />
    </span>
    <div className={`${compact ? "text-xs md:text-[13px]" : "text-sm md:text-[15px]"} text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed`}>{children}</div>
  </div>
);

// ───────────────────────── Tables ─────────────────────────
export const tableWrap =
  "overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.22)] [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-emerald-50/40 dark:[&_tbody_tr:hover]:bg-white/[0.04]";
export const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/90 dark:bg-white/[0.04] whitespace-nowrap";
export const td = "px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200 border-t border-slate-100 dark:border-white/5";

// ───────────────────────── Cards, stats, headings, tabs ─────────────────────────
const STAT_TONES = {
  emerald: { wrap: "from-emerald-50 via-white to-white border-emerald-200/70 dark:from-emerald-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-emerald-500/20", chip: "from-emerald-500 to-teal-600 shadow-emerald-500/30", bar: "bg-emerald-500" },
  teal: { wrap: "from-teal-50 via-white to-white border-teal-200/70 dark:from-teal-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-teal-500/20", chip: "from-teal-500 to-cyan-600 shadow-teal-500/30", bar: "bg-teal-500" },
  blue: { wrap: "from-sky-50 via-white to-white border-sky-200/70 dark:from-sky-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-sky-500/20", chip: "from-sky-500 to-blue-600 shadow-sky-500/30", bar: "bg-sky-500" },
  violet: { wrap: "from-violet-50 via-white to-white border-violet-200/70 dark:from-violet-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-violet-500/20", chip: "from-violet-500 to-indigo-600 shadow-violet-500/30", bar: "bg-violet-500" },
  amber: { wrap: "from-amber-50 via-white to-white border-amber-200/70 dark:from-amber-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-amber-500/20", chip: "from-amber-400 to-orange-500 shadow-amber-500/30", bar: "bg-amber-500" },
  rose: { wrap: "from-rose-50 via-white to-white border-rose-200/70 dark:from-rose-500/15 dark:via-[#161616] dark:to-[#161616] dark:border-rose-500/20", chip: "from-rose-500 to-pink-600 shadow-rose-500/30", bar: "bg-rose-500" },
  slate: { wrap: "from-slate-50 via-white to-white border-slate-200/80 dark:from-white/[0.06] dark:via-[#161616] dark:to-[#161616] dark:border-white/10", chip: "from-slate-500 to-slate-700 shadow-slate-500/30", bar: "bg-slate-500" },
};

// A KPI tile: tinted surface, coloured icon chip, big number. `danger` turns it red while the value is above 0.
export const StatCard = ({ label, value, icon: Icon, tone = "slate", to, hint, danger, compact = false, children }) => {
  const t = STAT_TONES[danger && Number(value) > 0 ? "rose" : tone] || STAT_TONES.slate;
  const body = (
    <div className={`relative h-full overflow-hidden border bg-gradient-to-br ${t.wrap} ${compact ? "rounded-xl p-3" : "rounded-2xl p-4 md:p-5"} shadow-sm transition-all duration-200 ${to ? "hover:-translate-y-0.5 hover:shadow-lg" : ""}`}>
      <div className={`flex items-start justify-between ${compact ? "gap-2" : "gap-3"}`}>
        <div className="min-w-0">
          <div className={`${compact ? "text-[11px]" : "text-[13px]"} font-semibold text-slate-600 dark:text-slate-300 leading-snug`}>{label}</div>
          <div className={`${compact ? "mt-1 text-xl" : "mt-2 text-3xl"} font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white`}>{value}</div>
          {hint && <div className={`${compact ? "mt-0.5 text-[11px]" : "mt-1 text-xs"} text-slate-500 dark:text-slate-400`}>{hint}</div>}
        </div>
        {Icon && (
          <span className={`shrink-0 ${compact ? "h-8 w-8 rounded-lg" : "h-11 w-11 rounded-xl"} bg-gradient-to-br text-white shadow-md flex items-center justify-center ${t.chip}`}>
            <Icon size={compact ? 15 : 19} />
          </span>
        )}
      </div>
      {children}
    </div>
  );
  return to ? <Link to={to} className={`block h-full ${compact ? "rounded-xl" : "rounded-2xl"} focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30`}>{body}</Link> : body;
};

// Section heading with an optional icon chip, count pill and right-hand action
export const SectionTitle = ({ icon: Icon, title, count, hint, action, compact = false }) => (
  <div className="flex flex-wrap items-end justify-between gap-2">
    <div className={`flex items-center min-w-0 ${compact ? "gap-2" : "gap-3"}`}>
      {Icon && <span className={`shrink-0 ${compact ? "h-7 w-7 rounded-lg" : "h-9 w-9 rounded-xl"} bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center`}><Icon size={compact ? 14 : 17} /></span>}
      <div className="min-w-0">
        <h2 className={`${compact ? "text-sm md:text-[15px]" : "text-base md:text-lg"} font-bold tracking-tight text-slate-900 dark:text-white leading-tight`}>
          {title}
          {count != null && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] font-bold text-slate-600 dark:text-slate-300">{count}</span>}
        </h2>
        {hint && <p className={`${compact ? "text-[11px]" : "text-xs md:text-[13px]"} text-slate-500 dark:text-slate-400 mt-0.5`}>{hint}</p>}
      </div>
    </div>
    {action}
  </div>
);

// Content card with an optional header. padded={false} lets a table sit flush against the edges.
export const Card = ({ title, subtitle, icon: Icon, action, children, padded = true, className = "" }) => (
  <section className={`${cardCls} ${className}`}>
    {(title || action) && (
      <div className={`flex items-center justify-between gap-3 px-5 pt-4 ${padded ? "pb-1" : "pb-3 border-b border-slate-100 dark:border-white/5"}`}>
        <div className="flex items-center gap-3 min-w-0">
          {Icon && <span className="shrink-0 h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center"><Icon size={15} /></span>}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
    )}
    <div className={padded ? "px-5 pb-5 pt-3 space-y-3" : ""}>{children}</div>
  </section>
);

// Underline tabs (also exported as a class helper so route-based tab bars can look identical)
export const tabCls = (active) =>
  `relative px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 rounded-t-lg ${
    active ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
  }`;
export const TabUnderline = ({ active }) => (active ? <span className="absolute inset-x-3 -bottom-px h-[3px] rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" aria-hidden="true" /> : null);

export const Tabs = ({ tabs, value, onChange, className = "" }) => (
  <div role="tablist" className={`flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-white/10 ${className}`}>
    {tabs.map(([key, label, count]) => (
      <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)} className={tabCls(value === key)}>
        {label}
        {count != null && <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${value === key ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-white/10"}`}>{count}</span>}
        <TabUnderline active={value === key} />
      </button>
    ))}
  </div>
);

// Pill-style switcher for views / layouts
export const Segmented = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
    {options.map(([key, text, Icon]) => (
      <button
        key={key}
        type="button"
        aria-pressed={value === key}
        onClick={() => onChange(key)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
          value === key ? "bg-white dark:bg-[#242424] text-emerald-700 dark:text-emerald-300 shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        }`}
      >
        {Icon && <Icon size={14} />}{text}
      </button>
    ))}
  </div>
);

// Toolbar surface for filters
export const Toolbar = ({ children, className = "" }) => (
  <div className={`flex flex-wrap items-center gap-2.5 p-3 ${cardCls} ${className}`}>{children}</div>
);
