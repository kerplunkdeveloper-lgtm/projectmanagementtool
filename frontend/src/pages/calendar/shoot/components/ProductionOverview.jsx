import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  LuCalendarDays,
  LuChevronLeft,
  LuChevronRight,
  LuCircleCheck,
  LuClapperboard,
  LuClock,
  LuVideo,
  LuPlus,
  LuTriangleAlert,
  LuX,
} from "react-icons/lu";
import { shootApi } from "../shootApi";
import {
  addDays,
  attentionItems,
  apiError,
  clientName,
  fmtDate,
  idOf,
  isCinematographer,
  isActiveUser,
  isSmmUser,
  isUnassigned,
  isUpcoming,
  minutesOf,
  parseKey,
  shootKey,
  shootWindow,
  teamOf,
  uniqueShoots,
  weekDays,
  WEEKDAYS_SHORT,
} from "../shootUtils";
import { ManagerView, ProductionSummary } from "./ManagerView";
import { AttentionPanel } from "./AttentionPanel";
import { MonthPicker } from "./MonthlyDeliverables";
import { Avatar, Skeleton } from "./ui";

/* Planner rules ------------------------------------------------------------
   Working day 9 AM – 6 PM with a fixed 1 – 2 PM lunch break. A cinematographer is "booked"
   while on a (non-cancelled) shoot as lead or crew; "tentative" = status Planning (client not
   confirmed yet); "unavailable" = they answered Unavailable on that shoot's availability request. */

const WORK_START = 9 * 60;
const WORK_END = 18 * 60;
const BREAK = [13 * 60, 14 * 60];
const WORK_PARTS = [
  [WORK_START, BREAK[0]],
  [BREAK[1], WORK_END],
];
const DONE = ["Shoot Completed", "Post Production", "Delivered", "Closed", "Completed"];
const SKIP = ["Cancelled", "Postponed"];

const h12 = (total) => {
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  return `${hours % 12 || 12}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""} ${hours >= 12 ? "PM" : "AM"}`;
};
const span = (from, to) => `${h12(from)} – ${h12(to)}`;
const hoursText = (total) => {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!minutes) return `${hours} h`;
  return hours ? `${hours} h ${minutes} m` : `${minutes} m`;
};
const sumIv = (list) => list.reduce((sum, [from, to]) => sum + (to - from), 0);

const mergeIv = (list) => {
  const sorted = [...list].filter(([from, to]) => to > from).sort((a, b) => a[0] - b[0]);
  const out = [];
  sorted.forEach(([from, to]) => {
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  });
  return out;
};

const subtractIv = (base, blockers) =>
  blockers.reduce(
    (parts, [x, y]) =>
      parts.flatMap(([p, q]) => {
        if (y <= p || x >= q) return [[p, q]];
        const out = [];
        if (x > p) out.push([p, x]);
        if (y < q) out.push([y, q]);
        return out;
      }),
    base,
  );

const overlaps = (a, b, from, to) => a < to && b > from;

const windowOf = (shoot) => {
  const win = shootWindow(shoot.schedule);
  if (!win) return null;
  return { from: win.start, to: Math.max(win.to, win.start + 30) };
};

const kindOf = (shoot, response) => (response === "Unavailable" ? "unavailable" : shoot.status === "Planning" ? "tentative" : "confirmed");

// userId -> bookings on one day
const bookingsFor = (shoots, day) => {
  const map = new Map();
  shoots.forEach((shoot) => {
    if (shootKey(shoot) !== day || SKIP.includes(shoot.status)) return;
    const win = windowOf(shoot);
    if (!win) return;
    teamOf(shoot).forEach((member) => {
      if (member.key === "smm") return;
      const id = idOf(member.user);
      if (!id) return;
      const list = map.get(id) || [];
      list.push({ shoot, ...win, kind: kindOf(shoot, member.response) });
      map.set(id, list);
    });
  });
  return map;
};

const dayLoad = (list = []) => {
  const busy = mergeIv(list.filter((item) => item.kind !== "unavailable").map((item) => [item.from, item.to]));
  const blocked = mergeIv(list.map((item) => [item.from, item.to]));
  const booked = sumIv(subtractIv(busy, [BREAK]).map(([a, b]) => [Math.max(a, WORK_START), Math.min(b, WORK_END)]).filter(([a, b]) => b > a));
  const free = subtractIv(WORK_PARTS, blocked);
  return { booked, free };
};

/* Shared bits --------------------------------------------------------------- */

