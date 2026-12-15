import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  FiAlertCircle, FiBookOpen, FiCheckCircle, FiChevronDown, FiClock, FiCreditCard, FiEdit3, FiHelpCircle, FiInbox, FiPackage,
  FiPauseCircle, FiSearch, FiShoppingCart, FiSlash, FiTruck, FiUserCheck, FiXCircle, FiCalendar, FiFileText, FiSend, FiUser, FiUsers, FiShield,
} from "react-icons/fi";
import { GUIDES, COLORS } from "./resourceGuide";

// The journey of one request, in order. who = the person who moves it on, button = what they press.
const JOURNEY = [
  { s: "Submitted", icon: FiEdit3, color: "blue", who: "Employee", mean: "You raised the request. It waits for your manager.", button: "Raise a Request" },
  { s: "Under Review", icon: FiSearch, color: "indigo", who: "Manager", mean: "Your manager is checking whether you really need it.", button: "Review" },
  { s: "Requirement Approved", icon: FiUserCheck, color: "violet", who: "Manager", mean: "Manager said yes, the need is accepted. Now the price must be found.", button: "Approve requirement" },
  { s: "Costing Pending", icon: FiFileText, color: "amber", who: "Admin / Finance", mean: "Someone collects vendor prices (quotations) and the delivery date.", button: "Add quotation" },
  { s: "Awaiting Financial Approval", icon: FiCreditCard, color: "orange", who: "Finance approver", mean: "The price is ready. Money has to be approved.", button: "Send for financial approval" },
  { s: "Purchase Approved", icon: FiCheckCircle, color: "emerald", who: "Finance approver", mean: "Money is approved. Admin can now buy it.", button: "Approve purchase" },
  { s: "Purchase Scheduled", icon: FiCalendar, color: "teal", who: "Admin", mean: "Purchase, payment and delivery dates are fixed.", button: "Schedule purchase" },
  { s: "Ordered", icon: FiShoppingCart, color: "sky", who: "Admin", mean: "Order is placed with the vendor. Wait for the delivery.", button: "Mark as ordered" },
  { s: "Partially Delivered", icon: FiTruck, color: "cyan", who: "Admin", mean: "Some items arrived, some are still to come.", button: "Save delivery" },
  { s: "Delivered", icon: FiPackage, color: "lime", who: "Admin", mean: "Everything arrived. The employee must confirm it.", button: "Save delivery" },
  { s: "Acknowledged", icon: FiCheckCircle, color: "green", who: "Employee", mean: "You confirmed you got it and it is fine.", button: "Acknowledge receipt" },
  { s: "Closed", icon: FiShield, color: "slate", who: "Admin", mean: "All done. Payment and paperwork are complete.", button: "Close request" },
];

const SIDE = [
  { s: "Additional Information Required", icon: FiAlertCircle, color: "amber", mean: "Someone asked you a question. Reply, and it goes back to review." },
  { s: "On Hold", icon: FiPauseCircle, color: "orange", mean: "Paused for now, for a reason written in the comments." },
  { s: "Deferred", icon: FiClock, color: "sky", mean: "Approved, but the purchase is moved to a later month to fit the budget." },
  { s: "Rejected", icon: FiXCircle, color: "rose", mean: "Not approved. A reason is always given." },
  { s: "Cancelled", icon: FiSlash, color: "slate", mean: "Cancelled by the requester before purchasing started." },
];

const ROLES = [
  { title: "Employee", icon: FiUser, color: "emerald", steps: ["Go to My Requests and press Raise a Request", "Write the item, quantity, date needed and the reason", "Watch the status. Reply if someone asks a question", "When the item reaches you, open it and press Acknowledge receipt"] },
  { title: "Manager", icon: FiUserCheck, color: "violet", steps: ["Open Approvals. A reminder comes if a request waits 2 days", "Press Review, read the reason", "Approve requirement, or Reject, Request information, Place on hold, or Suggest alternative", "Always write a comment when you do not approve"] },
  { title: "Finance / Accounts", icon: FiCreditCard, color: "rose", steps: ["Check Fund Planning to see which months are tight", "Approve purchase, or Ask revised quotation, Defer, Reject", "After delivery, save the invoice in Finance Desk and press Mark verified", "Record each payment with mode and reference"] },
  { title: "Admin", icon: FiShield, color: "indigo", steps: ["Settings: add managers, finance approvers, budgets", "On each approved request add quotations with delivery date", "Schedule, mark as ordered, then record deliveries", "Register assets, allocate them and close the request"] },
];

