import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiSearch } from "react-icons/fi";
import { LuFolderKanban } from "react-icons/lu";
import { Drawer, Field, inputCls, PrimaryBtn, GhostBtn, Empty, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, useDebounced, dayStr, apiError } from "./invoiceApi";
import { InvoicePage, StatusBadge, selectCls } from "./InvoiceUi";

export const METHOD_LABEL = { Hourly: "Hourly", Fixed: "Fixed price", "Non-billable": "Not billed" };

const blank = () => ({ name: "", customer: "", description: "", billingMethod: "Hourly", rate: "", taxRate: 18, hsnSac: "", fixedAmount: "", budgetHours: "", status: "Active", startDate: dayStr(), endDate: "", tasks: "" });
const fromProject = (p) => ({ id: p._id, name: p.name, customer: p.customer, description: p.description || "", billingMethod: p.billingMethod, rate: p.rate || "", taxRate: p.taxRate, hsnSac: p.hsnSac || "", fixedAmount: p.fixedAmount || "", budgetHours: p.budgetHours || "", status: p.status, startDate: p.startDate ? dayStr(p.startDate) : "", endDate: p.endDate ? dayStr(p.endDate) : "", tasks: (p.tasks || []).join(", ") });

// Create / edit form, used on the list and on a project's own page
export const ProjectDrawer = ({ form, setForm, onSaved, hasTime = false }) => {
  const [busy, setBusy] = useState(false);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const { data: custs } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1 }), []);
  const rates = meta?.data?.gstRates || [0, 5, 12, 18, 28];
  const customers = custs?.data || [];
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      const { id, ...body } = form;
      body.tasks = String(body.tasks).split(",").map((t) => t.trim()).filter(Boolean);
      const r = await invoiceApi.saveProject(id, body);
      toast.success(id ? "Project updated" : "Project created");
      setForm(null);
      onSaved?.(r.data);
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit project" : "New project"} width="max-w-xl"
      footer={form && (<><GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn><PrimaryBtn type="submit" form="project-form" disabled={busy}>{busy ? "Saving..." : "Save project"}</PrimaryBtn></>)}>
      {form && (
        <form id="project-form" onSubmit={save} className="grid grid-cols-2 gap-3.5">
          <Field label="Project name" required full><input className={inputCls} value={form.name} maxLength={120} onChange={(e) => set("name", e.target.value)} required /></Field>
          <Field label="Customer" required hint={hasTime ? "Time is logged, so the customer cannot change." : undefined}>
            <select className={selectCls} value={form.customer} onChange={(e) => set("customer", e.target.value)} required disabled={hasTime}><option value="">Choose…</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.displayName}</option>)}</select>
          </Field>
          <Field label="Status"><select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value)}><option>Active</option><option>On Hold</option><option>Completed</option></select></Field>
          <Field label="How is it billed?" full>
            <select className={selectCls} value={form.billingMethod} onChange={(e) => set("billingMethod", e.target.value)}>
              <option value="Hourly">Hourly: logged hours are billed at the project rate</option>
              <option value="Fixed">Fixed price: hours are tracked, you invoice the price yourself</option>
              <option value="Non-billable">Not billed: internal work, hours tracked only</option>
            </select>
          </Field>
          {form.billingMethod === "Hourly" && (
            <>
              <Field label="Hourly rate (₹)" required hint="A new rate applies to time logged from now on. Hours already logged keep the old rate."><input type="number" min="0.01" step="0.01" className={inputCls} value={form.rate} onChange={(e) => set("rate", e.target.value)} required /></Field>
              <Field label="GST on the invoice"><select className={selectCls} value={form.taxRate} onChange={(e) => set("taxRate", Number(e.target.value))}>{rates.map((r) => <option key={r} value={r}>{r}%</option>)}</select></Field>
              <Field label="SAC code (optional)"><input className={inputCls} value={form.hsnSac} inputMode="numeric" maxLength={8} onChange={(e) => set("hsnSac", e.target.value)} /></Field>
            </>
          )}
          {form.billingMethod === "Fixed" && <Field label="Fixed price (₹, for your reference)"><input type="number" min="0" step="0.01" className={inputCls} value={form.fixedAmount} onChange={(e) => set("fixedAmount", e.target.value)} /></Field>}
          <Field label="Budget hours (optional)"><input type="number" min="0" step="0.25" className={inputCls} value={form.budgetHours} onChange={(e) => set("budgetHours", e.target.value)} /></Field>
          <Field label="Start date"><input type="date" className={inputCls} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
          <Field label="End date"><input type="date" className={inputCls} value={form.endDate} min={form.startDate || undefined} onChange={(e) => set("endDate", e.target.value)} /></Field>
          <Field label="Tasks" full hint="Separate with commas. They appear as choices when logging time."><input className={inputCls} value={form.tasks} onChange={(e) => set("tasks", e.target.value)} placeholder="Design, Development, QA" /></Field>
          <Field label="Description" full><textarea rows={2} className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        </form>
      )}
    </Drawer>
  );
};
export { fromProject };

const Projects = () => {
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [form, setForm] = useState(null);
  const q = useDebounced(search);
  const { data, loading, reload } = useLoad(() => invoiceApi.projects({ search: q, status }), [q, status]);
  const rows = data?.data || [];

  return (
    <InvoicePage title="Projects" subtitle="Track hours per project and bill them to the customer" icon={LuFolderKanban}
      actions={<PrimaryBtn type="button" onClick={() => setForm(blank())}><FiPlus className="inline mr-1 -mt-0.5" />New project</PrimaryBtn>}>
      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select aria-label="Status" className={`${selectCls} !w-44`} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option>Active</option><option>On Hold</option><option>Completed</option></select>
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No projects yet. Create one, then log time against it."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Project</th><th className={th}>Customer</th><th className={th}>Billing</th><th className={th}>Status</th><th className={`${th} min-w-[150px]`}>Hours</th><th className={`${th} text-right`}>Unbilled</th><th className={`${th} text-right`}>Billed</th></tr></thead><tbody>
          {rows.map((p) => {
            const pct = p.budgetHours > 0 ? Math.min(100, Math.round((p.stats.hours / p.budgetHours) * 100)) : 0;
            return (
              <tr key={p._id} onClick={() => nav(`/invoiceuser/projects/${p._id}`)} className="cursor-pointer hover:bg-slate-50/60 dark:hover:bg-white/[0.03]">
                <td className={`${td} font-semibold text-slate-900 dark:text-white`}>{p.name}</td>
                <td className={td}>{p.customerName}</td>
                <td className={td}>{METHOD_LABEL[p.billingMethod]}{p.billingMethod === "Hourly" && <span className="text-slate-400"> · {money(p.rate, 0)}/hr</span>}</td>
                <td className={td}><StatusBadge value={p.status} /></td>
                <td className={td}>
                  <span className="tabular-nums">{p.stats.hours}{p.budgetHours > 0 ? ` / ${p.budgetHours}` : ""} h</span>
                  {p.budgetHours > 0 && <div className="h-1.5 mt-1 rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used"><div className={`h-full rounded-full ${p.stats.hours > p.budgetHours ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} /></div>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{p.billingMethod === "Hourly" ? money(p.stats.unbilled) : "—"}</td>
                <td className={`${td} text-right tabular-nums`}>{p.billingMethod === "Hourly" ? money(p.stats.billed) : "—"}</td>
              </tr>
            );
          })}
        </tbody></table></div>
      )}
      <ProjectDrawer form={form} setForm={setForm} onSaved={reload} />
    </InvoicePage>
  );
};

export default Projects;
