import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { FiX, FiAward, FiAlertTriangle, FiChevronDown, FiInfo } from "react-icons/fi";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BUCKETS = ["posts", "reels", "stories"];
const BUCKET_LABEL = { posts: "Posts", reels: "Reels", stories: "Stories" };

const rate = (delivered, committed) => (committed > 0 ? Math.round((Math.min(delivered, committed) / committed) * 100) : null);

const grade = (p) => {
  if (p === null) return { label: "No target", bar: "bg-slate-300", pill: "bg-slate-500/10 text-slate-500", text: "text-slate-500" };
  if (p >= 95) return { label: "Excellent", bar: "bg-emerald-500", pill: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", text: "text-emerald-600 dark:text-emerald-400" };
  if (p >= 80) return { label: "Good", bar: "bg-sky-500", pill: "bg-sky-500/10 text-sky-600 dark:text-sky-400", text: "text-sky-600 dark:text-sky-400" };
  if (p >= 60) return { label: "Needs attention", bar: "bg-amber-500", pill: "bg-amber-500/10 text-amber-600 dark:text-amber-400", text: "text-amber-600 dark:text-amber-400" };
  return { label: "At risk", bar: "bg-rose-500", pill: "bg-rose-500/10 text-rose-600 dark:text-rose-400", text: "text-rose-600 dark:text-rose-400" };
};

const emptyAgg = () => ({
  committed: 0, delivered: 0, pending: 0, extra: 0, compensated: 0,
  buckets: { posts: { c: 0, d: 0 }, reels: { c: 0, d: 0 }, stories: { c: 0, d: 0 } },
  months: {}, reasons: {}, clients: new Map(),
});

const addRow = (agg, month, row) => {
  let c = 0, d = 0, pend = 0, extra = 0, comp = 0;
  BUCKETS.forEach((b) => {
    const x = row[b] || {};
    const bc = x.committed || 0, bd = x.delivered || 0;
    const bp = Math.max(0, bc - bd);
    c += bc; d += bd; pend += bp; extra += Math.max(0, bd - bc);
    comp += Math.min(x.compensated || 0, bp);
    agg.buckets[b].c += bc; agg.buckets[b].d += bd;
    if (bp > 0 && x.reason) agg.reasons[x.reason] = (agg.reasons[x.reason] || 0) + bp;
  });
  agg.committed += c; agg.delivered += d; agg.pending += pend; agg.extra += extra; agg.compensated += comp;
  const mm = agg.months[month] || { c: 0, d: 0 };
  mm.c += c; mm.d += d; agg.months[month] = mm;
  return { c, d, pend };
};

const Avatar = ({ name, size = 36 }) => {
  const hue = [...(name || "?")].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-extrabold text-white shrink-0"
      style={{ width: size, height: size, background: `hsl(${hue} 65% 50%)`, fontSize: size * 0.4 }}
    >
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
};

const MiniTrend = ({ months, fromMonth }) => (
  <div className="flex items-end gap-0.5 h-6" title="Monthly delivery %">
    {MONTH_SHORT.map((_, i) => {
      const m = i + 1;
      const x = months[m];
      const p = x ? rate(x.d, x.c) : null;
      if (m < fromMonth) return null;
      return (
        <span
          key={m}
          title={`${MONTH_SHORT[i]}: ${p === null ? "—" : p + "%"}`}
          className={`w-1.5 rounded-sm ${p === null ? "bg-slate-200 dark:bg-[#1e2a40]" : grade(p).bar}`}
          style={{ height: p === null ? 4 : Math.max(4, (p / 100) * 24) }}
        />
      );
    })}
  </div>
);

const Bar = ({ p }) => (
  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#182338] overflow-hidden">
    <div className={`h-full rounded-full ${grade(p).bar}`} style={{ width: `${p ?? 0}%` }} />
  </div>
);

const Detail = ({ agg }) => {
  const reasons = Object.entries(agg.reasons).sort((a, b) => b[1] - a[1]);
  const clients = [...agg.clients.values()].sort((a, b) => b.pending - a.pending);
  return (
    <div className="px-4 pb-4 pt-1 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {BUCKETS.map((b) => {
          const x = agg.buckets[b];
          const p = rate(x.d, x.c);
          return (
            <div key={b} className="rounded-xl border border-slate-200 dark:border-[#1e2a40] p-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{BUCKET_LABEL[b]}</div>
              <div className="text-sm font-extrabold">{x.d}/{x.c}</div>
              <div className="mt-1"><Bar p={p} /></div>
            </div>
          );
        })}
      </div>

      {reasons.length > 0 && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Why items are pending</div>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map(([r, n]) => (
              <span key={r} className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r === "Team delay" ? "bg-rose-500/10 text-rose-600" : "bg-slate-100 dark:bg-[#182338] text-slate-600 dark:text-slate-300"}`}>
                {r} · {n}
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Clients</div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1e2a40] divide-y divide-slate-100 dark:divide-[#1e2a40]">
          {clients.map((c) => {
            const p = rate(c.delivered, c.committed);
            return (
              <div key={c.name} className="flex items-center gap-2 px-3 py-2">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />
                <span className="flex-1 min-w-0 truncate text-xs font-bold">{c.name}</span>
                <span className="text-[11px] text-slate-500 font-semibold">{c.delivered}/{c.committed}</span>
                {c.pending > 0 && <span className="text-[11px] font-bold text-rose-500">-{c.pending}</span>}
                <span className={`w-10 text-right text-[11px] font-extrabold ${grade(p).text}`}>{p === null ? "—" : `${p}%`}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const TeamPerformanceDrawer = ({ report, year, branch, trackingFrom = 1, onClose }) => {
  const [tab, setTab] = useState("members");
  const [month, setMonth] = useState(0); // 0 = all months
  const [open, setOpen] = useState(null);

  const submitted = useMemo(
    () => (report?.submissions || []).filter((s) => s.status !== "Draft" && (!month || s.month === month)),
    [report, month]
  );

  const { members, clients, team } = useMemo(() => {
    const mem = new Map();
    const cli = new Map();
    const team = emptyAgg();
    const owners = report?.owners || {};
    submitted.forEach((s) =>
      (s.clients || []).forEach((row) => {
        const own = (row.client && owners[String(row.client)]) || [];
        const people = own.length ? own : [{ _id: "unassigned", name: "Unassigned clients", role: "" }];
        const tot = addRow(team, s.month, row);

        let ca = cli.get(row.clientName);
        if (!ca) { ca = emptyAgg(); ca.name = row.clientName; ca.color = row.color; ca.owners = people; cli.set(row.clientName, ca); }
        addRow(ca, s.month, row);

        people.forEach((u) => {
          let a = mem.get(u._id);
          if (!a) { a = emptyAgg(); a.id = u._id; a.name = u.name; a.role = u.role; mem.set(u._id, a); }
          addRow(a, s.month, row);
          let cl = a.clients.get(row.clientName);
          if (!cl) { cl = { name: row.clientName, color: row.color, committed: 0, delivered: 0, pending: 0 }; a.clients.set(row.clientName, cl); }
          cl.committed += tot.c; cl.delivered += tot.d; cl.pending += tot.pend;
        });
      })
    );
    return { members: [...mem.values()], clients: [...cli.values()], team };
  }, [submitted, report]);

  const rank = (arr) =>
    [...arr].sort((a, b) => {
      const pa = rate(a.delivered, a.committed), pb = rate(b.delivered, b.committed);
      if (pa === null && pb === null) return 0;
      if (pa === null) return 1;
      if (pb === null) return -1;
      return pb - pa || b.delivered - a.delivered;
    });

  const rankedMembers = useMemo(() => rank(members), [members]);
  const rankedClients = useMemo(() => rank(clients), [clients]);
  const list = tab === "members" ? rankedMembers : rankedClients;

  const teamP = rate(team.delivered, team.committed);
  const real = rankedMembers.filter((m) => m.id !== "unassigned" && m.committed > 0);
  const top = real[0];
  const attention = real.filter((m) => { const p = rate(m.delivered, m.committed); return p !== null && p < 80; }).length;
  const sharedClients = clients.filter((c) => c.owners.length > 1).length;

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <motion.aside
        initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[520px] bg-[#f8fafc] dark:bg-[#090d16] border-l border-slate-200 dark:border-[#1e2a40] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 bg-white dark:bg-[#0c1220] border-b border-slate-200 dark:border-[#1e2a40]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">Content Calendar · {branch}</span>
              <h2 className="text-xl font-extrabold tracking-tight">Team performance {year}</h2>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-xl border border-slate-200 dark:border-[#1e2a40] cursor-pointer hover:bg-slate-100 dark:hover:bg-[#182338]">
              <FiX size={16} />
            </button>
          </div>

          {/* Month filter */}
          <div className="mt-3 flex gap-1.5 flex-wrap">
            {[0, ...MONTH_SHORT.map((_, i) => i + 1)].filter((m) => m === 0 || m >= trackingFrom).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonth(m)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                  month === m
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white dark:bg-[#0c1220] border-slate-200 dark:border-[#1e2a40] text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                }`}
              >
                {m === 0 ? "Full year" : MONTH_SHORT[m - 1]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {submitted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#1e2a40] p-10 text-center">
              <div className="text-3xl">📭</div>
              <p className="mt-2 text-sm font-bold">No submitted reports yet</p>
              <p className="text-xs text-slate-500 mt-1">Performance appears once a monthly report is submitted.</p>
            </div>
          ) : (
            <>
              {/* Summary */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/40 dark:to-[#0c1220] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Team delivery</div>
                  <div className={`text-2xl font-extrabold ${grade(teamP).text}`}>{teamP === null ? "—" : `${teamP}%`}</div>
                  <div className="text-[10px] font-semibold text-slate-500">{team.delivered}/{team.committed} items</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-[#0c1220] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1"><FiAward size={10} /> Top performer</div>
                  <div className="text-sm font-extrabold truncate mt-1">{top ? top.name : "—"}</div>
                  <div className="text-[10px] font-semibold text-emerald-600">{top ? `${rate(top.delivered, top.committed)}% delivered` : ""}</div>
                </div>
                <div className={`rounded-2xl border p-3 bg-gradient-to-br to-white dark:to-[#0c1220] ${attention ? "border-rose-200 dark:border-rose-900/60 from-rose-50 dark:from-rose-950/40" : "border-slate-200 dark:border-[#1e2a40] from-slate-50 dark:from-[#0c1220]"}`}>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1"><FiAlertTriangle size={10} /> Below 80%</div>
                  <div className={`text-2xl font-extrabold ${attention ? "text-rose-500" : "text-emerald-500"}`}>{attention}</div>
                  <div className="text-[10px] font-semibold text-slate-500">member{attention === 1 ? "" : "s"}</div>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0c1220] w-fit">
                {[["members", `Team members (${members.length})`], ["clients", `Clients (${clients.length})`]].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => { setTab(k); setOpen(null); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tab === k ? "bg-white dark:bg-[#182338] shadow-xs text-indigo-600 dark:text-indigo-300" : "text-slate-500"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Ranked list */}
              <div className="space-y-2">
                {list.map((a, idx) => {
                  const key = tab === "members" ? a.id : a.name;
                  const p = rate(a.delivered, a.committed);
                  const g = grade(p);
                  const isOpen = open === key;
                  return (
                    <div key={key} className="rounded-2xl border border-slate-200 dark:border-[#1e2a40] bg-white dark:bg-[#0c1220] shadow-2xs overflow-hidden">
                      <button type="button" onClick={() => setOpen(isOpen ? null : key)} className="w-full text-left px-4 py-3 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <span className="w-5 text-center text-xs font-extrabold text-slate-400">{idx + 1}</span>
                          {tab === "members" ? (
                            <Avatar name={a.name} />
                          ) : (
                            <span className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white text-sm font-extrabold" style={{ background: a.color || "#6366f1" }}>
                              {(a.name || "?").charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold truncate">{a.name}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${g.pill}`}>{g.label}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-semibold truncate">
                              {tab === "members"
                                ? `${a.role || "Team member"} · ${a.clients.size} client${a.clients.size === 1 ? "" : "s"}`
                                : `Handled by ${a.owners.map((o) => o.name).join(", ")}`}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-lg font-extrabold leading-none ${g.text}`}>{p === null ? "—" : `${p}%`}</div>
                            <div className="text-[10px] font-semibold text-slate-500">{a.delivered}/{a.committed}</div>
                          </div>
                          <FiChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </div>
                        <div className="mt-2.5 flex items-end gap-4">
                          <div className="flex-1"><Bar p={p} /></div>
                          {!month && <MiniTrend months={a.months} fromMonth={trackingFrom} />}
                        </div>
                        <div className="mt-2 flex gap-3 text-[10px] font-bold">
                          <span className="text-rose-500">Pending {a.pending}</span>
                          <span className="text-emerald-500">Compensated {a.compensated}</span>
                          <span className="text-sky-500">Extra {a.extra}</span>
                        </div>
                      </button>
                      {isOpen && (tab === "members" ? <Detail agg={a} /> : <ClientDetail agg={a} />)}
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 rounded-xl bg-slate-100 dark:bg-[#0c1220] px-3 py-2.5 text-[11px] text-slate-500 leading-relaxed">
                <FiInfo size={13} className="mt-0.5 shrink-0" />
                <span>
                  Delivery % = delivered ÷ committed (extra items don't hide a shortfall). Each client's numbers count for everyone
                  currently assigned to that client{sharedClients ? ` (${sharedClients} shared client${sharedClients === 1 ? "" : "s"} counted for each assignee)` : ""}.
                  Assignments use the client's current team, so reassigning a client moves its history too.
                </span>
              </div>
            </>
          )}
        </div>
      </motion.aside>
    </>
  );
};

const ClientDetail = ({ agg }) => {
  const reasons = Object.entries(agg.reasons).sort((a, b) => b[1] - a[1]);
  return (
    <div className="px-4 pb-4 pt-1 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {BUCKETS.map((b) => {
          const x = agg.buckets[b];
          return (
            <div key={b} className="rounded-xl border border-slate-200 dark:border-[#1e2a40] p-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{BUCKET_LABEL[b]}</div>
              <div className="text-sm font-extrabold">{x.d}/{x.c}</div>
              <div className="mt-1"><Bar p={rate(x.d, x.c)} /></div>
            </div>
          );
        })}
      </div>
      {reasons.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {reasons.map(([r, n]) => (
            <span key={r} className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r === "Team delay" ? "bg-rose-500/10 text-rose-600" : "bg-slate-100 dark:bg-[#182338] text-slate-600 dark:text-slate-300"}`}>
              {r} · {n}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export default TeamPerformanceDrawer;