const DELIVERY = [
  [FiFileText, "blue", "Quotation", "Vendor's price and the date they promise to deliver. Delivery date is required here."],
  [FiCalendar, "teal", "Schedule", "Admin fixes the purchase, payment and delivery dates."],
  [FiShoppingCart, "sky", "Order", "Order is placed. You can still change the promised delivery date in the blue box."],
  [FiTruck, "lime", "Delivery", "When items arrive press Save delivery with the quantity and condition."],
  [FiCreditCard, "rose", "Payment", "Pay in parts or fully. Status shows Unpaid, Partially Paid or Paid."],
];

const Heading = ({ icon: Icon, color, children, note }) => (
  <div className="flex items-center gap-2">
    <span className={`h-7 w-7 rounded-lg text-white flex items-center justify-center ${COLORS[color].icon}`}><Icon size={14} /></span>
    <div>
      <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">{children}</h2>
      {note && <p className="text-[11px] text-slate-500">{note}</p>}
    </div>
  </div>
);

const Card = ({ children, className = "" }) => <section className={`rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] p-3.5 space-y-3 ${className}`}>{children}</section>;

const Step = ({ item, index, last, still }) => {
  const Icon = item.icon;
  const c = COLORS[item.color];
  return (
    <motion.li initial={still ? false : { opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: Math.min(index, 6) * 0.04 }} className="relative flex gap-3 pb-3 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute left-4 top-9 bottom-0 w-0.5 bg-slate-200 dark:bg-white/10" />}
      <span className={`relative shrink-0 h-8 w-8 rounded-full text-white flex items-center justify-center shadow ${c.icon}`}><Icon size={14} /></span>
      <div className={`flex-1 rounded-xl border px-3 py-2 ${c.soft}`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[10px] font-bold text-slate-400">{index + 1}</span>
          <p className="text-xs font-extrabold text-slate-900 dark:text-white">{item.s}</p>
          <span className="rounded-full bg-white/80 dark:bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">{item.who}</span>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.mean}</p>
        <p className="mt-1 text-[10px] text-slate-500">Button: <b className="text-slate-700 dark:text-slate-200">{item.button}</b></p>
      </div>
    </motion.li>
  );
};

const TabHelp = ({ guide, label, open, onToggle }) => {
  const Icon = guide.icon;
  const c = COLORS[guide.color];
  return (
    <div className={`rounded-xl border overflow-hidden ${c.soft}`}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="w-full flex items-center gap-2.5 px-3 py-2 text-left">
        <span className={`h-8 w-8 shrink-0 rounded-lg text-white flex items-center justify-center ${c.icon}`}><Icon size={15} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-xs font-extrabold text-slate-900 dark:text-white">{label}</span>
          <span className="block text-[11px] text-slate-600 dark:text-slate-300 truncate">{guide.summary}</span>
        </span>
        <FiChevronDown className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3 bg-white/60 dark:bg-black/10">
          <ol className="flex flex-wrap items-center gap-1 pt-2">
            {guide.flow.map(([F, t], i) => (
              <li key={t} className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <span className={`h-6 w-6 rounded-full text-white flex items-center justify-center ${c.icon}`}><F size={11} /></span>{t}
                {i < guide.flow.length - 1 && <span className="text-slate-300">&rsaquo;</span>}
              </li>
            ))}
          </ol>
          <div className="grid sm:grid-cols-2 gap-2">
            {guide.features.map(([F, t, text]) => (
              <div key={t} className="flex gap-2 rounded-lg bg-white dark:bg-white/5 border border-slate-100 dark:border-white/10 p-2">
                <span className={`h-6 w-6 shrink-0 rounded-md text-white flex items-center justify-center ${c.icon}`}><F size={12} /></span>
                <span><b className="block text-[11px] text-slate-900 dark:text-white">{t}</b><span className="text-[11px] text-slate-600 dark:text-slate-300">{text}</span></span>
              </div>
            ))}
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">How to use</p>
            <ol className="space-y-1">
              {guide.steps.map((s, i) => (
                <li key={s} className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                  <span className={`h-4 w-4 shrink-0 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${c.icon}`}>{i + 1}</span>{s}
                </li>
              ))}
            </ol>
          </div>
          {guide.tips.map((t) => <p key={t} className="text-[11px] text-slate-600 dark:text-slate-300">&#128161; {t}</p>)}
        </div>
      )}
    </div>
  );
};

