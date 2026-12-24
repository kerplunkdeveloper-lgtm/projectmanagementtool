import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { LuFolderKanban } from "react-icons/lu";
import { Card, GhostBtn, Empty, fmtDate } from "../seo/seoUi";
import { invoiceApi, money, useLoad, apiError } from "./invoiceApi";
import { InvoicePage, StatusBadge } from "./InvoiceUi";
import { ProjectDrawer, fromProject, METHOD_LABEL } from "./Projects";
import { TimeList } from "./Timesheet";

const Stat = ({ label, value, sub }) => (
  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-4 py-3">
    <p className="text-xs text-slate-500">{label}</p>
    <p className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{value}</p>
    {sub && <p className="text-xs text-slate-400">{sub}</p>}
  </div>
);

const ProjectView = () => {
  const { id } = useParams();
  const nav = useNavigate();
  const [form, setForm] = useState(null);
  const { data, loading, reload } = useLoad(() => invoiceApi.project(id), [id]);
  const p = data?.data;

  const remove = async () => {
    if (!window.confirm("Delete this project?")) return;
    try { await invoiceApi.deleteProject(id); toast.success("Project deleted"); nav("/invoiceuser/projects"); } catch (e) { toast.error(apiError(e)); }
  };
  if (!p) return <InvoicePage title="Project" icon={LuFolderKanban}><Empty>{loading ? "Loading..." : "Project not found."} <Link className="text-emerald-700 underline" to="/invoiceuser/projects">Back to projects</Link></Empty></InvoicePage>;

  const over = p.budgetHours > 0 && p.stats.hours > p.budgetHours;
  return (
    <InvoicePage title={p.name} subtitle={`${p.customerName} · ${METHOD_LABEL[p.billingMethod]}${p.billingMethod === "Hourly" ? ` at ${money(p.rate, 0)}/hr` : ""}`} icon={LuFolderKanban}
      actions={<><StatusBadge value={p.status} /><GhostBtn type="button" onClick={() => setForm(fromProject(p))}>Edit</GhostBtn></>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Hours logged" value={`${p.stats.hours} h`} sub={p.budgetHours > 0 ? `${over ? "Over budget of" : "Budget"} ${p.budgetHours} h` : "No budget set"} />
        <Stat label="Billable hours" value={`${p.stats.billableHours} h`} sub={p.billingMethod === "Fixed" && p.fixedAmount ? `Fixed price ${money(p.fixedAmount)}` : undefined} />
        <Stat label="Unbilled" value={p.billingMethod === "Hourly" ? money(p.stats.unbilled) : "—"} sub={p.billingMethod === "Hourly" ? `${p.stats.unbilledHours} h, before GST` : undefined} />
        <Stat label="Billed" value={p.billingMethod === "Hourly" ? money(p.stats.billed) : "—"} sub="Before GST" />
      </div>
      {p.description && <p className="text-sm text-slate-600 dark:text-slate-300">{p.description}</p>}
      <p className="text-xs text-slate-500">{p.startDate ? `Started ${fmtDate(p.startDate)}` : ""}{p.endDate ? ` · Ends ${fmtDate(p.endDate)}` : ""}</p>
      <Card title="Time" padded>
        <TimeList project={p} onChanged={reload} />
      </Card>
      <button type="button" onClick={remove} className="text-xs font-semibold text-rose-600 underline">Delete project</button>
      <ProjectDrawer form={form} setForm={setForm} onSaved={reload} hasTime={p.stats.entries > 0} />
    </InvoicePage>
  );
};

export default ProjectView;