const PERF = [
  ["Total shoots", "total", LuVideo, "#4338ca", "#eef2ff", "#c7d2fe"],
  ["Shoot Completed", "completed", LuCircleCheck, "#059669", "#ecfdf5", "#a7f3d0"],
  ["Client Confirmed", "confirmed", LuCircleCheck, "#ca8a04", "#fefce8", "#fde68a"],
  ["Shoot Pending", "pending", LuClock, "#dc2626", "#fef2f2", "#fecaca"],
];
const BAR = [
  ["Shoot Completed", "completed", "#059669"],
  ["Client Confirmed", "confirmed", "#eab308"],
  ["Shoot Pending", "pending", "#dc2626"],
];

function MonthlyPerformance({ kpis, loading, onCard, children }) {
  const total = kpis.total || 0;
  return (
    <section className="sc-card px-4 py-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[0.9375rem] font-semibold sc-strong">Monthly Shoot Performance</h3>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PERF.map(([label, key, Icon, tone]) => (
          <div
            key={key}
            className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 ${onCard ? "cursor-pointer transition-shadow hover:shadow-md" : ""}`}
            style={{ background: `color-mix(in srgb, ${tone} 11%, var(--s-card))`, borderColor: `color-mix(in srgb, ${tone} 32%, transparent)` }}
            role={onCard ? "button" : undefined}
            tabIndex={onCard ? 0 : undefined}
            title={onCard ? "View in Shoot overview" : undefined}
            onClick={onCard}
            onKeyDown={onCard ? (event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), onCard()) : undefined}
          >
            <Icon className="h-5 w-5 shrink-0" style={{ color: tone }} />
            <span className="min-w-0">
              <span className="block text-[0.75rem] font-medium" style={{ color: "var(--s-body)" }}>
                {label}
              </span>
              <span className="block text-[1.5rem] font-bold leading-tight tabular-nums" style={{ color: "var(--s-strong)" }}>
                {loading ? "–" : kpis[key]}
              </span>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <div className="flex h-6 min-w-[12rem] flex-1 overflow-hidden rounded-md" style={{ background: "var(--s-border)" }}>
          {BAR.map(([label, key, color]) =>
            kpis[key] ? (
              <div
                key={key}
                className="grid place-items-center text-[0.6875rem] font-bold text-white tabular-nums transition-[width] duration-500"
                style={{ width: `${(kpis[key] / total) * 100}%`, background: color, color: "#fff" }}
                title={`${label}: ${kpis[key]}`}
              >
                {kpis[key]}
              </div>
            ) : null,
          )}
        </div>
        <div className="flex flex-col gap-0.5 text-[0.6875rem] sc-body">
          {BAR.map(([label, key, color]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: color }} />
              {label}: <b>{kpis[key]}</b>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

const LEGEND = [
  ["is-free", "Available"],
  ["is-confirmed", "Confirmed shoot"],
  ["is-tentative", "Tentative shoot"],
  ["is-break", "Break / lunch"],
  ["is-unavailable", "Unavailable"],
];

/* Day timeline --------------------------------------------------------------- */

function DayTimeline({ rows, bookings, day, onOpen }) {
  const all = [...bookings.values()].flat();
  const start = Math.min(WORK_START, ...all.map((item) => Math.floor(item.from / 60) * 60));
  const end = Math.max(WORK_END + 60, ...all.map((item) => Math.ceil(item.to / 60) * 60));
  const total = end - start;
  const cols = total / 60;
  const pos = (from, to) => ({ left: `${((from - start) / total) * 100}%`, width: `${((to - from) / total) * 100}%` });
  return (
    <div className="sc-po-scroll">
      <div className="sc-po-tl" style={{ "--cols": cols }}>
        <div className="sc-po-tl-head">
          <span className="sc-po-tl-name">Cinematographer</span>
          <div className="sc-po-hours">
            {Array.from({ length: cols }, (_, index) => (
              <span key={index}>{h12(start + index * 60)}</span>
            ))}
          </div>
        </div>
        {rows.map((person) => {
          const list = [...(bookings.get(idOf(person)) || [])].sort((a, b) => a.from - b.from);
          const laneEnds = [];
          const placed = list.map((item) => {
            let lane = laneEnds.findIndex((endAt) => endAt <= item.from);
            if (lane < 0) lane = laneEnds.length;
            laneEnds[lane] = item.to;
            return { ...item, lane };
          });
          const lanes = Math.max(1, laneEnds.length);
          return (
            <div key={idOf(person)} className="sc-po-tl-row" style={{ minHeight: `${Math.max(2.75, lanes * 2.5)}rem` }}>
              <span className="sc-po-tl-name is-person" title={person.name}><Avatar user={person} size={1.5} /><span className="sc-truncate">{person.name}</span></span>
              <div className="sc-po-track">
                {BREAK[0] >= start && BREAK[1] <= end && (
                  <div className="sc-po-blk is-break" style={{ ...pos(BREAK[0], BREAK[1]), top: 0, height: "100%" }}>
                    <b>Lunch</b>
                    <span>{span(BREAK[0], BREAK[1])}</span>
                  </div>
                )}
                {placed.map((item, index) => (
                  <button
                    key={`${item.shoot._id}-${index}`}
                    type="button"
                    className={`sc-po-blk is-${item.kind}`}
                    style={{ ...pos(item.from, item.to), top: `${(item.lane / lanes) * 100}%`, height: `${100 / lanes}%` }}
                    title={`${clientName(item.shoot)} · ${span(item.from, item.to)} · ${item.shoot.status}`}
                    onClick={() => onOpen(item.shoot)}
                  >
                    <b>
                      {item.kind === "unavailable" ? "Unavailable" : clientName(item.shoot)}
                      {item.kind === "tentative" ? " (Tentative)" : ""}
                    </b>
                    <span>{span(item.from, item.to)}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {!rows.length && <p className="sc-po-empty">No cinematographers found</p>}
      </div>
      <span className="sr-only">{day}</span>
    </div>
  );
}

/* Week grid ------------------------------------------------------------------ */

function WeekGrid({ rows, shoots, days, today, onOpen, onDay }) {
  const byDay = useMemo(() => days.map((day) => bookingsFor(shoots, day)), [days, shoots]);
  return (
    <div className="sc-po-scroll">
      <div className="sc-po-wk">
        <div className="sc-po-wk-row is-head">
          <span className="sc-po-tl-name">Cinematographer</span>
          {days.map((day) => (
            <button key={day} type="button" className={`sc-po-wk-day ${day === today ? "is-today" : ""}`} onClick={() => onDay(day)} title="Open this day">
              {WEEKDAYS_SHORT[parseKey(day).getDay()]} {Number(day.slice(8))}
            </button>
          ))}
        </div>
        {rows.map((person) => (
          <div key={idOf(person)} className="sc-po-wk-row">
            <span className="sc-po-tl-name is-person" title={person.name}><Avatar user={person} size={1.5} /><span className="sc-truncate">{person.name}</span></span>
            {days.map((day, index) => {
              const list = (byDay[index].get(idOf(person)) || []).sort((a, b) => a.from - b.from);
              return (
                <div key={day} className={`sc-po-wk-cell ${list.length ? "" : "is-free"}`}>
                  {list.map((item, i) => (
                    <button key={`${item.shoot._id}-${i}`} type="button" className={`sc-po-chip is-${item.kind}`} onClick={() => onOpen(item.shoot)} title={`${clientName(item.shoot)} · ${span(item.from, item.to)}`}>
                      <b>{item.kind === "unavailable" ? "Unavailable" : clientName(item.shoot)}</b>
                      <span>{span(item.from, item.to)}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
        {!rows.length && <p className="sc-po-empty">No cinematographers found</p>}
      </div>
    </div>
  );
}

/* Workload ------------------------------------------------------------------- */

function Workload({ rows, bookings, title }) {
  return (
    <section className="sc-card overflow-hidden">
      <h3 className="m-0 px-4 py-3 text-[0.875rem] font-semibold sc-strong">{title}</h3>
      <div className="overflow-x-auto">
        <table className="sc-po-table">
          <thead>
            <tr>
              <th>Cinematographer</th>
              <th>Booked time</th>
              <th>Free time</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => {
              const list = bookings.get(idOf(person)) || [];
              const { booked, free } = dayLoad(list);
              const names = (kind) => [...new Set(list.filter((item) => item.kind === kind).map((item) => clientName(item.shoot)))];
              const unavailable = mergeIv(list.filter((item) => item.kind === "unavailable").map((item) => [item.from, item.to]));
              const summary = [
                names("confirmed").length ? `Shoot: ${names("confirmed").join(", ")}` : "",
                names("tentative").length ? `Tentative: ${names("tentative").join(", ")}` : "",
                unavailable.length ? `Unavailable: ${unavailable.map(([a, b]) => span(a, b)).join(", ")}` : "",
              ].filter(Boolean);
              const bookedRanges = mergeIv(list.filter((item) => item.kind !== "unavailable").map((item) => [item.from, item.to]));
              return (
                <tr key={idOf(person)}>
                  <td className="font-semibold sc-strong"><span className="inline-flex items-center gap-2"><Avatar user={person} size={1.5} />{person.name}</span></td>
                  <td>
                    {hoursText(booked)}
                    {booked > 0 && <span className="sc-subtle"> ({bookedRanges.map(([a, b]) => span(a, b)).join(", ")})</span>}
                  </td>
                  <td>
                    {hoursText(sumIv(free))}
                    {free.length > 0 && <span className="sc-subtle"> ({free.map(([a, b]) => span(a, b)).join(", ")})</span>}
                  </td>
                  <td>{summary.length ? summary.join(" · ") : "Available for assignment"}</td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="text-center sc-muted">
                  No cinematographers found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* Unassigned + assign --------------------------------------------------------- */

const DURATIONS = [60, 90, 120, 180, 240, 360, 480];

function AssignPanel({ shoot, people, shoots, onClose, onAssigned }) {
  const day = shootKey(shoot);
  const win = windowOf(shoot);
  const [duration, setDuration] = useState(win ? Math.max(30, win.to - win.from) : 120);
  const [pick, setPick] = useState("");
  const [saving, setSaving] = useState(false);
  const bookings = useMemo(() => bookingsFor(shoots.filter((item) => String(item._id) !== String(shoot._id)), day), [shoots, shoot._id, day]);
  const from = win ? win.from : WORK_START;
  const to = from + duration;

  const options = useMemo(() => {
    const rows = people.map((person) => {
      const list = bookings.get(idOf(person)) || [];
      const clash = list.some((item) => overlaps(item.from, item.to, from, to)) || overlaps(BREAK[0], BREAK[1], from, to);
      return { person, clash, load: dayLoad(list).booked };
    });
    const free = rows.filter((row) => !row.clash).sort((a, b) => a.load - b.load || a.person.name.localeCompare(b.person.name));
    return free.length ? { list: free.slice(0, 4), allBusy: false } : { list: rows.sort((a, b) => a.load - b.load), allBusy: true };
  }, [people, bookings, from, to]);

  const chosen = pick || idOf(options.list[0]?.person);
  const durations = [...new Set([...DURATIONS, duration])].sort((a, b) => a - b);

  const assign = async () => {
    if (!chosen) return;
    setSaving(true);
    try {
      const updated = await shootApi.update(shoot._id, { assignedTo: chosen });
      toast.success(`${clientName(shoot)} assigned`);
      onAssigned(updated);
      onClose();
    } catch (error) {
      toast.error(apiError(error, "Could not assign the shoot"));
      setSaving(false);
    }
  };

  return (
    <section className="sc-card sc-po-assign">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-[0.9375rem] font-semibold sc-strong">Assign {clientName(shoot)}</h3>
        <button type="button" className="sc-btn sc-btn-icon sc-btn-ghost" onClick={onClose} aria-label="Close">
          <LuX />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="sc-po-field">
          <span>Date</span>
          <div className="sc-input sc-input-sm flex items-center gap-2 opacity-90">
            <LuCalendarDays className="shrink-0 sc-subtle" />
            {fmtDate(day)}
          </div>
        </label>
        <label className="sc-po-field">
          <span>Duration</span>
          <select className="sc-input sc-input-sm" value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
            {durations.map((value) => (
              <option key={value} value={value}>
                {hoursText(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="sc-po-field">
        <span>{options.allBusy ? "Nobody is free in this slot" : "Recommended"}</span>
        <div className="flex flex-col gap-1.5">
          {options.list.map(({ person, clash, load }) => {
            const id = idOf(person);
            return (
              <label key={id} className={`sc-po-opt ${chosen === id ? "is-on" : ""}`}>
                <input type="radio" name="assign-pick" checked={chosen === id} onChange={() => setPick(id)} />
                <span className="font-medium sc-strong">{person.name}</span>
                <span className="sc-subtle">
                  · {span(from, to)}
                  {clash ? " · busy" : ""}
                </span>
                <span className="ml-auto text-[0.6875rem] sc-muted">{hoursText(load)} booked</span>
              </label>
            );
          })}
          {!options.list.length && <p className="m-0 text-[0.75rem] sc-subtle">No cinematographers available to assign.</p>}
        </div>
      </div>
      <p className="sc-po-warn">
        <LuTriangleAlert />
        Check travel and crew availability before confirming.
      </p>
      <p className="m-0 text-[0.6875rem] sc-muted">Assigning sets the lead cinematographer. To change the date or time use Reschedule.</p>
      <div className="flex justify-end gap-2">
        <button type="button" className="sc-btn sc-btn-sm" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={assign} disabled={saving || !chosen}>
          {saving ? "Assigning…" : "Assign"}
        </button>
      </div>
    </section>
  );
}

function UnassignedPanel({ list, canAssign, activeId, onAssign, onOpen }) {
  const label = (shoot) => {
    const time = minutesOf(shoot.schedule?.startTime);
    return `${clientName(shoot)} · ${fmtDate(shootKey(shoot), { year: false })} · ${time === null ? "time TBD" : h12(time)}`;
  };
  return (
    <section className="sc-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <h3 className="m-0 text-[0.9375rem] font-semibold sc-strong">Unassigned shoots</h3>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-emerald-700">{list.length} upcoming</span>
      </div>
      {!list.length && <p className="m-0 border-t px-4 py-5 text-center text-[0.75rem] sc-muted" style={{ borderColor: "var(--s-border)" }}>Every upcoming shoot has a lead</p>}
      {list.map((shoot) => (
        <div key={shoot._id} className={`sc-po-un ${activeId === String(shoot._id) ? "is-on" : ""}`}>
          <button type="button" className="sc-po-un-name" onClick={() => onOpen(shoot)} title="Open shoot">
            <LuClapperboard />
            <span className="sc-truncate">{label(shoot)}</span>
          </button>
          {canAssign && (
            <button type="button" className="sc-btn sc-btn-primary sc-btn-sm shrink-0" onClick={() => onAssign(shoot)}>
              Assign shoot
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

/* Page ------------------------------------------------------------------------ */

export function ProductionOverview({ shoots, people, cursor, today, loading, canCreate, canAssign, onCursor, onCreate, onOpen, onAssigned }) {
  const [mode, setMode] = useState("day");
  const [tab, setTab] = useState(() => (typeof localStorage !== "undefined" && localStorage.getItem("shoot-overview-tab") === "planner" ? "planner" : "manager"));
  const changeTab = (value) => {
    setTab(value);
    try {
      localStorage.setItem("shoot-overview-tab", value);
    } catch {
      /* storage unavailable */
    }
  };
  const [assigning, setAssigning] = useState(null);

  const scoped = shoots;

  const month = cursor.slice(0, 7);
  const kpis = useMemo(() => {
    const live = uniqueShoots(scoped.filter((shoot) => shootKey(shoot).slice(0, 7) === month)).filter((shoot) => shoot.status !== "Cancelled");
    return {
      total: live.length,
      completed: live.filter((shoot) => DONE.includes(shoot.status)).length,
      confirmed: live.filter((shoot) => shoot.status === "Confirmed").length,
      pending: live.filter((shoot) => ["Planning", "Postponed", "Reshoot Required"].includes(shoot.status)).length,
    };
  }, [scoped, month]);

  const attention = useMemo(() => attentionItems(scoped, today), [scoped, today]);

  const unassigned = useMemo(
    () =>
      uniqueShoots(scoped.filter((shoot) => isUnassigned(shoot) && isUpcoming(shoot, today))).sort(
        (a, b) => shootKey(a).localeCompare(shootKey(b)) || (minutesOf(a.schedule?.startTime) ?? 0) - (minutesOf(b.schedule?.startTime) ?? 0),
      ),
    [scoped, today],
  );

  // Cinematographers = the people directory plus anyone already leading/crewing a visible shoot.
  const cinematographers = useMemo(() => {
    const map = new Map();
    people.filter((user) => isCinematographer(user) && isActiveUser(user) && !isSmmUser(user)).forEach((user) => map.set(idOf(user), user));
    return map;
  }, [people]);

  const days = useMemo(() => weekDays(cursor), [cursor]);
  const bookings = useMemo(() => bookingsFor(scoped, cursor), [scoped, cursor]);

  const rows = useMemo(() => {
    const map = new Map(cinematographers);
    const wanted = mode === "week" ? days : [cursor];
    scoped.forEach((shoot) => {
      if (!wanted.includes(shootKey(shoot)) || SKIP.includes(shoot.status)) return;
      teamOf(shoot).forEach((member) => {
        const id = idOf(member.user);
        if (member.key !== "smm" && id && !map.has(id) && typeof member.user === "object" && !isSmmUser(member.user) && isCinematographer(member.user)) map.set(id, member.user);
      });
    });
    return [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [cinematographers, scoped, cursor, days, mode]);

  const goto = (key) => onCursor(key);
  const step = (direction) => goto(addDays(cursor, direction * (mode === "week" ? 7 : 1)));
  const pickMonth = (value) => goto(value === today.slice(0, 7) ? today : `${value}-01`);
  const first = loading && !shoots.length;
  const monthShoots = useMemo(() => uniqueShoots(scoped.filter((shoot) => shootKey(shoot).slice(0, 7) === month)), [scoped, month]);

  if (first) return <Skeleton className="h-40 w-full rounded-2xl" />;

  const dayTitle = cursor === today ? "Workload today" : `Workload · ${fmtDate(cursor, { weekday: true })}`;
  return (
    <div className="sc-po flex min-w-0 flex-col gap-4">
      <div className="sc-po-tabs" role="tablist" aria-label="Dashboard view">
        {[
          ["manager", "Manager View"],
          ["planner", "Cinematographer Planner"],
        ].map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className={`sc-po-tab ${tab === value ? "is-on" : ""}`} onClick={() => changeTab(value)}>
            {label}
          </button>
        ))}
      </div>

      <MonthlyPerformance kpis={kpis} loading={loading && !shoots.length} onCard={tab === "manager" ? () => document.getElementById("sc-shoot-overview")?.scrollIntoView({ behavior: "smooth", block: "start" }) : undefined}>
        <MonthPicker value={month} onChange={pickMonth} />
        {canCreate && (
          <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={onCreate}>
            <LuPlus />
            Schedule shoot
          </button>
        )}
      </MonthlyPerformance>

      {tab === "manager" && (
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-4">
            <ProductionSummary shoots={scoped} month={month} loading={loading && !shoots.length} />
          </div>
          <AttentionPanel
            items={attention}
            unassignedCount={unassigned.length}
            active={false}
            onUnassigned={() => changeTab("planner")}
            onOpen={onOpen}
            loading={loading && !shoots.length}
          />
        </div>
      )}
      {tab === "manager" && <ManagerView shoots={monthShoots} today={today} onOpen={onOpen} />}

      {tab === "planner" && (
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="sc-card overflow-hidden">
            <div className="px-4 pt-3">
              <h3 className="m-0 text-[0.9375rem] font-semibold sc-strong">Cinematographer planner</h3>
              <p className="m-0 mt-0.5 text-[0.75rem] sc-subtle">Availability includes shoots, lunch break and each person&apos;s Available / Unavailable replies</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <button type="button" className="sc-btn sc-btn-icon" onClick={() => step(-1)} aria-label="Previous">
                <LuChevronLeft />
              </button>
              <input type="date" className="sc-input sc-input-sm" style={{ width: "auto" }} value={cursor} onChange={(event) => event.target.value && goto(event.target.value)} aria-label="Planner date" />
              <button type="button" className="sc-btn sc-btn-icon" onClick={() => step(1)} aria-label="Next">
                <LuChevronRight />
              </button>
              <button type="button" className="sc-btn sc-btn-sm" onClick={() => goto(today)} disabled={cursor === today}>
                Today
              </button>
              <div className="sc-seg sc-seg-xs" role="group" aria-label="Planner view">
                {[
                  ["day", "Day"],
                  ["week", "Week"],
                ].map(([value, label]) => (
                  <button key={value} type="button" className={`sc-seg-btn ${mode === value ? "is-active" : ""}`} onClick={() => setMode(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="sc-po-legend">
              {LEGEND.map(([cls, label]) => (
                <span key={cls}>
                  <i className={cls} />
                  {label}
                </span>
              ))}
            </div>
            {mode === "day" ? (
              <DayTimeline rows={rows} bookings={bookings} day={cursor} onOpen={onOpen} />
            ) : (
              <WeekGrid rows={rows} shoots={scoped} days={days} today={today} onOpen={onOpen} onDay={(key) => { goto(key); setMode("day"); }} />
            )}
          </section>

          <Workload rows={rows} bookings={bookings} title={dayTitle} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <UnassignedPanel list={unassigned} canAssign={canAssign} activeId={assigning ? String(assigning._id) : ""} onAssign={setAssigning} onOpen={onOpen} />
          {assigning && (
            <AssignPanel
              key={assigning._id}
              shoot={assigning}
              people={rows}
              shoots={scoped}
              onClose={() => setAssigning(null)}
              onAssigned={onAssigned}
            />
          )}
        </div>
      </div>
      )}
    </div>
  );
}
