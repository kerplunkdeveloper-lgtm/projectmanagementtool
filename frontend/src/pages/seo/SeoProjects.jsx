import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { FiAlertTriangle, FiArrowRight, FiCheckSquare, FiClock, FiColumns, FiEdit2, FiFolder, FiGrid, FiLayers, FiList, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import SavedViews from "./SavedViews";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Segmented, StatCard, Toolbar, cardCls, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Loading, ProgressBar } from "./seoShared";

const emptyForm = {
  client: "", name: "", website: "", projectType: "Recurring", services: [], primarySpecialist: "",
  supportingSpecialists: [], projectManager: "", startDate: new Date().toISOString().slice(0, 10), endDate: "",
  executionCycle: "Monthly", template: "full-seo-management", businessObjective: "", targetLocation: "",
  targetAudience: "", priority: "Medium", referenceLink: "", notes: "", status: "Onboarding", completionCriteria: "",
};

const FIXED_TYPES = ["Fixed Duration", "One-time Audit", "Website Migration"];

// Suggest a template from the services the user ticks
const TEMPLATE_FOR_SERVICE = {
  "Local SEO": "local-seo", "Website SEO": "website-seo", "E-commerce SEO": "ecommerce-seo", "B2B SEO": "b2b-industrial-seo",
  "Technical SEO": "technical-seo-audit", "Full SEO Management": "full-seo-management", "Custom SEO Service": "custom",
};