const Help = ({ tabs }) => {
  const still = useReducedMotion();
  const [open, setOpen] = useState("");
  const mine = tabs.filter((t) => GUIDES[t.id]);
  return (
    <div className="space-y-3 max-w-5xl">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-600 p-5 text-white">
        <FiHelpCircle size={150} className="absolute -right-6 -top-6 opacity-15" aria-hidden="true" />
        <p className="text-[11px] font-semibold uppercase tracking-widest opacity-90">Help &middot; Assets Request</p>
        <h2 className="text-xl font-extrabold">How this page works, in simple steps</h2>
        <p className="text-xs opacity-95 max-w-xl">Ask for what you need, see where it is, and know who has to act next. Pick what you want to learn below.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[["#help-journey", "Status steps"], ["#help-delivery", "Purchase & delivery"], ["#help-roles", "What can I do"], ["#help-tabs", "Every tab"]].map(([href, t]) => (
            <a key={href} href={href} onClick={(e) => { e.preventDefault(); document.querySelector(href)?.scrollIntoView({ behavior: "smooth" }); }} className="rounded-full bg-white/20 hover:bg-white/30 px-3 py-1 text-[11px] font-bold">{t}</a>
          ))}
        </div>
      </div>

      <Card className="" >
        <div id="help-journey" />
        <Heading icon={FiInbox} color="blue" note="You never pick a status yourself. Each button moves the request to the next one.">The life of a request</Heading>
        <ol>{JOURNEY.map((j, i) => <Step key={j.s} item={j} index={i} last={i === JOURNEY.length - 1} still={still} />)}</ol>
        <div className="rounded-xl bg-slate-50 dark:bg-white/[0.04] p-3 space-y-2">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Other statuses you may see</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {SIDE.map((x) => {
              const Icon = x.icon;
              return (
                <div key={x.s} className={`flex gap-2 rounded-lg border p-2 ${COLORS[x.color].soft}`}>
                  <span className={`h-6 w-6 shrink-0 rounded-md text-white flex items-center justify-center ${COLORS[x.color].icon}`}><Icon size={12} /></span>
                  <span><b className="block text-[11px] text-slate-900 dark:text-white">{x.s}</b><span className="text-[11px] text-slate-600 dark:text-slate-300">{x.mean}</span></span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card>
        <div id="help-delivery" />
        <Heading icon={FiTruck} color="teal" note="Where the dates and money are set.">Purchase, delivery and payment</Heading>
        <ol className="grid sm:grid-cols-5 gap-2">
          {DELIVERY.map(([Icon, color, t, text], i) => (
            <li key={t} className={`rounded-xl border p-2.5 ${COLORS[color].soft}`}>
              <span className={`h-8 w-8 rounded-full text-white flex items-center justify-center ${COLORS[color].icon}`}><Icon size={14} /></span>
              <p className="mt-1.5 text-xs font-extrabold text-slate-900 dark:text-white">{i + 1}. {t}</p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">{text}</p>
            </li>
          ))}
        </ol>
        <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
          <li>&#128337; <b>Promised delivery date</b>: change it any time before delivery in the blue box on the request.</li>
          <li>&#128230; <b>Delivery date when saving a delivery</b> is the day the item really arrived.</li>
          <li>&#128274; Never type passwords or card numbers anywhere in this module.</li>
        </ul>
      </Card>

      <Card>
        <div id="help-roles" />
        <Heading icon={FiUsers} color="violet" note="Find your role and follow the steps.">What can I do?</Heading>
        <div className="grid sm:grid-cols-2 gap-2">
          {ROLES.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.title} className={`rounded-xl border p-3 ${COLORS[r.color].soft}`}>
                <p className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white"><span className={`h-7 w-7 rounded-lg text-white flex items-center justify-center ${COLORS[r.color].icon}`}><Icon size={14} /></span>{r.title}</p>
                <ol className="mt-2 space-y-1.5">
                  {r.steps.map((s, i) => (
                    <li key={s} className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                      <span className={`h-4 w-4 shrink-0 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${COLORS[r.color].icon}`}>{i + 1}</span>{s}
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div id="help-tabs" />
        <Heading icon={FiBookOpen} color="amber" note="Tap a tab to see what it does and how to use it. Only the tabs you can open are shown.">Every tab, explained</Heading>
        <div className="space-y-2">
          {mine.map((t) => <TabHelp key={t.id} guide={GUIDES[t.id]} label={t.label} open={open === t.id} onToggle={() => setOpen(open === t.id ? "" : t.id)} />)}
        </div>
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><FiSend size={11} />The green Guide button at the bottom right opens the same help for the tab you are on.</p>
      </Card>
    </div>
  );
};

export default Help;
