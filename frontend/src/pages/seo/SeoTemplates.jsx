import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiArrowDown, FiArrowLeft, FiArrowUp, FiPlus, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Loading } from "./seoShared";
import SeoCategories from "./SeoCategories";

const FREQUENCIES = ["Daily", "Weekly", "Biweekly", "Monthly", "Quarterly", "One-time"];
const blank = { name: "", description: "", services: [], onboardingChecklist: [], defaultTasks: [], milestones: [], suggestedGoals: [] };
const blankTask = { title: "", category: "", subcategory: "", frequency: "Monthly", estimatedMinutes: 60, targetQty: 0, unit: "", dueDay: 0, completionRequirements: "", evidenceRequired: false, qcRequirements: "" };

const Section = ({ title, hint, action, children }) => (
  <section className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const move = (list, i, d) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

const TemplateEditor = ({ template, meta, onClose, onSaved }) => {
  const isNew = !template?.key;
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (template) {
      setF({
        ...blank,
        ...template,
        onboardingChecklist: (template.onboardingChecklist || []).map((c) => ({ key: c.key, label: c.label })),
        defaultTasks: (template.defaultTasks || []).map((t) => ({ ...blankTask, ...t })),
        milestones: template.milestones || [],
        suggestedGoals: template.suggestedGoals || [],
      });
    }
  }, [template]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setItem = (k, i, patch) => setF((x) => ({ ...x, [k]: x[k].map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const drop = (k, i) => setF((x) => ({ ...x, [k]: x[k].filter((_, j) => j !== i) }));

  const save = async () => {
    if (!f.name.trim()) return toast.error("Template name is required");
    const badTask = f.defaultTasks.find((t) => t.title.trim() && !t.category);
    if (badTask) return toast.error(`Choose a category for "${badTask.title}"`);
    setSaving(true);
    try {
      const body = {
        ...f,
        defaultTasks: f.defaultTasks.filter((t) => t.title.trim()),
        onboardingChecklist: f.onboardingChecklist.filter((c) => c.label.trim()),
      };
      const r = isNew ? await seoApi.createTemplate(body) : await seoApi.updateTemplate(template.key, body);
      toast.success(isNew ? "Template created" : `Saved as version ${r.data.version}`);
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
      open={!!template}
      onClose={onClose}
      width="max-w-4xl"
      title={isNew ? "New template" : `Edit — ${template?.name || ""}`}
      subtitle={isNew ? undefined : `Version ${template?.version || 1} · saving creates version ${(template?.version || 1) + 1}`}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={save} disabled={saving}>{saving ? "Saving…" : "Save template"}</PrimaryBtn></>}
    >
      <div className="space-y-6">
        {!isNew && (
          <p className="text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300">
            Changes apply to projects created from now on. Checklists, commitments, tasks and milestones that already exist are copies and are never changed by a template edit.
          </p>
        )}

        <Section title="Basics">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Template name" required full><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Description" full><input className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
            <Field label="Suggested for these services" full>
              <div className="flex flex-wrap gap-1.5">
                {meta.services.map((s) => {
                  const on = f.services.includes(s);
                  return (
                    <button key={s} type="button" onClick={() => set("services", on ? f.services.filter((x) => x !== s) : [...f.services, s])}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${on ? "bg-emerald-600 text-white border-emerald-600" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}>{s}</button>
                  );
                })}
              </div>
            </Field>
          </div>
        </Section>

        <Section title="Onboarding checklist" hint="Generated for every new project. Items can be marked Not Applicable per client."
          action={<GhostBtn onClick={() => set("onboardingChecklist", [...f.onboardingChecklist, { key: "", label: "" }])}><FiPlus className="inline -mt-0.5 mr-1" />Add step</GhostBtn>}>
          {f.onboardingChecklist.length === 0 && <p className="text-xs text-slate-400">No onboarding steps.</p>}
          {f.onboardingChecklist.map((c, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input className={inputCls} value={c.label} onChange={(e) => setItem("onboardingChecklist", i, { label: e.target.value })} placeholder="e.g. Google Search Console access confirmed" />
              <button type="button" aria-label="Move up" className="p-1.5 text-slate-400 hover:text-slate-700" onClick={() => set("onboardingChecklist", move(f.onboardingChecklist, i, -1))}><FiArrowUp size={14} /></button>
              <button type="button" aria-label="Move down" className="p-1.5 text-slate-400 hover:text-slate-700" onClick={() => set("onboardingChecklist", move(f.onboardingChecklist, i, 1))}><FiArrowDown size={14} /></button>
              <button type="button" aria-label="Remove step" className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => drop("onboardingChecklist", i)}><FiTrash2 size={14} /></button>
            </div>
          ))}
        </Section>

        <Section title="Suggested commitments & default tasks" hint="Imported as draft commitments for a project — a lead reviews and approves them before any task is generated."
          action={<GhostBtn onClick={() => set("defaultTasks", [...f.defaultTasks, { ...blankTask }])}><FiPlus className="inline -mt-0.5 mr-1" />Add task</GhostBtn>}>
          {f.defaultTasks.length === 0 && <p className="text-xs text-slate-400">No default tasks.</p>}
          {f.defaultTasks.map((t, i) => (
            <div key={i} className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-2">
              <div className="flex items-center gap-1.5">
                <input className={inputCls} value={t.title} onChange={(e) => setItem("defaultTasks", i, { title: e.target.value })} placeholder="Task / commitment name" />
                <button type="button" aria-label="Move up" className="p-1.5 text-slate-400 hover:text-slate-700" onClick={() => set("defaultTasks", move(f.defaultTasks, i, -1))}><FiArrowUp size={14} /></button>
                <button type="button" aria-label="Move down" className="p-1.5 text-slate-400 hover:text-slate-700" onClick={() => set("defaultTasks", move(f.defaultTasks, i, 1))}><FiArrowDown size={14} /></button>
                <button type="button" aria-label="Remove task" className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => drop("defaultTasks", i)}><FiTrash2 size={14} /></button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <Field label="Category">
                  <select className={inputCls} value={t.category} onChange={(e) => setItem("defaultTasks", i, { category: e.target.value, subcategory: "" })}>
                    <option value="">Select…</option>
                    {Object.keys(meta.categories).map((c) => <option key={c}>{c}</option>)}
                  </select>
                </Field>
                <Field label="Subcategory">
                  <select className={inputCls} value={t.subcategory} disabled={!t.category} onChange={(e) => setItem("defaultTasks", i, { subcategory: e.target.value })}>
                    <option value="">—</option>
                    {(meta.categories[t.category] || []).map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Frequency">
                  <select className={inputCls} value={t.frequency} onChange={(e) => setItem("defaultTasks", i, { frequency: e.target.value })}>{FREQUENCIES.map((x) => <option key={x}>{x}</option>)}</select>
                </Field>
                <Field label="Minutes per task"><input type="number" min="5" className={inputCls} value={t.estimatedMinutes} onChange={(e) => setItem("defaultTasks", i, { estimatedMinutes: e.target.value })} /></Field>
                <Field label="Target quantity" hint="0 = by frequency"><input type="number" min="0" className={inputCls} value={t.targetQty} onChange={(e) => setItem("defaultTasks", i, { targetQty: e.target.value })} /></Field>
                <Field label="Unit"><input className={inputCls} value={t.unit} onChange={(e) => setItem("defaultTasks", i, { unit: e.target.value })} placeholder="pages, posts…" /></Field>
                <Field label="Due day of month" hint="0 = last working day"><input type="number" min="0" max="31" className={inputCls} value={t.dueDay} onChange={(e) => setItem("defaultTasks", i, { dueDay: e.target.value })} /></Field>
                <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 pt-6"><input type="checkbox" checked={t.evidenceRequired} onChange={(e) => setItem("defaultTasks", i, { evidenceRequired: e.target.checked })} /> Evidence required</label>
                <div className="col-span-2"><Field label="Completion criteria"><input className={inputCls} value={t.completionRequirements} onChange={(e) => setItem("defaultTasks", i, { completionRequirements: e.target.value })} /></Field></div>
                <div className="col-span-2"><Field label="QC requirements"><input className={inputCls} value={t.qcRequirements} onChange={(e) => setItem("defaultTasks", i, { qcRequirements: e.target.value })} /></Field></div>
              </div>
            </div>
          ))}
        </Section>

        <Section title="Default milestones" hint="Created on the project at its start date plus the offset. Mostly useful for fixed-duration projects."
          action={<GhostBtn onClick={() => set("milestones", [...f.milestones, { title: "", offsetDays: 14 }])}><FiPlus className="inline -mt-0.5 mr-1" />Add milestone</GhostBtn>}>
          {f.milestones.length === 0 && <p className="text-xs text-slate-400">No milestones.</p>}
          {f.milestones.map((m, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input className={inputCls} value={m.title} onChange={(e) => setItem("milestones", i, { title: e.target.value })} placeholder="e.g. Technical audit delivered" />
              <div className="flex items-center gap-1 shrink-0 text-xs text-slate-500">
                day <input type="number" min="0" className={`${inputCls} !w-20`} value={m.offsetDays} onChange={(e) => setItem("milestones", i, { offsetDays: e.target.value })} />
              </div>
              <button type="button" aria-label="Remove milestone" className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => drop("milestones", i)}><FiTrash2 size={14} /></button>
            </div>
          ))}
        </Section>

        <Section title="Suggested goals" hint="Ideas shown when goals are set up. No targets are ever filled in for you — every client is different."
          action={<GhostBtn onClick={() => set("suggestedGoals", [...f.suggestedGoals, { title: "", category: "", metric: "" }])}><FiPlus className="inline -mt-0.5 mr-1" />Add goal idea</GhostBtn>}>
          {f.suggestedGoals.length === 0 && <p className="text-xs text-slate-400">No goal ideas.</p>}
          {f.suggestedGoals.map((g, i) => (
            <div key={i} className="grid grid-cols-[1fr_180px_140px_auto] gap-1.5 items-center">
              <input className={inputCls} value={g.title} onChange={(e) => setItem("suggestedGoals", i, { title: e.target.value })} placeholder="Goal title" />
              <select className={inputCls} value={g.category} onChange={(e) => setItem("suggestedGoals", i, { category: e.target.value })}><option value="">Category…</option>{meta.goal.categories.map((c) => <option key={c}>{c}</option>)}</select>
              <input className={inputCls} value={g.metric} onChange={(e) => setItem("suggestedGoals", i, { metric: e.target.value })} placeholder="Metric" />
              <button type="button" aria-label="Remove goal idea" className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => drop("suggestedGoals", i)}><FiTrash2 size={14} /></button>
            </div>
          ))}
        </Section>

        {!isNew && template?.changeLog?.length > 0 && (
          <Section title="Version history">
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              {[...template.changeLog].reverse().slice(0, 10).map((c, i) => <li key={i}><span className="text-slate-400">{fmtDate(c.at)}</span> · v{c.version} — {c.summary}</li>)}
            </ul>
          </Section>
        )}
      </div>
    </Drawer>
  );
};

