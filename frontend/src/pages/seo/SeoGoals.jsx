import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiTarget } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Loading, NoProjects, ProgressBar, ProjectSelect, fmtNum, istToday, selCls, useSeoProjects } from "./seoShared";

const STATUS_TONE = { Draft: "slate", Active: "blue", Achieved: "green", Missed: "red", Cancelled: "slate" };

const periodKeyOptions = (period) => {
  const y = Number(istToday().slice(0, 4));
  if (period === "Annual") return [y - 1, y, y + 1].map(String);
  if (period === "Quarterly") return [y - 1, y, y + 1].flatMap((yy) => [1, 2, 3, 4].map((q) => `${yy}-Q${q}`));
  return null; // monthly uses <input type="month">
};
const defaultPeriodKey = (period) => {
  const t = istToday();
  if (period === "Annual") return t.slice(0, 4);
  if (period === "Quarterly") return `${t.slice(0, 4)}-Q${Math.floor((Number(t.slice(5, 7)) - 1) / 3) + 1}`;
  return t.slice(0, 7);
};

const empty = { title: "", category: "", businessObjective: "", metric: "", unit: "", baselineValue: "", targetValue: "", period: "Monthly", periodKey: defaultPeriodKey("Monthly"), dataSource: "Manual", owner: "", deadline: "", notes: "", countsForKpi: true, kpiExclusionReason: "", approve: false };