const ProjectFormDrawer = ({ open, onClose, meta, editing, onSaved }) => {
  const [form, setForm] = useState(emptyForm);
  const [clients, setClients] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowAll(false);
    if (editing) {
      setForm({
        client: editing.client?._id || "",
        name: editing.name || "",
        website: editing.website || "",
        projectType: editing.projectType || "Recurring",
        services: editing.services || [],
        primarySpecialist: editing.primarySpecialist?._id || "",
        supportingSpecialists: (editing.supportingSpecialists || []).map((u) => u._id || u),
        projectManager: editing.projectManager?._id || "",
        startDate: editing.startDate ? String(editing.startDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
        endDate: editing.endDate ? String(editing.endDate).slice(0, 10) : "",
        executionCycle: editing.executionCycle || "Monthly",
        template: editing.template || "full-seo-management",
        businessObjective: editing.businessObjective || "",
        targetLocation: editing.targetLocation || "",
        targetAudience: editing.targetAudience || "",
        priority: editing.priority || "Medium",
        referenceLink: editing.referenceLink || "",
        notes: editing.notes || "",
        status: editing.status || "Onboarding",
        completionCriteria: editing.completionCriteria || "",
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, editing]);

  useEffect(() => {
    if (!open || editing) return;
    seoApi.eligibleClients(showAll).then((r) => setClients(r.data)).catch((e) => toast.error(apiError(e)));
  }, [open, showAll, editing]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const isFixed = FIXED_TYPES.includes(form.projectType);

  const pickClient = (id) => {
    const c = clients.find((x) => x._id === id);
    setForm((f) => ({
      ...f,
      client: id,
      name: f.name || (c ? `${c.companyName} – SEO` : ""),
      // Auto-populate from the Client Master wherever available
      targetLocation: f.targetLocation || c?.branch || "",
      startDate: c?.seoServiceDetail?.startDate ? new Date(c.seoServiceDetail.startDate).toISOString().slice(0, 10) : f.startDate,
      endDate: c?.seoServiceDetail?.endDate ? new Date(c.seoServiceDetail.endDate).toISOString().slice(0, 10) : f.endDate,
      projectType: c?.seoServiceDetail?.type === "One-time" ? "Fixed Duration" : f.projectType,
    }));
  };

  const toggleService = (s) => {
    setForm((f) => {
      const services = f.services.includes(s) ? f.services.filter((x) => x !== s) : [...f.services, s];
      const suggested = TEMPLATE_FOR_SERVICE[services[services.length - 1]];
      return { ...f, services, template: f.services.includes(s) ? f.template : suggested || f.template };
    });
  };

  const tpl = meta.templates.find((t) => t.key === form.template);
  const selectedClient = clients.find((c) => c._id === form.client);

  const submit = async () => {
    if (!editing && !form.client) return toast.error("Select a client");
    if (!form.name.trim()) return toast.error("Project name is required");
    setSaving(true);
    try {
      const payload = {
        ...form,
        executionCycle: form.projectType === "Recurring" ? form.executionCycle : "None",
        endDate: form.endDate || null,
      };
      if (editing) {
        delete payload.client;
        delete payload.template;
        const r = await seoApi.updateProject(editing._id, payload);
        toast.success("SEO project updated");
        onSaved(r.data);
      } else {
        const r = await seoApi.createProject(payload);
        toast.success("SEO project created");
        onSaved(r.data);
      }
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
      title={editing ? "Edit SEO Project" : "New SEO Project"}
      subtitle={editing ? editing.client?.companyName : "Uses an existing client — no duplicate registration."}
      footer={
        <>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
          <PrimaryBtn onClick={submit} disabled={saving}>
            {saving ? (editing ? "Saving…" : "Creating…") : (editing ? "Save changes" : "Create project")}
          </PrimaryBtn>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {!editing && (
          <Field label="Client" required full hint={selectedClient && !selectedClient.hasSeoService ? "This client has no SEO service in the Client Master yet." : undefined}>
            <select className={inputCls} value={form.client} onChange={(e) => pickClient(e.target.value)}>
              <option value="">Select client…</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.companyName}{c.seoProjectCount ? ` (${c.seoProjectCount} SEO project${c.seoProjectCount > 1 ? "s" : ""})` : ""}
                </option>
              ))}
            </select>
            <span className="flex items-center gap-1.5 mt-1.5 text-xs text-slate-500">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show clients without an SEO service
            </span>
          </Field>
        )}

        <Field label="Project name" required full>
          <input className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Website URL" full>
          <input className={inputCls} placeholder="https://" value={form.website} onChange={(e) => set("website", e.target.value)} />
        </Field>

        <Field label="Project type" required>
          <select className={inputCls} value={form.projectType} onChange={(e) => set("projectType", e.target.value)}>
            {meta.projectTypes.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={form.priority} onChange={(e) => set("priority", e.target.value)}>
            {["Low", "Medium", "High", "Top High"].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>

        <Field label="SEO services" full hint="You can pick more than one.">
          <div className="flex flex-wrap gap-1.5">
            {meta.services.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleService(s)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  form.services.includes(s)
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </Field>

        <Field label="SEO project template" full hint={tpl ? `${tpl.description} · ${tpl.onboardingChecklist.length} onboarding steps${tpl.milestones?.length ? ` · ${tpl.milestones.length} milestones` : ""}` : undefined}>
          <select className={inputCls} value={form.template} onChange={(e) => set("template", e.target.value)}>
            {meta.templates.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select>
        </Field>

        <Field label="Primary SEO specialist">
          <select className={inputCls} value={form.primarySpecialist} onChange={(e) => set("primarySpecialist", e.target.value)}>
            <option value="">Unassigned</option>
            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Project manager">
          <select className={inputCls} value={form.projectManager} onChange={(e) => set("projectManager", e.target.value)}>
            <option value="">None</option>
            {meta.managers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        </Field>

        <Field label="Supporting specialists" full>
          <div className="flex flex-wrap gap-1.5">
            {meta.specialists.filter((u) => u._id !== form.primarySpecialist).map((u) => {
              const on = form.supportingSpecialists.includes(u._id);
              return (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => set("supportingSpecialists", on ? form.supportingSpecialists.filter((x) => x !== u._id) : [...form.supportingSpecialists, u._id])}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border ${on ? "bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}
                >
                  {u.name}
                </button>
              );
            })}
            {meta.specialists.length === 0 && <span className="text-xs text-slate-400">No users with an SEO department yet.</span>}
          </div>
        </Field>

        <Field label="Start date" required>
          <input type="date" className={inputCls} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
        <Field label={isFixed ? "End date" : "End date (optional)"}>
          <input type="date" className={inputCls} value={form.endDate} min={form.startDate} onChange={(e) => set("endDate", e.target.value)} />
        </Field>

        {form.projectType === "Recurring" && (
          <Field label="Execution cycle" full>
            <select className={inputCls} value={form.executionCycle} onChange={(e) => set("executionCycle", e.target.value)}>
              <option>Monthly</option>
              <option>Quarterly</option>
            </select>
          </Field>
        )}

        <Field label="Primary business objective" full>
          <input className={inputCls} value={form.businessObjective} onChange={(e) => set("businessObjective", e.target.value)} />
        </Field>
        <Field label="Target location">
          <input className={inputCls} value={form.targetLocation} onChange={(e) => set("targetLocation", e.target.value)} />
        </Field>
        <Field label="Target audience">
          <input className={inputCls} value={form.targetAudience} onChange={(e) => set("targetAudience", e.target.value)} />
        </Field>
        <Field label="Reference document link" full>
          <input className={inputCls} placeholder="https://" value={form.referenceLink} onChange={(e) => set("referenceLink", e.target.value)} />
        </Field>
        <Field label="Project notes" full>
          <textarea rows={3} className={inputCls} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        {form.projectType !== "Recurring" && (
          <Field label="Final completion criteria" full hint="What must be true for this project to be considered finished.">
            <textarea rows={2} className={inputCls} value={form.completionCriteria} onChange={(e) => set("completionCriteria", e.target.value)} />
          </Field>
        )}
        {!editing && (
          <Field label="Start as" full hint="Draft projects don't generate an onboarding checklist until activated.">
            <select className={inputCls} value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option>Onboarding</option>
              <option>Active</option>
              <option>Draft</option>
            </select>
          </Field>
        )}
      </div>
    </Drawer>
  );
};

const ProjectDetailDrawer = ({ id, onClose, meta, onChanged, onEdit, onDelete, basePath }) => {
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const isLead = meta.permissions.isLead;

  const load = useCallback(() => seoApi.project(id).then((r) => setP(r.data)).catch((e) => toast.error(apiError(e))), [id]);
  useEffect(() => {
    setP(null);
    if (id) load();
  }, [id, load]);

  const patch = async (data) => {
    setBusy(true);
    try {
      await seoApi.updateProject(id, data);
      await load();
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const setItem = async (item, status) => {
    try {
      const r = await seoApi.setChecklist(id, item._id, status);
      setP((cur) => ({ ...cur, onboardingChecklist: r.data.checklist, checklistProgress: r.data.checklistProgress }));
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      title={p?.name || "SEO project"}
      subtitle={p?.client?.companyName}
      width="max-w-2xl"
      footer={
        isLead && p ? (
          <div className="flex items-center justify-between w-full gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onDelete?.(p)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiTrash2 size={13} /> Delete project
            </button>
            <PrimaryBtn className="!px-3.5 !py-2 !text-xs" onClick={() => onEdit?.(p)}>
              <FiEdit2 className="inline -mt-0.5 mr-1" size={13} /> Edit project
            </PrimaryBtn>
          </div>
        ) : null
      }
    >
      {!p ? (
        <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
      ) : (
        <div className="space-y-5">
          <Link to={`${basePath}/projects/${id}`} className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20">
            Open project workspace — goals, commitments, tasks, keywords, reports <FiArrowRight />
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status">
              {isLead ? (
                <select disabled={busy} className={inputCls} value={p.status} onChange={(e) => patch({ status: e.target.value })}>
                  {meta.projectStatuses.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : <Badge value={p.status} />}
            </Field>
            <Field label="Health" hint="Performance health — separate from lifecycle status.">
              {isLead ? (
                <select disabled={busy} className={inputCls} value={p.health} onChange={(e) => patch({ health: e.target.value })}>
                  {meta.health.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : <Badge value={p.health} />}
            </Field>
            <Field label="SEO phase">
              {isLead ? (
                <select disabled={busy} className={inputCls} value={p.phase} onChange={(e) => patch({ phase: e.target.value })}>
                  {meta.phases.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : <span className="text-sm">{p.phase}</span>}
            </Field>
            <Field label="Project type"><span className="text-sm">{p.projectType}</span></Field>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div><dt className="text-xs text-slate-500">Primary specialist</dt><dd><Avatar user={p.primarySpecialist} /></dd></div>
            <div><dt className="text-xs text-slate-500">Project manager</dt><dd>{p.projectManager?.name || "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Supporting</dt><dd>{p.supportingSpecialists?.map((s) => s.name).join(", ") || "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Website</dt><dd>{p.website ? <a className="text-emerald-600 hover:underline" href={p.website} target="_blank" rel="noreferrer">{p.website}</a> : "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Services</dt><dd>{p.services?.join(", ") || "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Dates</dt><dd>{fmtDate(p.startDate)} → {p.endDate ? fmtDate(p.endDate) : "Ongoing"}</dd></div>
            {p.businessObjective && <div className="col-span-2"><dt className="text-xs text-slate-500">Business objective</dt><dd>{p.businessObjective}</dd></div>}
            {p.notes && <div className="col-span-2"><dt className="text-xs text-slate-500">Notes</dt><dd className="whitespace-pre-wrap">{p.notes}</dd></div>}
          </dl>

          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Onboarding checklist</h3>
              <span className="text-xs font-semibold text-emerald-600">{p.checklistProgress}% complete</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 mb-3 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${p.checklistProgress}%` }} />
            </div>
            {p.onboardingChecklist.length === 0 ? (
              <p className="text-xs text-slate-400">Checklist is generated when the project leaves Draft.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/5 border border-slate-200 dark:border-white/10 rounded-lg">
                {p.onboardingChecklist.map((it) => (
                  <li key={it._id} className="flex items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      disabled={it.status === "Not Applicable"}
                      checked={it.status === "Done"}
                      onChange={(e) => setItem(it, e.target.checked ? "Done" : "Pending")}
                    />
                    <span className={`flex-1 text-sm ${it.status === "Done" ? "line-through text-slate-400" : it.status === "Not Applicable" ? "text-slate-400 italic" : ""}`}>{it.label}</span>
                    {isLead && (
                      <button
                        className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        onClick={() => setItem(it, it.status === "Not Applicable" ? "Pending" : "Not Applicable")}
                      >
                        {it.status === "Not Applicable" ? "Undo N/A" : "Mark N/A"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Activity</h3>
            <ul className="space-y-1.5 text-xs text-slate-500">
              {[...(p.activity || [])].reverse().slice(0, 15).map((a, i) => (
                <li key={i}>
                  <span className="text-slate-400">{fmtDate(a.at)}</span> · {a.user?.name || "System"} — {a.detail || a.action}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Drawer>
  );
};

const EMPTY_FILTERS = { search: "", status: "", health: "", projectType: "", specialist: "", client: "", service: "", month: "", location: "" };
const LAYOUTS = [["table", "Table", FiList], ["cards", "Cards", FiGrid], ["board", "Board", FiColumns]];
const LAYOUT_KEY = "seo.projects.layout";
const CONFIRM_STATUSES = ["Completed", "Cancelled"];

const readLayout = () => {
  try {
    const v = localStorage.getItem(LAYOUT_KEY);
    return LAYOUTS.some(([k]) => k === v) ? v : "table";
  } catch {
    return "table";
  }
};

const HEALTH_BAR = { "On Track": "from-emerald-400 to-teal-500", "Needs Attention": "from-amber-400 to-orange-500", "At Risk": "from-rose-500 to-pink-500" };
// Board column tint per lifecycle status
const COLUMN_TONE = {
  Draft: "border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-white/[0.03]",
  Onboarding: "border-sky-200/80 bg-sky-50/60 dark:border-sky-500/20 dark:bg-sky-500/[0.06]",
  Active: "border-emerald-200/80 bg-emerald-50/60 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]",
  "On Hold": "border-amber-200/80 bg-amber-50/60 dark:border-amber-500/20 dark:bg-amber-500/[0.06]",
  Completed: "border-teal-200/80 bg-teal-50/60 dark:border-teal-500/20 dark:bg-teal-500/[0.06]",
  Cancelled: "border-slate-200 bg-slate-100/70 dark:border-white/10 dark:bg-white/[0.02]",
};

const initialsOf = (name = "") => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

const ServiceChips = ({ services }) => {
  if (!services?.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {services.slice(0, 3).map((s) => (
        <span key={s} className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/10">{s}</span>
      ))}
      {services.length > 3 && <span className="px-1 py-0.5 text-[11px] font-medium text-slate-400" title={services.slice(3).join(", ")}>+{services.length - 3}</span>}
    </div>
  );
};

// One project as a card — used by both the Cards grid and the Board columns
const ProjectCard = ({ p, basePath, onOpen, draggable, onDragStart, onDragEnd, showStatus }) => {
  const total = p.taskStats.total;
  const donePct = total ? Math.round((p.taskStats.completed / total) * 100) : null;
  return (
    <div
      role="button"
      tabIndex={0}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), onOpen())}
      className={`group relative overflow-hidden ${cardCls} p-3 space-y-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25 ${draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
    >
      <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${HEALTH_BAR[p.health] || "from-slate-300 to-slate-400"}`} aria-hidden="true" />
      <div className="flex items-start gap-2.5">
        <span className="shrink-0 h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-500/20 dark:to-teal-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center ring-1 ring-emerald-600/10">
          {initialsOf(p.client?.companyName || p.name)}
        </span>
        <div className="min-w-0 flex-1">
          <Link to={`${basePath}/projects/${p._id}`} onClick={(e) => e.stopPropagation()} className="block text-sm font-bold leading-snug text-slate-900 dark:text-white hover:text-emerald-600 truncate" title="Open workspace">{p.name}</Link>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{p.client?.companyName || "—"}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {showStatus && <Badge value={p.status} />}
        <Badge value={p.health} />
        {p.projectType && p.projectType !== "Recurring" && <Badge tone="slate">{p.projectType}</Badge>}
      </div>
      <ServiceChips services={p.services} />
      {donePct != null ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-600 dark:text-slate-300">{p.taskStats.completed}/{total} tasks done</span>
            {p.taskStats.overdue > 0 && <span className="font-bold text-rose-600">{p.taskStats.overdue} overdue</span>}
          </div>
          <ProgressBar value={donePct} />
        </div>
      ) : (
        <div className="text-[11px] text-slate-400">No tasks yet</div>
      )}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
        <Avatar user={p.primarySpecialist} size={20} />
        {p.onboardingChecklist?.length > 0 && p.checklistProgress < 100 && (
          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-300 whitespace-nowrap" title="Onboarding checklist">Onboarding {p.checklistProgress}%</span>
        )}
      </div>
    </div>
  );
};

const ProjectBoard = ({ rows, statuses, basePath, canMove, onOpen, onMove }) => {
  const [dragId, setDragId] = useState(null);
  const [overCol, setOverCol] = useState(null);

  const drop = (status) => {
    const id = dragId;
    setDragId(null);
    setOverCol(null);
    const p = rows.find((r) => r._id === id);
    if (p && p.status !== status) onMove(p, status);
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {statuses.map((status) => {
        const list = rows.filter((p) => p.status === status);
        return (
          <section
            key={status}
            aria-label={`${status} projects`}
            onDragOver={canMove ? (e) => { e.preventDefault(); setOverCol(status); } : undefined}
            onDragLeave={canMove ? () => setOverCol((c) => (c === status ? null : c)) : undefined}
            onDrop={canMove ? (e) => { e.preventDefault(); drop(status); } : undefined}
            className={`w-72 shrink-0 rounded-2xl border p-2.5 space-y-2.5 transition-colors ${overCol === status ? "border-emerald-400 bg-emerald-100/60 dark:bg-emerald-500/15 ring-4 ring-emerald-500/10" : COLUMN_TONE[status] || COLUMN_TONE.Draft}`}
          >
            <header className="flex items-center justify-between px-1">
              <Badge value={status} />
              <span className="min-w-[1.75rem] text-center px-2 py-0.5 rounded-full bg-white/80 dark:bg-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 shadow-sm">{list.length}</span>
            </header>
            {list.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-300/70 dark:border-white/10">{canMove ? "Drop a project here" : "No projects"}</div>
            ) : (
              list.map((p) => (
                <ProjectCard
                  key={p._id}
                  p={p}
                  basePath={basePath}
                  onOpen={() => onOpen(p._id)}
                  draggable={canMove}
                  onDragStart={() => setDragId(p._id)}
                  onDragEnd={() => { setDragId(null); setOverCol(null); }}
                />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
};

const SeoProjects = ({ meta, basePath }) => {
  const [projects, setProjects] = useState([]);
  const [clientOptions, setClientOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [layout, setLayoutState] = useState(readLayout);
  const [createOpen, setCreateOpen] = useState(false);
  const [editProject, setEditProject] = useState(null);
  const [openId, setOpenId] = useState(null);
  const isLead = meta.permissions.isLead;

  const setLayout = (v) => {
    setLayoutState(v);
    try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* storage unavailable — layout just won't persist */ }
  };

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    return seoApi
      .projects(params)
      .then((r) => {
        setProjects(r.data);
        // Remember every client we have seen so the Client filter keeps its options while other filters narrow the list
        setClientOptions((prev) => {
          const m = new Map(prev.map((c) => [c._id, c]));
          r.data.forEach((p) => p.client?._id && m.set(p.client._id, { _id: p.client._id, companyName: p.client.companyName || "—" }));
          return [...m.values()].sort((a, b) => a.companyName.localeCompare(b.companyName));
        });
      })
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const activeCount = Object.values(filters).filter(Boolean).length;
  const sel = "px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 text-slate-700 dark:text-slate-200";

  // Board: lead drags a card to another column → status change (confirm before closing a project)
  const moveProject = async (p, status) => {
    if (CONFIRM_STATUSES.includes(status) && !window.confirm(`Move “${p.name}” to ${status}?`)) return;
    const before = projects;
    setProjects((list) => list.map((x) => (x._id === p._id ? { ...x, status } : x)));
    try {
      await seoApi.updateProject(p._id, { status });
      toast.success(`${p.name} → ${status}`);
      load();
    } catch (e) {
      setProjects(before);
      toast.error(apiError(e));
    }
  };

  const savedState = () => ({ filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), layout });
  const applySaved = (st) => {
    const next = { ...EMPTY_FILTERS, ...(st.filters || {}) };
    if (!isLead) next.specialist = ""; // the specialist filter is lead-only; the server scope already limits a specialist to their own projects
    setFilters(next);
    if (st.layout) setLayout(st.layout);
  };

  const totals = {
    all: projects.length,
    active: projects.filter((p) => p.status === "Active").length,
    atRisk: projects.filter((p) => p.health === "At Risk").length,
    overdue: projects.reduce((n, p) => n + (p.taskStats?.overdue || 0), 0),
  };

  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <PageShell
      title="SEO Projects"
      subtitle="One continuous workspace per client SEO engagement — goals, commitments, tasks, keywords and reports in one place."
      icon={FiFolder}
      guide="projects"
      compact
      actions={<>
        <Link to={`${basePath}/templates`} className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10 hover:text-emerald-700 transition-colors"><FiLayers className="inline -mt-0.5 mr-1" />Templates</Link>
        <SavedViews scope="projects" isLead={isLead} getState={savedState} applyState={applySaved} />
        {isLead && <PrimaryBtn className="!px-3 !py-2 !text-xs" onClick={() => setCreateOpen(true)}><FiPlus className="inline -mt-0.5 mr-1" />New SEO project</PrimaryBtn>}
      </>}
    >
      {!loading && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCard compact label={activeCount > 0 ? "Projects (filtered)" : "Total projects"} value={totals.all} icon={FiFolder} tone="slate" />
          <StatCard compact label="Active" value={totals.active} icon={FiCheckSquare} tone="emerald" />
          <StatCard compact label="At risk" value={totals.atRisk} icon={FiAlertTriangle} tone="amber" danger />
          <StatCard compact label="Overdue tasks" value={totals.overdue} icon={FiClock} tone="amber" danger />
        </div>
      )}

      <Toolbar className="!p-2.5 !gap-2">
        <div className="relative">
          <FiSearch className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
          <input className={`${cSel} pl-8 w-44`} placeholder="Search project…" aria-label="Search project" value={filters.search} onChange={(e) => setF("search", e.target.value)} />
        </div>
        <select className={cSel} aria-label="Client" value={filters.client} onChange={(e) => setF("client", e.target.value)}>
          <option value="">All clients</option>
          {clientOptions.map((c) => <option key={c._id} value={c._id}>{c.companyName}</option>)}
        </select>
        <select className={cSel} aria-label="Service" value={filters.service} onChange={(e) => setF("service", e.target.value)}>
          <option value="">All services</option>
          {meta.services.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={cSel} aria-label="Status" value={filters.status} onChange={(e) => setF("status", e.target.value)}>
          <option value="">All statuses</option>
          {meta.projectStatuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={cSel} aria-label="Health" value={filters.health} onChange={(e) => setF("health", e.target.value)}>
          <option value="">All health</option>
          {meta.health.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={cSel} aria-label="Project type" value={filters.projectType} onChange={(e) => setF("projectType", e.target.value)}>
          <option value="">All types</option>
          {meta.projectTypes.map((s) => <option key={s}>{s}</option>)}
        </select>
        {isLead && (
          <select className={cSel} aria-label="Specialist" value={filters.specialist} onChange={(e) => setF("specialist", e.target.value)}>
            <option value="">All specialists</option>
            {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        )}
        <input type="month" className={cSel} aria-label="Active in month" title="Projects running in this month" value={filters.month} onChange={(e) => setF("month", e.target.value)} />
        <input className={`${cSel} w-32`} placeholder="Target location" aria-label="Target location" value={filters.location} onChange={(e) => setF("location", e.target.value)} />
        {activeCount > 0 && (
          <button type="button" className="px-2 text-xs font-semibold text-rose-600 hover:underline" onClick={() => setFilters(EMPTY_FILTERS)}>Clear ({activeCount})</button>
        )}
        <div className="ml-auto">
          <Segmented label="Layout" options={LAYOUTS} value={layout} onChange={setLayout} />
        </div>
      </Toolbar>

      {loading ? (
        <Loading />
      ) : projects.length === 0 && layout !== "board" ? (
        <Empty compact icon={FiFolder}>
          {activeCount > 0
            ? "No SEO projects match these filters."
            : isLead ? "No SEO projects yet. Click “New SEO project” and pick a client with an SEO service." : "You are not assigned to any SEO project yet."}
        </Empty>
      ) : layout === "board" ? (
        <>
          <ProjectBoard rows={projects} statuses={meta.projectStatuses} basePath={basePath} canMove={isLead} onOpen={setOpenId} onMove={moveProject} />
          {isLead && <p className="text-xs text-slate-400">Drag a card to another column to change its status. You can also change it from the project drawer.</p>}
        </>
      ) : layout === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {projects.map((p) => <ProjectCard key={p._id} p={p} basePath={basePath} showStatus onOpen={() => setOpenId(p._id)} />)}
        </div>
      ) : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead>
              <tr>
                {["Project", "Client", "Type", "Specialist", "Status", "Health", "Onboarding", "Tasks", "Overdue", ...(isLead ? ["Actions"] : [])].map((h) => <th key={h} className={cTh}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p._id} className="cursor-pointer" onClick={() => setOpenId(p._id)}>
                  <td className={cTd}>
                    <Link to={`${basePath}/projects/${p._id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-slate-900 dark:text-white hover:text-emerald-600 hover:underline" title="Open workspace">{p.name}</Link>
                  </td>
                  <td className={cTd}>{p.client?.companyName}</td>
                  <td className={cTd}>{p.projectType}</td>
                  <td className={cTd}><Avatar user={p.primarySpecialist} size={20} /></td>
                  <td className={cTd}><Badge value={p.status} /></td>
                  <td className={cTd}><Badge value={p.health} /></td>
                  <td className={cTd}>{p.onboardingChecklist?.length ? <ProgressBar value={p.checklistProgress} /> : "—"}</td>
                  <td className={`${cTd} tabular-nums`}>{p.taskStats.completed}/{p.taskStats.total}</td>
                  <td className={`${cTd} tabular-nums ${p.taskStats.overdue ? "text-rose-600 font-bold" : ""}`}>{p.taskStats.overdue}</td>
                  {isLead && (
                    <td className={cTd} onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditProject(p)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          title="Edit project"
                        >
                          <FiEdit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete "${p.name}"? This will permanently remove the project and its SEO tasks, goals, keywords, issues, commitments, and reports.`)) return;
                            try {
                              await seoApi.deleteProject(p._id);
                              toast.success("SEO project deleted");
                              if (openId === p._id) setOpenId(null);
                              load();
                            } catch (err) {
                              toast.error(apiError(err));
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete project"
                        >
                          <FiTrash2 size={13} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ProjectFormDrawer
        open={createOpen || !!editProject}
        onClose={() => { setCreateOpen(false); setEditProject(null); }}
        meta={meta}
        editing={editProject}
        onSaved={(proj) => {
          load();
          if (!editProject) setOpenId(proj._id);
        }}
      />
      <ProjectDetailDrawer
        id={openId}
        onClose={() => setOpenId(null)}
        meta={meta}
        onChanged={load}
        onEdit={(proj) => {
          setOpenId(null);
          setEditProject(proj);
        }}
        onDelete={async (proj) => {
          if (!window.confirm(`Delete "${proj.name}"? This will permanently remove the project and its SEO tasks, goals, keywords, issues, commitments, and reports.`)) return;
          try {
            await seoApi.deleteProject(proj._id);
            toast.success("SEO project deleted");
            setOpenId(null);
            load();
          } catch (err) {
            toast.error(apiError(err));
          }
        }}
        basePath={basePath}
      />
    </PageShell>
  );
};

export default SeoProjects;
