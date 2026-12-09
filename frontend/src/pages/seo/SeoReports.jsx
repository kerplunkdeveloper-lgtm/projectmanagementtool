import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiArrowLeft, FiDownload, FiFileText, FiPrinter } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { useSeoEmbed } from "./seoEmbed";
import { Avatar, Badge, Empty, GhostBtn, PageShell, PrimaryBtn, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Change, Loading, NoProjects, ProgressBar, downloadBlob, fmtNum, monthOptions, selCls } from "./seoShared";

const STATUS_TONE = { Draft: "slate", "In Review": "violet", "Changes Requested": "amber", Approved: "green", "Not started": "slate" };

const Section = ({ title, hint, children }) => (
  <section className="space-y-2 break-inside-avoid">
    <div>
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
    {children}
  </section>
);

const cTh = `${th} !px-3 !py-2 !text-[11px]`;
const cTd = `${td} !px-3 !py-2 !text-xs`;

const Table = ({ head, children }) => (
  <div className={tableWrap}><table className="w-full"><thead><tr>{head.map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);

const Narrative = ({ label, value, onChange, editable, rows = 4, placeholder }) => (
  <Section title={label}>
    {editable ? <textarea rows={rows} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      : <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-200">{value || <span className="text-slate-400">Nothing recorded.</span>}</p>}
  </Section>
);

const ReportEditor = ({ projectId, periodKey, onBack }) => {
  const [res, setRes] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState("");

  const load = useCallback(() => seoApi.report(projectId, periodKey).then((r) => {
    setRes(r.data);
    const rep = r.data.report;
    setForm({ executiveSummary: rep.executiveSummary || "", contentNotes: rep.contentNotes || "", localNotes: rep.localNotes || "", outstandingNotes: rep.outstandingNotes || "", recommendations: rep.recommendations || "" });
  }).catch((e) => { toast.error(apiError(e)); onBack(); }), [projectId, periodKey, onBack]);
  useEffect(() => { setRes(null); load(); }, [load]);

  if (!res || !form) return <Loading />;
  const { report, data: d, permissions: perm } = res;
  const setF = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (quiet) => {
    await seoApi.saveReport(projectId, periodKey, form);
    if (!quiet) toast.success("Draft saved");
  };
  const wrap = (fn) => async () => { setBusy(true); try { await fn(); await load(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } };
  const submit = wrap(async () => { await save(true); await seoApi.submitReport(projectId, periodKey); toast.success("Submitted for approval"); });
  const review = (action) => wrap(async () => {
    if (action === "changes" && !comment.trim()) throw new Error("Tell the preparer what needs to change");
    await seoApi.reviewReport(projectId, periodKey, action, comment);
    toast.success(action === "approve" ? "Report approved" : "Sent back for changes");
    setComment("");
  });
  const exportCsv = async () => {
    try { const r = await seoApi.exportReport(projectId, periodKey); downloadBlob(r.data, `seo-report-${d.project.name}-${periodKey}.csv`); } catch (e) { toast.error(apiError(e)); }
  };

  const editable = perm.canEdit;
  const t = d.commitments.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button type="button" onClick={onBack} className="text-sm text-slate-500 hover:text-emerald-600 inline-flex items-center gap-1"><FiArrowLeft /> All reports</button>
        <div className="flex items-center gap-2">
          <Badge tone={STATUS_TONE[report.status]}>{report.status}</Badge>
          {perm.canExport && <><GhostBtn onClick={exportCsv}><FiDownload className="inline -mt-0.5 mr-1" />Export CSV</GhostBtn><GhostBtn onClick={() => window.print()}><FiPrinter className="inline -mt-0.5 mr-1" />Print / PDF</GhostBtn></>}
          {perm.canSubmit && <><GhostBtn disabled={busy} onClick={wrap(() => save(false))}>Save draft</GhostBtn><PrimaryBtn disabled={busy} onClick={submit}>Submit for approval</PrimaryBtn></>}
          {!report._id && perm.canEdit && <GhostBtn disabled={busy} onClick={wrap(() => save(false))}>Save draft</GhostBtn>}
        </div>
      </div>

      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">{d.project.name} — SEO report, {d.period.label}</h1>
        <p className="text-xs text-slate-500 mt-1">
          {d.project.website && <>{d.project.website} · </>}
          {res.frozen ? `Figures frozen when submitted on ${fmtDate(report.frozenAt)}` : "Live preview — figures freeze when the report is submitted"}
          {report.approvedBy?.name && <> · approved by {report.approvedBy.name} on {fmtDate(report.approvedAt)}</>}
        </p>
        {report.status === "Changes Requested" && report.reviewComment && <div className="mt-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-sm text-amber-800 dark:text-amber-300">Changes requested: {report.reviewComment}</div>}
      </div>

      {perm.canReview && (
        <div className="p-4 rounded-xl border border-violet-200 dark:border-violet-500/30 space-y-3 print:hidden">
          <h3 className="text-sm font-bold">Review this report</h3>
          <textarea rows={2} className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Required when requesting changes" />
          <div className="flex gap-2 justify-end"><GhostBtn disabled={busy} onClick={review("changes")}>Request changes</GhostBtn><PrimaryBtn disabled={busy} onClick={review("approve")}>Approve report</PrimaryBtn></div>
        </div>
      )}

      <Narrative label="Executive summary" editable={editable} value={form.executiveSummary} onChange={setF("executiveSummary")} rows={5} placeholder="What was done this month, what the numbers show, and what the client should know." />

      <div className="space-y-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-600 border-b border-emerald-200 dark:border-emerald-500/30 pb-1">Work delivered — verified by the SEO lead</h2>
        <Section title={`Monthly commitments — ${d.commitments.cycleLabel}`}>
          {d.commitments.rows.length === 0 ? <Empty>No approved commitments for this cycle.</Empty> : (
            <Table head={["Commitment", "Category", "Committed", "Verified", "Remaining", "Overdue"]}>
              {d.commitments.rows.map((r, i) => <tr key={i}><td className={`${td} font-medium`}>{r.name}</td><td className={td}>{r.category}</td><td className={td}>{r.committed}</td><td className={`${td} font-semibold`}>{r.verified}</td><td className={td}>{r.remaining}</td><td className={`${td} ${r.overdue ? "text-rose-600 font-semibold" : ""}`}>{r.overdue}</td></tr>)}
              <tr><td className={`${td} font-bold`} colSpan={2}>Total</td><td className={`${td} font-bold`}>{t.committed}</td><td className={`${td} font-bold`}>{t.verified}</td><td className={`${td} font-bold`}>{t.remaining}</td><td className={`${td} font-bold`}>{t.overdue}</td></tr>
            </Table>
          )}
        </Section>
        <Section title={`Completed SEO activities (${d.activities.count})`}>
          {d.activities.count === 0 ? <Empty>No verified tasks were completed in this month.</Empty> : (
            <>
              <div className="flex flex-wrap gap-2">{d.activities.byCategory.map((c) => <Badge key={c.category} tone="blue">{c.category}: {c.count} task{c.count > 1 ? "s" : ""} · {c.qty} units</Badge>)}</div>
              <Table head={["Task", "Category", "Qty", "Done by", "Completed", "Pages"]}>
                {d.activities.items.map((a, i) => <tr key={i}><td className={`${td} font-medium`}>{a.title}</td><td className={td}>{a.category}{a.subcategory ? ` · ${a.subcategory}` : ""}</td><td className={td}>{a.qty}</td><td className={td}>{a.by || "—"}</td><td className={td}>{fmtDate(a.completedAt)}</td><td className={`${td} text-xs font-mono max-w-[220px] truncate`} title={a.urls.join("\n")}>{a.urls[0] || "—"}{a.urls.length > 1 ? ` +${a.urls.length - 1}` : ""}</td></tr>)}
              </Table>
            </>
          )}
        </Section>
        <Narrative label="Content optimisation" editable={editable} value={form.contentNotes} onChange={setF("contentNotes")} rows={3} placeholder="Pages and articles optimised or published, and why." />
        <Narrative label="Local SEO performance" editable={editable} value={form.localNotes} onChange={setF("localNotes")} rows={3} placeholder="Business Profile updates, reviews, citations and local visibility." />
      </div>

      <div className="space-y-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-blue-600 border-b border-blue-200 dark:border-blue-500/30 pb-1">Business results — separate from work completed</h2>
        <Section title="Organic performance" hint={`Compared with ${d.performance.previousLabel}. Figures are exactly as recorded; a dash means no data.`}>
          {!d.performance.available ? <Empty>No data — organic figures have not been connected or entered for {d.period.label}.</Empty> : (
            <Table head={["Metric", d.period.label, d.performance.previousLabel, "Change", "Source"]}>
              {d.performance.fields.map((f) => {
                const pct = f.changePct;
                const good = f.lowerIsBetter ? pct < 0 : pct > 0;
                return <tr key={f.key}><td className={`${td} font-medium`}>{f.label}</td><td className={`${td} font-semibold`}>{f.current == null ? "No data" : fmtNum(f.current, f.decimals)}</td><td className={td}>{f.previous == null ? "No data" : fmtNum(f.previous, f.decimals)}</td><td className={`${td} ${pct == null ? "text-slate-400" : good ? "text-emerald-600" : pct === 0 ? "" : "text-rose-600"} font-semibold`}>{pct == null ? "—" : `${pct > 0 ? "+" : ""}${pct}%`}</td><td className={`${td} text-xs`}>{f.source || "—"}</td></tr>;
              })}
            </Table>
          )}
        </Section>
        <Section title="Client goals and actual results">
          {d.goals.length === 0 ? <Empty>No active goals cover this month.</Empty> : (
            <Table head={["Goal", "Metric", "Baseline", "Target", "Actual", "Progress", "Status"]}>
              {d.goals.map((g, i) => <tr key={i}><td className={`${td} font-medium`}>{g.title}</td><td className={td}>{g.metric}</td><td className={td}>{fmtNum(g.baseline, true)}</td><td className={td}>{fmtNum(g.target, true)}</td><td className={`${td} font-semibold`}>{g.actual == null ? "No data" : fmtNum(g.actual, true)}</td><td className={td}>{g.progress == null ? "—" : <ProgressBar value={g.progress} />}</td><td className={td}>{g.status}</td></tr>)}
            </Table>
          )}
        </Section>
        <Section title="Keyword performance" hint="Exact rank checks recorded in Keyword Tracking, compared with the end of the previous month.">
          {d.keywords.summary.tracked === 0 ? <Empty>No keyword rank checks were recorded for this month.</Empty> : (
            <>
              {d.keywords.summary.notChecked > 0 && <p className="text-xs text-amber-600">{d.keywords.summary.notChecked} tracked keyword(s) had no rank check this month and are not included below.</p>}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                {[["Checked", d.keywords.summary.tracked, null], ["Top 3", d.keywords.summary.top3, d.keywords.previous?.top3], ["Top 10", d.keywords.summary.top10, d.keywords.previous?.top10], ["Avg position", d.keywords.summary.avgPosition ?? "—", d.keywords.previous?.avgPosition], ["Improved", d.keywords.counts.improved, null], ["Declined", d.keywords.counts.declined, null]].map(([l, v, prev]) => (
                  <div key={l} className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-bold">{v}</div>{prev != null && <div className="text-xs text-slate-400">prev {prev}</div>}</div>
                ))}
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {[["Biggest improvements", d.keywords.improved], ["Biggest declines", d.keywords.declined]].map(([title, list]) => (
                  <div key={title}><h3 className="text-xs font-bold mb-1">{title}</h3>
                    {list.length === 0 ? <p className="text-xs text-slate-400">None.</p> : <Table head={["Keyword", "From", "To", "Change"]}>{list.map((k, i) => <tr key={i}><td className={td}>{k.keyword}</td><td className={td}>{k.startPosition ?? "—"}</td><td className={td}>{k.endPosition ?? "NR"}</td><td className={td}><Change value={k.change} /></td></tr>)}</Table>}
                  </div>
                ))}
              </div>
            </>
          )}
        </Section>
      </div>

      <Section title="Technical issues">
        <div className="grid md:grid-cols-3 gap-3 text-sm">
          {[["Identified this month", d.issues.identified], ["Resolved this month", d.issues.resolved], ["Outstanding", d.issues.outstanding]].map(([title, list]) => (
            <div key={title} className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
              <div className="text-xs font-bold mb-1">{title} ({list.length})</div>
              {list.length === 0 ? <div className="text-xs text-slate-400">None</div> : <ul className="text-xs space-y-1">{list.slice(0, 12).map((i, n) => <li key={n}><Badge tone={i.severity === "Critical" ? "red" : i.severity === "High" ? "amber" : "slate"}>{i.severity}</Badge> {i.title}</li>)}</ul>}
            </div>
          ))}
        </div>
      </Section>
      <Narrative label="Other outstanding items" editable={editable} value={form.outstandingNotes} onChange={setF("outstandingNotes")} rows={3} placeholder="Anything blocked, waiting on the client, or carried into next month." />
      <Narrative label="Next-month recommendations" editable={editable} value={form.recommendations} onChange={setF("recommendations")} rows={4} placeholder="What should happen next month and why." />

      {report.history?.length > 0 && (
        <Section title="History">
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 print:hidden">{[...report.history].reverse().map((h, i) => <li key={i}><span className="text-slate-400">{fmtDate(h.at)}</span> · {h.action.replace("_", " ")}{h.by?.name ? ` by ${h.by.name}` : ""}{h.note ? ` — ${h.note}` : ""}</li>)}</ul>
        </Section>
      )}
    </div>
  );
};

const SeoReports = ({ meta }) => {
  const embed = useSeoEmbed();
  const fixedProject = embed?.projectId || "";
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("");
  const [pick, setPick] = useState({ project: fixedProject, period: monthOptions(2)[1]?.key || "" });
  const openProject = fixedProject || params.get("project");
  const periodParam = params.get("period");
  const open = useMemo(() => (openProject && periodParam ? { projectId: openProject, periodKey: periodParam } : null), [openProject, periodParam]);

  const load = useCallback(() => seoApi.reports(status ? { status } : {}).then((r) => {
    // Inside a project workspace only that project's reports are shown
    const d = fixedProject
      ? { ...r.data, projects: r.data.projects.filter((p) => p._id === fixedProject), due: r.data.due.filter((x) => x.project._id === fixedProject), reports: r.data.reports.filter((x) => x.project._id === fixedProject) }
      : r.data;
    setData(d);
    setPick((p) => ({ ...p, project: p.project || d.projects[0]?._id || "" }));
  }).catch((e) => toast.error(apiError(e))), [status, fixedProject]);
  useEffect(() => { if (!open) load(); }, [load, open]);

  const openReport = (projectId, periodKey) => setParams(fixedProject ? { period: periodKey } : { project: projectId, period: periodKey });
  const back = useCallback(() => setParams({}), [setParams]);

  if (open) return <PageShell title="Monthly Report" icon={FiFileText} guide="reports" compact><ReportEditor projectId={open.projectId} periodKey={open.periodKey} onBack={back} /></PageShell>;
  if (!data) return <PageShell title="Reports" icon={FiFileText} compact><Loading /></PageShell>;
  if (!data.projects.length) return <PageShell title="Reports" icon={FiFileText} compact><NoProjects /></PageShell>;

  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <PageShell title="Reports" icon={FiFileText} guide="reports" compact subtitle={`Monthly client reports. A month’s report is due by day ${meta.reportDueDay} of the next month. Specialists prepare; a lead or manager approves.`}>
      <Toolbar className="!p-2.5 !gap-2">
        {!fixedProject && <select className={cSel} value={pick.project} onChange={(e) => setPick((p) => ({ ...p, project: e.target.value }))}>{data.projects.map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}</select>}
        <select className={cSel} value={pick.period} onChange={(e) => setPick((p) => ({ ...p, period: e.target.value }))}>{monthOptions(24).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
        <PrimaryBtn className="!px-3 !py-1.5 !text-xs" onClick={() => pick.project && pick.period && openReport(pick.project, pick.period)}>Open / prepare report</PrimaryBtn>
      </Toolbar>

      {data.due.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Due now</h2>
          <Table head={["Client / project", "Month", "Status", "Due", "Specialist", ""]}>
            {data.due.map((r) => (
              <tr key={`${r.project._id}${r.periodKey}`}>
                <td className={`${cTd} font-medium text-slate-900 dark:text-white`}>{r.project.client?.companyName} — {r.project.name}</td>
                <td className={cTd}>{r.periodLabel}</td>
                <td className={cTd}><Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge></td>
                <td className={`${cTd} ${r.overdue ? "text-rose-600 font-semibold" : ""}`}>{fmtDate(r.dueAt)}{r.overdue ? " · overdue" : ""}</td>
                <td className={cTd}><Avatar user={r.project.primarySpecialist} size={20} /></td>
                <td className={cTd}><button type="button" className="text-[11px] text-emerald-600 font-semibold" onClick={() => openReport(r.project._id, r.periodKey)}>{r.status === "Not started" ? "Prepare" : "Open"}</button></td>
              </tr>
            ))}
          </Table>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">All reports</h2>
          <select className={cSel} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{["Draft", "In Review", "Changes Requested", "Approved"].map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {data.reports.length === 0 ? <Empty compact>No reports yet.</Empty> : (
          <Table head={["Client / project", "Month", "Status", "Prepared by", "Submitted", "Approved", ""]}>
            {data.reports.map((r) => (
              <tr key={r._id}>
                <td className={`${cTd} font-medium text-slate-900 dark:text-white`}>{r.project.client?.companyName} — {r.project.name}</td>
                <td className={cTd}>{r.periodKey}</td>
                <td className={cTd}><Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge></td>
                <td className={cTd}>{r.preparedBy?.name || "—"}</td>
                <td className={cTd}>{fmtDate(r.submittedAt)}</td>
                <td className={cTd}>{r.approvedAt ? `${fmtDate(r.approvedAt)}${r.approvedBy?.name ? ` · ${r.approvedBy.name}` : ""}` : "—"}</td>
                <td className={cTd}><button type="button" className="text-[11px] text-emerald-600 font-semibold" onClick={() => openReport(r.project._id, r.periodKey)}>Open</button></td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </PageShell>
  );
};

export default SeoReports;
