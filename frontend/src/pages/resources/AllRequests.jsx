import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiCheck, FiCheckCircle, FiChevronRight, FiClipboard, FiDatabase, FiCalendar, FiSearch, FiGrid, FiColumns, FiBarChart2, FiUsers } from "react-icons/fi";
import { Avatar, Badge, Empty, cardCls, GhostBtn, PrimaryBtn } from "../seo/seoUi";
import { inputCls, th, td, btnCls } from "./resourceUi";
import { resourceApi, apiError, STATUS_TONE } from "./resourceApi";
import ImportExport from "./ImportExport";
import { useCached } from "./useCached";
import { CardsSkeleton, TableSkeleton, ChartsSkeleton } from "./Skeleton";
import MonthFilter from "./MonthFilter";

const rupees = (paise) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
const shortDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "–");
const monthName = (m) => new Date(`${m}-15`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
const DONUT = ["#a78bda", "#5bb8e8", "#6fd6c0", "#f5cc6a", "#f2a6cf", "#b8c2cc"];

// The wording of this screen for the stored status
const label = (r) => {
  if (r.status === "Submitted") return "New";
  if (r.status === "Costing Pending") return r.estimatedTotal != null && r.expectedDeliveryDate ? "Costed & scheduled" : "Approved";
  return r.status;
};

const BOARD = [
  ["To review", ["Submitted", "Under Review", "Additional Information Required", "On Hold"]],
  ["Approved", ["Requirement Approved", "Costing Pending", "Awaiting Financial Approval", "Deferred"]],
  ["Purchase", ["Purchase Approved", "Purchase Scheduled", "Ordered", "Partially Delivered"]],
  ["Done", ["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"]],
];

const CARD_TONES = {
  violet: ["bg-indigo-50/80 border-indigo-100 dark:bg-indigo-500/10 dark:border-indigo-500/20", "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20"],
  green: ["bg-emerald-50/80 border-emerald-100 dark:bg-emerald-500/10 dark:border-emerald-500/20", "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20"],
  amber: ["bg-amber-50/80 border-amber-100 dark:bg-amber-500/10 dark:border-amber-500/20", "bg-amber-100 text-amber-600 dark:bg-amber-500/20"],
  teal: ["bg-teal-50/80 border-teal-100 dark:bg-teal-500/10 dark:border-teal-500/20", "bg-teal-100 text-teal-700 dark:bg-teal-500/20"],
};

const SummaryCard = ({ tone, icon: Icon, title, value, note, warn, onClick }) => (
  <button type="button" onClick={onClick} className={`flex items-center gap-2 text-left rounded-xl border px-2.5 py-2 transition hover:shadow-md ${CARD_TONES[tone][0]}`}>
    <span className={`shrink-0 h-7 w-7 rounded-lg flex items-center justify-center ${CARD_TONES[tone][1]}`}><Icon size={13} /></span>
    <span className="min-w-0 flex-1">
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">{title}</span>
      <span className="block text-base leading-tight font-extrabold tabular-nums text-slate-900 dark:text-white">{value}</span>
      <span className={`block truncate text-[10px] ${warn ? "text-rose-600 font-semibold" : "text-slate-500 dark:text-slate-400"}`}>{note}</span>
    </span>
    <FiChevronRight size={12} className="text-slate-400 shrink-0" />
  </button>
);

const SectionTitle = ({ icon: Icon, title, note }) => (
  <div className="flex items-center gap-2 mb-2">
    <span className="h-6 w-6 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><Icon size={12} /></span>
    <div>
      <h2 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h2>
      {note && <p className="text-[11px] text-slate-500">{note}</p>}
    </div>
  </div>
);

const MonthlyFunds = ({ data }) => {
  const { months, totals, budget, uncosted } = data;
  const top = Math.max(1, ...months.map((m) => m.total));
  const over = months.filter((m) => m.budget != null && m.total > m.budget).length;
  const hasBudget = months.some((m) => m.budget != null);
  return (
    <section className={`${cardCls} p-3 min-w-0`}>
      <SectionTitle icon={FiBarChart2} title="Monthly fund requirement" note={`By expected delivery month, from estimates${budget ? ` · Budget this month ${rupees(budget)}` : ""}${uncosted ? ` · ${uncosted} request(s) without a price are not counted` : ""}`} />
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr>{["Month", "Requests", "Committed", "Likely", "Total need", hasBudget ? "Against budget" : "Compared with highest month"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {months.map((m) => {
              const pct = Math.round((m.total / (m.budget || top)) * 100);
              const red = m.budget != null && m.total > m.budget;
              return (
                <tr key={m.month}>
                  <td className={`${td} font-semibold whitespace-nowrap`}>{monthName(m.month)}</td>
                  <td className={td}>{m.requests}</td>
                  <td className={`${td} tabular-nums`}>{rupees(m.committed)}</td>
                  <td className={`${td} tabular-nums`}>{rupees(m.likely)}</td>
                  <td className={`${td} tabular-nums font-bold`}>{rupees(m.total)}</td>
                  <td className={`${td} w-1/3`}>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-24 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full ${red ? "bg-rose-500" : "bg-blue-500"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                      {m.budget ? <span className={`w-10 text-right ${red ? "text-rose-600 font-semibold" : "text-slate-500"}`}>{pct}%</span> : null}
                    </div>
                  </td>
                </tr>
              );
            })}
            <tr className="bg-emerald-50/70 dark:bg-emerald-500/10 font-bold">
              <td className={td}>6 months</td>
              <td className={td}>{totals.requests}</td>
              <td className={td}>{rupees(totals.committed)}</td>
              <td className={td}>{rupees(totals.likely)}</td>
              <td className={td}>{rupees(totals.total)}</td>
              <td className={`${td} ${over ? "text-rose-600" : "text-slate-500"}`}>{hasBudget ? `${over} month(s) over budget` : "No budget to compare"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};

const TeamSplit = ({ teams, total }) => {
  const shown = teams.length > 6 ? [...teams.slice(0, 5), { name: "Others", total: teams.slice(5).reduce((a, t) => a + t.total, 0) }] : teams;
  const stops = shown.map((t, i) => {
    const share = (list) => (total ? (list.reduce((a, x) => a + x.total, 0) / total) * 100 : 0);
    return `${DONUT[i]} ${share(shown.slice(0, i))}% ${share(shown.slice(0, i + 1))}%`;
  });
  return (
    <section className={`${cardCls} p-3`}>
      <SectionTitle icon={FiUsers} title="Need by team – 6 months" />
      {!total ? <Empty compact>No costed requests yet.</Empty> : (
        <div className="flex flex-wrap items-center justify-center gap-4">
          <div className="relative h-28 w-28 shrink-0 rounded-full" style={{ background: `conic-gradient(${stops.join(", ")})` }} aria-hidden="true">
            <div className="absolute inset-4 rounded-full bg-white dark:bg-[#161616] flex flex-col items-center justify-center">
              <span className="text-[11px] font-extrabold text-slate-900 dark:text-white">{rupees(total)}</span>
              <span className="text-[11px] text-slate-500">Total need</span>
            </div>
          </div>
          <ul className="flex-1 min-w-44 space-y-1.5">
            {shown.map((t, i) => (
              <li key={t.name} className="flex items-center gap-2 text-xs">
                <span className="h-2 w-2 rounded-full" style={{ background: DONUT[i] }} />
                <span className="flex-1 text-slate-600 dark:text-slate-300">{t.name}</span>
                <b className="tabular-nums text-slate-900 dark:text-white">{rupees(t.total)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

const AllRequests = ({ meta, version, onOpen, onChanged }) => {
  const [view, setView] = useState("table");
  const [filters, setFilters] = useState({ group: "open", search: "", status: "", department: "", category: "", month: "", dateField: "createdAt", sort: "newest", page: 1 });
  const [busy, setBusy] = useState("");
  const set = (patch) => { setTyping("search" in patch); setFilters((f) => ({ ...f, page: 1, ...patch })); };
  const { department, category } = filters;

  // Only typing in the search box is delayed
  const [typing, setTyping] = useState(false);
  const { data: result, loading } = useCached("all", () => resourceApi.list({ scope: "all", view, ...filters }), { view, ...filters }, { version, delay: typing ? 300 : 0 });
  const { data: overview } = useCached("overview", () => resourceApi.overview({ department, category }), { department, category }, { version });
  const data = overview?.data;

  const approve = async (r) => {
    setBusy(r._id);
    try {
      await resourceApi.review(r._id, { action: "approve" });
      toast.success(`${r.requestId} approved`);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy("");
    }
  };

  const select = (key, aria, options) => (
    <select aria-label={aria} className={`${inputCls} !w-auto`} value={filters[key]} onChange={(e) => set({ [key]: e.target.value })}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );
  const statusValue = filters.status || `group:${filters.group}`;

  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  const approvalCell = (r) => {
    if (r.can.approve) {
      return (
        <div className="flex gap-1.5">
          <PrimaryBtn className={btnCls} type="button" disabled={busy === r._id} onClick={stop(() => approve(r))}>Approve</PrimaryBtn>
          {/* Rejecting needs a reason, which is written in the request's panel */}
          <GhostBtn className={btnCls} type="button" onClick={stop(() => onOpen(r._id))}>Reject</GhostBtn>
        </div>
      );
    }
    if (r.approvalStatus === "Requirement Approved") return <span className="inline-flex items-center gap-1 font-semibold text-emerald-600"><FiCheck />Approved</span>;
    return <span className="text-slate-400">{r.approvalStatus === "Pending Manager Review" ? "With manager" : r.approvalStatus}</span>;
  };

  // One click closes; every other step needs details, so it opens the request at that step
  const close = async (r) => {
    setBusy(r._id);
    try {
      await resourceApi.step(r._id, "close", {});
      toast.success(`${r.requestId} closed`);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy("");
    }
  };
  const nextCell = (r) => {
    if (!r.next) return <span className="text-slate-300">\u2014</span>;
    if (!r.next.mine) return <span className="text-slate-400">{r.next.label}</span>;
    const action = r.status === "Acknowledged" ? () => close(r) : () => onOpen(r._id);
    return <PrimaryBtn className={btnCls} type="button" disabled={busy === r._id} onClick={stop(action)}>{r.next.label} \u2192</PrimaryBtn>;
  };

  const rows = result?.data || [];
  const month = data?.months[0];
  const overBy = data?.budget != null && month ? month.total - data.budget : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
          {select("department", "Team", [["", "All teams"], ...meta.departments.map((d) => [d, d])])}
          {select("category", "Category", [["", "All categories"], ...meta.categories.map((c) => [c, c])])}
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/5">
            {[["table", "Table", FiGrid], ["board", "Board", FiColumns]].map(([id, text, Icon]) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => { setView(id); set({}); }} className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${view === id ? "bg-emerald-600 text-white" : "text-slate-500"}`}>
                <Icon size={13} />{text}
              </button>
            ))}
          </div>
          <ImportExport params={{ scope: "all", ...filters }} onImported={onChanged} />
      </div>

      {!data ? <CardsSkeleton /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          <SummaryCard tone="violet" icon={FiClipboard} title="Waiting for approval" value={data.waiting} warn={data.urgent > 0}
            note={data.waiting ? `${data.urgent} urgent · oldest raised ${data.oldestDays} day(s) ago` : "Nothing is waiting"} onClick={() => set({ group: "waiting", status: "" })} />
          <SummaryCard tone="green" icon={FiCheckCircle} title="Approved, not yet fixed" value={data.unfixed} note="Add cost and delivery date" onClick={() => set({ group: "unfixed", status: "" })} />
          <SummaryCard tone="amber" icon={FiDatabase} title={`Fund needed – ${monthName(month.month)}`} value={rupees(month.total)} warn={overBy > 0}
            note={overBy > 0 ? `${rupees(overBy)} over monthly budget` : overBy !== null ? `${rupees(-overBy)} within budget` : `${month.requests} costed request(s)`} onClick={() => set({ group: "open", status: "" })} />
          <SummaryCard tone="teal" icon={FiCalendar} title="Fund needed – next 6 months" value={rupees(data.totals.total)}
            note={`${rupees(data.totals.committed)} committed + ${rupees(data.totals.likely)} likely`} onClick={() => set({ group: "open", status: "" })} />
        </div>
      )}

      <section className={`${cardCls} p-3 space-y-2`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mr-auto">
            Pipeline <span className="font-normal text-slate-500">· {result ? `${result.total} request(s)` : "…"}</span>
          </h2>
          <label className="relative w-64">
            <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} !pl-8`} placeholder="Search by Req. ID, item, person…" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
          </label>
          <select aria-label="Status" className={`${inputCls} !w-auto`} value={statusValue}
            onChange={(e) => (e.target.value.startsWith("group:") ? set({ group: e.target.value.slice(6), status: "" }) : set({ status: e.target.value, group: "" }))}>
            <option value="group:open">All open</option>
            <option value="group:">All requests</option>
            <option value="group:waiting">Waiting for approval</option>
            <option value="group:unfixed">Approved, not yet fixed</option>
            {meta.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <MonthFilter month={filters.month} dateField={filters.dateField} onChange={(p) => set(p.month && filters.group === "open" ? { ...p, group: "" } : p)} />
          {select("sort", "Sort", [["newest", "Entry date, newest"], ["oldest", "Entry date, oldest"], ["required", "Required by, soonest"]])}
        </div>

        {!result ? <TableSkeleton /> : <div aria-busy={loading} className={`transition-opacity ${loading ? "opacity-60" : ""}`}>{rows.length === 0 ? <Empty compact>No requests to show.</Empty> : view === "board" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
            {BOARD.map(([title, statuses]) => {
              const cards = rows.filter((r) => statuses.includes(r.status));
              return (
                <div key={title} className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-2 space-y-2">
                  <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">{title} · {cards.length}</h3>
                  {cards.map((r) => (
                    <button key={r._id} type="button" onClick={() => onOpen(r._id)} className="block w-full text-left rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] p-2 hover:shadow-md">
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">{r.name}</span>
                      <span className="block text-[11px] text-slate-500">{r.requestId} · {r.requesterName} · {shortDate(r.requiredBy)}</span>
                      <span className="mt-1 flex gap-1"><Badge value={r.priority} /><Badge value={label(r)} tone={STATUS_TONE[r.status]} /></span>
                      {r.next && <span className={`mt-1 block text-[10px] font-semibold ${r.next.mine ? "text-emerald-600" : "text-slate-400"}`}>{r.next.mine ? "Your turn: " : ""}{r.next.label}</span>}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
            <table className="w-full">
              <thead><tr>{["Request", "Requested by", "Qty", "Required by", "Priority", "Est. cost", "Delivery date", "Approval", "Status", "Next step"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-white/[0.04]" onClick={() => onOpen(r._id)}>
                    <td className={`${td} min-w-48`}>
                      <button type="button" className="block text-left font-semibold text-slate-900 dark:text-white">{r.name}</button>
                      <span className="text-[10px] text-slate-400"><b className="text-emerald-600">{r.requestId}</b> · {shortDate(r.createdAt)}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      <Avatar user={{ name: r.requesterName, profile: { profileImage: r.photo } }} size={20} />
                      <div className="text-[10px] text-slate-400 pl-7">{r.department || "—"}</div>
                    </td>
                    <td className={td}>{r.approvedQuantity || r.quantity}</td>
                    <td className={`${td} whitespace-nowrap`}>{shortDate(r.requiredBy)}</td>
                    <td className={td}><Badge value={r.priority} /></td>
                    <td className={`${td} text-right whitespace-nowrap tabular-nums`}>
                      {r.can.cost && r.estimatedTotal == null
                        ? <button type="button" className="text-blue-600 underline" onClick={stop(() => onOpen(r._id))}>Add cost</button>
                        : r.estimatedTotal != null ? <b>{rupees(r.estimatedTotal)}</b> : "–"}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{shortDate(r.expectedDeliveryDate)}</td>
                    <td className={`${td} whitespace-nowrap`}>{approvalCell(r)}</td>
                    <td className={`${td} whitespace-nowrap`}><Badge value={label(r)} tone={STATUS_TONE[r.status]} /></td>
                    <td className={`${td} whitespace-nowrap`}>{nextCell(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}</div>}

        {result && result.pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs text-slate-500">
            <GhostBtn className={btnCls} type="button" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })}>Previous</GhostBtn>
            Page {result.page} of {result.pages}
            <GhostBtn className={btnCls} type="button" disabled={filters.page >= result.pages} onClick={() => set({ page: filters.page + 1 })}>Next</GhostBtn>
          </div>
        )}
      </section>

      {!data ? <ChartsSkeleton /> : (
        <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-3">
          <MonthlyFunds data={data} />
          <TeamSplit teams={data.teams} total={data.totals.total} />
        </div>
      )}
    </div>
  );
};

export default AllRequests;
