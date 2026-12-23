import { useMemo, useState } from "react";
import { StatusPill } from "./ui";
import { LuClock, LuCircleCheck, LuFilm, LuLayers, LuScissors, LuVideo } from "react-icons/lu";
import { clientName, seriesRange, shootKey, shootTitle } from "../shootUtils";

const DONE = ["Shoot Completed", "Post Production", "Delivered", "Closed"];

const SectionHead = ({ title, note, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
    <div className="flex items-baseline gap-2">
      <h3 className="m-0 text-[0.875rem] font-semibold sc-strong">{title}</h3>
      {note && <span className="text-[0.75rem] sc-subtle">{note}</span>}
    </div>
    {children}
  </div>
);


/* Shoot calendar overview */

const BOARD = [
  { key: "all", label: "Total Shoots", color: "#4338ca", soft: "#eef2ff", line: "#c7d2fe", statuses: null },
  { key: "completed", label: "Shoot Completed", color: "#059669", soft: "#ecfdf5", line: "#a7f3d0", statuses: ["Shoot Completed", "Post Production", "Closed", "Delivered"] },
  { key: "scheduled", label: "Client Confirmed", color: "#ca8a04", soft: "#fefce8", line: "#fde68a", statuses: ["Confirmed"] },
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
    <section id="sc-shoot-overview" className="sc-card overflow-hidden" style={{ scrollMarginTop: "0.75rem" }}>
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
      <div className="grid grid-cols-1 gap-4 px-5 pb-5 md:grid-cols-2 2xl:grid-cols-4">
        {BOARD.map((col) => {
          const items = col.statuses ? rows.filter((shoot) => col.statuses.includes(shoot.status)) : rows.filter((shoot) => shoot.status !== "Cancelled");
          return (
            <div key={col.key} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border" style={{ borderColor: `color-mix(in srgb, ${col.color} 35%, transparent)`, background: "var(--s-card)" }}>
              <div className="flex items-center justify-between px-4 py-3" style={{ background: `color-mix(in srgb, ${col.color} 12%, var(--s-card))`, borderBottom: `1px solid color-mix(in srgb, ${col.color} 30%, transparent)` }}>
                <span className="inline-flex items-center gap-2 text-[0.9375rem] font-semibold" style={{ color: col.color }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: col.color }} />
                  {col.label}
                </span>
                <span className="rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold tabular-nums text-white" style={{ background: col.color }}>
                  {items.length}
                </span>
              </div>
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-[0.8125rem] sc-muted" style={{ height: "28rem" }}>{filtered ? "No match" : "No shoots"}</p>
              ) : (
                <div className="flex flex-col overflow-y-auto" style={{ height: "28rem" }}>
                  {items.map((shoot) => {
                    const late = shootKey(shoot) < today && !DONE.includes(shoot.status) && shoot.status !== "Cancelled";
                    return (
                      <button
                        key={shoot._id}
                        type="button"
                        title={`${clientName(shoot)} · ${shootTitle(shoot)} · ${shoot.status}`}
                        onClick={() => onOpen?.(shoot)}
                        className="flex w-full items-center justify-between gap-3 border-b px-4 py-2.5 text-left transition-colors last:border-b-0 hover:bg-[var(--s-hover)]"
                        style={{ borderColor: "var(--s-border)" }}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[0.8125rem] font-medium sc-strong">{clientName(shoot)}</span>
                          {col.key === "all" ? (
                            <span className="mt-0.5 flex items-center gap-1.5">
                              <StatusPill status={shoot.status} />
                              {shoot.assignedTo?.name && <span className="truncate text-[0.6875rem] sc-subtle">{shoot.assignedTo.name}</span>}
                            </span>
                          ) : (
                            shoot.assignedTo?.name && <span className="block truncate text-[0.6875rem] sc-subtle">{shoot.assignedTo.name}</span>
                          )}
                        </span>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold tabular-nums"
                          style={late ? { background: "color-mix(in srgb, #ef4444 14%, var(--s-card))", color: "#ef4444" } : { background: `color-mix(in srgb, ${col.color} 14%, var(--s-card))`, color: col.color }}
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


export function ManagerView({ shoots, today, onOpen }) {
  return (
    <>
      <ShootOverviewTable shoots={shoots} today={today} onOpen={onOpen} />
    </>
  );
}

/* Content production + post-production ------------------------------------- */

const TASKS = (shoot) => [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])];

const CATS = ["Photos", "Carousel", "Reels"];

// Same rule as "All Month Deliverables": an item counts in its shoot's month, or, if it was not
// captured and was carried forward, in the month it was carried to.
const productionStats = (shoots, month) => {
  let planned = 0;
  let captured = 0;
  let unedited = 0;
  shoots.forEach((shoot) => {
    const shootMonth = shootKey(shoot).slice(0, 7);
    TASKS(shoot).forEach((task) => {
      if (!CATS.includes(task.category)) return;
      if ((!task.done && task.carriedTo ? task.carriedTo : shootMonth) !== month) return;
      planned += 1;
      if (task.done) {
        captured += 1;
        if (!task.editDone) unedited += 1;
      }
    });
  });
  const inMonth = shoots.filter((shoot) => shootKey(shoot).slice(0, 7) === month && shoot.status !== "Cancelled");
  return {
    planned,
    captured,
    pending: planned - captured,
    awaiting: inMonth.filter((shoot) => shoot.status === "Post Production").length,
    unedited,
    delivered: inMonth.filter((shoot) => ["Delivered", "Closed"].includes(shoot.status)).length,
  };
};

function MiniCard({ icon: Icon, label, value, tone }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5" style={{ background: `color-mix(in srgb, ${tone} 11%, var(--s-card))`, borderColor: `color-mix(in srgb, ${tone} 32%, transparent)` }}>
      <Icon className="h-5 w-5 shrink-0" style={{ color: tone }} />
      <span className="min-w-0">
        <span className="block truncate text-[0.75rem] font-medium" style={{ color: "var(--s-body)" }}>
          {label}
        </span>
        <span className="block text-[1.5rem] font-bold leading-tight tabular-nums" style={{ color: "var(--s-strong)" }}>
          {value}
        </span>
      </span>
    </div>
  );
}

export function ProductionSummary({ shoots, month, loading }) {
  const stats = useMemo(() => productionStats(shoots, month), [shoots, month]);
  const v = (value) => (loading ? "–" : value);
  const done = stats.planned ? (stats.captured / stats.planned) * 100 : 0;
  return (
    <>
      <section className="sc-card px-4 py-3">
        <h3 className="m-0 mb-3 text-[0.9375rem] font-semibold sc-strong">Content production</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MiniCard icon={LuLayers} label="Planned deliverables" value={v(stats.planned)} tone="#059669" bg="#ecfdf5" line="#a7f3d0" />
          <MiniCard icon={LuVideo} label="Captured" value={v(stats.captured)} tone="#059669" bg="#ecfdf5" line="#a7f3d0" />
          <MiniCard icon={LuClock} label="Capture pending" value={v(stats.pending)} tone="#d97706" bg="#fffbeb" line="#fde68a" />
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full" style={{ background: "var(--s-border)" }}>
          <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${done}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[0.6875rem] sc-subtle">
          <span>Captured: {v(stats.captured)}</span>
          <span>Pending: {v(stats.pending)}</span>
        </div>
      </section>
      <section className="sc-card px-4 py-3">
        <h3 className="m-0 mb-3 text-[0.9375rem] font-semibold sc-strong">Post-production</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MiniCard icon={LuScissors} label="Shoots awaiting editing" value={v(stats.awaiting)} tone="#059669" bg="#ecfdf5" line="#a7f3d0" />
          <MiniCard icon={LuFilm} label="Items marked unedited" value={v(stats.unedited)} tone="#059669" bg="#ecfdf5" line="#a7f3d0" />
          <MiniCard icon={LuCircleCheck} label="Shoots marked delivered" value={v(stats.delivered)} tone="#059669" bg="#ecfdf5" line="#a7f3d0" />
        </div>
      </section>
    </>
  );
}
