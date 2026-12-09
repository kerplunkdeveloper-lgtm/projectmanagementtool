import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useSearchParams } from "react-router-dom";
import { FiPlus, FiSearch, FiShield } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { useSeoEmbed } from "./seoEmbed";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import SavedViews from "./SavedViews";

// Mirrors the server's lifecycle: Detected → Assigned → In Progress → Fixed → Verified
const NEXT = { Detected: ["Assigned"], Assigned: ["In Progress"], "In Progress": ["Fixed"], Fixed: ["Verified"], Verified: [] };
const BACK = { Assigned: "Detected", "In Progress": "Assigned", Fixed: "In Progress" };

const emptyIssue = { project: "", title: "", category: "", severity: "Medium", detectionSource: "Manual review", affectedUrls: "", businessImpact: "", recommendedSolution: "", assignedTo: "" };

const NewIssueDrawer = ({ open, onClose, meta, projects, onCreated }) => {
  const [f, setF] = useState(emptyIssue);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setF({ ...emptyIssue, project: projects.length === 1 ? projects[0]._id : "" }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    if (!f.project) return toast.error("Select an SEO project");
    if (!f.title.trim()) return toast.error("Issue title is required");
    if (!f.category) return toast.error("Select a category");
    setSaving(true);
    try {
      await seoApi.createIssue({ ...f, affectedUrls: f.affectedUrls.split("\n") });
      toast.success("Issue registered");
      onCreated();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Register issue" subtitle="Duplicate open issues for the same problem are blocked."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>{saving ? "Saving…" : "Register issue"}</PrimaryBtn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="SEO project" required full>
          <select className={inputCls} value={f.project} onChange={(e) => set("project", e.target.value)}>
            <option value="">Select project…</option>
            {projects.filter((p) => !["Cancelled"].includes(p.status)).map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}
          </select>
        </Field>
        <Field label="Issue title" required full><input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. 14 product pages return 404" /></Field>
        <Field label="Category" required>
          <select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>
            <option value="">Select…</option>
            {meta.issue.categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Severity">
          <select className={inputCls} value={f.severity} onChange={(e) => set("severity", e.target.value)}>
            {meta.issue.severities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Detection source">
          <select className={inputCls} value={f.detectionSource} onChange={(e) => set("detectionSource", e.target.value)}>
            {meta.issue.sources.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Owner (SEO specialist)">
          <select className={inputCls} value={f.assignedTo} onChange={(e) => set("assignedTo", e.target.value)}>
            <option value="">Unassigned</option>
            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Affected URLs" hint="One per line" full><textarea rows={3} className={inputCls} value={f.affectedUrls} onChange={(e) => set("affectedUrls", e.target.value)} /></Field>
        <Field label="Business impact" full><textarea rows={2} className={inputCls} value={f.businessImpact} onChange={(e) => set("businessImpact", e.target.value)} /></Field>
        <Field label="Recommended solution" full><textarea rows={2} className={inputCls} value={f.recommendedSolution} onChange={(e) => set("recommendedSolution", e.target.value)} /></Field>
      </div>
    </Drawer>
  );
};

const IssueDrawer = ({ id, issues, meta, onClose, onChanged }) => {
  const issue = issues.find((i) => i._id === id);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [task, setTask] = useState({ assignedTo: "", dueDate: "", estimatedMinutes: "" });

  useEffect(() => { setNote(""); setTask({ assignedTo: "", dueDate: "", estimatedMinutes: "" }); }, [id]);
  if (!issue) return <Drawer open={false} onClose={onClose} />;

  const act = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.success(ok);
      await onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const linked = issue.linkedTask;
  const taskOpen = linked && !["Completed", "Rejected"].includes(linked.status);
  const people = [...meta.developers, ...meta.specialists];

  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={issue.title} subtitle={`${issue.client?.companyName} · ${issue.project?.name}`}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2 items-center">
          <Badge value={issue.severity} /><Badge value={issue.status} />
          <span className="text-xs text-slate-500">{issue.category} · detected {fmtDate(issue.detectedAt)} via {issue.detectionSource}</span>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div><dt className="text-xs text-slate-500">Owner</dt><dd><Avatar user={issue.assignedTo} /></dd></div>
          <div>
            <dt className="text-xs text-slate-500">Change owner</dt>
            <dd>
              <select disabled={busy || !issue.isOpen} className={inputCls} value={issue.assignedTo?._id || ""} onChange={(e) => act(() => seoApi.updateIssue(issue._id, { assignedTo: e.target.value || null }), "Owner updated")}>
                <option value="">Unassigned</option>
                {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
              </select>
            </dd>
          </div>
          {issue.businessImpact && <div className="col-span-2"><dt className="text-xs text-slate-500">Business impact</dt><dd className="whitespace-pre-wrap">{issue.businessImpact}</dd></div>}
          {issue.recommendedSolution && <div className="col-span-2"><dt className="text-xs text-slate-500">Recommended solution</dt><dd className="whitespace-pre-wrap">{issue.recommendedSolution}</dd></div>}
          {issue.affectedUrls.length > 0 && (
            <div className="col-span-2"><dt className="text-xs text-slate-500">Affected URLs ({issue.affectedUrls.length})</dt>
              <dd><ul className="space-y-0.5">{issue.affectedUrls.map((u) => <li key={u} className="truncate"><a className="text-emerald-600 hover:underline" href={u} target="_blank" rel="noreferrer">{u}</a></li>)}</ul></dd></div>
          )}
        </dl>

        {issue.isOpen && (
          <section className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-3">
            <h3 className="text-sm font-bold">Status</h3>
            <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="flex flex-wrap gap-2">
              {BACK[issue.status] && <GhostBtn disabled={busy} onClick={() => act(() => seoApi.setIssueStatus(issue._id, BACK[issue.status], note), `Moved back to ${BACK[issue.status]}`)}>← {BACK[issue.status]}</GhostBtn>}
              {NEXT[issue.status].map((n) => (
                <PrimaryBtn key={n} disabled={busy} onClick={() => act(() => seoApi.setIssueStatus(issue._id, n, note), `Marked ${n}`)}>
                  {n === "Verified" ? "Verify fix on website" : `Mark ${n}`}
                </PrimaryBtn>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-bold">Correction task</h3>
          {linked ? (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/5 text-sm flex items-center justify-between gap-3">
              <div><div className="font-medium">{linked.title}</div><div className="text-xs text-slate-500">{linked.assignedTo?.name} · due {fmtDate(linked.dueDate)}</div></div>
              <Badge value={linked.status} />
            </div>
          ) : <p className="text-xs text-slate-400">No correction task yet.</p>}
          {issue.isOpen && !taskOpen && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border border-dashed border-slate-300 dark:border-white/15">
              <Field label="Assign to (developer or SEO)" required full>
                <select className={inputCls} value={task.assignedTo} onChange={(e) => setTask((t) => ({ ...t, assignedTo: e.target.value }))}>
                  <option value="">Select…</option>
                  {meta.developers.length > 0 && <optgroup label="Web developers">{meta.developers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</optgroup>}
                  <optgroup label="SEO team">{meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</optgroup>
                </select>
              </Field>
              <Field label="Due date" required><input type="date" className={inputCls} value={task.dueDate} onChange={(e) => setTask((t) => ({ ...t, dueDate: e.target.value }))} /></Field>
              <Field label="Estimated minutes"><input type="number" min="0" className={inputCls} value={task.estimatedMinutes} onChange={(e) => setTask((t) => ({ ...t, estimatedMinutes: e.target.value }))} /></Field>
              <div className="col-span-2 flex justify-end">
                <PrimaryBtn disabled={busy || !task.assignedTo || !task.dueDate || people.length === 0} onClick={() => act(() => seoApi.createIssueTask(issue._id, task), "Correction task created")}>Create correction task</PrimaryBtn>
              </div>
            </div>
          )}
        </section>

        <section>
          <h3 className="text-sm font-bold mb-2">History</h3>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {[...issue.history].reverse().map((h, i) => (
              <li key={i}><span className="text-slate-400">{fmtDate(h.at)}</span> · <b>{h.status}</b>{h.by?.name ? ` by ${h.by.name}` : ""}{h.note ? ` — ${h.note}` : ""}</li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  );
};

const SeoIssues = ({ meta }) => {
  const embed = useSeoEmbed();
  const fixedProject = embed?.projectId || "";
  const [params] = useSearchParams();
  const projectParam = params.get("project") || "";
  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: "", project: fixedProject || projectParam, severity: "", status: "", open: "true" });
  const [newOpen, setNewOpen] = useState(false);
  const [openId, setOpenId] = useState(null);

  // A notification link can point at a project while this page is already open
  useEffect(() => { if (projectParam && !fixedProject) setFilters((x) => ({ ...x, project: projectParam })); }, [projectParam, fixedProject]);

  useEffect(() => {
    seoApi.projects().then((r) => setProjects(fixedProject ? r.data.filter((p) => p._id === fixedProject) : r.data)).catch(() => {});
  }, [fixedProject]);

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    return seoApi.issues(params).then((r) => setIssues(r.data)).catch((e) => toast.error(apiError(e))).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }));

  // Saved views — the filters only (spec §3)
  const savedState = () => ({ filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
  const applySaved = (st) => {
    // A view that carries no "open" key was saved with "Open only" unticked
    const next = { search: "", project: "", severity: "", status: "", open: "", ...(st.filters || {}) };
    if (fixedProject) next.project = fixedProject; // inside a workspace the project is pinned
    setFilters(next);
  };
  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-700 dark:text-slate-200";
  const summary = {
    total: issues.length,
    open: issues.filter((i) => i.status !== "Verified").length,
    critical: issues.filter((i) => i.severity === "Critical" && i.status !== "Verified").length,
    verified: issues.filter((i) => i.status === "Verified").length,
  };

  return (
    <PageShell title="Audits & Issues" icon={FiShield} guide="issues" compact subtitle="Technical issue registry with developer coordination and verification."
      actions={<>
        <SavedViews scope="issues" isLead={meta.permissions.isLead} getState={savedState} applyState={applySaved} />
        <PrimaryBtn className="!px-3 !py-2 !text-xs" onClick={() => setNewOpen(true)}><FiPlus className="inline -mt-0.5 mr-1" />Register issue</PrimaryBtn>
      </>}>
      {!loading && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            ["Issues", summary.total, "text-slate-900 dark:text-white"],
            ["Open", summary.open, "text-amber-600 dark:text-amber-300"],
            ["Critical (open)", summary.critical, summary.critical > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"],
            ["Verified", summary.verified, "text-emerald-600 dark:text-emerald-400"],
          ].map(([l, v, cls]) => (
            <div key={l} className="px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-sm">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{l}</div>
              <div className={`text-lg font-extrabold tabular-nums mt-0.5 ${cls}`}>{v}</div>
            </div>
          ))}
        </div>
      )}

      <Toolbar className="!p-2.5 !gap-2">
        <div className="relative">
          <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
          <input className={`${cSel} pl-8 w-48`} placeholder="Search issue…" value={filters.search} onChange={(e) => setF("search", e.target.value)} />
        </div>
        {!fixedProject && (
          <select className={cSel} value={filters.project} onChange={(e) => setF("project", e.target.value)}>
            <option value="">All projects</option>
            {projects.map((p) => <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>)}
          </select>
        )}
        <select className={cSel} value={filters.severity} onChange={(e) => setF("severity", e.target.value)}>
          <option value="">All severities</option>
          {meta.issue.severities.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={cSel} value={filters.status} onChange={(e) => setF("status", e.target.value)}>
          <option value="">All statuses</option>
          {meta.issue.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer select-none">
          <input type="checkbox" className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" checked={filters.open === "true"} onChange={(e) => setF("open", e.target.checked ? "true" : "")} />
          Open only
        </label>
      </Toolbar>

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading…</div>
      ) : issues.length === 0 ? (
        <Empty compact>No issues match. Register one when an audit, crawl or Search Console report finds a problem.</Empty>
      ) : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr>{["Issue", "Client / project", "Category", "Severity", "Status", "Owner", "Correction task", "Detected"].map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead>
            <tbody>
              {issues.map((i) => (
                <tr key={i._id} className="hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer" onClick={() => setOpenId(i._id)}>
                  <td className={`${cTd} font-semibold text-slate-900 dark:text-white`}>{i.title}</td>
                  <td className={cTd}><div>{i.client?.companyName}</div><div className="text-[11px] text-slate-400">{i.project?.name}</div></td>
                  <td className={cTd}>{i.category}</td>
                  <td className={cTd}><Badge value={i.severity} /></td>
                  <td className={cTd}><Badge value={i.status} /></td>
                  <td className={cTd}><Avatar user={i.assignedTo} size={20} /></td>
                  <td className={cTd}>{i.linkedTask ? <span className="text-[11px]">{i.linkedTask.assignedTo?.name} · {i.linkedTask.status}</span> : "—"}</td>
                  <td className={cTd}>{fmtDate(i.detectedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <NewIssueDrawer open={newOpen} onClose={() => setNewOpen(false)} meta={meta} projects={projects} onCreated={load} />
      <IssueDrawer id={openId} issues={issues} meta={meta} onClose={() => setOpenId(null)} onChanged={load} />
    </PageShell>
  );
};

export default SeoIssues;
