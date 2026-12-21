import { useEffect, useMemo, useState } from "react";
import { LuLayoutDashboard, LuCalendarDays, LuListChecks, LuScissors, LuCopy, LuDownload, LuImage, LuImages, LuFilm } from "react-icons/lu";
import { apiError, clientName, fmtDate, isoToKey, seriesRange, shootKey, shootTitle, timeRange } from "../shootUtils";
import toast from "react-hot-toast";
import { OVERALL_GROUPS, buildGroup, renderCanvas, toBlob } from "./OverallStatusModal";
import { shootApi } from "../shootApi";
import { Avatar, Banner, Skeleton, StatusPill } from "./ui";

export const PAGE_TABS = [
  { key: "dashboard", label: "Dashboard", icon: LuLayoutDashboard },
  { key: "calendar", label: "Shoot Calendar", icon: LuCalendarDays },
  { key: "deliverables", label: "All Month Deliverables", icon: LuListChecks },
  { key: "editing", label: "Editing Tasks", icon: LuScissors },
];

export function PageTabBar({ value, onChange }) {
  return (
    <div className="sc-card flex items-center gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Shoot calendar sections">
      {PAGE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            className={`sc-btn sc-btn-sm shrink-0 ${active ? "sc-btn-primary" : "sc-btn-ghost"}`}
            onClick={() => onChange(tab.key)}
          >
            <Icon />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/* Dashboard --------------------------------------------------------------- */

const tasksOf = (shoot) => [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])];
const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);
const UPCOMING = ["Planning", "Confirmed", "Ready to Shoot", "Postponed", "Reshoot Required"];
const DONE = ["Shoot Completed", "Post Production", "Delivered", "Closed"];

function Bar({ value, tone = "#10b981" }) {
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
      <div className="h-full rounded-full" style={{ width: `${value}%`, background: tone }} />
    </div>
  );
}

function Stat({ label, value, sub, tone, card }) {
  return (
    <div
      className={`flex flex-col gap-1 px-5 py-4${card ? " rounded-2xl border" : ""}`}
      style={card ? { background: card.bg, borderColor: card.border } : undefined}
    >
      <span className="text-[0.75rem] font-medium sc-subtle">{label}</span>
      <span className="text-[1.625rem] font-semibold leading-none tabular-nums sc-strong" style={tone ? { color: tone } : undefined}>
        {value}
      </span>
      {sub && <span className="text-[0.6875rem] sc-subtle">{sub}</span>}
    </div>
  );
}

