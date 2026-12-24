import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus } from "react-icons/fi";
import { LuClock } from "react-icons/lu";
import { Drawer, Field, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, dayStr, apiError } from "./invoiceApi";
import { InvoicePage, StatusBadge, selectCls, Pager } from "./InvoiceUi";

const blank = (project = "") => ({ project, date: dayStr(), hours: "", task: "", notes: "", billable: true });

// The list of logged time, with the log / edit drawer and "Bill to customer".
// Used as the Timesheet page (all projects) and inside a project's own page (`project` given).
export const TimeList = ({ project, onChanged }) => {
  const nav = useNavigate();
  const [pid, setPid] = useState("");
  const [billing, setBilling] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const projectId = project?._id || pid;
  const { data, loading, reload } = useLoad(() => invoiceApi.timeEntries({ project: projectId, billing, from, to, page }), [projectId, billing, from, to, page]);
  const { data: pl } = useLoad(() => (project ? Promise.resolve(null) : invoiceApi.projects({})), [project?._id]);
  const projects = project ? [project] : pl?.data || [];
  const rows = data?.data || [];
  const logProject = projects.find((p) => p._id === form?.project);
  const loggable = projects.filter((p) => p.status !== "Completed");
  const refresh = () => { reload(); onChanged?.(); };

  const pickedList = Object.values(picked);
  const pickedProjects = new Set(pickedList.map((e) => e.project));
  const pickedHours = pickedList.reduce((s, e) => s + e.hours, 0);
  const pickedAmount = pickedList.reduce((s, e) => s + e.hours * e.rate, 0);
  const toggle = (e) => setPicked((p) => { const n = { ...p }; if (n[e._id]) delete n[e._id]; else n[e._id] = e; return n; });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const locked = !!form?.id && rows.find((r) => r._id === form.id)?.billingStatus === "Invoiced";

  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      const { id, ...body } = form;
      await invoiceApi.saveEntry(id, body);
      toast.success(id ? "Time updated" : "Time logged");
      setForm(null);
      refresh();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  const remove = async (id) => {
    if (!window.confirm("Delete this time entry?")) return;
    try { await invoiceApi.deleteEntry(id); toast.success("Deleted"); setForm(null); setPicked((p) => { const n = { ...p }; delete n[id]; return n; }); refresh(); } catch (e) { toast.error(apiError(e)); }
  };
  const bill = async (body, label) => {
    if (!window.confirm(label)) return;
    setBusy(true);
    try {
      const r = await invoiceApi.billTime(body);
      toast.success("Draft invoice created. Check it, then issue it.");
      nav(`/invoiceuser/invoices/${r.data._id}`);
    } catch (e) { toast.error(apiError(e)); refresh(); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {!project && <select aria-label="Project" className={`${selectCls} !w-56`} value={pid} onChange={(e) => { setPid(e.target.value); setPage(1); setPicked({}); }}><option value="">All projects</option>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>}
        <select aria-label="Billing" className={`${selectCls} !w-40`} value={billing} onChange={(e) => { setBilling(e.target.value); setPage(1); }}><option value="">All</option><option>Unbilled</option><option>Invoiced</option><option>Non-billable</option></select>
        <input type="date" aria-label="From date" className={`${inputCls} !w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label="To date" className={`${inputCls} !w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        <span className="text-sm text-slate-500 mr-auto">{data ? `${data.summary.hours} h in view` : ""}</span>
        {project?.billingMethod === "Hourly" && project.stats?.unbilledHours > 0 && (
          <GhostBtn type="button" disabled={busy} onClick={() => bill({ project: project._id }, `Bill all ${project.stats.unbilledHours} unbilled hours (${money(project.stats.unbilled)} before GST) on a draft invoice?`)}>Bill all unbilled</GhostBtn>
        )}
        <PrimaryBtn type="button" disabled={project?.status === "Completed"} onClick={() => setForm(blank(project?._id || pid))}><FiPlus className="inline mr-1 -mt-0.5" />Log time</PrimaryBtn>
      </div>

      {pickedList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/20 px-4 py-2.5 text-sm">
          <span><b>{pickedList.length}</b> selected · {pickedHours} h · {money(pickedAmount)} before GST{pickedProjects.size > 1 && <span className="text-rose-600"> · more than one project</span>}</span>
          <span className="flex gap-2"><GhostBtn type="button" onClick={() => setPicked({})}>Clear</GhostBtn>
            <PrimaryBtn type="button" disabled={busy || pickedProjects.size !== 1} onClick={() => bill({ project: pickedList[0].project, ids: pickedList.map((e) => e._id) }, `Create a draft invoice for ${pickedList.length} entr${pickedList.length > 1 ? "ies" : "y"} (${money(pickedAmount)} before GST)?`)}>Bill to customer</PrimaryBtn></span>
        </div>
      )}

      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No time logged yet. Use Log time to add the first entry."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th} /><th className={th}>Date</th>{!project && <th className={th}>Project</th>}<th className={th}>Task</th><th className={th}>Notes</th><th className={`${th} text-right`}>Hours</th><th className={`${th} text-right`}>Amount</th><th className={th}>Billing</th></tr></thead><tbody>
          {rows.map((e) => (
            <tr key={e._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.03]">
              <td className={td}>{e.billingStatus === "Unbilled" && <input type="checkbox" aria-label={`Select ${e.projectName} ${fmtDate(e.date)}`} checked={!!picked[e._id]} onChange={() => toggle(e)} />}</td>
              <td className={`${td} whitespace-nowrap`}><button type="button" onClick={() => setForm({ id: e._id, project: e.project, date: dayStr(e.date), hours: e.hours, task: e.task || "", notes: e.notes || "", billable: e.billable })} className="font-semibold text-slate-900 dark:text-white hover:text-emerald-700">{fmtDate(e.date)}</button></td>
              {!project && <td className={td}><Link className="font-semibold text-emerald-700 dark:text-emerald-300" to={`/invoiceuser/projects/${e.project}`}>{e.projectName}</Link><div className="text-xs text-slate-500">{e.customerName}</div></td>}
              <td className={td}>{e.task || "—"}</td><td className={`${td} max-w-[280px] truncate`} title={e.notes}>{e.notes || "—"}</td>
              <td className={`${td} text-right tabular-nums font-semibold`}>{e.hours}</td>
              <td className={`${td} text-right tabular-nums`}>{e.billable ? money(e.hours * e.rate) : "—"}</td>
              <td className={td}>{e.billingStatus === "Invoiced" && e.invoice ? <Link to={`/invoiceuser/invoices/${e.invoice}`}><StatusBadge value="Invoiced" /></Link> : <StatusBadge value={e.billingStatus} />}</td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />

      <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? "Time entry" : "Log time"} width="max-w-lg"
        footer={form && (
          <>
            {form.id && !locked && <button type="button" onClick={() => remove(form.id)} className="mr-auto text-sm font-semibold text-rose-600 underline">Delete</button>}
            <GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn>
            {!locked && <PrimaryBtn type="submit" form="time-form" disabled={busy}>{busy ? "Saving..." : "Save"}</PrimaryBtn>}
          </>
        )}>
        {form && (
          <form id="time-form" onSubmit={save} className="grid grid-cols-2 gap-3.5">
            {locked && <p role="alert" className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm px-3 py-2">This time is on an invoice, so it cannot be changed. Delete that draft invoice, or void it, to edit it.</p>}
            <fieldset disabled={locked} className="contents">
              <Field label="Project" required full>
                <select className={selectCls} value={form.project} onChange={(e) => set("project", e.target.value)} required disabled={!!form.id}><option value="">Choose…</option>{(form.id ? projects : loggable).map((p) => <option key={p._id} value={p._id}>{p.name} · {p.customerName}</option>)}</select>
              </Field>
              <Field label="Date" required><input type="date" className={inputCls} value={form.date} max={dayStr()} onChange={(e) => set("date", e.target.value)} required /></Field>
              <Field label="Hours" required hint="In steps of 0.25 (15 minutes)"><input type="number" min="0.25" max="24" step="0.25" className={inputCls} value={form.hours} onChange={(e) => set("hours", e.target.value)} required /></Field>
              <Field label="Task" full>
                <input className={inputCls} list="task-choices" value={form.task} maxLength={60} onChange={(e) => set("task", e.target.value)} />
                <datalist id="task-choices">{(logProject?.tasks || []).map((t) => <option key={t} value={t} />)}</datalist>
              </Field>
              <Field label="Notes" full><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
              {logProject?.billingMethod === "Hourly" ? (
                <label className="col-span-2 flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2.5 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={form.billable} onChange={(e) => set("billable", e.target.checked)} />
                  <span><b>Billable</b><span className="block text-xs text-slate-500">Billed at {money(logProject.rate, 0)} per hour.</span></span>
                </label>
              ) : logProject ? <p className="col-span-2 text-xs text-slate-500">This project is {logProject.billingMethod === "Fixed" ? "fixed price" : "not billed"}, so this time is tracked only.</p> : null}
            </fieldset>
          </form>
        )}
      </Drawer>
    </div>
  );
};

const Timesheet = () => (
  <InvoicePage title="Timesheet" subtitle="Hours logged across all projects" icon={LuClock}>
    <TimeList />
  </InvoicePage>
);

export default Timesheet;
