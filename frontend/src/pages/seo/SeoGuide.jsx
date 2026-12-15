import React, { useState } from "react";
import {
  FiAlertTriangle, FiBookOpen, FiBriefcase, FiCalendar, FiCheckCircle, FiCheckSquare, FiClipboard,
  FiFileText, FiFolder, FiGrid, FiHelpCircle, FiInfo, FiKey, FiLayers, FiLink, FiMapPin, FiTarget,
  FiTrendingUp, FiUsers,
} from "react-icons/fi";
import { Drawer } from "./seoDrawer";
import { GUIDES, hasGuide } from "./seoGuides";

const ICONS = {
  grid: FiGrid,
  folder: FiFolder,
  briefcase: FiBriefcase,
  check: FiCheckSquare,
  clipboard: FiClipboard,
  calendar: FiCalendar,
  alert: FiAlertTriangle,
  key: FiKey,
  target: FiTarget,
  link: FiLink,
  file: FiFileText,
  trend: FiTrendingUp,
  layers: FiLayers,
};

const SectionLabel = ({ icon: Icon, children }) => (
  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
    {Icon && <Icon size={14} className="text-emerald-600 dark:text-emerald-400" />}
    {children}
  </h3>
);

// `content` lets another module show its own guide in the same design
export const GuideButton = ({ guide, content, className = "" }) => {
  const [open, setOpen] = useState(false);
  if (!content && !hasGuide(guide)) return null;
  const g = content || GUIDES[guide];
  const Icon = ICONS[g.icon] || FiBookOpen;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-emerald-50/70 hover:border-emerald-300 hover:text-emerald-700 dark:hover:bg-emerald-500/10 dark:hover:border-emerald-500/30 dark:hover:text-emerald-300 active:translate-y-px transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${className}`}
      >
        <FiBookOpen size={15} className="text-emerald-600 dark:text-emerald-400" />
        Guide
      </button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width="max-w-2xl"
        title={
          <span className="inline-flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Icon size={17} />
            </span>
            <span>{g.title} — Guide</span>
          </span>
        }
        subtitle={g.summary}
      >
        <div className="space-y-6">
          {g.who?.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel icon={FiUsers}>Who uses this</SectionLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {g.who.map(([role, desc]) => (
                  <div
                    key={role}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-3.5 py-3"
                  >
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{role}</div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {g.steps?.length > 0 && (
            <section className="space-y-3">
              <SectionLabel icon={FiCheckCircle}>Step by step</SectionLabel>
              <ol className="space-y-3">
                {g.steps.map((s, idx) => (
                  <li
                    key={s.title}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] p-4 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 h-6 w-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{s.title}</h4>
                          {s.where && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                              <FiMapPin size={11} />
                              {s.where}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{s.text}</p>
                        {s.points?.length > 0 && (
                          <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-300 pt-1">
                            {s.points.map((pt) => (
                              <li key={pt}>{pt}</li>
                            ))}
                          </ul>
                        )}
                        {s.tip && (
                          <div className="mt-2 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                            <span className="font-bold">Tip: </span>
                            {s.tip}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {g.tips?.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel icon={FiInfo}>Good to know</SectionLabel>
              <ul className="rounded-2xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-500/10 p-4 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {g.tips.map((t) => (
                  <li key={t} className="flex items-start gap-2 leading-relaxed">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {g.terms?.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel icon={FiBookOpen}>Terms used here</SectionLabel>
              <dl className="divide-y divide-slate-100 dark:divide-white/5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] overflow-hidden">
                {g.terms.map(([word, meaning]) => (
                  <div key={word} className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3">
                    <dt className="text-sm font-bold text-slate-800 dark:text-slate-100">{word}</dt>
                    <dd className="sm:col-span-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{meaning}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {g.faq?.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel icon={FiHelpCircle}>Common questions</SectionLabel>
              <div className="space-y-2.5">
                {g.faq.map(([q, a]) => (
                  <div
                    key={q}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3 space-y-1"
                  >
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{q}</div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </Drawer>
    </>
  );
};

export default GuideButton;
