import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiPackage, FiSearch, FiUser, FiUsers, FiSettings, FiEdit2, FiTrash2, FiCheckSquare, FiTrendingUp, FiRepeat, FiGrid, FiSliders } from "react-icons/fi";
import { Avatar, Badge, Empty, fmtDate, cardCls, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, th, td, btnCls } from "./resourceUi";
import { resourceApi, apiError, money, STATUS_TONE } from "./resourceApi";
import RequestForm from "./RequestForm";
import RequestDetail from "./RequestDetail";
import RequestCard from "./RequestCard";
const ResourceSettings = lazy(() => import("./ResourceSettings"));
import ImportExport from "./ImportExport";
const AllRequests = lazy(() => import("./AllRequests"));
const Subscriptions = lazy(() => import("./Subscriptions"));
const Dashboard = lazy(() => import("./Dashboard"));
const Budget = lazy(() => import("./Budget"));
import MonthFilter from "./MonthFilter";
import AlertCenter from "./AlertCenter";
import { useCached } from "./useCached";
import { Bone, TableSkeleton, PageSkeleton } from "./Skeleton";

// Status quick-filters shown as one scrollable row of chips
const CHIPS = [
  { group: "", key: "total", label: "All" },
  { group: "awaiting", key: "awaiting", label: "Awaiting" },
  { group: "approved", key: "approved", label: "Approved" },
  { group: "scheduled", key: "scheduled", label: "Scheduled" },
  { group: "ordered", key: "ordered", label: "Ordered" },
  { group: "delivered", key: "delivered", label: "Delivered" },
  { group: "rejected", key: "rejected", label: "Rejected" },
];

const CLOSED = ["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"];
const isOverdue = (r) => !CLOSED.includes(r.status) && new Date(r.requiredBy) < new Date(new Date().toDateString());
const sub = "text-[11px] text-slate-400";

