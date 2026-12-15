import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiInbox, FiClock, FiCheckCircle, FiCalendar, FiShoppingCart, FiPackage, FiXCircle, FiSearch, FiUser, FiUsers, FiSettings, FiEdit2, FiTrash2, FiCheckSquare, FiTrendingUp, FiRepeat, FiBarChart2, FiGrid, FiCreditCard, FiTruck, FiLayers, FiHelpCircle } from "react-icons/fi";
import { Avatar, Badge, Empty, fmtDate, cardCls, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, th, td, btnCls } from "./resourceUi";
import { resourceApi, apiError, money, STATUS_TONE } from "./resourceApi";
import RequestForm from "./RequestForm";
import RequestDetail from "./RequestDetail";
import ResourceSettings from "./ResourceSettings";
import ImportExport from "./ImportExport";
import AllRequests from "./AllRequests";
import FundPlanning from "./FundPlanning";
import AssetRegister from "./AssetRegister";
import Subscriptions from "./Subscriptions";
import Reports from "./Reports";
import Dashboard from "./Dashboard";
import FinanceDesk from "./FinanceDesk";
import Vendors from "./Vendors";
import Stock from "./Stock";
import MonthFilter from "./MonthFilter";
import TabGuide from "./TabGuide";
import Help from "./Help";
import AlertCenter from "./AlertCenter";
import { useCached } from "./useCached";
import { Bone, TableSkeleton, PageSkeleton } from "./Skeleton";

const CARDS = [
  { group: "", key: "total", label: "Total Requests", icon: FiInbox, tone: "bg-slate-50 dark:bg-white/5", chip: "text-slate-600 border-slate-300" },
  { group: "awaiting", key: "awaiting", label: "Awaiting Approval", icon: FiClock, tone: "bg-amber-50 dark:bg-amber-500/10", chip: "text-amber-600 border-amber-300" },
  { group: "approved", key: "approved", label: "Approved", icon: FiCheckCircle, tone: "bg-emerald-50 dark:bg-emerald-500/10", chip: "text-emerald-600 border-emerald-300" },
  { group: "scheduled", key: "scheduled", label: "Purchase Scheduled", icon: FiCalendar, tone: "bg-sky-50 dark:bg-sky-500/10", chip: "text-sky-600 border-sky-300" },
  { group: "ordered", key: "ordered", label: "Ordered", icon: FiShoppingCart, tone: "bg-indigo-50 dark:bg-indigo-500/10", chip: "text-indigo-600 border-indigo-300" },
  { group: "delivered", key: "delivered", label: "Delivered", icon: FiPackage, tone: "bg-teal-50 dark:bg-teal-500/10", chip: "text-teal-600 border-teal-300" },
  { group: "rejected", key: "rejected", label: "Rejected", icon: FiXCircle, tone: "bg-rose-50 dark:bg-rose-500/10", chip: "text-rose-600 border-rose-300" },
];

const CLOSED = ["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"];
const isOverdue = (r) => !CLOSED.includes(r.status) && new Date(r.requiredBy) < new Date(new Date().toDateString());
const sub = "text-[11px] text-slate-400";

