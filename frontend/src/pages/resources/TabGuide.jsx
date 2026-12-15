import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { FiBookOpen, FiChevronRight, FiInfo } from "react-icons/fi";
import { Drawer } from "../seo/seoDrawer";
import { GUIDES } from "./resourceGuide";

// Full class names, so Tailwind can find them
const COLORS = {
  violet: { hero: "from-violet-500 to-purple-600", soft: "bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/25", icon: "bg-violet-500" },
  blue: { hero: "from-blue-500 to-indigo-600", soft: "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/25", icon: "bg-blue-500" },
  emerald: { hero: "from-emerald-500 to-teal-600", soft: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25", icon: "bg-emerald-500" },
  amber: { hero: "from-amber-500 to-orange-600", soft: "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25", icon: "bg-amber-500" },
  teal: { hero: "from-teal-500 to-cyan-600", soft: "bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/25", icon: "bg-teal-500" },
  indigo: { hero: "from-indigo-500 to-blue-600", soft: "bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/25", icon: "bg-indigo-500" },
  rose: { hero: "from-rose-500 to-pink-600", soft: "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25", icon: "bg-rose-500" },
  orange: { hero: "from-orange-500 to-red-500", soft: "bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/25", icon: "bg-orange-500" },
  lime: { hero: "from-lime-600 to-green-600", soft: "bg-lime-50 dark:bg-lime-500/10 border-lime-200 dark:border-lime-500/25", icon: "bg-lime-600" },
  fuchsia: { hero: "from-fuchsia-500 to-purple-600", soft: "bg-fuchsia-50 dark:bg-fuchsia-500/10 border-fuchsia-200 dark:border-fuchsia-500/25", icon: "bg-fuchsia-500" },
  sky: { hero: "from-sky-500 to-blue-600", soft: "bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/25", icon: "bg-sky-500" },
  slate: { hero: "from-slate-600 to-slate-800", soft: "bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10", icon: "bg-slate-600" },
};
// Features take turns through these, so a page is colourful and still calm
const CYCLE = ["blue", "emerald", "amber", "violet"];

const Heading = ({ children }) => <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{children}</h3>;

const Body = ({ guide }) => {
  const still = useReducedMotion();
  const color = COLORS[guide.color];
  const appear = (i) => ({ initial: still ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.06 } });
  const Icon = guide.icon;

  return (
    <div className="space-y-4">
      {/* The picture: what the tab is, and how work moves through it */}
      <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${color.hero} p-4 text-white`}>
        <Icon size={120} className="absolute -right-4 -top-4 opacity-15" aria-hidden="true" />
        <p className="text-base font-extrabold">{guide.title}</p>
        <p className="text-xs opacity-95 max-w-sm">{guide.summary}</p>
        <ol className="mt-4 flex flex-wrap items-start gap-1">
          {guide.flow.map(([Step, label], i) => (
            <motion.li key={label} {...appear(i)} className="flex items-start gap-1">
              <span className="flex w-16 flex-col items-center gap-1 text-center">
                <span className="h-10 w-10 rounded-full bg-white text-slate-800 shadow-lg flex items-center justify-center"><Step size={17} /></span>
                <span className="text-[10px] font-semibold leading-tight">{label}</span>
              </span>
              {i < guide.flow.length - 1 && <FiChevronRight className="mt-3 opacity-70" aria-hidden="true" />}
            </motion.li>
          ))}
        </ol>
      </div>

      <section className="space-y-2">
        <Heading>What you can do here</Heading>
        <div className="grid sm:grid-cols-2 gap-2">
          {guide.features.map(([Feature, title, text], i) => {
            const tone = COLORS[CYCLE[i % CYCLE.length]];
            return (
              <motion.div key={title} {...appear(i)} className={`rounded-xl border p-3 ${tone.soft}`}>
                <span className={`h-8 w-8 rounded-lg text-white flex items-center justify-center ${tone.icon}`}><Feature size={15} /></span>
                <p className="mt-2 text-xs font-bold text-slate-900 dark:text-white">{title}</p>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{text}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <Heading>Step by step</Heading>
        <ol>
          {guide.steps.map((step, i) => (
            <motion.li key={step} {...appear(i)} className="relative flex gap-3 pb-3 last:pb-0">
              {i < guide.steps.length - 1 && <span className="absolute left-3 top-6 bottom-0 w-0.5 bg-slate-200 dark:bg-white/10" aria-hidden="true" />}
              <span className={`shrink-0 h-6 w-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center ${color.icon}`}>{i + 1}</span>
              <span className="pt-0.5 text-xs text-slate-700 dark:text-slate-200">{step}</span>
            </motion.li>
          ))}
        </ol>
      </section>

      {guide.tips.map((tip) => (
        <p key={tip} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200 ${color.soft}`}>
          <FiInfo className="mt-0.5 shrink-0" />{tip}
        </p>
      ))}
    </div>
  );
};

const Panel = ({ tabs, current, onClose }) => {
  const [chosen, setChosen] = useState(current);
  const guide = GUIDES[chosen];
  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title="Guide" subtitle="Pick a tab to learn what it does">
      <div className="flex flex-wrap gap-1.5 mb-3">
        {tabs.filter((t) => GUIDES[t.id]).map((t) => {
          const Icon = GUIDES[t.id].icon;
          const on = t.id === chosen;
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => setChosen(t.id)}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${on ? `text-white border-transparent ${COLORS[GUIDES[t.id].color].icon}` : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}>
              <Icon size={11} />{t.label}
            </button>
          );
        })}
      </div>
      {/* Employees see their own assets only, under a different tab name */}
      <Body key={chosen} guide={{ ...guide, title: tabs.find((t) => t.id === chosen)?.label || guide.title }} />
    </Drawer>
  );
};

// Floating button: opens the guide of the tab on screen
const TabGuide = ({ tabs, current }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="fixed bottom-24 right-6 z-40 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg hover:shadow-xl">
        <FiBookOpen size={15} />Guide
      </button>
      {open && <Panel tabs={tabs} current={current} onClose={() => setOpen(false)} />}
    </>
  );
};

export default TabGuide;
