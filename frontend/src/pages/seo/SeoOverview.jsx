import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  FiActivity, FiAlertTriangle, FiBell, FiCheckSquare, FiChevronRight, FiClock, FiEye, FiFolder, FiGrid,
  FiInbox, FiLink, FiShield, FiTarget, FiTrendingUp, FiUsers,
} from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Avatar, Badge, Empty, GhostBtn, PageShell, SectionTitle, StatCard, cardCls, tableWrap, td, th } from "./seoUi";
import NotificationSettingsDrawer from "./SeoNotificationSettings";
import { Loading, ProgressBar, fmtNum } from "./seoShared";

// Where an alert / next action sends the user
const linkFor = (basePath, l) => {
  if (!l) return basePath;
  const q = new URLSearchParams();
  if (l.projectId) q.set("project", l.projectId);
  if (l.periodKey) q.set("period", l.periodKey);
  if (l.tab) q.set("tab", l.tab);
  if (l.view) q.set("view", l.view);
  const page = l.page === "projects" ? "projects" : l.page || "overview";
  return `${basePath}/${page}${q.toString() ? `?${q}` : ""}`;
};
const SEV_TONE = { high: "red", medium: "amber", info: "slate" };
const SEV_BAR = { high: "bg-rose-500", medium: "bg-amber-400", info: "bg-slate-300 dark:bg-slate-600" };