const SeoTemplates = ({ meta, basePath, reloadMeta }) => {
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null); // a template, or {} for a new one
  const [catsOpen, setCatsOpen] = useState(false);
  const isLead = meta.permissions.isLead;

  const load = useCallback(() => seoApi.templates().then((r) => setRows(r.data)).catch((e) => toast.error(apiError(e))), []);
  useEffect(() => { load(); }, [load]);

  const changed = () => { load(); reloadMeta?.(); };
  const closeCats = useCallback(() => setCatsOpen(false), []);
  const duplicate = async (t) => {
    try {
      await seoApi.duplicateTemplate(t.key);
      toast.success("Copy created");
      changed();
    } catch (e) {
      toast.error(apiError(e));
    }
  };
  const toggle = async (t) => {
    try {
      await seoApi.setTemplateActive(t.key, !t.active);
      toast.success(t.active ? "Template archived — existing projects are unaffected" : "Template restored");
      changed();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  return (
    <PageShell
      title="SEO Project Templates"
      guide="templates"
      subtitle="Blueprints for onboarding, suggested commitments, milestones and goal ideas. Editing a template never changes work that already exists."
      actions={<>
        <Link to={`${basePath}/projects`} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-emerald-600"><FiArrowLeft size={14} /> SEO projects</Link>
        {isLead && <GhostBtn onClick={() => setCatsOpen(true)}>Task categories</GhostBtn>}
        {isLead && <PrimaryBtn onClick={() => setEditing({})}><FiPlus className="inline -mt-0.5 mr-1" />New template</PrimaryBtn>}
      </>}
    >
      {!rows ? <Loading /> : rows.length === 0 ? <Empty>No templates yet.</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead>
              <tr>{["Template", "Services", "Checklist", "Tasks", "Milestones", "Version", "Projects", "Status", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.key} className={`hover:bg-slate-50 dark:hover:bg-white/5 ${isLead ? "cursor-pointer" : ""}`} onClick={() => isLead && setEditing(t)}>
                  <td className={td}><div className="font-semibold">{t.name}</div><div className="text-xs text-slate-500 max-w-xs truncate">{t.description}</div></td>
                  <td className={`${td} text-xs`}>{t.services?.join(", ") || "—"}</td>
                  <td className={td}>{t.onboardingChecklist?.length || 0}</td>
                  <td className={td}>{t.defaultTasks?.length || 0}</td>
                  <td className={td}>{t.milestones?.length || 0}</td>
                  <td className={td}>v{t.version || 1}</td>
                  <td className={td}>{t.projectCount}</td>
                  <td className={td}>{t.active ? <Badge tone="green">Active</Badge> : <Badge tone="slate">Archived</Badge>}</td>
                  <td className={td} onClick={(e) => e.stopPropagation()}>
                    {isLead && (
                      <div className="flex items-center gap-3 text-xs font-semibold text-emerald-600">
                        <button type="button" onClick={() => duplicate(t)}>Duplicate</button>
                        {t.key !== "custom" && <button type="button" className={t.active ? "text-slate-500" : ""} onClick={() => toggle(t)}>{t.active ? "Archive" : "Restore"}</button>}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {isLead && catsOpen && <SeoCategories onClose={closeCats} onSaved={() => reloadMeta?.()} />}
      {isLead && editing && <TemplateEditor key={editing.key || "new"} template={editing} meta={meta} onClose={() => setEditing(null)} onSaved={changed} />}
    </PageShell>
  );
};

export default SeoTemplates;
