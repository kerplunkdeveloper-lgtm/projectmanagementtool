import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  FiAlertCircle, FiAlertOctagon, FiAlertTriangle, FiArrowLeft, FiCalendar, FiCheckSquare, FiChevronRight, FiClock,
  FiExternalLink, FiEye, FiGlobe, FiTarget, FiUserX,
} from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { SeoEmbedContext } from "./seoEmbed";
import { Avatar, Badge, Card, Empty, GuideButton, PrimaryBtn, StatCard, TabUnderline, fmtDate, inputCls, tabCls } from "./seoUi";
import { Loading, ProgressBar, fmtNum } from "./seoShared";
import SeoGoals from "./SeoGoals";
import SeoCommitments from "./SeoCommitments";
import SeoTasks from "./SeoTasks";
import SeoKeywords from "./SeoKeywords";
import SeoIssues from "./SeoIssues";
import SeoReports from "./SeoReports";

// Spec §10 — the project workspace tabs
const TABS = [
  ["overview", "Overview"],
  ["goals", "Goals & Targets"],
  ["commitments", "Commitments"],
  ["tasks", "Tasks"],
  ["keywords", "Keywords"],
  ["issues", "Audits & Issues"],
  ["reports", "Reports"],
  ["updates", "Updates"],
];
const TAB_KEYS = TABS.map(([k]) => k);
const SEV_TONE = { high: "red", medium: "amber", info: "slate" };

// Turns an alert / milestone link into a workspace path (or a global page for things that live outside the tabs)
const workspacePath = (basePath, id, l) => {
  const root = `${basePath}/projects/${id}`;
  if (!l) return root;
  const q = new URLSearchParams();
  let tab = l.page;
  if (l.page === "tasks" && l.tab === "commitments") tab = "commitments";
  if (tab === "tasks" && l.view) q.set("view", l.view);
  const period = l.periodKey || l.period;
  if (period) q.set("period", period);
  if (tab === "integrations") return `${basePath}/integrations?project=${id}`;
  if (!TAB_KEYS.includes(tab) || tab === "overview") return root;
  return `${root}/${tab}${q.toString() ? `?${q}` : ""}`;
};

const initialsOf = (s) => String(s || "?").split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase();

const OpenLink = ({ to, children }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400">
    {children}<FiChevronRight size={13} />
  </Link>
);

const Info = ({ label, children }) => (
  <div className="rounded-xl bg-slate-50/70 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 px-3.5 py-3">
    <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</dt>
    <dd className="text-sm font-medium text-slate-800 dark:text-slate-100 mt-1">{children || <span className="text-slate-400 font-normal">—</span>}</dd>
  </div>
);

const SEV_BAR = { high: "bg-rose-500", medium: "bg-amber-500", info: "bg-slate-300 dark:bg-slate-600" };