const SeoOverview = ({ meta, basePath }) => {
  const [d, setD] = useState(null);
  const [perf, setPerf] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    seoApi.overview().then((r) => setD(r.data)).catch((e) => toast.error(apiError(e)));
    seoApi.performanceOverview().then((r) => setPerf(r.data)).catch((e) => toast.error(apiError(e)));
  }, []);

  if (!d) return <PageShell title="SEO Overview" icon={FiGrid}><Loading /></PageShell>;

  const committed = d.commitments.committed || 0;
  const verifiedPct = committed ? Math.min(100, Math.round((d.commitments.verified / committed) * 100)) : null;

  return (
    <PageShell
      title="SEO Overview"
      subtitle="Live counts from your SEO projects, tasks and technical issues — nothing is estimated."
      icon={FiGrid}
      guide="overview"
      actions={meta.permissions.isLead && <GhostBtn onClick={() => setNotifOpen(true)}><FiBell className="inline -mt-0.5 mr-1.5" />Notification settings</GhostBtn>}
    >
      <section className="space-y-3">
        <SectionTitle icon={FiActivity} title="Delivery snapshot" hint="Where the team stands right now" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label="Active SEO projects" value={d.activeProjects} icon={FiFolder} tone="emerald" to={`${basePath}/projects`} />
          <StatCard label="Active SEO clients" value={d.activeClients} icon={FiUsers} tone="blue" />
          <StatCard label="Pending tasks" value={d.pendingTasks} icon={FiCheckSquare} tone="violet" to={`${basePath}/tasks`} />
          <StatCard label="Overdue tasks" value={d.overdueTasks} icon={FiClock} tone="amber" danger to={`${basePath}/tasks?view=overdue`} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label="Awaiting review" value={d.awaitingReview} icon={FiEye} tone="violet" to={`${basePath}/tasks?view=review`} />
          <StatCard label="Unassigned (open pool)" value={d.unassignedTasks} icon={FiInbox} tone="teal" to={`${basePath}/tasks`} />
          <StatCard label="Projects at risk" value={d.projectsAtRisk} icon={FiAlertTriangle} tone="amber" danger />
          <StatCard label="Commitment work overdue" value={d.commitments.overdue} icon={FiClock} tone="amber" danger />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle icon={FiTarget} title="Commitments & technical health" hint="Only verified work counts toward client delivery" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <StatCard
            label="Commitments verified (this cycle)"
            value={`${d.commitments.verified} / ${d.commitments.committed}`}
            icon={FiTarget}
            tone="emerald"
            to={`${basePath}/tasks?tab=commitments`}
            hint={verifiedPct == null ? "No commitments approved yet" : `${verifiedPct}% of the committed quantity is verified`}
          >
            {verifiedPct != null && <div className="mt-3"><ProgressBar value={verifiedPct} /></div>}
          </StatCard>
          <StatCard label="Open technical issues" value={d.openIssues} icon={FiShield} tone="blue" to={`${basePath}/issues`} />
          <StatCard label="Critical issues" value={d.criticalIssues} icon={FiAlertTriangle} tone="rose" danger to={`${basePath}/issues`} />
        </div>
      </section>

      {perf && perf.alerts.length > 0 && (
        <section className="space-y-3">
          <SectionTitle icon={FiBell} title="Needs attention" count={perf.alerts.length} hint="Highest severity first" />
          <ul className={`${cardCls} overflow-hidden divide-y divide-slate-100 dark:divide-white/5`}>
            {perf.alerts.slice(0, 12).map((a) => (
              <li key={a.key}>
                <Link to={linkFor(basePath, a.link)} className="group flex items-center gap-3 pr-4 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                  <span className={`self-stretch w-1.5 ${SEV_BAR[a.severity] || SEV_BAR.info}`} aria-hidden="true" />
                  <span className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-3.5 min-w-0">
                    <Badge tone={SEV_TONE[a.severity]}>{a.type}</Badge>
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{a.client ? <b className="font-bold">{a.client} · </b> : null}{a.message}</span>
                  </span>
                  <FiChevronRight className="shrink-0 text-slate-300 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <SectionTitle icon={FiTrendingUp} title={`Organic performance${perf ? ` — ${perf.organic.label}` : ""}`} hint="From figures recorded under Integrations" />
        {!perf ? (
          <Loading />
        ) : perf.organic.projectsWithData === 0 ? (
          <Empty icon={FiLink}>
            <b className="text-slate-700 dark:text-slate-200">Not connected</b> — no organic figures have been recorded for {perf.organic.label}. Enter figures per client under Integrations.
          </Empty>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard label="Organic clicks" value={fmtNum(perf.organic.clicks)} icon={FiTrendingUp} tone="blue" />
              <StatCard label="Organic sessions" value={fmtNum(perf.organic.sessions)} icon={FiUsers} tone="violet" />
              <StatCard label="Organic conversions" value={fmtNum(perf.organic.conversions)} icon={FiTarget} tone="emerald" />
            </div>
            <p className="text-xs md:text-[13px] text-slate-500 dark:text-slate-400">Totals cover only the {perf.organic.projectsWithData} of {perf.organic.projectsTotal} active projects that have figures for this month. Figures entered by hand are labelled as such inside each report.</p>
          </>
        )}
      </section>

      {perf && perf.clients.length > 0 && (
        <section className="space-y-3">
          <SectionTitle icon={FiUsers} title="Client performance" count={perf.clients.length} />
          <div className={tableWrap}>
            <table className="w-full">
              <thead>
                <tr>{["Client", "Website", "Specialist", "Health", "Commitment", "Clicks", "Traffic", "Conversions", "Critical issues", "Next action"].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {perf.clients.map((c) => (
                  <tr key={c.project._id}>
                    <td className={`${td} font-bold text-slate-900 dark:text-white`}><Link className="hover:text-emerald-600" to={`${basePath}/projects/${c.project._id}`}>{c.client?.companyName || c.project.name}</Link></td>
                    <td className={`${td} text-xs max-w-[160px] truncate`} title={c.project.website}>{c.project.website || "—"}</td>
                    <td className={td}><Avatar user={c.specialist} size={24} /></td>
                    <td className={td}><Badge value={c.project.health} /></td>
                    <td className={td}>{c.commitment ? <span className="font-semibold">{c.commitment.percent}% <span className="font-normal text-slate-400">({c.commitment.verified}/{c.commitment.committed})</span></span> : <span className="text-slate-400">—</span>}</td>
                    <td className={td} title={c.organic?.period}>{c.organic?.clicks != null ? fmtNum(c.organic.clicks) : <span className="text-slate-400">No data</span>}</td>
                    <td className={td}>{c.organic?.sessions != null ? fmtNum(c.organic.sessions) : <span className="text-slate-400">No data</span>}</td>
                    <td className={td}>{c.organic?.conversions != null ? fmtNum(c.organic.conversions) : <span className="text-slate-400">No data</span>}</td>
                    <td className={`${td} ${c.criticalIssues ? "text-rose-600 font-bold" : ""}`}>{c.criticalIssues}</td>
                    <td className={td}><Link className="text-xs font-semibold text-emerald-600 hover:underline" to={linkFor(basePath, c.nextActionLink)}>{c.nextAction}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {meta.permissions.isLead && (
        <section className="space-y-3">
          <SectionTitle icon={FiUsers} title="Team workload" hint="Estimated task time against 8h × 22 working days — not task count" />
          {d.workload.length === 0 ? (
            <Empty>No assigned open tasks.</Empty>
          ) : (
            <div className={tableWrap}>
              <table className="w-full">
                <thead>
                  <tr>{["Specialist", "Clients", "Tasks", "Est. hours", "Available hrs", "Overdue", "Workload"].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {d.workload.map((w) => (
                    <tr key={w.user._id}>
                      <td className={td}><Avatar user={w.user} /></td>
                      <td className={td}>{w.assignedClients}</td>
                      <td className={td}>{w.assignedTasks}</td>
                      <td className={td}>{w.estimatedHours}</td>
                      <td className={td}>{w.availableHours}</td>
                      <td className={`${td} ${w.overdue ? "text-rose-600 font-bold" : ""}`}>{w.overdue}</td>
                      <td className={td}>
                        <div className="flex items-center gap-2.5">
                          <div className="w-28 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                            <div className={`h-full rounded-full ${w.workloadPercent > 100 ? "bg-gradient-to-r from-rose-500 to-pink-500" : w.workloadPercent > 80 ? "bg-gradient-to-r from-amber-400 to-orange-500" : "bg-gradient-to-r from-emerald-400 to-teal-500"}`} style={{ width: `${Math.min(w.workloadPercent, 100)}%` }} />
                          </div>
                          <span className="text-xs font-bold tabular-nums">{w.workloadPercent}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {meta.permissions.isLead && <NotificationSettingsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />}
    </PageShell>
  );
};

export default SeoOverview;