const RequestList = ({ scope, meta, version, onOpen, onRaise, onImported, onEdit, onDelete }) => {
  const [filters, setFilters] = useState({ group: "", search: "", status: "", priority: "", category: "", department: "", month: "", dateField: "createdAt", page: 1 });
  const [typing, setTyping] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const set = (patch) => { setTyping("search" in patch); setFilters((f) => ({ ...f, page: 1, ...patch })); };
  const { data: result, loading } = useCached(scope, () => resourceApi.list({ scope, ...filters }), filters, { version, delay: typing ? 300 : 0 });

  const all = scope === "all";
  const filtered = ["group", "search", "status", "priority", "category", "department", "month"].some((k) => filters[k]);
  const activeFilters = ["status", "priority", "category", "department", "month"].filter((k) => filters[k]).length;
  const columns = ["Request", all && "Requested by", "Qty", "Required by", "Priority", "Status", !all && ""].filter((c) => c !== false);

  const pick = (key, label, options) => (
    <select aria-label={label} className={`${inputCls} !w-full md:!w-auto max-md:!py-2 max-md:!text-sm`} value={filters[key]} onChange={(e) => set({ [key]: e.target.value, ...(key === "status" ? { group: "" } : {}) })}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="space-y-3">
      <div className="hidden md:flex justify-end">
        <ImportExport params={{ scope, ...filters }} onImported={onImported} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto -mx-2 px-2 pb-0.5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CHIPS.map(({ group, key, label }) => {
          const on = filters.group === group && !filters.status;
          return (
            <button
              key={key}
              type="button"
              onClick={() => set({ group, status: "" })}
              aria-pressed={on}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10"}`}
            >
              {label}
              <span className={`tabular-nums ${on ? "text-white/90" : "text-slate-400"}`}>{result ? result.summary[key] : "–"}</span>
            </button>
          );
        })}
      </div>

      <div className={`${cardCls} p-2 space-y-2`}>
        <div className="flex items-center gap-2">
          <label className="relative flex-1 min-w-0">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} !pl-9 max-md:!py-2 max-md:!text-sm`} placeholder="Search ID or item" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="md:hidden relative shrink-0 inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <FiSliders size={13} />Filters
            {activeFilters > 0 && <span className="min-w-4 h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] leading-4 text-center">{activeFilters}</span>}
          </button>
        </div>
        <div className={`${showFilters ? "grid" : "hidden"} grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center`}>
          {all && pick("department", "All departments", meta.departments)}
          {pick("category", "All categories", meta.categories)}
          {pick("status", "All statuses", meta.statuses)}
          {pick("priority", "All priorities", meta.priorities)}
          <div className="col-span-2 md:col-span-1"><MonthFilter month={filters.month} dateField={filters.dateField} onChange={set} /></div>
          {filtered && <GhostBtn className={`${btnCls} col-span-2 md:col-span-1`} type="button" onClick={() => set({ group: "", search: "", status: "", priority: "", category: "", department: "", month: "" })}>Clear filters</GhostBtn>}
        </div>
      </div>

      {!result ? (
        <TableSkeleton />
      ) : result.data.length === 0 ? (
        <Empty>
          {filtered ? "No requests match these filters." : all ? "No requests have been raised yet." : "You have not raised any request yet."}
          {!filtered && !all && <div className="mt-3"><PrimaryBtn className={btnCls} type="button" onClick={onRaise}>Raise a Request</PrimaryBtn></div>}
        </Empty>
      ) : (
        <div aria-busy={loading} className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="md:hidden space-y-2">
            {result.data.map((r) => (
              <RequestCard key={r._id} r={r} overdue={isOverdue(r)} showRequester={all} onOpen={onOpen}>
                {!all && r.can.edit && <button type="button" className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => onEdit(r)}>Edit</button>}
                {!all && r.can.delete && <button type="button" className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => onDelete(r)}>Delete</button>}
              </RequestCard>
            ))}
          </div>
          <div className={`${tableWrap} max-md:hidden`}>
            <table className="w-full">
              <thead><tr>{columns.map((c, i) => <th key={i} className={th}>{c}</th>)}</tr></thead>
              <tbody>
                {result.data.map((r) => (
                  <tr key={r._id} className="cursor-pointer" onClick={() => onOpen(r._id)}>
                    <td className={`${td} min-w-60`}>
                      <button type="button" className="text-left font-semibold text-slate-900 dark:text-white">{r.name}</button>
                      <div className={sub}><span className="font-semibold text-emerald-600">{r.requestId}</span> · {r.category}</div>
                    </td>
                    {all && (
                      <td className={td}>
                        <Avatar user={{ name: r.requesterName }} size={22} />
                        <div className={sub}>{[r.department, r.location].filter(Boolean).join(" · ")}</div>
                      </td>
                    )}
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{r.quantity} {r.unit}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      <span className={isOverdue(r) ? "font-semibold text-rose-600" : ""}>{fmtDate(r.requiredBy)}</span>
                      {isOverdue(r) && <div className="text-[11px] text-rose-500">Overdue</div>}
                    </td>
                    <td className={td}><Badge value={r.priority} /></td>
                    <td className={td}><Badge value={r.status} tone={STATUS_TONE[r.status]} /></td>
                    {!all && (
                      <td className={`${td} whitespace-nowrap text-right`} onClick={(e) => e.stopPropagation()}>
                        {r.can.edit && <button type="button" aria-label={`Edit ${r.requestId}`} title="Edit" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => onEdit(r)}><FiEdit2 size={14} /></button>}
                        {r.can.delete && <button type="button" aria-label={`Delete ${r.requestId}`} title="Delete" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => onDelete(r)}><FiTrash2 size={14} /></button>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && result.pages > 1 && (
        <div className="flex items-center justify-between md:justify-end gap-2 text-xs text-slate-500">
          <GhostBtn className={btnCls} type="button" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })}>Previous</GhostBtn>
          Page {result.page} of {result.pages}
          <GhostBtn className={btnCls} type="button" disabled={filters.page >= result.pages} onClick={() => set({ page: filters.page + 1 })}>Next</GhostBtn>
        </div>
      )}
    </div>
  );
};

// Everything waiting for this person's decision, soonest needed first
const Approvals = ({ rows, onOpen }) => {
  if (!rows) return <TableSkeleton rows={4} />;
  if (!rows.length) return <Empty compact>Nothing is waiting for your approval.</Empty>;
  return (
    <>
    <div className="md:hidden space-y-2">
      {rows.map((r) => (
        <RequestCard key={r._id} r={r} showRequester shown={r.status === "Awaiting Financial Approval" || r.status === "Deferred" ? "Financial approval" : "Dept. approval"} onOpen={onOpen}>
          <span className="mr-auto text-xs text-slate-500">{r.estimatedTotal != null ? money(r.estimatedTotal) : "No cost yet"}</span>
          <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-500/10" onClick={() => onOpen(r._id)}>Review</button>
        </RequestCard>
      ))}
    </div>
    <div className={`${tableWrap} max-md:hidden`}>
      <table className="w-full">
        <thead><tr>{["Request", "Requested by", "Required by", "Priority", "Amount", "Waiting for", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r._id} className="cursor-pointer" onClick={() => onOpen(r._id)}>
              <td className={td}><b>{r.name}</b><div className={sub}>{r.requestId}</div></td>
              <td className={td}>{r.requesterName}<div className={sub}>{r.department}</div></td>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(r.requiredBy)}</td>
              <td className={td}><Badge value={r.priority} /></td>
              <td className={`${td} whitespace-nowrap`}>{money(r.estimatedTotal)}</td>
              <td className={td}><Badge value={r.status === "Awaiting Financial Approval" || r.status === "Deferred" ? "Financial approval" : "Department approval"} tone="amber" /></td>
              <td className={td}><button type="button" className={`font-semibold text-emerald-600`}>Review</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
};

// Single entry for /<role>/resources. Notifications open it with ?request=<id>.
const ResourceModule = () => {
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [version, setVersion] = useState(0);

  const loadMeta = useCallback(() => resourceApi.meta().then((r) => setMeta(r.data)).catch((e) => toast.error(apiError(e))), []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  const openId = params.get("request");
  const { data: pending } = useCached("pending", () => resourceApi.pending(), {}, { version });
  const waiting = pending?.data;
  const patchParams = useCallback((patch) => setParams((p) => {
    const next = new URLSearchParams(p);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    return next;
  }, { replace: true }), [setParams]);
  const close = useCallback(() => patchParams({ request: "" }), [patchParams]);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // The list row has only some fields, so the full request is read before editing
  const edit = async (r) => {
    try {
      const full = await resourceApi.get(r._id);
      close();
      setEditing(full.data);
    } catch (e) {
      toast.error(apiError(e));
    }
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete ${r.requestId} (${r.name})? This cannot be undone.`)) return;
    try {
      await resourceApi.remove(r._id);
      toast.success(`${r.requestId} deleted`);
      close();
      refresh();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  if (!meta) return <PageSkeleton />;

  const tabs = [
    meta.caps.budget && { id: "dashboard", label: "Dashboard", icon: FiGrid },
    meta.caps.seeAll && { id: "all", label: "All Requests", icon: FiUsers },
    { id: "mine", label: "My Requests", icon: FiUser },
    (meta.caps.seeAll || waiting?.length > 0) && { id: "approvals", label: "Approvals", icon: FiCheckSquare, count: waiting?.length },
    meta.caps.budget && { id: "budget", label: "Monthly Budget", icon: FiTrendingUp },
    meta.caps.funds && { id: "subscriptions", label: "Subscriptions", icon: FiRepeat },
    meta.caps.admin && { id: "settings", label: "Settings", icon: FiSettings },
  ].filter(Boolean);
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab") : tabs[0].id;

  return (
    <div className="p-2 md:p-3 !pb-20 space-y-2 max-w-[1680px] mx-auto">
      <header className={`${cardCls} flex items-center justify-between gap-2 px-3 py-2`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0 h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center"><FiPackage size={15} /></span>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">Assets Request</h1>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">{meta.caps.seeAll ? "Review equipment, software and supply requests." : "Request what you need and track it here."}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AlertCenter onOpenLink={(t) => patchParams(t)} />
          <PrimaryBtn className={`${btnCls} max-md:!px-3 max-md:!py-2 max-md:!text-xs`} type="button" onClick={() => setCreating(true)}><FiPlus className="inline mr-1" />Raise<span className="hidden sm:inline">&nbsp;a Request</span></PrimaryBtn>
        </div>
      </header>

      {tabs.length > 1 && (
        <nav className="flex gap-1 overflow-x-auto -mx-2 px-2 md:mx-0 md:px-0 border-b border-slate-200 dark:border-white/10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => patchParams({ tab: id })}
              className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 px-3 py-2 -mb-px border-b-2 text-xs font-semibold transition ${tab === id ? "border-emerald-600 text-emerald-700 dark:text-emerald-300" : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"}`}
            >
              <Icon size={13} />{label}
              {count > 0 && <span className="min-w-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] leading-4">{count}</span>}
            </button>
          ))}
        </nav>
      )}

      <Suspense fallback={<PageSkeleton />}>
      {tab === "settings"
        ? <ResourceSettings onSaved={loadMeta} />
        : tab === "budget"
        ? <Budget version={version} />
        : tab === "dashboard"
        ? <Dashboard version={version} onOpen={(id) => patchParams({ request: id })} onGo={(t) => patchParams({ tab: t })} />
        : tab === "subscriptions"
        ? <Subscriptions />
        : tab === "approvals"
        ? <Approvals rows={waiting} onOpen={(id) => patchParams({ request: id })} />
        : tab === "all"
        ? <AllRequests meta={meta} version={version} onOpen={(id) => patchParams({ request: id })} onChanged={refresh} onEdit={edit} onDelete={remove} />
        : <RequestList key={tab} scope={tab} meta={meta} version={version} onOpen={(id) => patchParams({ request: id })} onRaise={() => setCreating(true)} onImported={refresh} onEdit={edit} onDelete={remove} />}
      </Suspense>

      {creating && <RequestForm meta={meta} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); refresh(); }} />}
      {editing && <RequestForm key={editing._id} meta={meta} initial={editing} onClose={() => setEditing(null)} onCreated={() => { setEditing(null); refresh(); }} />}
      {openId && <RequestDetail key={openId} id={openId} onClose={close} onChanged={refresh} onEdit={edit} onDelete={remove} />}
    </div>
  );
};

export default ResourceModule;
