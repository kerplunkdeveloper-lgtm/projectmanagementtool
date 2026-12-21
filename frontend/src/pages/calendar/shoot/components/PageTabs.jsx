import { useEffect, useMemo, useState } from "react";
import { LuLayoutDashboard, LuCalendarDays, LuListChecks, LuScissors, LuCopy, LuDownload, LuImage, LuImages, LuFilm } from "react-icons/lu";
import { apiError, clientName, fmtDate, isoToKey, seriesRangeText, shootKey, shootTitle, timeRange } from "../shootUtils";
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

function Stat({ label, value, sub, tone }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-4">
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

  return (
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
  );
}

/* Shoot calendar overview */

function ShootOverviewTable({ shoots, today, onOpen }) {
  const rows = useMemo(() => [...shoots].sort((a, b) => shootKey(a).localeCompare(shootKey(b))), [shoots]);
  return (
    <section className="sc-card overflow-hidden">
      <SectionHead title="Shoot overview" note={`${rows.length} shoots`} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[0.8125rem]">
          <thead>
            <tr>
              <th className={`${TH} pl-5`}>Date</th>
              <th className={TH}>Client / Shoot</th>
              <th className={TH}>Lead</th>
              <th className={TH} style={{ width: "9rem" }}>Deliverables</th>
              <th className={`${TH} pr-5`}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="border-t">
                <td className="px-5 py-6 text-center sc-muted" colSpan={5}>
                  No shoots this month
                </td>
              </tr>
            )}
            {rows.map((shoot) => {
              const tasks = tasksOf(shoot);
              const done = tasks.filter((task) => task.done).length;
              const day = shootKey(shoot);
              const late = day < today && !DONE.includes(shoot.status) && shoot.status !== "Cancelled";
              return (
                <tr key={shoot._id} className={`${ROW} cursor-pointer`} style={{ borderColor: "var(--s-border)" }} onClick={() => onOpen?.(shoot)}>
                  <td className="whitespace-nowrap py-2.5 pl-5 pr-3">
                    <span className={`font-medium ${late ? "text-red-600" : "sc-strong"}`}>{seriesRangeText(shoot) || fmtDate(day, { weekday: true, year: false })}</span>
                    <span className="block text-[0.6875rem] sc-subtle">{timeRange(shoot.schedule) || "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="block sc-truncate font-medium sc-strong" style={{ maxWidth: "18rem" }}>{clientName(shoot)}</span>
                    <span className="block sc-truncate text-[0.6875rem] sc-subtle" style={{ maxWidth: "18rem" }}>{shootTitle(shoot)}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 sc-body">{shoot.assignedTo?.name || <span className="sc-muted">Unassigned</span>}</td>
                  <td className="px-3 py-2.5">
                    {tasks.length ? (
                      <div className="flex items-center gap-2">
                        <span className="w-9 text-[0.75rem] tabular-nums sc-subtle">
                          {done}/{tasks.length}
                        </span>
                        <Bar value={pct(done, tasks.length)} />
                      </div>
                    ) : (
                      <span className="sc-muted">—</span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 pr-5">
                    <StatusPill status={shoot.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
      editing: live.filter((shoot) => shoot.status === "Post Production").length,
      done,
      total,
    };
  }, [shoots]);

  if (loading && !shoots.length) {
    return <Skeleton className="h-24 w-full rounded-2xl" />;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
        <section className="sc-card grid grid-cols-2 divide-x divide-y md:grid-cols-4 md:divide-y-0" style={{ borderColor: "var(--s-border)" }}>
          <Stat label="Total shoots" value={stats.count} sub={periodLabel} />
          <Stat label="Completed" value={stats.completed} sub={`${pct(stats.completed, stats.count)}% of shoots`} />
          <Stat label="Deliverables" value={`${stats.done}/${stats.total}`} sub={`${stats.total - stats.done} pending`} />
          <Stat label="Editing pending" value={stats.editing} sub="Post production" />
        </section>
        <OverallStatusBoard shoots={shoots} today={today} periodLabel={periodLabel} />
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

  // One group per shoot (a continuous shoot's days are one group)
  const groups = useMemo(() => {
    const map = new Map();
    state.list.forEach((item) => {
      const gid = item.series || item.shoot;
      if (!map.has(gid)) map.set(gid, { id: gid, client: item.client?.companyName || "—", title: item.shootTitle, date: item.shootDate, status: item.shootStatus, items: [] });
      map.get(gid).items.push(item);
    });
    return [...map.values()]
      .map((group) => ({ ...group, edited: group.items.filter((item) => item.editDone).length }))
      .filter((group) => (filter === "open" ? group.edited < group.items.length : filter === "done" ? group.edited === group.items.length : true));
  }, [state.list, filter]);

  const total = state.list.length;
  const edited = state.list.filter((item) => item.editDone).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Completed deliverables" value={total} sub="ready for editing" tone="#4f46e5" />
        <Stat label="Edited" value={`${edited}/${total}`} sub={`${pct(edited, total)}% done`} tone="#059669" />
        <Stat label="Editing pending" value={total - edited} sub="not ticked yet" tone="#ea580c" />
      </div>

      <div className="sc-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <p className="sc-section-title">Editing tasks · all clients</p>
          <div className="sc-seg sc-seg-xs" role="group" aria-label="Editing filter">
            {[
              ["all", "All"],
              ["open", "Pending"],
              ["done", "All edited"],
            ].map(([value, label]) => (
              <button key={value} type="button" className={`sc-seg-btn ${filter === value ? "is-active" : ""}`} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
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
                  {group.items.map((item) => {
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