const SectionHead = ({ title, note, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
    <div className="flex items-baseline gap-2">
      <h3 className="m-0 text-[0.875rem] font-semibold sc-strong">{title}</h3>
      {note && <span className="text-[0.75rem] sc-subtle">{note}</span>}
    </div>
    {children}
  </div>
);

const TH = "px-3 py-2 text-[0.6875rem] font-medium uppercase tracking-wider sc-subtle";
const ROW = "border-t transition-colors hover:bg-black/[0.02]";

/* Overall status: one stacked bar + counts */

function OverallStatusBoard({ shoots, today, periodLabel }) {
  const groups = useMemo(() => OVERALL_GROUPS.map((group) => ({ ...group, rows: buildGroup(shoots, group) })), [shoots]);
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const makeBlob = () => toBlob(renderCanvas(groups, today));
  const copyImage = async () => {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("unsupported");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": makeBlob() })]);
      toast.success("Image copied");
    } catch {
      toast.error("Copy is not supported in this browser — use Download instead");
    }
  };
  const downloadImage = async () => {
    const blob = await makeBlob();
    if (!blob) return toast.error("Could not create the image");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `overall-status-${String(periodLabel || "shoots").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="sc-card overflow-hidden">
      <SectionHead title="Overall status" note={`${total} shoots`}>
        <div className="flex items-center gap-1.5">
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={copyImage} disabled={!total} title="Copy as image">
            <LuCopy />
            Copy
          </button>
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={downloadImage} disabled={!total} title="Download as image">
            <LuDownload />
            Download
          </button>
        </div>
      </SectionHead>
      <div className="px-5 pb-5">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
          {groups.map((group) => (
            <div key={group.key} title={`${group.label}: ${group.rows.length}`} style={{ width: `${pct(group.rows.length, total)}%`, background: group.color }} />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-[0.75rem] sc-subtle">
                <span className="h-2 w-2 rounded-full" style={{ background: group.color }} />
                {group.label}
              </span>
              <span className="text-xl font-semibold tabular-nums sc-strong">{group.rows.length}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Lead cinematographer tracking */

function LeadTracking({ shoots }) {
  const rows = useMemo(() => {
    const map = new Map();
    shoots
      .filter((shoot) => shoot.status !== "Cancelled")
      .forEach((shoot) => {
        const lead = shoot.assignedTo;
        const key = lead?._id || "none";
        const row = map.get(key) || { key, user: lead || null, name: lead?.name || "Unassigned", total: 0, upcoming: 0, progress: 0, completed: 0, done: 0, tasks: 0 };
        row.total += 1;
        if (UPCOMING.includes(shoot.status)) row.upcoming += 1;
        else if (shoot.status === "In Progress") row.progress += 1;
        else if (DONE.includes(shoot.status)) row.completed += 1;
        tasksOf(shoot).forEach((task) => {
          row.tasks += 1;
          if (task.done) row.done += 1;
        });
        map.set(key, row);
      });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [shoots]);

  const max = Math.max(1, ...rows.map((row) => row.total));
  const SEG = [
    ["upcoming", "Upcoming", "#2563eb"],
    ["progress", "In progress", "#ea580c"],
    ["completed", "Completed", "#16a34a"],
  ];

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
    <section className="sc-card overflow-hidden">
      <SectionHead title="Lead cinematographers" note={`${rows.filter((row) => row.user).length} leads`} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[0.8125rem]">
          <thead>
            <tr>
              <th className={`${TH} pl-5`}>Lead</th>
              <th className={`${TH} text-right`}>Shoots</th>
              <th className={`${TH} text-right`}>Upcoming</th>
              <th className={`${TH} text-right`}>In progress</th>
              <th className={`${TH} text-right`}>Completed</th>
              <th className={`${TH} pr-5`} style={{ width: "11rem" }}>Deliverables</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="border-t">
                <td className="px-5 py-6 text-center sc-muted" colSpan={6}>
                  No shoots this month
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.key} className={ROW} style={{ borderColor: "var(--s-border)" }}>
                <td className="py-2.5 pl-5 pr-3">
                  <span className="inline-flex items-center gap-2">
                    {row.user ? <Avatar user={row.user} size={1.5} /> : null}
                    <span className={row.user ? "font-medium sc-strong" : "sc-muted"}>{row.name}</span>
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums sc-strong">{row.total}</td>
                <td className="px-3 py-2.5 text-right tabular-nums sc-body">{row.upcoming || "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums sc-body">{row.progress || "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums sc-body">{row.completed || "—"}</td>
                <td className="py-2.5 pl-3 pr-5">
                  {row.tasks ? (
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[0.75rem] tabular-nums sc-subtle">
                        {row.done}/{row.tasks}
                      </span>
                      <Bar value={pct(row.done, row.tasks)} />
                    </div>
                  ) : (
                    <span className="sc-muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
    <section className="sc-card overflow-hidden">
      <SectionHead title="Shoots by lead" note="chart" />
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-2 text-[0.75rem] sc-subtle">
        {SEG.map(([key, label, color]) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-3 px-5 pb-5 pt-1">
        {rows.length === 0 && <p className="py-4 text-center text-[0.8125rem] sc-muted">No shoots this month</p>}
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-3">
            <span className="w-24 shrink-0 truncate text-[0.8125rem] sc-body" title={row.name}>
              {row.name}
            </span>
            <div className="flex h-5 min-w-0 flex-1 overflow-hidden rounded-md" style={{ background: "var(--s-border)" }}>
              <div className="flex h-full" style={{ width: `${(row.total / max) * 100}%` }}>
                {SEG.map(([key, label, color]) =>
                  row[key] ? <div key={key} title={`${label}: ${row[key]}`} style={{ width: `${(row[key] / row.total) * 100}%`, background: color }} /> : null,
                )}
                {row.total - row.upcoming - row.progress - row.completed > 0 && <div className="flex-1" style={{ background: "#cbd5e1" }} />}
              </div>
            </div>
            <span className="w-7 shrink-0 text-right text-[0.8125rem] font-semibold tabular-nums sc-strong">{row.total}</span>
          </div>
        ))}
      </div>
    </section>
    </div>
  );
}

/* Shoot calendar overview */

const BOARD = [
  { key: "completed", label: "Shoot Completed", color: "#059669", soft: "#ecfdf5", line: "#a7f3d0", statuses: ["Shoot Completed", "Post Production", "Closed", "Delivered"] },
  { key: "scheduled", label: "Client Confirmed", color: "#2563eb", soft: "#eff6ff", line: "#bfdbfe", statuses: ["Confirmed"] },
  { key: "pending", label: "Shoot Pending", color: "#dc2626", soft: "#fef2f2", line: "#fecaca", statuses: ["Planning", "Postponed", "Reshoot Required"] },
];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const longDay = (key) => `${MON[Number(String(key).slice(5, 7)) - 1]} ${Number(String(key).slice(8, 10))}`;
// "Dec 1 2026"; a continuous shoot reads "Dec 13 – Dec 14 2026"
const dayText = (shoot) => {
  const range = seriesRange(shoot);
  const year = (key) => String(key).slice(0, 4);
  if (range && range.start !== range.end) {
    return year(range.start) === year(range.end)
      ? `${longDay(range.start)} – ${longDay(range.end)} ${year(range.end)}`
      : `${longDay(range.start)} ${year(range.start)} – ${longDay(range.end)} ${year(range.end)}`;
  }
  const key = shootKey(shoot);
  return `${longDay(key)} ${year(key)}`;
};

function ShootOverviewTable({ shoots, today, onOpen }) {
  const [fStatus, setFStatus] = useState("");
  const [fClient, setFClient] = useState("");
  const [fLead, setFLead] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");
  const sorted = useMemo(() => [...shoots].sort((a, b) => shootKey(a).localeCompare(shootKey(b))), [shoots]);
  const options = useMemo(() => {
    const uniq = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return {
      statuses: uniq(shoots.map((shoot) => shoot.status)),
      clients: uniq(shoots.map((shoot) => clientName(shoot))),
      leads: uniq(shoots.map((shoot) => shoot.assignedTo?.name)),
    };
  }, [shoots]);
  const rows = useMemo(
    () =>
      sorted.filter((shoot) => {
        const day = shootKey(shoot);
        if (fStatus && shoot.status !== fStatus) return false;
        if (fClient && clientName(shoot) !== fClient) return false;
        if (fLead && (fLead === "__none" ? !!shoot.assignedTo?.name : shoot.assignedTo?.name !== fLead)) return false;
        if (fFrom && day < fFrom) return false;
        if (fTo && day > fTo) return false;
        return true;
      }),
    [sorted, fStatus, fClient, fLead, fFrom, fTo],
  );
  const filtered = !!(fStatus || fClient || fLead || fFrom || fTo);
  const clear = () => {
    setFStatus("");
    setFClient("");
    setFLead("");
    setFFrom("");
    setFTo("");
  };
  const sel = "sc-input sc-input-sm";
  return (
    <section className="sc-card overflow-hidden">
      <SectionHead title="Shoot overview" note={filtered ? `${rows.length} of ${shoots.length} shoots` : `${rows.length} shoots`} />
      <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
        <select className={sel} style={{ width: "auto", minWidth: "9rem" }} value={fStatus} onChange={(event) => setFStatus(event.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {options.statuses.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select className={sel} style={{ width: "auto", minWidth: "10rem" }} value={fClient} onChange={(event) => setFClient(event.target.value)} aria-label="Filter by client">
          <option value="">All clients</option>
          {options.clients.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select className={sel} style={{ width: "auto", minWidth: "10rem" }} value={fLead} onChange={(event) => setFLead(event.target.value)} aria-label="Filter by lead">
          <option value="">All leads</option>
          {options.leads.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value="__none">Unassigned</option>
        </select>
        <input type="date" className={sel} style={{ width: "auto" }} value={fFrom} max={fTo || undefined} onChange={(event) => setFFrom(event.target.value)} aria-label="From date" />
        <span className="text-[0.75rem] sc-subtle">to</span>
        <input type="date" className={sel} style={{ width: "auto" }} value={fTo} min={fFrom || undefined} onChange={(event) => setFTo(event.target.value)} aria-label="To date" />
        {filtered && (
          <button type="button" className="text-[0.75rem] font-medium text-indigo-600 hover:underline" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 px-5 pb-5 lg:grid-cols-3">
        {BOARD.map((col) => {
          const items = rows.filter((shoot) => col.statuses.includes(shoot.status));
          return (
            <div key={col.key} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border" style={{ borderColor: col.line, background: "#fff" }}>
              <div className="flex items-center justify-between px-4 py-3" style={{ background: col.soft, borderBottom: `1px solid ${col.line}` }}>
                <span className="inline-flex items-center gap-2 text-[0.9375rem] font-semibold" style={{ color: col.color }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: col.color }} />
                  {col.label}
                </span>
                <span className="rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold tabular-nums text-white" style={{ background: col.color }}>
                  {items.length}
                </span>
              </div>
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-[0.8125rem] sc-muted">{filtered ? "No match" : "No shoots"}</p>
              ) : (
                <div className="flex flex-col">
                  {items.map((shoot) => {
                    const late = shootKey(shoot) < today && !DONE.includes(shoot.status) && shoot.status !== "Cancelled";
                    return (
                      <button
                        key={shoot._id}
                        type="button"
                        title={`${clientName(shoot)} · ${shootTitle(shoot)} · ${shoot.status}`}
                        onClick={() => onOpen?.(shoot)}
                        className="flex w-full items-center justify-between gap-3 border-b px-4 py-2.5 text-left transition-colors last:border-b-0 hover:bg-slate-50"
                        style={{ borderColor: "var(--s-border)" }}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[0.8125rem] font-medium sc-strong">{clientName(shoot)}</span>
                          {shoot.assignedTo?.name && <span className="block truncate text-[0.6875rem] sc-subtle">{shoot.assignedTo.name}</span>}
                        </span>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold tabular-nums"
                          style={late ? { background: "#fef2f2", color: "#dc2626" } : { background: col.soft, color: col.color }}
                        >
                          {dayText(shoot)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ShootDashboard({ shoots, periodLabel, loading, today, onOpen }) {
  const stats = useMemo(() => {
    const live = shoots.filter((shoot) => shoot.status !== "Cancelled");
    let done = 0;
    let total = 0;
    live.forEach((shoot) =>
      tasksOf(shoot).forEach((task) => {
        total += 1;
        if (task.done) done += 1;
      }),
    );
    return {
      count: live.length,
      completed: live.filter((shoot) => DONE.includes(shoot.status)).length,
      confirmed: live.filter((shoot) => shoot.status === "Confirmed").length,
      pending: live.filter((shoot) => ["Planning", "Confirmed", "Ready to Shoot", "In Progress", "Reshoot Required"].includes(shoot.status)).length,
      done,
      total,
    };
  }, [shoots]);

  if (loading && !shoots.length) {
    return <Skeleton className="h-24 w-full rounded-2xl" />;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Total shoots" value={stats.count} sub={periodLabel} tone="#4338ca" card={{ bg: "#eef2ff", border: "#c7d2fe" }} />
          <Stat label="Shoot Pending" value={stats.pending} sub="Planning to in progress" tone="#dc2626" card={{ bg: "#fef2f2", border: "#fecaca" }} />
          <Stat label="Client Confirmed" value={stats.confirmed} sub={`${pct(stats.confirmed, stats.count)}% of shoots`} tone="#0369a1" card={{ bg: "#f0f9ff", border: "#bae6fd" }} />
          <Stat label="Shoot Completed" value={stats.completed} sub={`${pct(stats.completed, stats.count)}% of shoots`} tone="#047857" card={{ bg: "#ecfdf5", border: "#a7f3d0" }} />
        </section>
        <LeadTracking shoots={shoots} />
        <ShootOverviewTable shoots={shoots} today={today} onOpen={onOpen} />
    </div>
  );
}

/* Editing tracker (all clients) ------------------------------------------ */

const CAT_META = {
  Photos: { icon: LuImage, cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  Carousel: { icon: LuImages, cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  Reels: { icon: LuFilm, cls: "bg-purple-500/10 text-purple-700 dark:text-purple-300" },
};

// Every completed photo / carousel / reel with an empty checkbox. Tick it once editing is finished;
// when all of a shoot's items are ticked, the shoot can be moved to Delivered.
export function EditingTasksTab({ period, refreshToken }) {
  const key = `${period.from}|${period.to}|${refreshToken}`;
  const [state, setState] = useState({ key: "", list: [], error: "" });
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let active = true;
    shootApi
      .editingTasks({ startDate: period.from, endDate: period.to })
      .then((list) => active && setState({ key, list: list || [], error: "" }))
      .catch((error) => active && setState({ key, list: [], error: apiError(error, "Could not load editing tasks") }));
    return () => {
      active = false;
    };
  }, [key, period.from, period.to]);

  const loading = state.key !== key;
  const itemId = (item) => `${item.shoot}-${item.list}-${item.index}`;
  const toggle = async (item) => {
    const done = !item.editDone;
    const id = itemId(item);
    setBusy(id);
    setState((current) => ({ ...current, list: current.list.map((entry) => (itemId(entry) === id ? { ...entry, editDone: done } : entry)) }));
    try {
      await shootApi.setEditingDone(item.shoot, { list: item.list, index: item.index, text: item.text, done });
    } catch (error) {
      setState((current) => ({ ...current, list: current.list.map((entry) => (itemId(entry) === id ? { ...entry, editDone: !done } : entry)) }));
      toast.error(apiError(error, "Could not update"));
    } finally {
      setBusy(null);
    }
  };

  const [fClient, setFClient] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fCat, setFCat] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");
  const [q, setQ] = useState("");

  const options = useMemo(() => {
    const uniq = (list) => [...new Set(list.filter(Boolean))].sort((x, y) => x.localeCompare(y));
    return {
      clients: uniq(state.list.map((item) => item.client?.companyName)),
      statuses: uniq(state.list.map((item) => item.shootStatus)),
    };
  }, [state.list]);

  // One group per shoot (a continuous shoot's days are one group). Progress always counts the
  // whole shoot; the filters only decide which items/groups are listed.
  const groups = useMemo(() => {
    const map = new Map();
    state.list.forEach((item) => {
      const gid = item.series || item.shoot;
      if (!map.has(gid)) map.set(gid, { id: gid, client: item.client?.companyName || "—", title: item.shootTitle, date: item.shootDate, status: item.shootStatus, items: [] });
      map.get(gid).items.push(item);
    });
    const needle = q.trim().toLowerCase();
    return [...map.values()]
      .map((group) => {
        const day = group.date ? isoToKey(group.date) : "";
        const groupOk =
          (!fClient || group.client === fClient) &&
          (!fStatus || group.status === fStatus) &&
          (!fFrom || (day && day >= fFrom)) &&
          (!fTo || (day && day <= fTo));
        const visible = groupOk
          ? group.items.filter(
              (item) =>
                (!fCat || item.category === fCat) &&
                (filter === "open" ? !item.editDone : filter === "done" ? item.editDone : true) &&
                (!needle || `${item.text} ${group.client} ${group.title}`.toLowerCase().includes(needle)),
            )
          : [];
        return { ...group, visible, edited: group.items.filter((item) => item.editDone).length };
      })
      .filter((group) => group.visible.length);
  }, [state.list, filter, fClient, fStatus, fCat, fFrom, fTo, q]);

  const total = state.list.length;
  const edited = state.list.filter((item) => item.editDone).length;
  const shown = groups.reduce((sum, group) => sum + group.visible.length, 0);
  const filtered = !!(fClient || fStatus || fCat || fFrom || fTo || q.trim() || filter !== "all");
  const clear = () => {
    setFClient("");
    setFStatus("");
    setFCat("");
    setFFrom("");
    setFTo("");
    setQ("");
    setFilter("all");
  };
  const sel = "sc-input sc-input-sm";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Completed deliverables" value={total} sub="ready for editing" tone="#4f46e5" />
        <Stat label="Edited" value={`${edited}/${total}`} sub={`${pct(edited, total)}% done`} tone="#059669" />
        <Stat label="Editing pending" value={total - edited} sub="not ticked yet" tone="#ea580c" />
      </div>

      <div className="sc-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
          <p className="sc-section-title">
            Editing tasks <span className="ml-1 font-normal sc-subtle">{filtered ? `${shown} of ${total}` : total} items</span>
          </p>
          <div className="sc-seg sc-seg-xs" role="group" aria-label="Editing filter">
            {[
              ["all", `All (${total})`],
              ["open", `Pending (${total - edited})`],
              ["done", `Edited (${edited})`],
            ].map(([value, label]) => (
              <button key={value} type="button" className={`sc-seg-btn ${filter === value ? "is-active" : ""}`} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <input type="search" className={sel} style={{ width: "13rem" }} placeholder="Search item, client…" value={q} onChange={(event) => setQ(event.target.value)} aria-label="Search" />
          <select className={sel} style={{ width: "auto", minWidth: "10rem" }} value={fClient} onChange={(event) => setFClient(event.target.value)} aria-label="Filter by client">
            <option value="">All clients</option>
            {options.clients.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select className={sel} style={{ width: "auto", minWidth: "9rem" }} value={fStatus} onChange={(event) => setFStatus(event.target.value)} aria-label="Filter by shoot status">
            <option value="">All statuses</option>
            {options.statuses.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select className={sel} style={{ width: "auto", minWidth: "8.5rem" }} value={fCat} onChange={(event) => setFCat(event.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {["Photos", "Carousel", "Reels"].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <input type="date" className={sel} style={{ width: "auto" }} value={fFrom} max={fTo || undefined} onChange={(event) => setFFrom(event.target.value)} aria-label="From date" />
          <span className="text-[0.75rem] sc-subtle">to</span>
          <input type="date" className={sel} style={{ width: "auto" }} value={fTo} min={fFrom || undefined} onChange={(event) => setFTo(event.target.value)} aria-label="To date" />
          {filtered && (
            <button type="button" className="text-[0.75rem] font-medium text-indigo-600 hover:underline" onClick={clear}>
              Clear
            </button>
          )}
        </div>
        <p className="px-4 pb-3 text-[0.75rem] sc-subtle">Tick a photo / carousel / reel once its editing is finished. When every item of a shoot is ticked, the shoot can be moved to Delivered.</p>
        {state.error && <Banner tone="#ef4444">{state.error}</Banner>}
        {loading ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <p className="sc-help px-4 pb-4">{total ? "Nothing here for this filter." : "No completed deliverables in this month yet — complete photos / carousels / reels in a shoot first."}</p>
        ) : (
          groups.map((group) => {
            const ready = group.edited === group.items.length;
            return (
              <div key={group.id} className="border-t" style={{ borderColor: "var(--s-border)" }}>
                <div className="flex flex-wrap items-center gap-2 bg-black/[0.02] px-4 py-2">
                  <span className="font-bold sc-strong">{group.client}</span>
                  <span className="text-[0.75rem] sc-subtle">
                    {group.title}
                    {group.date ? ` · ${fmtDate(isoToKey(group.date), { year: false })}` : ""}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <StatusPill status={group.status} />
                    <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums ${ready ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {ready ? "Ready to deliver" : `${group.edited}/${group.items.length} edited`}
                    </span>
                  </span>
                </div>
                <ul>
                  {group.visible.map((item) => {
                    const meta = CAT_META[item.category];
                    const Icon = meta?.icon;
                    return (
                      <li key={itemId(item)} className="flex items-center gap-3 border-t px-4 py-2" style={{ borderColor: "var(--s-border)" }}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                          checked={item.editDone}
                          disabled={busy === itemId(item)}
                          onChange={() => toggle(item)}
                          aria-label={`Mark ${item.text} as edited`}
                        />
                        {Icon && (
                          <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-bold ${meta.cls}`}>
                            <Icon className="h-3 w-3" />
                            {item.category}
                          </span>
                        )}
                        <span className={`min-w-0 flex-1 text-[0.8125rem] ${item.editDone ? "sc-subtle line-through" : "sc-body"}`}>{item.text}</span>
                        {item.editDone && item.editDoneBy && <span className="shrink-0 text-[0.6875rem] sc-subtle">by {item.editDoneBy}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
