import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiEdit2, FiPaperclip, FiPlus, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, Field, GhostBtn, PrimaryBtn, fmtDate, inputCls } from "./seoUi";

const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// QC state derived from the task + its review trail
export const qcStatus = (t) => {
  if (t.seo?.taskKind === "developer") return t.status === "Completed" ? "Fixed" : "—";
  const last = t.seo?.review?.[t.seo.review.length - 1];
  if (t.status === "Completed") return "Verified";
  if (t.status === "In Review") return "Awaiting review";
  if (t.status === "Correction" || last?.action === "changes_requested") return "Changes requested";
  return "Not submitted";
};
const QC_TONE = { Verified: "green", Fixed: "green", "Awaiting review": "violet", "Changes requested": "amber", "Not submitted": "slate", "—": "slate" };
export const QcBadge = ({ task }) => {
  const v = qcStatus(task);
  return v === "—" ? <span className="text-slate-400">—</span> : <Badge tone={QC_TONE[v]} value={v} />;
};

const specFor = (meta, subcategory) => meta.evidenceSpecs?.[subcategory] || meta.defaultEvidenceSpec;

// ───────────────────────── Completion report (specialist) ─────────────────────────
export const CompletionDrawer = ({ task, meta, onClose, onDone }) => {
  const spec = useMemo(() => (task ? specFor(meta, task.seo?.subcategory) : null), [task, meta]);
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!task) return;
    const prev = task.seo?.completion; // prefilled when revising after "changes requested"
    const blankRow = () => Array(spec.labels.length).fill("");
    setF({
      workCompleted: prev?.workCompleted || "",
      actualQty: prev?.actualQty ?? task.seo?.plannedQty ?? 1,
      affectedUrls: (prev?.affectedUrls?.length ? prev.affectedUrls : task.seo?.targetUrl ? [task.seo.targetUrl] : []).join("\n"),
      implementationDate: istToday(),
      hours: prev ? Math.floor(prev.timeSpentMinutes / 60) : "",
      mins: prev ? prev.timeSpentMinutes % 60 : "",
      rows: prev?.evidenceRows?.length ? prev.evidenceRows.map((r) => [...r.values]) : [blankRow()],
      notes: prev?.notes || "",
      remainingIssues: prev?.remainingIssues || "",
      furtherAction: prev?.furtherAction || "",
    });
  }, [task, spec]);

  if (!task || !f) return <Drawer open={false} onClose={onClose} />;

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setCell = (ri, ci, v) => setF((x) => ({ ...x, rows: x.rows.map((r, i) => (i === ri ? r.map((c, j) => (j === ci ? v : c)) : r)) }));
  const needed = task.seo?.evidenceRequired || spec.required;
  const lastChange = [...(task.seo?.review || [])].reverse().find((r) => r.action === "changes_requested");

  const submit = async () => {
    const timeSpentMinutes = (Number(f.hours) || 0) * 60 + (Number(f.mins) || 0);
    if (!f.workCompleted.trim()) return toast.error("Describe the work completed");
    if (timeSpentMinutes < 1) return toast.error("Enter the time spent");
    setSaving(true);
    try {
      await seoApi.submitTask(task._id, {
        workCompleted: f.workCompleted,
        actualQty: Number(f.actualQty),
        affectedUrls: f.affectedUrls.split("\n"),
        implementationDate: f.implementationDate,
        timeSpentMinutes,
        evidenceRows: f.rows,
        notes: f.notes,
        remainingIssues: f.remainingIssues,
        furtherAction: f.furtherAction,
      });
      toast.success("Submitted for review");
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
      open
      onClose={onClose}
      title="Submit for review"
      subtitle={task.title}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>{saving ? "Submitting…" : "Submit for review"}</PrimaryBtn></>}
    >
      <div className="space-y-4">
        {lastChange && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
            <b>Changes requested:</b> {lastChange.comment}
          </div>
        )}
        {task.seo?.completionCriteria && (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/5 text-sm"><b>Completion criteria:</b> {task.seo.completionCriteria}</div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Work completed" required full>
            <textarea rows={3} className={inputCls} value={f.workCompleted} onChange={(e) => set("workCompleted", e.target.value)} />
          </Field>
          <Field label={`Actual quantity completed${task.seo?.plannedQty ? ` (planned ${task.seo.plannedQty})` : ""}`} required>
            <input type="number" min="0" className={inputCls} value={f.actualQty} onChange={(e) => set("actualQty", e.target.value)} />
          </Field>
          <Field label="Implementation date">
            <input type="date" className={inputCls} max={istToday()} value={f.implementationDate} onChange={(e) => set("implementationDate", e.target.value)} />
          </Field>
          <Field label="Time spent" required>
            <div className="flex gap-2">
              <input type="number" min="0" placeholder="hrs" className={inputCls} value={f.hours} onChange={(e) => set("hours", e.target.value)} />
              <input type="number" min="0" max="59" placeholder="min" className={inputCls} value={f.mins} onChange={(e) => set("mins", e.target.value)} />
            </div>
          </Field>
          <Field label="Affected URLs" hint="One per line" full>
            <textarea rows={2} className={inputCls} value={f.affectedUrls} onChange={(e) => set("affectedUrls", e.target.value)} />
          </Field>
        </div>

        <section>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Evidence {needed ? <span className="text-rose-500">*</span> : <span className="font-normal text-slate-400">(optional for this task)</span>}
            </h3>
            {spec.kind !== "link" && (
              <button type="button" className="text-xs text-emerald-600 hover:underline" onClick={() => setF((x) => ({ ...x, rows: [...x.rows, Array(spec.labels.length).fill("")] }))}>
                <FiPlus className="inline -mt-0.5" /> Add row
              </button>
            )}
          </div>
          <div className="space-y-2">
            {f.rows.map((row, ri) => (
              <div key={ri} className="flex gap-2 items-start">
                <div className={`flex-1 grid gap-2 ${spec.labels.length > 1 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1"}`}>
                  {spec.labels.map((label, ci) => (
                    <input key={ci} className={inputCls} placeholder={label} value={row[ci] || ""} onChange={(e) => setCell(ri, ci, e.target.value)} />
                  ))}
                </div>
                {f.rows.length > 1 && (
                  <button type="button" className="p-2 text-slate-400 hover:text-rose-500" onClick={() => setF((x) => ({ ...x, rows: x.rows.filter((_, i) => i !== ri) }))} aria-label="Remove row">
                    <FiTrash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-3">
          <Field label="Implementation notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          <Field label="Remaining issues"><textarea rows={2} className={inputCls} value={f.remainingIssues} onChange={(e) => set("remainingIssues", e.target.value)} /></Field>
          <Field label="Further action required"><textarea rows={2} className={inputCls} value={f.furtherAction} onChange={(e) => set("furtherAction", e.target.value)} /></Field>
        </div>
      </div>
    </Drawer>
  );
};

// ───────────────────────── Task details + QC review ─────────────────────────
const ReportView = ({ c }) => (
  <div className="space-y-3 text-sm">
    <p className="whitespace-pre-wrap">{c.workCompleted}</p>
    <dl className="grid grid-cols-3 gap-3 text-xs">
      <div><dt className="text-slate-500">Quantity done</dt><dd className="text-sm font-semibold">{c.actualQty}</dd></div>
      <div><dt className="text-slate-500">Time spent</dt><dd className="text-sm font-semibold">{Math.floor(c.timeSpentMinutes / 60)}h {c.timeSpentMinutes % 60}m</dd></div>
      <div><dt className="text-slate-500">Implemented</dt><dd className="text-sm font-semibold">{fmtDate(c.implementationDate)}</dd></div>
    </dl>
    {c.affectedUrls?.length > 0 && (
      <div>
        <div className="text-xs text-slate-500 mb-1">Affected URLs</div>
        <ul className="space-y-0.5">{c.affectedUrls.map((u) => <li key={u} className="truncate"><a className="text-emerald-600 hover:underline" href={u} target="_blank" rel="noreferrer">{u}</a></li>)}</ul>
      </div>
    )}
    {c.evidenceRows?.length > 0 && (
      <div>
        <div className="text-xs text-slate-500 mb-1">Evidence</div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
          <table className="w-full text-xs">
            <thead><tr>{c.evidenceLabels.map((l) => <th key={l} className="px-2 py-1.5 text-left font-semibold bg-slate-50 dark:bg-white/5">{l}</th>)}</tr></thead>
            <tbody>
              {c.evidenceRows.map((r, i) => (
                <tr key={i}>{r.values.map((v, j) => <td key={j} className="px-2 py-1.5 border-t border-slate-100 dark:border-white/5 break-all">{/^https?:\/\//.test(v) ? <a className="text-emerald-600 hover:underline" href={v} target="_blank" rel="noreferrer">{v}</a> : v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )}
    {c.notes && <div><div className="text-xs text-slate-500">Notes</div><p className="whitespace-pre-wrap">{c.notes}</p></div>}
    {c.remainingIssues && <div><div className="text-xs text-slate-500">Remaining issues</div><p className="whitespace-pre-wrap">{c.remainingIssues}</p></div>}
    {c.furtherAction && <div><div className="text-xs text-slate-500">Further action required</div><p className="whitespace-pre-wrap">{c.furtherAction}</p></div>}
  </div>
);

const REVIEW_LABEL = { submitted: "Submitted for review", verified: "Verified", changes_requested: "Changes requested" };

// Lead-approved client delay / blocker. Exempt tasks are left out of KPI commitment and on-time scoring.
const ExemptionPanel = ({ task, meta, onDone }) => {
  const [ex, setEx] = useState(task.seo?.exemption || null);
  const [type, setType] = useState(meta.exemptionTypes[0]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (clear) => {
    if (!clear && !reason.trim()) return toast.error("Explain the delay or blocker so it can be audited");
    setBusy(true);
    try {
      const r = await seoApi.setExemption(task._id, clear ? { clear: true } : { type, reason });
      setEx(clear ? null : r.data);
      setReason("");
      toast.success(clear ? "Exemption removed" : "Exemption recorded");
      onDone();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-2">
      <h3 className="text-sm font-bold">Client delay / approved blocker</h3>
      {ex ? (
        <>
          <p className="text-sm"><Badge tone="amber">{ex.type}</Badge> {ex.reason}</p>
          <p className="text-xs text-slate-500">Left out of the assignee’s commitment and on-time KPI.</p>
          <div className="flex justify-end"><GhostBtn disabled={busy} onClick={() => save(true)}>Remove exemption</GhostBtn></div>
        </>
      ) : (
        <>
          <p className="text-xs text-slate-500">Use only when the delay is outside the specialist’s control. The task is then left out of their commitment and on-time KPI.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Reason type"><select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>{meta.exemptionTypes.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="What happened" required><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
          <div className="flex justify-end"><GhostBtn disabled={busy} onClick={() => save(false)}>Record exemption</GhostBtn></div>
        </>
      )}
    </section>
  );
};

// ───────────────────────── Blockers & dependencies (Slice 6) ─────────────────────────
// Everything the spec asks for when work is held up: reason, who/what is blocking, when, expected resolution, next action.
export const BlockDrawer = ({ task, meta, onClose, onDone }) => {
  const empty = { kind: "", blockedBy: "", reason: "", expectedResolution: "", nextAction: "" };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (task) setF(empty); }, [task?._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    if (!f.kind) return toast.error("Choose who or what is blocking the task");
    if (!f.blockedBy.trim()) return toast.error("Name the person or department blocking the work");
    if (!f.reason.trim()) return toast.error("Explain the blocker");
    if (!f.expectedResolution) return toast.error("Enter the expected resolution date");
    if (!f.nextAction.trim()) return toast.error("Write the next action");
    setBusy(true);
    try {
      await seoApi.blockTask(task._id, f);
      toast.success("Task marked blocked — the project team has been told");
      onDone();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={!!task} onClose={onClose} title="Report a blocker" subtitle={task?.title}
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={busy}>{busy ? "Saving…" : "Mark as blocked"}</PrimaryBtn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="What is blocking it?" required>
          <select className={inputCls} value={f.kind} onChange={(e) => set("kind", e.target.value)}>
            <option value="">Select…</option>
            {(meta.blockerTypes || []).map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
        <Field label="Person or department" required><input className={inputCls} value={f.blockedBy} onChange={(e) => set("blockedBy", e.target.value)} placeholder="e.g. Client IT team" /></Field>
        <Field label="Blocker" required full><textarea rows={3} className={inputCls} value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder="What exactly is stopping the work?" /></Field>
        <Field label="Expected resolution" required><input type="date" min={istToday()} className={inputCls} value={f.expectedResolution} onChange={(e) => set("expectedResolution", e.target.value)} /></Field>
        <Field label="Next action" required><input className={inputCls} value={f.nextAction} onChange={(e) => set("nextAction", e.target.value)} placeholder="What will unblock it?" /></Field>
      </div>
      <p className="text-xs text-slate-500 mt-3">The date you block it is recorded automatically. If the client is at fault, a lead can also record an approved delay so it is not counted against you.</p>
    </Drawer>
  );
};

const BlockerPanel = ({ task, canResume, onResume, busy }) => {
  const b = task.seo?.blocker;
  const history = task.seo?.blockerHistory || [];
  if (!b && !history.length) return null;
  const late = b?.expectedResolution && new Date(b.expectedResolution) < new Date();
  return (
    <section className="space-y-2">
      {b && task.status === "Blocked" && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">Blocked — {b.kind}</h3>
            {canResume && <GhostBtn disabled={busy} onClick={onResume}>Resume work</GhostBtn>}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            <div><dt className="text-xs text-slate-500">Blocked by</dt><dd>{b.blockedBy}</dd></div>
            <div><dt className="text-xs text-slate-500">Blocked since</dt><dd>{fmtDate(b.blockedAt)}{b.by?.name ? ` · ${b.by.name}` : ""}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Blocker</dt><dd className="whitespace-pre-wrap">{b.reason}</dd></div>
            <div><dt className="text-xs text-slate-500">Expected resolution</dt><dd className={late ? "text-rose-600 font-semibold" : ""}>{fmtDate(b.expectedResolution)}{late ? " · past due" : ""}</dd></div>
            <div><dt className="text-xs text-slate-500">Next action</dt><dd>{b.nextAction}</dd></div>
          </dl>
        </div>
      )}
      {history.length > 0 && (
        <div>
          <h3 className="text-sm font-bold mb-1.5">Earlier blockers</h3>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            {[...history].reverse().map((h, i) => <li key={i}><span className="text-slate-400">{fmtDate(h.blockedAt)} → {fmtDate(h.resolvedAt)}</span> · {h.kind} ({h.blockedBy}) — {h.reason}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
};

const DepStatusTone = (s) => (s === "Completed" ? "green" : s === "Blocked" ? "red" : "slate");

// Which other tasks of the same project this one waits for (specialists, developers, writers, designers…)
const DependenciesPanel = ({ task, canEdit, onDone }) => {
  const deps = task.dependencyInfo || [];
  const [editing, setEditing] = useState(false);
  const [options, setOptions] = useState([]);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  if (!deps.length && !canEdit) return null;

  const startEdit = async () => {
    try {
      const r = await seoApi.tasks({ project: task.seo.project, limit: 300 });
      setOptions(r.data.filter((t) => t._id !== task._id && !["Rejected", "Cancelled"].includes(t.status)));
      setPicked(deps.map((d) => String(d._id)));
      setEditing(true);
    } catch (e) {
      toast.error(apiError(e));
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      await seoApi.setDependencies(task._id, picked);
      toast.success("Dependencies updated");
      setEditing(false);
      onDone();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Depends on{task.waitingOn > 0 && <span className="ml-2 text-xs font-normal text-amber-600">waiting on {task.waitingOn}</span>}</h3>
        {canEdit && !editing && <button type="button" className="text-xs font-semibold text-emerald-600" onClick={startEdit}>{deps.length ? "Edit" : "Add dependency"}</button>}
      </div>
      {!editing ? (
        deps.length === 0 ? <p className="text-xs text-slate-400">Nothing — this task can start any time.</p> : (
          <ul className="space-y-1">
            {deps.map((d) => (
              <li key={d._id} className="flex items-center gap-2 text-sm">
                <Badge tone={DepStatusTone(d.status)}>{d.status}</Badge>
                <span className="text-slate-800 dark:text-slate-100">{d.title}</span>
                <span className="text-xs text-slate-400">{d.kind === "developer" ? "Developer · " : ""}{d.assignedTo || "Unassigned"}</span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="space-y-2">
          <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
            {options.length === 0 && <div className="p-3 text-xs text-slate-400">No other tasks in this project.</div>}
            {options.map((o) => (
              <label key={o._id} className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5">
                <input type="checkbox" checked={picked.includes(String(o._id))} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, String(o._id)] : p.filter((x) => x !== String(o._id))))} />
                <span className="flex-1 truncate">{o.title}</span>
                <Badge value={o.status} />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2"><GhostBtn onClick={() => setEditing(false)}>Cancel</GhostBtn><PrimaryBtn disabled={busy} onClick={save}>Save</PrimaryBtn></div>
        </div>
      )}
    </section>
  );
};

// Files attached to the task (briefs, screenshots, exports…). Stored in the same file storage as the rest of the app.
const AttachmentsPanel = ({ task, meta, me, onDone }) => {
  const files = task.attachments || [];
  const rules = meta.attachmentRules || { maxFiles: 20, maxMb: 15, extensions: [] };
  const lead = meta.permissions.isLead;
  const mine = (u) => !!u && String(u._id || u) === String(me?._id);
  const closed = ["Completed", "Rejected"].includes(task.status);
  const canAdd = (lead || mine(task.assignedTo) || mine(task.createdBy)) && (!closed || lead) && files.length < rules.maxFiles;
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  if (!files.length && !canAdd) return null;

  const pick = async (e) => {
    const picked = [...(e.target.files || [])];
    e.target.value = "";
    if (!picked.length) return;
    setBusy(true);
    try {
      let room = rules.maxFiles - files.length;
      for (const f of picked) {
        if (room <= 0) { toast.error(`A task can hold at most ${rules.maxFiles} files`); break; }
        if (f.size > rules.maxMb * 1024 * 1024) { toast.error(`${f.name} is larger than ${rules.maxMb} MB`); continue; }
        await seoApi.uploadTaskFile(task._id, f);
        room -= 1;
      }
      await onDone();
    } catch (err) {
      toast.error(apiError(err));
      await onDone();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (f) => {
    if (!window.confirm(`Remove “${f.filename}” from this task?`)) return;
    setBusy(true);
    try {
      await seoApi.deleteTaskFile(task._id, f._id);
      await onDone();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Attachments{files.length > 0 && <span className="ml-2 text-xs font-normal text-slate-400">{files.length}/{rules.maxFiles}</span>}</h3>
        {canAdd && (
          <>
            <input ref={input} type="file" multiple hidden accept={(rules.extensions || []).map((x) => `.${x}`).join(",")} onChange={pick} />
            <button type="button" disabled={busy} className="text-xs font-semibold text-emerald-600 disabled:opacity-50" onClick={() => input.current?.click()}>{busy ? "Uploading…" : "Add file"}</button>
          </>
        )}
      </div>
      {files.length === 0 ? (
        <p className="text-xs text-slate-400">No files yet. Images, PDF, Word, Excel, CSV, text and PowerPoint up to {rules.maxMb} MB.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5 rounded-lg border border-slate-200 dark:border-white/10">
          {files.map((f) => (
            <li key={f._id} className="flex items-center gap-2 px-3 py-2">
              <FiPaperclip className="text-slate-400 shrink-0" size={14} />
              <a href={f.url} target="_blank" rel="noreferrer" className="flex-1 min-w-0 truncate text-sm text-emerald-700 dark:text-emerald-400 hover:underline">{f.filename}</a>
              <span className="text-xs text-slate-400 whitespace-nowrap">{f.uploadedBy?.name ? `${f.uploadedBy.name} · ` : ""}{fmtDate(f.uploadedAt)}</span>
              {(lead || mine(f.uploadedBy)) && (!closed || lead) && (
                <button type="button" disabled={busy} aria-label={`Remove ${f.filename}`} className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-50" onClick={() => remove(f)}><FiTrash2 size={13} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

// Who verifies this task. Default: any SEO lead. A lead can name one person (never the assignee).
const QcReviewerPanel = ({ task, meta, onDone }) => {
  const [busy, setBusy] = useState(false);
  const reviewer = task.seo?.qcReviewer;
  const canEdit = meta.permissions.isLead && !["Completed", "Rejected"].includes(task.status);
  const options = useMemo(() => {
    const seen = new Set();
    return [...(meta.managers || []), ...(meta.specialists || [])].filter((u) => u._id !== task.assignedTo?._id && !seen.has(u._id) && seen.add(u._id));
  }, [meta.managers, meta.specialists, task.assignedTo]);

  const change = async (value) => {
    setBusy(true);
    try {
      await seoApi.setQcReviewer(task._id, value);
      toast.success(value ? "QC reviewer updated" : "Any SEO lead can verify this task");
      await onDone();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!canEdit) return <div><dt className="text-xs text-slate-500">QC reviewer</dt><dd>{reviewer?.name || "Any SEO lead"}</dd></div>;
  return (
    <div>
      <dt className="text-xs text-slate-500">QC reviewer</dt>
      <dd>
        <select aria-label="QC reviewer" disabled={busy} className="text-sm bg-transparent border border-slate-200 dark:border-white/10 rounded px-1.5 py-1 max-w-full" value={reviewer?._id || ""} onChange={(e) => change(e.target.value)}>
          <option value="">Any SEO lead</option>
          {options.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </select>
      </dd>
    </div>
  );
};

export const TaskDetailDrawer = ({ task, meta, me, onClose, onDone, onEdit, onDelete }) => {
  const [comment, setComment] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setComment("");
    setQty(task?.seo?.completion?.actualQty ?? "");
  }, [task]);

  if (!task) return <Drawer open={false} onClose={onClose} />;
  const c = task.seo?.completion;
  const isMine = String(task.assignedTo?._id) === String(me?._id);
  const isDesignatedReviewer = !!task.seo?.qcReviewer && String(task.seo.qcReviewer._id || task.seo.qcReviewer) === String(me?._id);
  const canReview = (meta.permissions.isLead || isDesignatedReviewer) && task.status === "In Review" && c?.submittedAt && (!isMine || meta.permissions.isAdminOrOm);
  const series = task.seo?.series;

  const decide = async (decision) => {
    if (decision === "changes" && !comment.trim()) return toast.error("Tell the specialist what needs to change");
    setBusy(true);
    try {
      await seoApi.reviewTask(task._id, decision, comment, decision === "verify" ? qty : undefined);
      toast.success(decision === "verify" ? "Verified — counted toward the commitment" : "Changes requested");
      onDone();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    setBusy(true);
    try {
      await seoApi.resumeTask(task._id);
      toast.success("Work resumed");
      onDone();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const isCreator = String(task.createdBy?._id || task.createdBy) === String(me?._id);
  const canEditTask = meta.permissions.isLead || ((isMine || isCreator) && !["Completed", "In Review"].includes(task.status));
  const canDeleteTask = meta.permissions.isLead || (isCreator && !["Completed", "In Review"].includes(task.status));

  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-2xl"
      title={task.title}
      subtitle={`${task.client?.companyName || ""} · ${task.seo?.category || ""}${task.seo?.subcategory ? ` / ${task.seo.subcategory}` : ""}`}
      footer={
        (canEditTask || canDeleteTask) ? (
          <div className="flex items-center justify-between w-full gap-2">
            <div>
              {canDeleteTask && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDelete?.(task)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <FiTrash2 size={13} /> Delete task
                </button>
              )}
            </div>
            <div>
              {canEditTask && (
                <PrimaryBtn className="!px-3.5 !py-2 !text-xs" onClick={() => onEdit?.(task)}>
                  <FiEdit2 className="inline -mt-0.5 mr-1" size={13} /> Edit task
                </PrimaryBtn>
              )}
            </div>
          </div>
        ) : null
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge value={task.status} />
          <QcBadge task={task} />
          <Badge value={task.priority} />
          <span className="text-xs text-slate-500">Due {fmtDate(task.dueDate)} · Assigned to {task.assignedTo?.name || "—"}</span>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <div><dt className="text-xs text-slate-500">Planned quantity</dt><dd>{task.seo?.plannedQty ?? "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">Verified quantity</dt><dd>{task.seo?.actualQty ?? "—"}</dd></div>
          {task.seo?.taskKind !== "developer" && <QcReviewerPanel key={`qc-${task._id}`} task={task} meta={meta} onDone={onDone} />}
          {series && <div><dt className="text-xs text-slate-500">Repeats</dt><dd>{series.index} of {series.total} · {meta.recurrence?.[series.every]?.label?.toLowerCase() || series.every}</dd></div>}
          {task.seo?.targetKeyword && <div><dt className="text-xs text-slate-500">Target keyword</dt><dd>{task.seo.targetKeyword}</dd></div>}
          {task.seo?.targetUrl && <div><dt className="text-xs text-slate-500">Target URL</dt><dd className="truncate"><a className="text-emerald-600 hover:underline" href={task.seo.targetUrl} target="_blank" rel="noreferrer">{task.seo.targetUrl}</a></dd></div>}
          {task.seo?.completionCriteria && <div className="col-span-2"><dt className="text-xs text-slate-500">Completion criteria</dt><dd>{task.seo.completionCriteria}</dd></div>}
          {task.contentCopy && <div className="col-span-2"><dt className="text-xs text-slate-500">Description</dt><dd className="whitespace-pre-wrap">{task.contentCopy}</dd></div>}
        </dl>

        {c ? (
          <section>
            <h3 className="text-sm font-bold mb-2">Completion report{!c.submittedAt && <span className="ml-2 text-xs font-normal text-amber-600">(being revised)</span>}</h3>
            <ReportView c={c} />
          </section>
        ) : (
          <p className="text-sm text-slate-400">No completion report yet.</p>
        )}

        {canReview && (
          <section className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-3">
            <h3 className="text-sm font-bold">Review</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Verified quantity" hint="What counts toward the commitment">
                <input type="number" min="0" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} />
              </Field>
              <Field label="Comment" full>
                <textarea rows={2} className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Required when requesting changes" />
              </Field>
            </div>
            <div className="flex gap-2 justify-end">
              <GhostBtn disabled={busy} onClick={() => decide("changes")}>Request changes</GhostBtn>
              <PrimaryBtn disabled={busy} onClick={() => decide("verify")}>Verify &amp; complete</PrimaryBtn>
            </div>
          </section>
        )}

        <AttachmentsPanel task={task} meta={meta} me={me} onDone={onDone} />

        <BlockerPanel task={task} canResume={isMine || meta.permissions.isLead} busy={busy} onResume={resume} />
        <DependenciesPanel key={`dep-${task._id}`} task={task} canEdit={(isMine || meta.permissions.isLead) && !["Completed", "Rejected"].includes(task.status)} onDone={onDone} />

        {meta.permissions.isLead && task.seo?.taskKind !== "developer" && !["Completed", "Rejected"].includes(task.status) && (
          <ExemptionPanel key={task._id} task={task} meta={meta} onDone={onDone} />
        )}

        {task.seo?.review?.length > 0 && (
          <section>
            <h3 className="text-sm font-bold mb-2">Review history</h3>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {[...task.seo.review].reverse().map((r, i) => (
                <li key={i}>
                  <span className="text-slate-400">{fmtDate(r.at)}</span> · <b>{REVIEW_LABEL[r.action]}</b>{r.by?.name ? ` by ${r.by.name}` : ""}{r.qty != null && r.action === "verified" ? ` (${r.qty} counted)` : ""}{r.comment ? ` — ${r.comment}` : ""}
                </li>
              ))}
            </ul>
          </section>
        )}
        {task.seo?.carryForwards?.length > 0 && (
          <section>
            <h3 className="text-sm font-bold mb-2">Carry-forward history</h3>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {task.seo.carryForwards.map((r, i) => <li key={i}>{fmtDate(r.fromDue)} → {fmtDate(r.toDue)}{r.reason ? ` — ${r.reason}` : ""}</li>)}
            </ul>
          </section>
        )}
      </div>
    </Drawer>
  );
};
