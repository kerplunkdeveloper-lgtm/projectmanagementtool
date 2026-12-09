import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { FiCheckSquare, FiColumns, FiEdit2, FiGrid, FiList, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import SeoCommitments from "./SeoCommitments";
import SeoSchedule from "./SeoSchedule";
import { useSeoEmbed } from "./seoEmbed";
import { BlockDrawer, CompletionDrawer, QcBadge, TaskDetailDrawer } from "./SeoTaskDrawers";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Segmented, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import SavedViews from "./SavedViews";

const VIEWS = [
  ["all", "All Tasks"],
  ["mine", "My Tasks"],
  ["today", "Today"],
  ["upcoming", "Upcoming"],
  ["overdue", "Overdue"],
  ["review", "Awaiting Review"],
  ["completed", "Completed"],
];

const BOARD_COLUMNS = [
  ["Not Started", ["Not Started", "Pending"]],
  ["In Progress", ["In Progress"]],
  ["In Review", ["In Review"]],
  ["Changes required", ["Correction"]],
  ["Blocked / On hold", ["Blocked", "On Hold"]],
  ["Completed", ["Completed"]],
];

const fmtMin = (m) => (!m ? "—" : m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

// key, label, default visible, cell renderer
const COLUMNS = [
  ["title", "Task", true, (t) => <span className="font-semibold">{t.title}</span>],
  ["client", "Client", true, (t) => t.client?.companyName || "—"],
  ["project", "Project", true, (t) => t.seoProjectName || "—"],
  ["category", "SEO category", true, (t) => t.seo?.category || "—"],
  ["subcategory", "Subcategory", false, (t) => t.seo?.subcategory || "—"],
  ["keyword", "Target keyword", false, (t) => t.seo?.targetKeyword || "—"],
  ["url", "Target URL", false, (t) => (t.seo?.targetUrl ? <a className="text-emerald-600 hover:underline" href={t.seo.targetUrl} target="_blank" rel="noreferrer">{t.seo.targetUrl.replace(/^https?:\/\//, "").slice(0, 28)}</a> : "—")],
  ["cycle", "Cycle", false, (t) => t.seo?.cycle || "—"],
  ["qty", "Qty", false, (t) => t.seo?.plannedQty ?? "—"],
  ["origin", "Origin", false, (t) => t.seo?.origin || "—"],
  ["createdBy", "Created by", false, (t) => t.createdBy?.name || "—"],
  ["assignedTo", "Assigned to", true, null], // custom (needs actions)
  ["priority", "Priority", true, (t) => <Badge value={t.priority} />],
  ["estimate", "Est. time", true, (t) => fmtMin(t.seo?.estimatedMinutes)],
  ["start", "Start", false, (t) => fmtDate(t.startDate)],
  ["due", "Due", true, (t) => <span className={t.isOverdue ? "text-rose-600 font-semibold" : ""}>{fmtDate(t.dueDate)}{t.isOverdue && " · overdue"}</span>],
  ["status", "Status", true, (t) => (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge value={t.status} />
      {t.status === "Blocked" && t.seo?.blocker?.blockedBy && <span className="text-xs text-rose-600">by {t.seo.blocker.blockedBy}</span>}
      {t.waitingOn > 0 && !["Completed", "Rejected"].includes(t.status) && <span className="text-xs text-amber-600">waiting on {t.waitingOn}</span>}
    </span>
  )],
  ["evidence", "Evidence", false, (t) => (t.seo?.completion?.evidenceRows?.length ? `${t.seo.completion.evidenceRows.length} item(s)` : "—")],
  ["qc", "QC status", false, (t) => <QcBadge task={t} />],
  ["qcReviewer", "QC reviewer", false, (t) => (t.seo?.taskKind === "developer" ? "—" : t.seo?.qcReviewer?.name || "Any lead")],
  ["files", "Files", false, (t) => t.attachments?.length || "—"],
  ["series", "Repeats", false, (t) => (t.seo?.series ? `${t.seo.series.index}/${t.seo.series.total}` : "—")],
];

const COL_KEY = "seo_task_columns_v1";
const loadCols = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(COL_KEY));
    if (Array.isArray(saved)) return saved;
  } catch { /* ignore */ }
  return COLUMNS.filter((c) => c[2]).map((c) => c[0]);
};

const emptyTask = {
  project: "", title: "", category: "", subcategory: "", assignedTo: "", dueDate: "", priority: "Medium",
  estHours: "", estMins: "", plannedQty: 1, targetKeyword: "", targetUrl: "", description: "",
  completionCriteria: "", evidenceRequired: false, referenceLink: "", qcReviewer: "",
};

// Last due date of a repeating task (same arithmetic as the server) — only used for the preview line
const ymdParts = (s) => s.split("-").map(Number);
const lastRepeatDate = (ymd, rule, count) => {
  const [y, m, d] = ymdParts(ymd);
  if (rule.months) {
    const total = y * 12 + (m - 1) + rule.months * (count - 1);
    const ny = Math.floor(total / 12);
    const nm = total % 12;
    const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
  }
  return new Date(Date.UTC(y, m - 1, d + rule.days * (count - 1))).toISOString().slice(0, 10);
};

const CreateTaskDrawer = ({ open, onClose, meta, projects, me, defaultProject, editing, onCreated }) => {
  const [f, setF] = useState(emptyTask);
  const [saving, setSaving] = useState(false);
  const [commitments, setCommitments] = useState([]);
  const isLead = meta.permissions.isLead;
  // "single" task, one task per URL ("urls"), or the same task in several projects ("projects", leads only)
  const [mode, setMode] = useState("single");
  const [urlText, setUrlText] = useState("");
  const [multiProjects, setMultiProjects] = useState([]);
  const [requestId, setRequestId] = useState("");
  const [projectTasks, setProjectTasks] = useState([]);
  const [depsOpen, setDepsOpen] = useState(false);
  const [files, setFiles] = useState([]); // uploaded right after the task is created
  const [repeat, setRepeat] = useState(""); // "" | weekly | biweekly | monthly
  const [repeatCount, setRepeatCount] = useState(4);
  const rules = meta.attachmentRules || { maxFiles: 20, maxMb: 15, extensions: [] };

  useEffect(() => {
    if (!open || !f.project) { setCommitments([]); return; }
    seoApi.commitments(f.project).then((r) => setCommitments(r.data.commitments.filter((c) => c.status === "Approved"))).catch(() => setCommitments([]));
  }, [open, f.project]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const est = Number(editing.seo?.estimatedMinutes) || 0;
      const dueStr = editing.dueDate
        ? new Date(editing.dueDate).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
        : "";
      setF({
        project: editing.seo?.project?._id || editing.seo?.project || "",
        title: editing.title || "",
        category: editing.seo?.category || "",
        subcategory: editing.seo?.subcategory || "",
        assignedTo: editing.assignedTo?._id || "",
        qcReviewer: editing.seo?.qcReviewer?._id || editing.seo?.qcReviewer || "",
        dueDate: dueStr,
        priority: editing.priority || "Medium",
        plannedQty: editing.seo?.plannedQty ?? 1,
        estHours: est >= 60 ? String(Math.floor(est / 60)) : "",
        estMins: est % 60 ? String(est % 60) : "",
        targetKeyword: editing.seo?.targetKeyword || "",
        targetUrl: editing.seo?.targetUrl || "",
        referenceLink: editing.seo?.referenceLink || "",
        completionCriteria: editing.seo?.completionCriteria || "",
        description: editing.contentCopy || "",
        evidenceRequired: !!editing.seo?.evidenceRequired,
        commitment: editing.seo?.commitment?._id || editing.seo?.commitment || "",
        dependencies: [],
      });
    } else {
      setF({ ...emptyTask, dependencies: [], project: defaultProject || (projects.length === 1 ? projects[0]._id : ""), assignedTo: isLead ? "" : me?._id || "" });
    }
    setMode("single"); setUrlText(""); setMultiProjects([]); setDepsOpen(false); setFiles([]); setRepeat(""); setRepeatCount(4);
    // One id per opened drawer: if a request is sent twice (double click, retry) the server creates the tasks only once
    setRequestId(globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  }, [open, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Open tasks of the chosen project — candidates for "depends on"
  useEffect(() => {
    if (!open || !depsOpen || !f.project || mode !== "single") { setProjectTasks([]); return; }
    seoApi.tasks({ project: f.project, limit: 300 }).then((r) => setProjectTasks(r.data.filter((t) => !["Completed", "Rejected", "Cancelled"].includes(t.status)))).catch(() => setProjectTasks([]));
  }, [open, depsOpen, f.project, mode]);

  const urls = useMemo(() => [...new Set(urlText.split("\n").map((u) => u.trim()).filter(Boolean))], [urlText]);
  const taskCount = mode === "urls" ? urls.length : mode === "projects" ? multiProjects.length : repeat ? Number(repeatCount) || 1 : 1;

  // Prefill from a template task (project template first, then the others)
  const templateGroups = useMemo(() => {
    const own = projects.find((p) => p._id === f.project)?.template;
    return [...(meta.templates || [])].filter((t) => t.defaultTasks?.length).sort((a, b) => Number(b.key === own) - Number(a.key === own));
  }, [meta.templates, projects, f.project]);
  const applyTemplateTask = (value) => {
    if (!value) return;
    const [key, idx] = value.split("::");
    const t = meta.templates.find((x) => x.key === key)?.defaultTasks?.[Number(idx)];
    if (!t) return;
    setF((x) => ({
      ...x,
      title: x.title || t.title,
      category: t.category,
      subcategory: t.subcategory || "",
      estHours: String(Math.floor((t.estimatedMinutes || 0) / 60) || ""),
      estMins: String((t.estimatedMinutes || 0) % 60 || ""),
      completionCriteria: t.completionRequirements || x.completionCriteria,
      evidenceRequired: t.evidenceRequired || x.evidenceRequired,
      plannedQty: t.targetQty > 0 ? t.targetQty : x.plannedQty,
    }));
  };

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const project = projects.find((p) => p._id === f.project);

  const pickFiles = (e) => {
    const picked = [...(e.target.files || [])];
    e.target.value = "";
    const ok = [];
    for (const file of picked) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!rules.extensions.includes(ext)) { toast.error(`${file.name}: this file type is not allowed`); continue; }
      if (file.size > rules.maxMb * 1024 * 1024) { toast.error(`${file.name} is larger than ${rules.maxMb} MB`); continue; }
      ok.push(file);
    }
    setFiles((cur) => [...cur, ...ok].slice(0, rules.maxFiles));
  };

  // QC reviewer choices: managers and the SEO team, minus whoever is doing the task
  const reviewers = useMemo(() => {
    const seen = new Set();
    return [...(meta.managers || []), ...(meta.specialists || [])].filter((u) => u._id !== f.assignedTo && !seen.has(u._id) && seen.add(u._id));
  }, [meta.managers, meta.specialists, f.assignedTo]);
  const subs = f.category ? meta.categories[f.category] || [] : [];

  // Assignee options: members of the project first, then the rest of the SEO team
  const assignees = useMemo(() => {
    if (!project) return meta.specialists;
    const memberIds = new Set([project.primarySpecialist?._id, project.projectManager?._id, ...(project.supportingSpecialists || []).map((s) => s._id)].filter(Boolean));
    return [...meta.specialists].sort((a, b) => Number(memberIds.has(b._id)) - Number(memberIds.has(a._id)));
  }, [project, meta.specialists]);

  const submit = async () => {
    if (mode === "projects" ? !multiProjects.length : !f.project) return toast.error(mode === "projects" ? "Select at least one project" : "Select an SEO project");
    if (!f.title.trim()) return toast.error("Task name is required");
    if (!f.category) return toast.error("Select a category");
    if (!f.dueDate) return toast.error("Due date is required");
    if (mode === "urls" && !urls.length) return toast.error("Add at least one URL");
    if (mode === "single" && repeat) {
      const max = meta.recurrence?.[repeat]?.max || 2;
      if (!Number.isInteger(Number(repeatCount)) || Number(repeatCount) < 2 || Number(repeatCount) > max) return toast.error(`A repeating task can be created 2 to ${max} times`);
    }
    setSaving(true);
    try {
      const estimatedMinutes = (Number(f.estHours) || 0) * 60 + (Number(f.estMins) || 0);
      if (editing) {
        const payload = {
          title: f.title,
          category: f.category,
          subcategory: f.subcategory,
          dueDate: f.dueDate,
          priority: f.priority,
          plannedQty: f.plannedQty,
          estimatedMinutes,
          targetKeyword: f.targetKeyword,
          targetUrl: f.targetUrl,
          referenceLink: f.referenceLink,
          completionCriteria: f.completionCriteria,
          description: f.description,
          evidenceRequired: f.evidenceRequired,
          commitment: f.commitment || null,
        };
        if (isLead) payload.assignedTo = f.assignedTo || null;
        const r = await seoApi.updateTask(editing._id, payload);
        toast.success("SEO task updated");
        onCreated(r.data);
        onClose();
        return;
      }
      if (mode === "single" && repeat) {
        // The whole series is created now, one task per date; the same request id can be re-sent safely
        const r = await seoApi.createRecurringTasks({ requestId, every: repeat, count: Number(repeatCount), base: { ...f, estimatedMinutes, dependencies: undefined } });
        const { created, skipped, failed } = r.data;
        toast.success(`${created} repeating task${created === 1 ? "" : "s"} created${skipped ? `, ${skipped} already existed` : ""}`);
        failed.slice(0, 3).forEach((x) => toast.error(`${x.date}: ${x.message}`));
        onCreated();
        onClose();
        return;
      }
      if (mode === "single") {
        const r = await seoApi.createTask({ ...f, estimatedMinutes });
        let failedFiles = 0;
        for (const file of files) {
          try { await seoApi.uploadTaskFile(r.data._id, file); } catch { failedFiles += 1; }
        }
        toast.success(r.data.assignedTo ? `Assigned to ${r.data.assignedTo.name}` : "Task added to the open pool");
        if (failedFiles) toast.error(`${failedFiles} file${failedFiles === 1 ? "" : "s"} could not be uploaded — add ${failedFiles === 1 ? "it" : "them"} from the task`);
        onCreated(r.data);
        onClose();
        return;
      }
      const r = await seoApi.bulkCreateTasks({
        requestId,
        base: { ...f, estimatedMinutes, dependencies: undefined },
        projects: mode === "projects" ? multiProjects : [f.project],
        urls: mode === "urls" ? urls : [],
      });
      const { created, skipped, failed } = r.data;
      toast.success(`${created} task${created === 1 ? "" : "s"} created${skipped ? `, ${skipped} already existed` : ""}`);
      failed.slice(0, 3).forEach((x) => toast.error(`${x.project}${x.url ? ` · ${x.url}` : ""}: ${x.message}`));
      onCreated();
      onClose();
      return;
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
      title={editing ? "Edit SEO Task" : "New SEO Task"}
      subtitle={editing ? `${editing.client?.companyName || ""} · ${editing.seo?.projectName || ""}` : isLead ? "Assign to a specialist, or leave unassigned so the team can pick it up." : "This task will be assigned to you."}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : taskCount > 1 ? `Create ${taskCount} tasks` : "Create task"}</PrimaryBtn></>}
    >
      <div className="grid grid-cols-2 gap-3">
        {!editing && (
          <div className="col-span-2 flex flex-wrap items-center gap-2">
            {[["single", "One task"], ["urls", "Several URLs"], ...(isLead ? [["projects", "Several projects"]] : [])].map(([k, label]) => (
              <button key={k} type="button" onClick={() => { setMode(k); if (k === "projects") set("commitment", ""); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${mode === k ? "bg-emerald-600 text-white border-emerald-600" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}>{label}</button>
            ))}
            {templateGroups.length > 0 && (
              <select className={`${inputCls} !w-auto ml-auto`} value="" onChange={(e) => applyTemplateTask(e.target.value)} aria-label="Start from a template task">
                <option value="">Start from a template task…</option>
                {templateGroups.map((tpl) => (
                  <optgroup key={tpl.key} label={tpl.name}>
                    {tpl.defaultTasks.map((t, i) => <option key={i} value={`${tpl.key}::${i}`}>{t.title}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </div>
        )}
        {editing ? null : mode === "projects" ? (
          <Field label="SEO projects" required full hint="The same task is created in each project and goes to its primary specialist, unless you pick an assignee below.">
            <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
              {projects.filter((p) => !["Completed", "Cancelled"].includes(p.status)).map((p) => (
                <label key={p._id} className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5">
                  <input type="checkbox" checked={multiProjects.includes(p._id)} onChange={(e) => setMultiProjects((m) => (e.target.checked ? [...m, p._id] : m.filter((x) => x !== p._id)))} />
                  {p.client?.companyName} — {p.name}
                </label>
              ))}
            </div>
          </Field>
        ) : (
        <Field label="SEO project" required full hint={project ? `Client: ${project.client?.companyName}` : undefined}>
          <select className={inputCls} value={f.project} onChange={(e) => setF((x) => ({ ...x, project: e.target.value, commitment: "", dependencies: [] }))}>
            <option value="">Select project…</option>
            {projects.filter((p) => !["Completed", "Cancelled"].includes(p.status)).map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}
          </select>
        </Field>
        )}
        <Field label="Task name" required full>
          <input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        {mode !== "projects" && commitments.length > 0 && (
          <Field label="Linked commitment" full hint="Only verified tasks linked to a commitment count toward client delivery.">
            <select className={inputCls} value={f.commitment || ""} onChange={(e) => set("commitment", e.target.value)}>
              <option value="">Not linked (extra work)</option>
              {commitments.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Category" required>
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

        <Field label="Assigned to" required={!isLead}>
          {isLead ? (
            <select className={inputCls} value={f.assignedTo} onChange={(e) => set("assignedTo", e.target.value)}>
              <option value="">Unassigned (open pool)</option>
              {me?._id && meta.specialists.some((u) => u._id === me._id) && <option value={me._id}>Myself</option>}
              {assignees.filter((u) => u._id !== me?._id).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
          ) : (
            <input className={inputCls} value="Myself" disabled />
          )}
        </Field>
        <Field label="Due date" required>
          <input type="date" className={inputCls} value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={f.priority} onChange={(e) => set("priority", e.target.value)}>
            {["Low", "Medium", "High", "Top High"].map((p) => <option key={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="Estimated time">
          <div className="flex gap-2">
            <input type="number" min="0" placeholder="hrs" className={inputCls} value={f.estHours} onChange={(e) => set("estHours", e.target.value)} />
            <input type="number" min="0" max="59" placeholder="min" className={inputCls} value={f.estMins} onChange={(e) => set("estMins", e.target.value)} />
          </div>
        </Field>
        <Field label="Planned quantity" hint="e.g. pages to optimise">
          <input type="number" min="0" className={inputCls} value={f.plannedQty} onChange={(e) => set("plannedQty", e.target.value)} />
        </Field>
        <Field label="Target keyword">
          <input className={inputCls} value={f.targetKeyword} onChange={(e) => set("targetKeyword", e.target.value)} />
        </Field>
        {mode === "urls" ? (
          <Field label={`URLs (${urls.length})`} required full hint="One URL per line — a separate task is created for each. Up to 100.">
            <textarea rows={5} className={inputCls} placeholder={"https://example.com/page-1\nhttps://example.com/page-2"} value={urlText} onChange={(e) => setUrlText(e.target.value)} />
          </Field>
        ) : mode === "single" ? (
          <Field label="Target URL" full>
            <input className={inputCls} placeholder="https://" value={f.targetUrl} onChange={(e) => set("targetUrl", e.target.value)} />
          </Field>
        ) : null}
        <Field label="Description" full>
          <textarea rows={3} className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Completion criteria" full>
          <input className={inputCls} value={f.completionCriteria} onChange={(e) => set("completionCriteria", e.target.value)} />
        </Field>
        <Field label="Reference link" full>
          <input className={inputCls} placeholder="https://" value={f.referenceLink} onChange={(e) => set("referenceLink", e.target.value)} />
        </Field>
        {isLead && (
          <Field label="QC reviewer" full hint="Who verifies this task. Leave it empty and any SEO lead can.">
            <select className={inputCls} value={f.qcReviewer} onChange={(e) => set("qcReviewer", e.target.value)}>
              <option value="">Any SEO lead</option>
              {reviewers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
          </Field>
        )}
        <label className="col-span-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={f.evidenceRequired} onChange={(e) => set("evidenceRequired", e.target.checked)} /> Evidence required on completion
        </label>
        {!editing && mode === "single" && (
          <>
            <Field label="Repeat">
              <select
                className={inputCls}
                value={repeat}
                onChange={(e) => {
                  setRepeat(e.target.value);
                  if (e.target.value) { set("dependencies", []); setDepsOpen(false); setFiles([]); }
                }}
              >
                <option value="">Does not repeat</option>
                {Object.entries(meta.recurrence || {}).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            {repeat && (
              <Field label="Number of tasks" hint={f.dueDate && meta.recurrence?.[repeat] && Number(repeatCount) >= 2 ? `Due ${f.dueDate}, then ${meta.recurrence[repeat].label.toLowerCase()} until ${lastRepeatDate(f.dueDate, meta.recurrence[repeat], Number(repeatCount))}` : `2 to ${meta.recurrence?.[repeat]?.max}`}>
                <input type="number" min="2" max={meta.recurrence?.[repeat]?.max} className={inputCls} value={repeatCount} onChange={(e) => setRepeatCount(e.target.value)} />
              </Field>
            )}
            {repeat && <p className="col-span-2 -mt-1 text-xs text-slate-400">Every occurrence is created now as its own task, so each one is submitted, reviewed and counted separately. Dependencies and files are added per task afterwards.</p>}
          </>
        )}
        {!editing && mode === "single" && !repeat && (
          <div className="col-span-2 space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Attachments</span>
            <input type="file" multiple accept={rules.extensions.map((x) => `.${x}`).join(",")} onChange={pickFiles} className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-100 dark:file:bg-white/10 file:text-xs file:font-semibold" />
            {files.length > 0 && (
              <ul className="space-y-1">
                {files.map((file, i) => (
                  <li key={`${file.name}-${i}`} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="flex-1 truncate">{file.name}</span>
                    <button type="button" className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${file.name}`} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <span className="block text-xs text-slate-400">Images, PDF, Word, Excel, CSV, text or PowerPoint · up to {rules.maxMb} MB each · uploaded when you create the task.</span>
          </div>
        )}
        {!editing && mode === "single" && !repeat && f.project && (
          <div className="col-span-2">
            <button type="button" className="text-xs font-semibold text-emerald-600" onClick={() => setDepsOpen((v) => !v)}>
              {depsOpen ? "Hide dependencies" : `Depends on other tasks${f.dependencies?.length ? ` (${f.dependencies.length})` : " (optional)"}`}
            </button>
            {depsOpen && (
              <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
                {projectTasks.length === 0 && <div className="p-3 text-xs text-slate-400">No open tasks in this project.</div>}
                {projectTasks.map((t) => (
                  <label key={t._id} className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5">
                    <input type="checkbox" checked={(f.dependencies || []).includes(t._id)} onChange={(e) => set("dependencies", e.target.checked ? [...(f.dependencies || []), t._id] : f.dependencies.filter((x) => x !== t._id))} />
                    <span className="flex-1 truncate">{t.title}</span>
                    <span className="text-xs text-slate-400">{t.assignedTo?.name || "Unassigned"}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
};

const CarryForwardDrawer = ({ task, onClose, onDone }) => {
  const [due, setDue] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDue(""); setReason(""); }, [task]);
  const submit = async () => {
    if (!due) return toast.error("Pick the new due date");
    setSaving(true);
    try {
      await seoApi.carryForward(task._id, due, reason);
      toast.success("Task carried forward — its original cycle is preserved");
      onDone();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Drawer
      open={!!task}
      onClose={onClose}
      title="Carry forward"
      subtitle={task ? `"${task.title}" was due ${fmtDate(task.dueDate)}. It stays on its original commitment cycle until completed.` : ""}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>Approve carry-forward</PrimaryBtn></>}
    >
      <div className="space-y-3">
        <Field label="New due date" required><input type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Reason"><textarea rows={3} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Client delay, blocked by developer…" /></Field>
      </div>
    </Drawer>
  );
};

const SeoTasks = ({ meta }) => {
  const me = useSelector((s) => s.auth.user);
  const isLead = meta.permissions.isLead;
  const embed = useSeoEmbed();
  const fixedProject = embed?.projectId || "";
  const [params, setParams] = useSearchParams();
  const viewParam = VIEWS.some(([k]) => k === params.get("view")) ? params.get("view") : "";
  const projectParam = params.get("project") || "";
  const [view, setView] = useState(viewParam || (isLead ? "all" : "mine"));
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: "", project: fixedProject || projectParam, category: "", assignedTo: "", unassigned: "" });
  const [createOpen, setCreateOpen] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [cols, setCols] = useState(loadCols);
  const [colsOpen, setColsOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [carryTask, setCarryTask] = useState(null);
  const [submitTask, setSubmitTask] = useState(null);
  const [blockTask, setBlockTask] = useState(null);
  const [detailTask, setDetailTask] = useState(null);
  const [layout, setLayout] = useState("table");
  const mainTab = !fixedProject && ["commitments", "schedule"].includes(params.get("tab")) ? params.get("tab") : "tasks";
  const commitmentFilter = params.get("commitment") || "";
  const cycleFilter = params.get("cycle") || "";

  // A notification link can change the view / project while this page is already open
  useEffect(() => { if (viewParam) setView(viewParam); }, [viewParam]);
  useEffect(() => { if (projectParam && !fixedProject) setFilters((x) => ({ ...x, project: projectParam })); }, [projectParam, fixedProject]);

  useEffect(() => {
    seoApi.projects().then((r) => setProjects(fixedProject ? r.data.filter((p) => p._id === fixedProject) : r.data)).catch(() => {});
  }, [fixedProject]);

  const load = useCallback(() => {
    const query = { view, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
    if (commitmentFilter) query.commitment = commitmentFilter;
    if (cycleFilter) query.cycle = cycleFilter;
    return seoApi.tasks(query).then((r) => setTasks(r.data)).catch((e) => toast.error(apiError(e))).finally(() => setLoading(false));
  }, [view, filters, commitmentFilter, cycleFilter]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const toggleCol = (k) => {
    const next = cols.includes(k) ? cols.filter((c) => c !== k) : [...cols, k];
    setCols(next);
    localStorage.setItem(COL_KEY, JSON.stringify(next));
  };

  const run = async (id, fn, okMsg) => {
    setBusyId(id);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
      await load();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const actionsFor = (t) => {
    const mineTask = String(t.assignedTo?._id) === String(me?._id);
    const out = [];
    if (!t.assignedTo) out.push(["Pick up", () => run(t._id, () => seoApi.claimTask(t._id), "Task assigned to you")]);
    if (mineTask && t.status === "Not Started") out.push(["Start", () => run(t._id, () => seoApi.setTaskStatus(t._id, "In Progress"))]);
    const isDevTask = t.seo?.taskKind === "developer";
    if (mineTask && !isDevTask && ["In Progress", "Correction"].includes(t.status)) out.push(["Submit for review", () => setSubmitTask(t)]);
    if (mineTask && ["Not Started", "In Progress", "Correction"].includes(t.status)) out.push(["Block", () => setBlockTask(t)]);
    if (t.status === "Blocked" && (mineTask || isLead)) out.push(["Resume", () => run(t._id, () => seoApi.resumeTask(t._id), "Work resumed")]);
    const designated = !!t.seo?.qcReviewer && String(t.seo.qcReviewer._id) === String(me?._id);
    if ((isLead || designated) && !isDevTask && t.status === "In Review" && (!mineTask || meta.permissions.isAdminOrOm)) out.push(["Review", () => setDetailTask(t)]);
    if (isLead && !["Completed", "Rejected"].includes(t.status) && t.isOverdue) out.push(["Carry forward", () => setCarryTask(t)]);
    return out;
  };

  // Saved views — filters + view tab + layout + visible columns (spec §3)
  const savedState = () => ({
    filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    view,
    layout,
    cols,
  });
  const applySaved = (st) => {
    const next = { search: "", project: "", category: "", assignedTo: "", unassigned: "", ...(st.filters || {}) };
    if (fixedProject) next.project = fixedProject; // inside a workspace the project is pinned
    if (!isLead) next.assignedTo = ""; // the specialist filter is lead-only
    setFilters(next);
    if (VIEWS.some(([k]) => k === st.view)) setView(st.view);
    if (["table", "board"].includes(st.layout)) setLayout(st.layout);
    if (Array.isArray(st.cols)) {
      const valid = COLUMNS.map((c) => c[0]);
      const keep = st.cols.filter((c) => valid.includes(c));
      const next2 = keep.includes("title") ? keep : ["title", ...keep];
      setCols(next2);
      localStorage.setItem(COL_KEY, JSON.stringify(next2));
    }
  };

  const canEditTask = (t) => {
    const isMine = String(t.assignedTo?._id) === String(me?._id);
    const isCreator = String(t.createdBy?._id || t.createdBy) === String(me?._id);
    return isLead || ((isMine || isCreator) && !["Completed", "In Review"].includes(t.status));
  };

  const canDeleteTask = (t) => {
    const isCreator = String(t.createdBy?._id || t.createdBy) === String(me?._id);
    return isLead || (isCreator && !["Completed", "In Review"].includes(t.status));
  };

  const handleDeleteTask = async (t) => {
    if (!window.confirm(`Delete task "${t.title}"? This action cannot be undone.`)) return;
    setBusyId(t._id);
    try {
      await seoApi.deleteTask(t._id);
      toast.success("SEO task deleted");
      if (detailTask?._id === t._id) setDetailTask(null);
      load();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const visibleCols = COLUMNS.filter((c) => cols.includes(c[0]));
  const sel = "px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 text-slate-700 dark:text-slate-200";
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-700 dark:text-slate-200";
  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const canCreate = isLead || meta.permissions.isSeoDept;

  return (
    <PageShell
      title="SEO Tasks"
      subtitle="All SEO work across your client projects, in one place."
      icon={FiCheckSquare}
      guide={mainTab}
      compact
      actions={canCreate && mainTab === "tasks" ? <PrimaryBtn className="!px-3 !py-2 !text-xs" onClick={() => setCreateOpen(true)}><FiPlus className="inline -mt-0.5 mr-1" />New task</PrimaryBtn> : null}
    >
      {!fixedProject && <div className="flex gap-1 border-b border-slate-200 dark:border-white/10">
        {[["commitments", "Commitments"], ["tasks", "SEO Tasks"], ["schedule", "Daily Work Schedule"]].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setParams(k === "tasks" ? {} : { tab: k })}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 -mb-px transition-colors ${mainTab === k ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
          >
            {label}
          </button>
        ))}
      </div>}

      {mainTab === "schedule" ? (
        <SeoSchedule meta={meta} />
      ) : mainTab === "commitments" ? (
        <SeoCommitments meta={meta} projects={projects} onOpenTasks={(commitment, cycle) => setParams({ commitment, cycle })} />
      ) : (
      <>
      {(commitmentFilter || cycleFilter) && (
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">Filtered to one commitment{cycleFilter ? ` · ${cycleFilter}` : ""}</span>
          <button className="text-slate-500 hover:underline font-medium" onClick={() => setParams({})}>Clear</button>
        </div>
      )}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-white/10">
        {VIEWS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setView(k)}
            className={`px-2.5 py-1.5 text-xs font-semibold border-b-2 -mb-px transition-colors ${view === k ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <Toolbar className="!p-2.5 !gap-2">
        <div className="relative">
          <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
          <input className={`${cSel} pl-8 w-44`} placeholder="Search task…" value={filters.search} onChange={(e) => setFilters((x) => ({ ...x, search: e.target.value }))} />
        </div>
        {!fixedProject && (
          <select className={cSel} value={filters.project} onChange={(e) => setFilters((x) => ({ ...x, project: e.target.value }))}>
            <option value="">All projects</option>
            {projects.map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}
          </select>
        )}
        <select className={cSel} value={filters.category} onChange={(e) => setFilters((x) => ({ ...x, category: e.target.value }))}>
          <option value="">All categories</option>
          {Object.keys(meta.categories).map((c) => <option key={c}>{c}</option>)}
        </select>
        {isLead && (
          <select className={cSel} value={filters.assignedTo} onChange={(e) => setFilters((x) => ({ ...x, assignedTo: e.target.value }))}>
            <option value="">All specialists</option>
            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        )}
        <label className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer select-none">
          <input type="checkbox" className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={!!filters.unassigned} onChange={(e) => setFilters((x) => ({ ...x, unassigned: e.target.checked ? "true" : "" }))} />
          Open pool only
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SavedViews scope="tasks" isLead={isLead} getState={savedState} applyState={applySaved} />
          <Segmented
            label="Layout"
            options={[["table", "Table", FiList], ["board", "Board", FiGrid]]}
            value={layout}
            onChange={setLayout}
          />
          <div className="relative">
            <GhostBtn className="!px-2.5 !py-1.5 !text-xs" onClick={() => setColsOpen((o) => !o)}><FiColumns className="inline -mt-0.5 mr-1" />Columns</GhostBtn>
            {colsOpen && (
              <div className="absolute right-0 mt-1 z-20 w-48 p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-lg max-h-72 overflow-y-auto">
                {COLUMNS.map((c) => (
                  <label key={c[0]} className="flex items-center gap-2 px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-white/5 rounded cursor-pointer">
                    <input type="checkbox" checked={cols.includes(c[0])} disabled={c[0] === "title"} onChange={() => toggleCol(c[0])} /> {c[1]}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </Toolbar>

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading…</div>
      ) : tasks.length === 0 ? (
        <Empty compact>{projects.length === 0 ? "No SEO projects yet — create a project first." : "No tasks in this view."}</Empty>
      ) : layout === "board" ? (
        <div className="grid gap-2.5 md:grid-cols-3 xl:grid-cols-6 items-start">
          {BOARD_COLUMNS.map(([title, statuses]) => {
            const items = tasks.filter((t) => statuses.includes(t.status));
            return (
              <div key={title} className="rounded-xl bg-slate-50 dark:bg-white/5 p-2 space-y-2 min-h-[8rem] border border-slate-200/60 dark:border-white/5">
                <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>{title}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white dark:bg-white/10 text-[10px] font-bold text-slate-500 dark:text-slate-300">{items.length}</span>
                </div>
                {items.map((t) => (
                  <div key={t._id} className="rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-2.5 space-y-1.5 shadow-sm">
                    <button className="text-left text-xs font-semibold leading-snug text-slate-900 dark:text-white hover:text-emerald-600 block w-full" onClick={() => setDetailTask(t)}>{t.title}</button>
                    <div className="text-[11px] text-slate-500 truncate">{t.client?.companyName} · {t.seo?.category}</div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <Avatar user={t.assignedTo} size={18} />
                      <span className={`text-[11px] whitespace-nowrap ${t.isOverdue ? "text-rose-600 font-semibold" : "text-slate-500"}`}>{fmtDate(t.dueDate)}</span>
                    </div>
                    {(actionsFor(t).length > 0 || canEditTask(t) || canDeleteTask(t)) && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {actionsFor(t).map(([label, fn]) => (
                          <button key={label} disabled={busyId === t._id} onClick={fn} className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 disabled:opacity-50">{label}</button>
                        ))}
                        {canEditTask(t) && (
                          <button type="button" disabled={busyId === t._id} onClick={() => setEditTask(t)} className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10" title="Edit task">
                            <FiEdit2 size={11} />
                          </button>
                        )}
                        {canDeleteTask(t) && (
                          <button type="button" disabled={busyId === t._id} onClick={() => handleDeleteTask(t)} className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" title="Delete task">
                            <FiTrash2 size={11} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead>
              <tr>
                {visibleCols.map((c) => <th key={c[0]} className={cTh}>{c[1]}</th>)}
                <th className={cTh}>Action</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t._id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                  {visibleCols.map(([key, , , render]) => (
                    <td key={key} className={cTd}>
                      {key === "title" ? (
                        <button className="text-left font-semibold text-slate-900 dark:text-white hover:text-emerald-600" onClick={() => setDetailTask(t)}>{t.title}</button>
                      ) : key === "assignedTo" ? (
                        isLead && !["Completed", "Rejected"].includes(t.status) ? (
                          <select
                            className="text-xs bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-white/10 rounded px-1 py-0.5 max-w-[140px]"
                            value={t.assignedTo?._id || ""}
                            disabled={busyId === t._id}
                            onChange={(e) => run(t._id, () => seoApi.assignTask(t._id, e.target.value || null), "Assignment updated")}
                          >
                            <option value="">Unassigned</option>
                            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                          </select>
                        ) : <Avatar user={t.assignedTo} size={20} />
                      ) : render(t)}
                    </td>
                  ))}
                  <td className={cTd}>
                    <div className="flex items-center gap-1.5">
                      {actionsFor(t).map(([label, fn]) => (
                        <button key={label} disabled={busyId === t._id} onClick={fn} className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 whitespace-nowrap disabled:opacity-50">
                          {label}
                        </button>
                      ))}
                      {canEditTask(t) && (
                        <button type="button" disabled={busyId === t._id} onClick={() => setEditTask(t)} className="p-1 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer" title="Edit task">
                          <FiEdit2 size={13} />
                        </button>
                      )}
                      {canDeleteTask(t) && (
                        <button type="button" disabled={busyId === t._id} onClick={() => handleDeleteTask(t)} className="p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer" title="Delete task">
                          <FiTrash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      </>
      )}

      <CarryForwardDrawer task={carryTask} onClose={() => setCarryTask(null)} onDone={load} />
      <CompletionDrawer task={submitTask} meta={meta} onClose={() => setSubmitTask(null)} onDone={load} />
      <BlockDrawer task={blockTask} meta={meta} onClose={() => setBlockTask(null)} onDone={load} />
      <TaskDetailDrawer
        task={detailTask ? tasks.find((t) => t._id === detailTask._id) || detailTask : null}
        meta={meta}
        me={me}
        onClose={() => setDetailTask(null)}
        onDone={load}
        onEdit={(t) => { setDetailTask(null); setEditTask(t); }}
        onDelete={handleDeleteTask}
      />
      <CreateTaskDrawer
        open={createOpen || !!editTask}
        onClose={() => { setCreateOpen(false); setEditTask(null); }}
        meta={meta}
        projects={projects}
        me={me}
        defaultProject={filters.project}
        editing={editTask}
        onCreated={load}
      />
    </PageShell>
  );
};

export default SeoTasks;
