import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiAlertOctagon, FiAlertTriangle, FiBell, FiCheckCircle, FiChevronRight, FiCreditCard, FiInfo, FiPackage, FiTruck, FiUserCheck, FiCheck } from "react-icons/fi";
import { Drawer } from "../seo/seoDrawer";
import { resourceApi } from "./resourceApi";

// How serious a message is, and which part of the module it belongs to, read from the wording we send
const LEVELS = {
  danger: { icon: FiAlertOctagon, label: "Urgent", dot: "bg-rose-500", chip: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300", edge: "border-l-rose-500", tile: "bg-rose-50 text-rose-600 dark:bg-rose-500/15" },
  warning: { icon: FiAlertTriangle, label: "Soon", dot: "bg-amber-500", chip: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300", edge: "border-l-amber-500", tile: "bg-amber-50 text-amber-600 dark:bg-amber-500/15" },
  success: { icon: FiCheckCircle, label: "Good news", dot: "bg-emerald-500", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300", edge: "border-l-emerald-500", tile: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15" },
  info: { icon: FiInfo, label: "Update", dot: "bg-sky-500", chip: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300", edge: "border-l-sky-500", tile: "bg-sky-50 text-sky-600 dark:bg-sky-500/15" },
};
const levelOf = (m) =>
  /late|overdue|over budget|rejected|expired|expires today|low stock|damaged|urgent|past the|shortfall/i.test(m) ? "danger"
  : /due|renew|reminder|waiting|awaiting|warranty|rescheduled|delivery is now|expected|review|replied|asked|hold/i.test(m) ? "warning"
  : /approved|delivered|ordered|closed|acknowledged|scheduled|received|paid/i.test(m) ? "success" : "info";
const areaOf = (m, link) =>
  /asset=|tab=assets/.test(link) || /asset|warranty|repair|leaver/i.test(m) ? "assets"
  : /paid|payment|invoice|budget|renew|subscription|due/i.test(m) ? "money"
  : /deliver|ordered|tracking|shipment|stock/i.test(m) ? "delivery" : "requests";
const AREAS = { all: ["All", FiBell], unread: ["Unread", FiBell], requests: ["Requests", FiUserCheck], money: ["Money", FiCreditCard], delivery: ["Delivery", FiTruck], assets: ["Assets", FiPackage] };

const ago = (d) => {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const sameDay = (d) => new Date(d).toDateString() === new Date().toDateString();

// Bell in the page header: live count, a toast for new alerts, and a notification centre
const AlertCenter = ({ onOpenLink }) => {
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState("all");
  const [tick, setTick] = useState(0);
  const seen = useRef(null);

  const load = useCallback(() => resourceApi.myAlerts().then((r) => {
    const fresh = r.data;
    // First load only records what exists; later loads announce what is new
    if (seen.current) {
      const added = fresh.items.filter((i) => !i.read && !seen.current.has(i.id));
      if (added.length) toast(added.length === 1 ? added[0].message : `${added.length} new alerts in Assets Request`, { icon: "🔔", duration: 5000 });
    }
    seen.current = new Set(fresh.items.map((i) => i.id));
    setData(fresh);
  }).catch(() => {}), []);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(t);
  }, [load, tick]);

  const items = useMemo(() => data.items.map((i) => ({ ...i, level: levelOf(i.message), area: areaOf(i.message, i.link) })), [data]);
  const shown = items.filter((i) => (area === "all" ? true : area === "unread" ? !i.read : i.area === area));
  const counts = Object.fromEntries(Object.keys(AREAS).map((k) => [k, k === "all" ? items.length : k === "unread" ? items.filter((i) => !i.read).length : items.filter((i) => i.area === k).length]));
  const groups = [["Today", shown.filter((i) => sameDay(i.at))], ["Earlier", shown.filter((i) => !sameDay(i.at))]].filter(([, l]) => l.length);

  const markRead = (ids) => {
    setData((d) => ({ unread: ids ? Math.max(0, d.unread - d.items.filter((i) => ids.includes(i.id) && !i.read).length) : 0, items: d.items.map((i) => (!ids || ids.includes(i.id) ? { ...i, read: true } : i)) }));
    resourceApi.readAlerts(ids).catch(() => setTick((t) => t + 1));
  };
  const go = (i) => {
    if (!i.read) markRead([i.id]);
    const q = new URLSearchParams((i.link.split("?")[1] || ""));
    const target = { tab: q.get("tab") || "", request: q.get("request") || "", asset: q.get("asset") || "" };
    setOpen(false);
    if (target.tab || target.request || target.asset) onOpenLink(target);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Alerts${data.unread ? `, ${data.unread} unread` : ""}`}
        className="relative h-8 w-8 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-600 dark:text-slate-200 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-white/10">
        <FiBell size={15} />
        {data.unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-[18px] text-center ring-2 ring-white dark:ring-[#161616]">
            {data.unread > 9 ? "9+" : data.unread}
            <span className="absolute inset-0 rounded-full bg-rose-500 opacity-60 animate-ping" aria-hidden="true" />
          </span>
        )}
      </button>

      <Drawer open={open} onClose={() => setOpen(false)} width="max-w-md" title="Alerts" subtitle={data.unread ? `${data.unread} unread` : "You are all caught up"}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(AREAS).map(([k, [label, Icon]]) => (
              <button key={k} type="button" aria-pressed={area === k} onClick={() => setArea(k)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${area === k ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}>
                <Icon size={11} />{label}<span className="opacity-60">{counts[k]}</span>
              </button>
            ))}
          </div>
        </div>
        {data.unread > 0 && (
          <button type="button" onClick={() => markRead(null)} className="mb-3 flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline"><FiCheck size={12} />Mark all as read</button>
        )}

        {!shown.length ? (
          <div className="py-14 text-center">
            <span className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><FiCheckCircle size={26} /></span>
            <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">Nothing here</p>
            <p className="text-xs text-slate-500">New payments, deliveries, approvals and renewals will show up in this list.</p>
          </div>
        ) : groups.map(([title, list]) => (
          <section key={title} className="mb-4">
            <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">{title}</h3>
            <ul className="space-y-2">
              {list.map((i) => {
                const L = LEVELS[i.level];
                const Icon = L.icon;
                return (
                  <li key={i.id}>
                    <button type="button" onClick={() => go(i)}
                      className={`group w-full text-left flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 border-l-4 ${L.edge} p-3 transition hover:shadow-md ${i.read ? "bg-white dark:bg-transparent opacity-75" : "bg-slate-50/70 dark:bg-white/[0.05]"}`}>
                      <span className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${L.tile}`}><Icon size={16} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${L.chip}`}>{L.label}</span>
                          <span className="text-[10px] text-slate-400">{ago(i.at)}</span>
                          {!i.read && <span className={`ml-auto h-2 w-2 rounded-full ${L.dot}`} aria-label="Unread" />}
                        </span>
                        <span className={`mt-1 block text-xs leading-relaxed text-slate-800 dark:text-slate-100 ${i.read ? "" : "font-semibold"}`}>{i.message}</span>
                      </span>
                      {i.link && <FiChevronRight className="mt-2 shrink-0 text-slate-300 group-hover:text-slate-500" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </Drawer>
    </>
  );
};

export default AlertCenter;