const GoalDrawer = ({ open, onClose, meta, project, editing, onSaved }) => {
  const [f, setF] = useState(empty);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setF(editing ? { ...empty, ...editing, owner: editing.owner?._id || "", baselineValue: editing.baselineValue ?? "", targetValue: editing.targetValue ?? "", deadline: editing.deadline ? editing.deadline.slice(0, 10) : "" } : { ...empty, owner: project?.primarySpecialist?._id || "" });
  }, [open, editing, project]);

  const changePeriod = (p) => setF((x) => ({ ...x, period: p, periodKey: defaultPeriodKey(p) }));
  const options = periodKeyOptions(f.period);
  const suggestions = meta.goal.metricSuggestions[f.category] || [];

  const submit = async (extra = {}) => {
    setSaving(true);
    try {
      const body = { ...f, ...extra, baselineValue: f.baselineValue === "" ? null : f.baselineValue, deadline: f.deadline || null, owner: f.owner || null };
      delete body._id; delete body.progress; delete body.valueHistory; delete body.approvedBy; delete body.status;
      if (editing) {
        const status = extra.status;
        await seoApi.updateGoal(editing._id, status ? { ...body, status } : body);
      } else await seoApi.createGoal(project._id, body);
      toast.success(editing ? "Goal updated" : f.approve ? "Goal approved" : "Goal saved as draft");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const transitions = { Draft: ["Active", "Cancelled"], Active: ["Achieved", "Missed", "Cancelled"], Achieved: ["Active"], Missed: ["Active"], Cancelled: ["Draft"] };

  return (
    <Drawer open={open} onClose={onClose} width="max-w-2xl" title={editing ? "Edit goal" : "New client goal"}
      subtitle="Targets are set per client from their own baseline — no ranking or growth is promised by default."
      footer={
        <>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
          {editing && (transitions[editing.status] || []).map((st) => <GhostBtn key={st} disabled={saving} onClick={() => submit({ status: st })}>{st === "Active" && editing.status === "Draft" ? "Approve & activate" : `Mark ${st.toLowerCase()}`}</GhostBtn>)}
          <PrimaryBtn onClick={() => submit()} disabled={saving}>{saving ? "Saving…" : "Save"}</PrimaryBtn>
        </>
      }>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Goal title" required full><input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Category" required>
          <select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}><option value="">Select…</option>{meta.goal.categories.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Data source">
          <select className={inputCls} value={f.dataSource} onChange={(e) => set("dataSource", e.target.value)}>{meta.goal.sources.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Business objective" full><textarea rows={2} className={inputCls} value={f.businessObjective} onChange={(e) => set("businessObjective", e.target.value)} placeholder="Why this matters to the client" /></Field>
        <Field label="Metric" required>
          <input className={inputCls} list="seo-goal-metrics" value={f.metric} onChange={(e) => set("metric", e.target.value)} />
          <datalist id="seo-goal-metrics">{suggestions.map((m) => <option key={m} value={m} />)}</datalist>
        </Field>
        <Field label="Unit"><input className={inputCls} value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="%, clicks, position…" /></Field>
        <Field label="Baseline value" hint="Where the client started"><input type="number" step="any" className={inputCls} value={f.baselineValue} onChange={(e) => set("baselineValue", e.target.value)} /></Field>
        <Field label="Target value" required hint="Lower than the baseline is fine for “lower is better” metrics like position"><input type="number" step="any" className={inputCls} value={f.targetValue} onChange={(e) => set("targetValue", e.target.value)} /></Field>
        <Field label="Measurement period">
          <select className={inputCls} value={f.period} onChange={(e) => changePeriod(e.target.value)}>{meta.goal.periods.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
        <Field label="Period">
          {options ? <select className={inputCls} value={f.periodKey} onChange={(e) => set("periodKey", e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
            : <input type="month" className={inputCls} value={f.periodKey} onChange={(e) => e.target.value && set("periodKey", e.target.value)} />}
        </Field>
        <Field label="Responsible employee">
          <select className={inputCls} value={f.owner} onChange={(e) => set("owner", e.target.value)}><option value="">Unassigned</option>{meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select>
        </Field>
        <Field label="Target deadline"><input type="date" className={inputCls} value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></Field>
        <Field label="Notes" full><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <div className="col-span-2 p-3 rounded-lg border border-slate-200 dark:border-white/10 space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.countsForKpi} onChange={(e) => set("countsForKpi", e.target.checked)} /> Count this goal in the owner’s KPI</label>
          {!f.countsForKpi && <input className={inputCls} placeholder="Why is it excluded? (e.g. result depends on client approvals)" value={f.kpiExclusionReason} onChange={(e) => set("kpiExclusionReason", e.target.value)} />}
        </div>
        {!editing && <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.approve} onChange={(e) => set("approve", e.target.checked)} /> Approve now (otherwise saved as a draft)</label>}
      </div>
    </Drawer>
  );
};

const ActualDrawer = ({ goal, meta, onClose, onSaved }) => {
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [source, setSource] = useState("Manual");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (goal) { setValue(""); setNote(""); setSource(goal.dataSource || "Manual"); } }, [goal]);

  const save = async () => {
    if (value === "") return toast.error("Enter the measured value");
    setBusy(true);
    try { await seoApi.recordGoalActual(goal._id, { value, note, source }); toast.success("Measurement recorded"); onSaved(); onClose(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={!!goal} onClose={onClose} title="Update measured value" subtitle={goal ? `${goal.title} — ${goal.metric}` : ""}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn disabled={busy} onClick={save}>Save measurement</PrimaryBtn></>}>
      {goal && (
        <div className="space-y-4">
          <div className="text-xs text-slate-500">Baseline {fmtNum(goal.baselineValue, true)} → target {fmtNum(goal.targetValue, true)} {goal.unit} · current {goal.actualValue == null ? "no data" : fmtNum(goal.actualValue, true)}</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Measured value" required><input type="number" step="any" className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
            <Field label="Where it came from"><select className={inputCls} value={source} onChange={(e) => setSource(e.target.value)}>{meta.goal.sources.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Note" full><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Search Console, 1–30 Nov" /></Field>
          </div>
          {goal.valueHistory?.length > 0 && (
            <section>
              <h3 className="text-sm font-bold mb-2">Measurement history</h3>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {[...goal.valueHistory].reverse().map((h, i) => <li key={i}><span className="text-slate-400">{fmtDate(h.at)}</span> · <b>{fmtNum(h.value, true)}</b> · {h.source}{h.by?.name ? ` · ${h.by.name}` : ""}{h.note ? ` — ${h.note}` : ""}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
};

const SeoGoals = ({ meta }) => {
  const { projects, projectId, project, select } = useSeoProjects();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ period: "", status: "" });
  const [drawer, setDrawer] = useState(null);
  const [measure, setMeasure] = useState(null);
  const lead = meta.permissions.isLead;

  const load = useCallback(() => {
    if (!projectId) return Promise.resolve();
    setLoading(true);
    return seoApi.goals(projectId, Object.fromEntries(Object.entries(filters).filter(([, v]) => v))).then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))).finally(() => setLoading(false));
  }, [projectId, filters]);
  useEffect(() => { load(); }, [load]);

  if (!projects) return <PageShell title="Goals & Targets"><Loading /></PageShell>;
  if (!projects.length) return <PageShell title="Goals & Targets"><NoProjects /></PageShell>;
  const s = data?.summary;
  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <PageShell title="Goals & Targets" icon={FiTarget} guide="goals" compact subtitle="Client-specific objectives with a baseline, a target and a measured value. Progress comes only from recorded measurements."
      actions={lead && <PrimaryBtn className="!px-3 !py-2 !text-xs" onClick={() => setDrawer({ editing: null })}><FiPlus className="inline -mt-0.5 mr-1" />New goal</PrimaryBtn>}>
      <Toolbar className="!p-2.5 !gap-2">
        <ProjectSelect projects={projects} value={projectId} onChange={select} />
        <select className={cSel} value={filters.period} onChange={(e) => setFilters((f) => ({ ...f, period: e.target.value }))}><option value="">All periods</option>{meta.goal.periods.map((p) => <option key={p}>{p}</option>)}</select>
        <select className={cSel} value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}><option value="">All statuses</option>{meta.goal.statuses.map((p) => <option key={p}>{p}</option>)}</select>
      </Toolbar>
      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[["Goals", s.total], ["Active", s.active], ["Achieved", s.achieved], ["Missed", s.missed], ["Active, no measurement", s.noData]].map(([l, v]) => (
            <div key={l} className="px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-sm">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{l}</div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      )}
      {loading && !data ? <Loading /> : !data?.goals.length ? <Empty compact>No goals for this project yet.{lead ? " Create the first one from the client’s agreed objectives." : ""}</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr>{["Goal", "Metric", "Baseline", "Target", "Actual", "Progress", "Period", "Owner", "Deadline", "Source", "Status", ""].map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead>
            <tbody>
              {data.goals.map((g) => (
                <tr key={g._id}>
                  <td className={cTd}>
                    <button type="button" className="font-semibold text-left text-slate-900 dark:text-white hover:text-emerald-600 disabled:hover:text-inherit" disabled={!lead} onClick={() => setDrawer({ editing: g })}>{g.title}</button>
                    <div className="text-[11px] text-slate-500">{g.category}{!g.countsForKpi && " · excluded from KPI"}</div>
                  </td>
                  <td className={cTd}>{g.metric}{g.unit ? ` (${g.unit})` : ""}</td>
                  <td className={cTd}>{fmtNum(g.baselineValue, true)}</td>
                  <td className={cTd}>{fmtNum(g.targetValue, true)}{g.lowerIsBetter && <span className="text-[10px] text-slate-400"> ↓</span>}</td>
                  <td className={`${cTd} font-semibold`}>{g.actualValue == null ? <span className="text-slate-400 font-normal">No data</span> : fmtNum(g.actualValue, true)}</td>
                  <td className={cTd}>{g.progress == null ? <span className="text-slate-400 text-[11px]">Not measured</span> : <ProgressBar value={g.progress} />}</td>
                  <td className={cTd}>{g.period} · {g.periodKey}</td>
                  <td className={cTd}><Avatar user={g.owner} size={20} /></td>
                  <td className={`${cTd} ${g.overdue ? "text-rose-600 font-semibold" : ""}`}>{fmtDate(g.deadline)}</td>
                  <td className={cTd}>{g.dataSource}</td>
                  <td className={cTd}><Badge tone={STATUS_TONE[g.status]}>{g.status}</Badge></td>
                  <td className={cTd}>{g.status === "Active" && <button type="button" className="text-[11px] text-emerald-600 font-semibold whitespace-nowrap" onClick={() => setMeasure(g)}>Update value</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <GoalDrawer open={!!drawer} onClose={() => setDrawer(null)} meta={meta} project={project} editing={drawer?.editing} onSaved={load} />
      <ActualDrawer goal={measure} meta={meta} onClose={() => setMeasure(null)} onSaved={load} />
    </PageShell>
  );
};

export default SeoGoals;