// Dated project milestones (from the template or added by a lead) and the final completion criteria
const MilestonesCard = ({ project, meta, onChanged }) => {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState({ title: "", dueDate: "" });
  const [criteria, setCriteria] = useState(project.completionCriteria || "");
  const [busy, setBusy] = useState(false);
  const isLead = meta.permissions.isLead;

  const load = useCallback(() => seoApi.milestones(project._id).then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))), [project._id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.success(ok);
      await load();
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!draft.title.trim() || !draft.dueDate) return toast.error("Enter the milestone and its date");
    return run(async () => { await seoApi.addMilestone(project._id, draft); setDraft({ title: "", dueDate: "" }); }, "Milestone added");
  };

  return (
    <Card title="Project milestones" icon={FiTarget}>
      {!data ? <Loading /> : (
        <div className="space-y-3">
          {data.milestones.length === 0 ? <p className="text-sm text-slate-500">No milestones yet.{isLead ? " Add the key dates for this project below." : ""}</p> : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {data.milestones.map((m) => (
                <li key={m._id} className="flex items-center gap-3 py-2.5 text-sm">
                  <input type="checkbox" className="h-4 w-4 rounded accent-emerald-600" aria-label={`Mark "${m.title}" done`} checked={m.status === "Done"} disabled={busy} onChange={(e) => run(() => seoApi.updateMilestone(project._id, m._id, { status: e.target.checked ? "Done" : "Pending" }))} />
                  <span className={`flex-1 ${m.status === "Done" ? "line-through text-slate-400" : "text-slate-800 dark:text-slate-100"}`}>{m.title}</span>
                  <span className={`text-xs tabular-nums ${m.overdue ? "text-rose-600 font-semibold" : "text-slate-500"}`}>{fmtDate(m.dueDate)}{m.overdue ? " · overdue" : ""}</span>
                  {isLead && <button type="button" className="text-xs text-slate-400 hover:text-rose-600" disabled={busy} onClick={() => run(() => seoApi.deleteMilestone(project._id, m._id), "Milestone removed")}>Remove</button>}
                </li>
              ))}
            </ul>
          )}
          {isLead && (
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${inputCls} flex-1 min-w-[180px]`} placeholder="New milestone" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
              <input type="date" className={`${inputCls} !w-auto`} value={draft.dueDate} onChange={(e) => setDraft((d) => ({ ...d, dueDate: e.target.value }))} />
              <PrimaryBtn disabled={busy} onClick={add}>Add</PrimaryBtn>
            </div>
          )}
          <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Final completion criteria</div>
            {isLead ? (
              <>
                <textarea rows={2} className={inputCls} value={criteria} placeholder="What must be true for this project to be finished?" onChange={(e) => setCriteria(e.target.value)} />
                {criteria !== (project.completionCriteria || "") && <div className="flex justify-end"><PrimaryBtn disabled={busy} onClick={() => run(() => seoApi.updateProject(project._id, { completionCriteria: criteria }), "Saved")}>Save criteria</PrimaryBtn></div>}
              </>
            ) : <p className="text-sm text-slate-700 dark:text-slate-200">{project.completionCriteria || <span className="text-slate-400">Not set</span>}</p>}
          </div>
        </div>
      )}
    </Card>
  );
};

const OverviewTab = ({ project, base, basePath, meta, onProjectChanged }) => {
  const [w, setW] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    seoApi.workspace(project._id).then((r) => live && setW(r.data)).catch((e) => { if (live) { setFailed(true); toast.error(apiError(e)); } });
    return () => { live = false; };
  }, [project._id, tick]);

  if (failed) return <Empty>Could not load the workspace figures. Try again in a moment.</Empty>;
  if (!w) return <Loading />;

  const to = (tab, q) => `${base}/${tab}${q ? `?${q}` : ""}`;
  const sources = w.organic ? [...new Set(Object.values(w.organic.values).map((v) => v.source).filter(Boolean))] : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <StatCard label="Open tasks" value={w.tasks.open} icon={FiCheckSquare} tone="blue" to={to("tasks")} />
        <StatCard label="Blocked" value={w.tasks.blocked} icon={FiAlertOctagon} tone="slate" to={to("tasks")} danger />
        <StatCard label="Overdue tasks" value={w.tasks.overdue} icon={FiClock} tone="slate" to={to("tasks", "view=overdue")} danger />
        <StatCard label="Awaiting review" value={w.tasks.awaitingReview} icon={FiEye} tone="violet" to={to("tasks", "view=review")} />
        <StatCard label="Unassigned" value={w.tasks.unassigned} icon={FiUserX} tone="amber" to={to("tasks")} />
        <StatCard label="Open issues" value={w.issues.open} icon={FiAlertTriangle} tone="amber" to={to("issues")} />
        <StatCard label="Critical issues" value={w.issues.critical} icon={FiAlertCircle} tone="slate" to={to("issues")} danger />
        <StatCard label="Active goals" value={w.activeGoals} icon={FiTarget} tone="emerald" to={to("goals")} />
      </div>

      {w.alerts.length > 0 && (
        <Card title="Needs attention" subtitle={`${w.alerts.length} item${w.alerts.length === 1 ? "" : "s"} to look at`} icon={FiAlertTriangle} padded={false}>
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {w.alerts.map((a) => (
              <li key={a.key}>
                <Link to={workspacePath(basePath, project._id, a.link)} className="group flex items-center gap-3 pl-0 pr-4 py-3 hover:bg-emerald-50/40 dark:hover:bg-white/5 text-sm transition-colors">
                  <span className={`self-stretch w-1 rounded-r-full ${SEV_BAR[a.severity] || SEV_BAR.info}`} aria-hidden="true" />
                  <Badge tone={SEV_TONE[a.severity]}>{a.type}</Badge>
                  <span className="flex-1 min-w-0 text-slate-800 dark:text-slate-100">{a.message}</span>
                  <FiChevronRight size={16} className="shrink-0 text-slate-300 group-hover:text-emerald-500 transition-colors" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Commitment progress" icon={FiCheckSquare} action={<OpenLink to={to("commitments")}>Open</OpenLink>}>
          {w.commitment ? (
            <div className="space-y-2">
              <div className="text-xs text-slate-500">{w.commitment.label} · only verified work counts · cycle ends {fmtDate(w.commitment.endsOn)}</div>
              <ProgressBar value={w.commitment.percent} />
              <div className="text-sm text-slate-700 dark:text-slate-200">
                <b>{w.commitment.verified}</b> verified of <b>{w.commitment.committed}</b> committed
                {w.commitment.overdue > 0 && <span className="text-rose-600 font-semibold"> · {w.commitment.overdue} overdue</span>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              {project.executionCycle === "None" ? "This project has no recurring cycle." : "No approved commitments for the current cycle yet."}
            </p>
          )}
        </Card>

        <Card title="Keywords" icon={FiGlobe} action={<OpenLink to={to("keywords")}>Open</OpenLink>}>
          {w.keywords.tracked ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              {[["Tracked", w.keywords.tracked, "bg-slate-50 dark:bg-white/5"], ["Ranking", w.keywords.ranking, "bg-sky-50 dark:bg-sky-500/10"], ["Top 10", w.keywords.top10, "bg-emerald-50 dark:bg-emerald-500/10"], ["Not checked", w.keywords.notChecked, "bg-amber-50 dark:bg-amber-500/10"]].map(([l, v, bg]) => (
                <div key={l} className={`rounded-xl py-3 ${bg}`}><div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{v}</div><div className="text-xs font-medium text-slate-500 dark:text-slate-400">{l}</div></div>
              ))}
            </div>
          ) : <p className="text-sm text-slate-500">No keywords are being tracked yet.</p>}
        </Card>
      </div>

      <Card
        title={`Organic performance${w.organic ? ` — ${w.organic.label}` : ""}`}
        icon={FiGlobe}
        action={<OpenLink to={`${basePath}/integrations?project=${project._id}`}>Integrations &amp; figures</OpenLink>}
      >
        {w.organic ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(w.organic.values).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-500/10 dark:to-transparent border border-emerald-100/80 dark:border-white/10 px-4 py-3">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{v.label}</div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">{fmtNum(v.value, v.decimals)}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400">Source: {sources.join(", ") || "recorded figures"}. Figures that were not entered show “No data”, never zero.</p>
          </>
        ) : (
          <p className="text-sm text-slate-500">Not connected — no search or traffic figures have been recorded for this project. Map the client’s properties or enter the monthly figures under Integrations.</p>
        )}
      </Card>

      <Card title="Upcoming milestones" icon={FiCalendar}>
        {w.milestones.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing is scheduled in the next 60 days.</p>
        ) : (
          <ul className="space-y-1.5">
            {w.milestones.map((m, i) => {
              const row = (
                <div className="flex items-center gap-3 text-sm">
                  <span className={`w-24 shrink-0 text-xs tabular-nums ${m.overdue ? "text-rose-600 font-semibold" : "text-slate-500"}`}>{fmtDate(m.date)}</span>
                  <Badge tone={m.overdue ? "red" : "slate"}>{m.type}</Badge>
                  <span className="text-slate-800 dark:text-slate-100">{m.label}{m.overdue ? " · overdue" : ""}</span>
                </div>
              );
              return <li key={i}>{m.link ? <Link to={workspacePath(basePath, project._id, m.link)} className="block hover:bg-slate-50 dark:hover:bg-white/5 rounded -mx-1 px-1 py-0.5">{row}</Link> : row}</li>;
            })}
          </ul>
        )}
      </Card>

      <MilestonesCard project={project} meta={meta} onChanged={() => { setTick((t) => t + 1); onProjectChanged(); }} />

      <Card title="Project details" icon={FiGlobe}>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3">
          <Info label="Project manager">{project.projectManager && <Avatar user={project.projectManager} />}</Info>
          <Info label="Primary specialist">{project.primarySpecialist && <Avatar user={project.primarySpecialist} />}</Info>
          <Info label="Supporting">{project.supportingSpecialists?.length ? project.supportingSpecialists.map((u) => u.name).join(", ") : null}</Info>
          <Info label="Website">
            {project.website && <a href={/^https?:\/\//i.test(project.website) ? project.website : `https://${project.website}`} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline inline-flex items-center gap-1 break-all">{project.website}<FiExternalLink size={12} /></a>}
          </Info>
          <Info label="Services">{project.services?.length ? project.services.join(", ") : null}</Info>
          <Info label="Type / cycle">{[project.projectType, project.executionCycle === "None" ? "Single plan" : project.executionCycle].filter(Boolean).join(" · ")}</Info>
          <Info label="Start">{fmtDate(project.startDate) !== "—" ? fmtDate(project.startDate) : null}</Info>
          <Info label="End">{project.endDate ? fmtDate(project.endDate) : null}</Info>
          <Info label="Target location">{project.targetLocation}</Info>
          <Info label="Target audience">{project.targetAudience}</Info>
          <div className="col-span-2"><Info label="Business objective">{project.businessObjective}</Info></div>
        </dl>
      </Card>
    </div>
  );
};

const UpdatesTab = ({ project, onPosted }) => {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const post = async () => {
    if (text.trim().length < 3) return toast.error("Write the update first");
    setSaving(true);
    try {
      await seoApi.postUpdate(project._id, text.trim());
      setText("");
      toast.success("Update added");
      onPosted();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const items = [...(project.activity || [])].reverse();
  return (
    <div className="space-y-4 max-w-3xl">
      <Card title="Add an update">
        <textarea className={`${inputCls} min-h-[80px]`} maxLength={1000} placeholder="Share progress, a client conversation or a decision — the whole team on this project can see it." value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex justify-end"><PrimaryBtn onClick={post} disabled={saving || text.trim().length < 3}>{saving ? "Posting…" : "Post update"}</PrimaryBtn></div>
      </Card>
      <Card title="Timeline">
        {items.length === 0 ? <p className="text-sm text-slate-500">No activity yet.</p> : (
          <ul className="space-y-3">
            {items.map((a, i) => (
              <li key={i} className="flex gap-3 text-sm rounded-xl bg-slate-50/70 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 p-3.5">
                <span className="w-36 shrink-0 text-xs font-medium text-slate-400 pt-0.5">{a.at ? new Date(a.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : ""}</span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-100">{a.user?.name || "System"}</span>
                    <Badge tone={a.action === "update" ? "green" : "slate"}>{a.action === "update" ? "Update" : a.action}</Badge>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words">{a.detail || a.action}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

const SeoWorkspace = ({ meta, basePath }) => {
  const { projectId, tab: tabParam } = useParams();
  const navigate = useNavigate();
  const tab = TAB_KEYS.includes(tabParam) ? tabParam : "overview";
  const [project, setProject] = useState(null);
  const [error, setError] = useState("");
  const base = `${basePath}/projects/${projectId}`;

  const load = useCallback(() => seoApi.project(projectId).then((r) => { setProject(r.data); setError(""); }).catch((e) => setError(e?.response?.status === 404 ? "This SEO project was not found, or you are not a member of it." : apiError(e))), [projectId]);
  useEffect(() => { setProject(null); load(); }, [load]);

  if (error) return (
    <div className="p-6 space-y-3">
      <Empty>{error}</Empty>
      <Link to={`${basePath}/projects`} className="text-sm font-semibold text-emerald-600">← Back to SEO projects</Link>
    </div>
  );
  if (!project) return <div className="p-6"><Loading /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-5 max-w-[1680px] mx-auto">
      <header className="relative overflow-hidden rounded-3xl border border-emerald-100/80 dark:border-white/10 bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-emerald-500/10 dark:via-[#161616] dark:to-sky-500/5 shadow-sm">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/25 blur-3xl dark:bg-emerald-500/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-10 -bottom-24 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/5" aria-hidden="true" />
        <div className="relative px-5 pt-5 pb-4 md:px-7 md:pt-6 space-y-4">
          <Link to={`${basePath}/projects`} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 transition-colors"><FiArrowLeft size={14} /> SEO projects</Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <span className="shrink-0 h-14 w-14 md:h-16 md:w-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-lg md:text-xl font-extrabold shadow-lg shadow-emerald-600/30 flex items-center justify-center">
                {initialsOf(project.client?.companyName || project.name)}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400 truncate">{project.client?.companyName || "SEO project"}</p>
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white">{project.name}</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge value={project.status} />
              <Badge value={project.health} />
              {project.phase && <Badge tone="violet">{project.phase}</Badge>}
              <GuideButton guide="workspace" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
            {project.projectManager && <span className="inline-flex items-center gap-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">PM</span><Avatar user={project.projectManager} size={22} /></span>}
            {project.primarySpecialist && <span className="inline-flex items-center gap-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Specialist</span><Avatar user={project.primarySpecialist} size={22} /></span>}
            {(project.startDate || project.endDate) && (
              <span className="inline-flex items-center gap-1.5"><FiCalendar size={14} className="text-slate-400" />{fmtDate(project.startDate)}{project.endDate ? ` → ${fmtDate(project.endDate)}` : ""}</span>
            )}
            {project.website && (
              <a href={/^https?:\/\//i.test(project.website) ? project.website : `https://${project.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-emerald-600 hover:underline break-all"><FiGlobe size={14} />{project.website}<FiExternalLink size={12} /></a>
            )}
          </div>
        </div>
        <nav className="relative flex gap-0.5 overflow-x-auto border-t border-emerald-100/80 dark:border-white/10 bg-white/70 dark:bg-black/20 backdrop-blur px-3 md:px-5" role="tablist" aria-label="Project workspace">
          {TABS.map(([k, label]) => (
            <Link key={k} to={k === "overview" ? base : `${base}/${k}`} role="tab" aria-selected={tab === k} className={tabCls(tab === k)}>
              {label}
              <TabUnderline active={tab === k} />
            </Link>
          ))}
        </nav>
      </header>

      {tab === "overview" && <OverviewTab project={project} base={base} basePath={basePath} meta={meta} onProjectChanged={load} />}
      {tab === "updates" && <UpdatesTab project={project} onPosted={load} />}
      {!["overview", "updates"].includes(tab) && (
        <SeoEmbedContext.Provider key={`${projectId}:${tab}`} value={{ projectId }}>
          {tab === "goals" && <SeoGoals meta={meta} />}
          {tab === "commitments" && (
            <SeoCommitments
              meta={meta}
              projects={[project]}
              fixedProject={projectId}
              onOpenTasks={(commitment, cycle) => navigate(`${base}/tasks?commitment=${commitment}&cycle=${encodeURIComponent(cycle)}`)}
            />
          )}
          {tab === "tasks" && <SeoTasks meta={meta} />}
          {tab === "keywords" && <SeoKeywords meta={meta} />}
          {tab === "issues" && <SeoIssues meta={meta} />}
          {tab === "reports" && <SeoReports meta={meta} />}
        </SeoEmbedContext.Provider>
      )}
    </div>
  );
};

export default SeoWorkspace;