const RequestList = ({ scope, meta, version, onOpen, onRaise, onImported, onEdit, onDelete }) => {
  const [filters, setFilters] = useState({ group: "", search: "", status: "", priority: "", category: "", department: "", month: "", dateField: "createdAt", page: 1 });
  const [typing, setTyping] = useState(false);
  const set = (patch) => { setTyping("search" in patch); setFilters((f) => ({ ...f, page: 1, ...patch })); };
  const { data: result, loading } = useCached(scope, () => resourceApi.list({ scope, ...filters }), filters, { version, delay: typing ? 300 : 0 });

  const all = scope === "all";
  const filtered = ["group", "search", "status", "priority", "category", "department", "month"].some((k) => filters[k]);
  const columns = ["Request", all && "Requested by", "Qty", "Required by", "Priority", "Status", "Expected delivery", "Last updated", !all && "Actions"].filter(Boolean);

  const pick = (key, label, options) => (
    <select aria-label={label} className={`${inputCls} !w-auto`} value={filters[key]} onChange={(e) => set({ [key]: e.target.value, ...(key === "status" ? { group: "" } : {}) })}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ImportExport params={{ scope, ...filters }} onImported={onImported} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
        {CARDS.map(({ group, key, label, icon: Icon, tone, chip }) => (
          <button
            key={key}
            type="button"
            onClick={() => set({ group, status: "" })}
            aria-pressed={filters.group === group}
            className={`flex items-center justify-between gap-1.5 text-left rounded-lg border px-2 py-1.5 transition hover:shadow-md ${tone} ${filters.group === group ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200/80 dark:border-white/10"}`}
          >
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold leading-tight min-h-6 text-slate-600 dark:text-slate-300">{label}</span>
              <span className="block text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">{result ? result.summary[key] : <Bone className="h-5 w-8 mt-1" />}</span>
            </span>
            <span className={`shrink-0 h-6 w-6 rounded-md border bg-white dark:bg-white/5 flex items-center justify-center ${chip}`}><Icon size={11} /></span>
          </button>
        ))}
      </div>

      <div className={`${cardCls} p-2 flex flex-wrap items-center gap-2`}>
        <label className="relative flex-1 min-w-56">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${inputCls} !pl-9`} placeholder="Search ID, resource or name" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
        </label>
        {all && pick("department", "All departments", meta.departments)}
        {pick("category", "All categories", meta.categories)}
        {pick("status", "All statuses", meta.statuses)}
        {pick("priority", "All priorities", meta.priorities)}
        <MonthFilter month={filters.month} dateField={filters.dateField} onChange={set} />
        {filtered && <GhostBtn className={btnCls} type="button" onClick={() => set({ group: "", search: "", status: "", priority: "", category: "", department: "", month: "" })}>Clear</GhostBtn>}
      </div>

      {!result ? (
        <TableSkeleton />
      ) : result.data.length === 0 ? (
        <Empty>
          {filtered ? "No requests match these filters." : all ? "No requests have been raised yet." : "You have not raised any request yet."}
          {!filtered && !all && <div className="mt-3"><PrimaryBtn className={btnCls} type="button" onClick={onRaise}>Raise a Request</PrimaryBtn></div>}
        </Empty>
      ) : (
        <div aria-busy={loading} className={`${tableWrap} transition-opacity ${loading ? "opacity-60" : ""}`}>
          <table className="w-full">
            <thead><tr>{columns.map((c) => <th key={c} className={th}>{c}</th>)}</tr></thead>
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
                    <div className={sub}>{isOverdue(r) ? "Overdue" : `Raised ${fmtDate(r.createdAt)}`}</div>
                  </td>
                  <td className={td}><Badge value={r.priority} /></td>
                  <td className={td}><Badge value={r.status} tone={STATUS_TONE[r.status]} /></td>
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(r.expectedDeliveryDate)}</td>
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(r.updatedAt)}</td>
                  {!all && (
                    <td className={`${td} whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
                      {r.can.edit && <button type="button" aria-label={`Edit ${r.requestId}`} title="Edit" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => onEdit(r)}><FiEdit2 size={14} /></button>}
                      {r.can.delete && <button type="button" aria-label={`Delete ${r.requestId}`} title="Delete" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => onDelete(r)}><FiTrash2 size={14} /></button>}
                      {!r.can.edit && !r.can.delete && <span className="text-slate-300">—</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result && result.pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-slate-500">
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
    <div className={tableWrap}>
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
    meta.caps.funds && { id: "dashboard", label: "Dashboard", icon: FiGrid },
    meta.caps.seeAll && { id: "all", label: "All Requests", icon: FiUsers },
    { id: "mine", label: "My Requests", icon: FiUser },
    (meta.caps.seeAll || waiting?.length > 0) && { id: "approvals", label: "Approvals", icon: FiCheckSquare, count: waiting?.length },
    meta.caps.funds && { id: "funds", label: "Fund Planning", icon: FiTrendingUp },
    { id: "assets", label: meta.caps.seeAll ? "Asset Register" : "My Assets", icon: FiPackage },
    meta.caps.funds && { id: "finance", label: "Finance Desk", icon: FiCreditCard },
    meta.caps.funds && { id: "vendors", label: "Vendors", icon: FiTruck },
    meta.caps.seeAll && { id: "stock", label: "Consumables", icon: FiLayers },
    meta.caps.funds && { id: "subscriptions", label: "Subscriptions", icon: FiRepeat },
    meta.caps.reports && { id: "reports", label: "Reports", icon: FiBarChart2 },
    meta.caps.admin && { id: "settings", label: "Settings", icon: FiSettings },
    { id: "help", label: "Help", icon: FiHelpCircle },
  ].filter(Boolean);
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab") : tabs[0].id;

  return (
    <div className="p-2 md:p-3 !pb-20 space-y-2 max-w-[1680px] mx-auto">
      <header className={`${cardCls} flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5`}>
        <div className="flex items-center gap-3 min-w-0">
          <span className="shrink-0 h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center"><FiPackage size={14} /></span>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">Assets Request</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{meta.caps.seeAll ? "Track and review equipment, software and supply requests." : "Request the equipment, software and supplies you need, and track them here."}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <AlertCenter onOpenLink={(t) => patchParams(t)} />
          <PrimaryBtn className={btnCls} type="button" onClick={() => setCreating(true)}><FiPlus className="inline mr-1" />Raise a Request</PrimaryBtn>
        </div>
      </header>

      {tabs.length > 1 && (
        <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-white/10">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => patchParams({ tab: id })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 -mb-px border-b-2 text-[11px] font-semibold transition ${tab === id ? "border-emerald-600 text-emerald-700 dark:text-emerald-300" : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"}`}
            >
              <Icon size={12} />{label}
              {count > 0 && <span className="min-w-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] leading-4">{count}</span>}
            </button>
          ))}
        </nav>
      )}

      {tab === "help"
        ? <Help tabs={tabs} />
        : tab === "settings"
        ? <ResourceSettings onSaved={loadMeta} />
        : tab === "funds"
        ? <FundPlanning version={version} onOpen={(id) => patchParams({ request: id })} onChanged={refresh} />
        : tab === "assets"
        ? <AssetRegister meta={meta} openId={params.get("asset")} onOpen={(id) => patchParams({ asset: id })} onClose={() => patchParams({ asset: "" })} />
        : tab === "dashboard"
        ? <Dashboard version={version} onOpen={(id) => patchParams({ request: id })} onOpenAsset={(id) => patchParams({ tab: "assets", asset: id })} />
        : tab === "finance"
        ? <FinanceDesk version={version} onOpen={(id) => patchParams({ request: id })} onChanged={refresh} />
        : tab === "vendors"
        ? <Vendors />
        : tab === "stock"
        ? <Stock />
        : tab === "subscriptions"
        ? <Subscriptions />
        : tab === "reports"
        ? <Reports />
        : tab === "approvals"
        ? <Approvals rows={waiting} onOpen={(id) => patchParams({ request: id })} />
        : tab === "all"
        ? <AllRequests meta={meta} version={version} onOpen={(id) => patchParams({ request: id })} onChanged={refresh} />
        : <RequestList key={tab} scope={tab} meta={meta} version={version} onOpen={(id) => patchParams({ request: id })} onRaise={() => setCreating(true)} onImported={refresh} onEdit={edit} onDelete={remove} />}

      <TabGuide tabs={tabs} current={tab} />

      {creating && <RequestForm meta={meta} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); refresh(); }} />}
      {editing && <RequestForm key={editing._id} meta={meta} initial={editing} onClose={() => setEditing(null)} onCreated={() => { setEditing(null); refresh(); }} />}
      {openId && <RequestDetail key={openId} id={openId} onClose={close} onChanged={refresh} onEdit={edit} onDelete={remove} />}
    </div>
  );
};

export default ResourceModule;
