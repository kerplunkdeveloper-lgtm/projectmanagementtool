import React from "react";
import { FiInbox, FiClock, FiCheckCircle, FiPackage, FiArrowRight } from "react-icons/fi";
import { Badge, Empty, fmtDate, cardCls } from "../seo/seoUi";
import { resourceApi, money, STATUS_TONE } from "./resourceApi";
import { useCached } from "./useCached";
import { CardsSkeleton } from "./Skeleton";

const rupees = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);
const month = new Date().toISOString().slice(0, 7);

const STATS = [
  { key: "total", label: "Total requests", icon: FiInbox, tone: "text-slate-600 bg-slate-100 dark:bg-white/10 dark:text-slate-300" },
  { key: "awaiting", label: "Awaiting approval", icon: FiClock, tone: "text-amber-600 bg-amber-100 dark:bg-amber-500/15" },
  { key: "approved", label: "Approved", icon: FiCheckCircle, tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-500/15" },
  { key: "delivered", label: "Delivered", icon: FiPackage, tone: "text-teal-600 bg-teal-100 dark:bg-teal-500/15" },
];

// Simple overview: request counts, this month's budget and the latest requests
const Dashboard = ({ version, onOpen, onGo }) => {
  const { data: list } = useCached("dash-list", () => resourceApi.list({ scope: "all" }), {}, { version });
  const { data: budget } = useCached("dash-budget", () => resourceApi.budget({ month }), {}, { version });
  const { data: pending } = useCached("pending", () => resourceApi.pending(), {}, { version });

  if (!list || !budget) return <CardsSkeleton />;
  const b = budget.data;
  const used = b.budget ? Math.min(100, Math.round((b.spent / b.budget) * 100)) : 0;
  const over = b.remaining !== null && b.remaining < 0;
  const waiting = pending?.data || [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {STATS.map(({ key, label, icon: Icon, tone }) => (
          <div key={key} className={`${cardCls} p-4 flex items-center gap-3`}>
            <span className={`h-10 w-10 rounded-xl flex items-center justify-center ${tone}`}><Icon size={18} /></span>
            <div>
              <p className="text-2xl font-extrabold tabular-nums leading-none text-slate-900 dark:text-white">{list.summary[key]}</p>
              <p className="mt-1 text-xs text-slate-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <section className={`${cardCls} p-4`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">This month's budget</h3>
          {b.canEdit && <button type="button" onClick={() => onGo("budget")} className="text-xs font-semibold text-emerald-600 inline-flex items-center gap-1">Change budget <FiArrowRight size={12} /></button>}
        </div>
        {b.budget === null ? (
          <p className="mt-2 text-sm text-slate-500">No monthly budget is set yet.</p>
        ) : (
          <>
            <div className="mt-3 h-3 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
              <div className={`h-full rounded-full ${over ? "bg-rose-500" : used > 80 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${used}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
              <span><b className="tabular-nums">{rupees(b.spent)}</b> <span className="text-slate-500">of {rupees(b.budget)} used</span></span>
              <b className={`tabular-nums ${over ? "text-rose-600" : "text-emerald-600"}`}>{over ? `${rupees(-b.remaining)} over budget` : `${rupees(b.remaining)} left`}</b>
            </div>
          </>
        )}
      </section>

      <div className="grid xl:grid-cols-2 gap-3 items-start">
        <section className={`${cardCls} p-4`}>
          <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-white">Waiting for your approval</h3>
          {!waiting.length ? <Empty compact>Nothing is waiting for you.</Empty> : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {waiting.slice(0, 6).map((r) => (
                <li key={r._id}><button type="button" onClick={() => onOpen(r._id)} className="w-full py-2 flex items-center justify-between gap-3 text-left">
                  <span className="min-w-0"><b className="block truncate text-sm">{r.name}</b><span className="text-[11px] text-slate-400">{r.requestId} · {r.requesterName}</span></span>
                  <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{money(r.estimatedTotal)}</span>
                </button></li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${cardCls} p-4`}>
          <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-white">Latest requests</h3>
          {!list.data.length ? <Empty compact>No requests yet.</Empty> : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {list.data.slice(0, 6).map((r) => (
                <li key={r._id}><button type="button" onClick={() => onOpen(r._id)} className="w-full py-2 flex items-center justify-between gap-3 text-left">
                  <span className="min-w-0"><b className="block truncate text-sm">{r.name}</b><span className="text-[11px] text-slate-400">{r.requestId} · {r.requesterName} · {fmtDate(r.createdAt)}</span></span>
                  <Badge value={r.status} tone={STATUS_TONE[r.status]} />
                </button></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
