import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FiCalendar, FiPlus } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, GuideButton, PrimaryBtn, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";

const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const FREQUENCIES = ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "Custom"];
const STATUS_TONE = { Draft: "slate", Approved: "green", Paused: "amber", Ended: "slate" };

const defaultCycleKey = (project) => {
  const today = istToday();
  if (!project || project.executionCycle === "Monthly") return today.slice(0, 7);
  if (project.executionCycle === "Quarterly") return `${today.slice(0, 4)}-Q${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}`;
  return "once";
};

const quarterOptions = () => {
  const y = Number(istToday().slice(0, 4));
  const out = [];
  for (const yy of [y - 1, y, y + 1]) for (let q = 1; q <= 4; q += 1) out.push(`${yy}-Q${q}`);
  return out;
};

const emptyForm = {
  name: "", category: "", subcategory: "", targetQty: 1, unit: "task", frequency: "Monthly", customIntervalDays: 7,
  dueDay: 0, assignedSpecialist: "", estimatedMinutes: 60, completionRequirements: "", evidenceRequired: false,
  startDate: "", endDate: "", approve: false,
};

const CommitmentDrawer = ({ open, onClose, meta, project, editing, onSaved }) => {
  const [f, setF] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setF({
        ...emptyForm,
        ...editing,
        assignedSpecialist: editing.assignedSpecialist?._id || "",
        startDate: editing.startDate ? editing.startDate.slice(0, 10) : "",
        endDate: editing.endDate ? editing.endDate.slice(0, 10) : "",
      });
    } else {
      setF({ ...emptyForm, assignedSpecialist: project?.primarySpecialist?._id || "" });
    }
  }, [open, editing, project]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const subs = f.category ? meta.categories[f.category] || [] : [];

  const submit = async () => {
    if (!f.name.trim()) return toast.error("Commitment name is required");
    if (!f.category) return toast.error("Select an SEO category");
    if (!(Number(f.targetQty) >= 1)) return toast.error("Target quantity must be at least 1");
    setSaving(true);
    try {
      const body = { ...f, startDate: f.startDate || null, endDate: f.endDate || null };
      if (editing) await seoApi.updateCommitment(editing._id, body);
      else await seoApi.createCommitment(project._id, body);
      toast.success(editing ? "Commitment updated" : f.approve ? "Commitment approved" : "Commitment saved as draft");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={editing ? "Edit commitment" : "New commitment"}
      subtitle={editing ? "Changes apply to tasks generated from now on — existing tasks are not rewritten." : "Only approved commitments generate tasks and count toward delivery."}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save"}</PrimaryBtn></>}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Commitment name" required full>
          <input className={inputCls} placeholder="e.g. Blog optimisation" value={f.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="SEO category" required>
          <select className={inputCls} value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value, subcategory: "" }))}>
            <option value="">Select…</option>
            {Object.keys(meta.categories).map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Subcategory">
          <select className={inputCls} value={f.subcategory} onChange={(e) => set("subcategory", e.target.value)} disabled={!subs.length}>
            <option value="">—</option>
            {subs.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Target quantity per cycle" required>
          <input type="number" min="1" className={inputCls} value={f.targetQty} onChange={(e) => set("targetQty", e.target.value)} />
        </Field>
        <Field label="Measurement unit" hint="pages, blogs, audits…">
          <input className={inputCls} value={f.unit} onChange={(e) => set("unit", e.target.value)} />
        </Field>
        <Field label="Frequency" hint="How the work is spread across the cycle">
          <select className={inputCls} value={f.frequency} onChange={(e) => set("frequency", e.target.value)}>
            {FREQUENCIES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        {f.frequency === "Custom" ? (
          <Field label="Repeat every (days)">
            <input type="number" min="1" className={inputCls} value={f.customIntervalDays} onChange={(e) => set("customIntervalDays", e.target.value)} />
          </Field>
        ) : ["Monthly", "Quarterly"].includes(f.frequency) ? (
          <Field label="Due day of month" hint="0 = last working day">
            <input type="number" min="0" max="31" className={inputCls} value={f.dueDay} onChange={(e) => set("dueDay", e.target.value)} />
          </Field>
        ) : <div />}
        <Field label="Assigned specialist" hint="Empty = project's primary specialist">
          <select className={inputCls} value={f.assignedSpecialist} onChange={(e) => set("assignedSpecialist", e.target.value)}>
            <option value="">Project default</option>
            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Estimated minutes per task">
          <input type="number" min="0" className={inputCls} value={f.estimatedMinutes} onChange={(e) => set("estimatedMinutes", e.target.value)} />
        </Field>
        <Field label="Active from (optional)">
          <input type="date" className={inputCls} value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
        <Field label="Active until (optional)">
          <input type="date" className={inputCls} value={f.endDate} min={f.startDate} onChange={(e) => set("endDate", e.target.value)} />
        </Field>
        <Field label="Completion requirements" full>
          <textarea rows={2} className={inputCls} value={f.completionRequirements} onChange={(e) => set("completionRequirements", e.target.value)} />
        </Field>
        <label className="col-span-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={f.evidenceRequired} onChange={(e) => set("evidenceRequired", e.target.checked)} /> Evidence required on completion
        </label>
        {!editing && (
          <label className="col-span-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={f.approve} onChange={(e) => set("approve", e.target.checked)} /> Approve now (otherwise saved as Draft)
          </label>
        )}
      </div>
    </Drawer>
  );
};

const PlanDrawer = ({ open, onClose, project, cycleKey, onGenerated }) => {
  const [plan, setPlan] = useState(null);
  const [skip, setSkip] = useState(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPlan(null);
    setSkip(new Set());
    seoApi.previewPlan(project._id, cycleKey).then((r) => setPlan(r.data)).catch((e) => { toast.error(apiError(e)); onClose(); });
  }, [open, project, cycleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = plan?.items.filter((i) => !i.exists) || [];
  const toCreate = fresh.filter((i) => !skip.has(i.key));
  const toggle = (k) => setSkip((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const generate = async () => {
    setBusy(true);
    try {
      const r = await seoApi.generatePlan(project._id, cycleKey, [...skip]);
      toast.success(`${r.data.created} task${r.data.created === 1 ? "" : "s"} generated${r.data.skippedExisting ? ` · ${r.data.skippedExisting} already existed` : ""}`);
      onGenerated();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="max-w-3xl"
      title={`Task plan — ${plan?.cycle?.label || cycleKey}`}
      subtitle="Review and approve before tasks are created. Running this again never creates duplicates."
      footer={
        <>
          <GhostBtn onClick={onClose}>Close</GhostBtn>
          <PrimaryBtn onClick={generate} disabled={busy || !plan?.canGenerate || toCreate.length === 0}>
            {busy ? "Generating…" : `Approve & generate ${toCreate.length} task${toCreate.length === 1 ? "" : "s"}`}
          </PrimaryBtn>
        </>
      }
    >
      {!plan ? (
        <div className="py-10 text-center text-sm text-slate-400">Building plan…</div>
      ) : (
        <div className="space-y-3">
          {!plan.canGenerate && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
              This project is {plan.projectStatus}. Tasks can only be generated while it is Onboarding or Active.
            </div>
          )}
          {plan.notices.map((n, i) => (
            <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/5 text-xs text-slate-600 dark:text-slate-300">
              <b>{n.commitment}:</b> {n.message}
            </div>
          ))}
          {plan.items.length === 0 ? (
            <Empty>No approved commitments produce work in this cycle.</Empty>
          ) : (
            <div className={tableWrap}>
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th} />
                    {["Task", "Due", "Qty", "Est.", "Assigned to"].map((h) => <th key={h} className={th}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {plan.items.map((i) => (
                    <tr key={i.key} className={i.exists ? "opacity-50" : ""}>
                      <td className={td}>
                        <input type="checkbox" disabled={i.exists} checked={!i.exists && !skip.has(i.key)} onChange={() => toggle(i.key)} />
                      </td>
                      <td className={td}>
                        <div className="font-medium">{i.title}</div>
                        <div className="text-xs text-slate-400">{i.category}{i.exists && " · already generated"}</div>
                      </td>
                      <td className={td}>{fmtDate(i.dueYmd)}</td>
                      <td className={td}>{i.qty} {i.unit}</td>
                      <td className={td}>{i.estimatedMinutes ? `${i.estimatedMinutes}m` : "—"}</td>
                      <td className={td}>{i.assignee?.name || <span className="text-slate-400">Project default</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
};

const Num = ({ v, tone }) => <span className={`tabular-nums ${tone === "red" && v > 0 ? "text-rose-600 font-semibold" : v === 0 ? "text-slate-300 dark:text-slate-600" : ""}`}>{v}</span>;

const SeoCommitments = ({ meta, projects, initialProject, fixedProject, onOpenTasks }) => {
  const isLead = meta.permissions.isLead;
  const usable = useMemo(() => projects.filter((p) => fixedProject || !["Cancelled"].includes(p.status)), [projects, fixedProject]);
  const [projectId, setProjectId] = useState(fixedProject || initialProject || usable[0]?._id || "");
  const project = usable.find((p) => p._id === projectId);
  const [cycleKey, setCycleKey] = useState(defaultCycleKey(project));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, editing: null });
  const [planOpen, setPlanOpen] = useState(false);

  useEffect(() => {
    if (!projectId && usable[0]) setProjectId(usable[0]._id);
  }, [usable, projectId]);

  useEffect(() => {
    setCycleKey(defaultCycleKey(project));
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    if (!projectId || !cycleKey) return Promise.resolve();
    setLoading(true);
    return seoApi.commitments(projectId, cycleKey).then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))).finally(() => setLoading(false));
  }, [projectId, cycleKey]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (c, status) => {
    try {
      await seoApi.setCommitmentStatus(c._id, status);
      toast.success(`Commitment ${status.toLowerCase()}`);
      load();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  const importFromTemplate = async () => {
    try {
      const r = await seoApi.importCommitments(projectId);
      toast.success(r.data.created ? `${r.data.created} suggested commitment(s) added as drafts — review and approve them` : "Nothing new to import");
      load();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  const sel = "px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 text-slate-700 dark:text-slate-200";

  if (usable.length === 0) return <Empty>No SEO projects yet — create a project first.</Empty>;

  const totals = data?.totals;
  const tiles = totals && [
    ["Committed", totals.committed], ["Planned", totals.planned], ["In progress", totals.inProgress], ["Submitted", totals.submitted],
    ["Verified", totals.verified], ["Remaining", totals.remaining], ["Overdue", totals.overdue],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!fixedProject && (
          <select className={sel} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {usable.map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}
          </select>
        )}
        {project?.executionCycle === "Monthly" && (
          <input type="month" className={sel} value={cycleKey} onChange={(e) => e.target.value && setCycleKey(e.target.value)} />
        )}
        {project?.executionCycle === "Quarterly" && (
          <select className={sel} value={cycleKey} onChange={(e) => setCycleKey(e.target.value)}>
            {quarterOptions().map((q) => <option key={q}>{q}</option>)}
          </select>
        )}
        {project?.executionCycle === "None" && <span className="text-sm text-slate-500">Single plan for the whole project</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {isLead && (
            <>
              <GhostBtn onClick={importFromTemplate}>Import suggested</GhostBtn>
              <GhostBtn onClick={() => setPlanOpen(true)}><FiCalendar className="inline -mt-0.5 mr-1" />Plan {data?.cycle?.label || "cycle"}</GhostBtn>
              <PrimaryBtn onClick={() => setDrawer({ open: true, editing: null })}><FiPlus className="inline -mt-0.5 mr-1" />New commitment</PrimaryBtn>
            </>
          )}
          {fixedProject && <GuideButton guide="commitments" />}
        </div>
      </div>

      {data?.cycle?.planApprovedAt && (
        <p className="text-xs text-slate-500">
          Plan approved by {data.cycle.planApprovedBy?.name || "—"} on {fmtDate(data.cycle.planApprovedAt)} · {data.cycle.generatedTaskCount} task(s) generated
        </p>
      )}

      {tiles && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {tiles.map(([label, v]) => (
            <div key={label} className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616]">
              <div className="text-xs text-slate-500">{label}</div>
              <div className={`text-lg font-bold ${label === "Overdue" && v > 0 ? "text-rose-600" : label === "Verified" ? "text-emerald-600" : "text-slate-900 dark:text-white"}`}>{v}</div>
            </div>
          ))}
        </div>
      )}
      {totals?.backlogTasks > 0 && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
          {totals.backlogTasks} unfinished task(s) from earlier cycles are still open. They stay on their original commitment until completed or carried forward.
        </div>
      )}

      {loading && !data ? (
        <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
      ) : !data || data.commitments.length === 0 ? (
        <Empty>{isLead ? "No commitments yet. Add one, or use “Import suggested” to start from this project's template." : "No commitments set up for this project yet."}</Empty>
      ) : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead>
              <tr>
                {["Commitment", "Frequency", "Specialist", "Committed", "Planned", "In progress", "Submitted", "Verified", "Remaining", "Overdue", "Earlier open", "Status", ""].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.commitments.map((c) => {
                const s = c.stats;
                const pct = s && s.committed ? Math.min(Math.round((s.verified / s.committed) * 100), 100) : 0;
                return (
                  <tr key={c._id} className={c.status === "Ended" ? "opacity-50" : ""}>
                    <td className={td}>
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-xs text-slate-400">{c.category}{c.subcategory ? ` · ${c.subcategory}` : ""}</div>
                      {s && s.committed > 0 && (
                        <div className="mt-1 h-1 w-28 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                      )}
                    </td>
                    <td className={td}>{c.frequency}{c.frequency === "Custom" ? ` (${c.customIntervalDays}d)` : ""}</td>
                    <td className={td}><Avatar user={c.assignedSpecialist} /></td>
                    <td className={td}>{s ? (s.dueThisCycle ? `${s.committed} ${c.unit}` : <span className="text-slate-400 text-xs">Not due this cycle</span>) : `${c.targetQty} ${c.unit}`}</td>
                    <td className={td}>{s ? <Num v={s.planned} /> : "—"}</td>
                    <td className={td}>{s ? <Num v={s.inProgress} /> : "—"}</td>
                    <td className={td}>{s ? <Num v={s.submitted} /> : "—"}</td>
                    <td className={td}>{s ? <Num v={s.verified} /> : "—"}</td>
                    <td className={td}>{s ? <Num v={s.remaining} /> : "—"}</td>
                    <td className={td}>{s ? <Num v={s.overdue} tone="red" /> : "—"}</td>
                    <td className={td}>{s?.backlog.tasks ? <span className="text-amber-600 font-semibold">{s.backlog.tasks} task{s.backlog.tasks > 1 ? "s" : ""}</span> : "—"}</td>
                    <td className={td}><Badge tone={STATUS_TONE[c.status]} value={c.status} /></td>
                    <td className={td}>
                      <div className="flex gap-1.5 whitespace-nowrap">
                        {onOpenTasks && s && <button className="text-xs text-emerald-600 hover:underline" onClick={() => onOpenTasks(c._id, cycleKey)}>Tasks</button>}
                        {isLead && c.status === "Draft" && <button className="text-xs font-semibold text-emerald-600 hover:underline" onClick={() => changeStatus(c, "Approved")}>Approve</button>}
                        {isLead && c.status === "Approved" && <button className="text-xs text-slate-500 hover:underline" onClick={() => changeStatus(c, "Paused")}>Pause</button>}
                        {isLead && c.status === "Paused" && <button className="text-xs text-emerald-600 hover:underline" onClick={() => changeStatus(c, "Approved")}>Resume</button>}
                        {isLead && c.status !== "Ended" && <button className="text-xs text-slate-500 hover:underline" onClick={() => setDrawer({ open: true, editing: c })}>Edit</button>}
                        {isLead && c.status !== "Ended" && <button className="text-xs text-rose-500 hover:underline" onClick={() => window.confirm(`End "${c.name}"? No further tasks will be generated; history is kept.`) && changeStatus(c, "Ended")}>End</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CommitmentDrawer open={drawer.open} onClose={() => setDrawer({ open: false, editing: null })} meta={meta} project={project} editing={drawer.editing} onSaved={load} />
      {planOpen && project && <PlanDrawer open={planOpen} onClose={() => setPlanOpen(false)} project={project} cycleKey={cycleKey} onGenerated={load} />}
    </div>
  );
};

export default SeoCommitments;
