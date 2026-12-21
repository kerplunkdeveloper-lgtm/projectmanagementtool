import React, { useMemo, useState } from "react";
import {
  LuArrowDown,
  LuArrowUp,
  LuArrowUpDown,
  LuCalendarSearch,
  LuTriangleAlert,
  LuCalendarClock,
  LuBeer,
  LuClapperboard,
  LuCheck,
  LuImage,
  LuImages,
  LuFilm,
  LuListChecks,
} from "react-icons/lu";
import { ALL_STATUSES, CONFIRMATION_TONES, SHOOT_TYPE_ICONS, statusTone } from "../shootConfig";
import {
  clientName,
  clientOf,
  compareShoots,
  dayOfMonth,
  fmtDate,
  groupByDay,
  monthLabel,
  relativeDay,
  shootCode,
  shootKey,
  shootTitle,
  teamOf,
  timeRange,
  weekdayOf,
  fmtTime,
  seriesRange,
} from "../shootUtils";
import { ShootCard } from "./ShootCard";
import { SelectionContext, selClass } from "./selection";
import { Avatar, AvatarStack, ClientMark, EmptyState, Pill, Skeleton, StatusPill } from "./ui";

const PAGE = 60;

function LoadingCards({ count = 4 }) {
  return (
    <div className="flex flex-col gap-2.5" aria-busy="true" aria-label="Loading shoots">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="sc-card p-4 flex flex-col gap-3" style={{ opacity: 1 - index * 0.12 }}>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-7 w-7 sc-skel-round shrink-0" />
            <Skeleton className="h-3.5 w-1/4" />
            <Skeleton className="h-5 w-24 sc-skel-round ml-auto" />
          </div>
          <Skeleton className="h-4 w-2/3" />
          <div className="flex gap-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

function LoadingTable({ rows = 6 }) {
  return (
    <div className="sc-card overflow-hidden" aria-busy="true" aria-label="Loading shoots">
      <Skeleton className="h-9 w-full" style={{ borderRadius: 0 }} />
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3 border-t" style={{ borderColor: "var(--s-border)", opacity: 1 - index * 0.1 }}>
          <Skeleton className="h-7 w-7 sc-skel-round shrink-0" />
          <div className="flex flex-col gap-1.5 w-1/4">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-3.5 w-24 hidden sm:block" />
          <Skeleton className="h-3.5 w-16 hidden md:block" />
          <Skeleton className="h-3.5 w-28 hidden md:block" />
          <Skeleton className="h-5 w-24 sc-skel-round ml-auto" />
        </div>
      ))}
    </div>
  );
}

function NoResults({ filtered }) {
  return (
    <div className="sc-card">
      <EmptyState
        icon={LuCalendarSearch}
        title={filtered ? "No shoots match these filters" : "No shoots in this period"}
        text={filtered ? "Try clearing a filter or widening the date range." : "Change the date range to see other shoots."}
      />
    </div>
  );
}

/* Agenda ------------------------------------------------------------------ */

export function AgendaView({ shoots, conflicts, today, onOpen, loading, filtered }) {
  const groups = useMemo(() => {
    const map = groupByDay(shoots);
    return [...map.keys()].sort().map((day) => ({ day, shoots: map.get(day) }));
  }, [shoots]);

  if (loading && !shoots.length) return <LoadingCards />;
  if (!groups.length) return <NoResults filtered={filtered} />;

  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ day, shoots: list }, index) => {
        const month = day.slice(0, 7);
        const prevMonth = index > 0 ? groups[index - 1].day.slice(0, 7) : "";
        const showMonth = month !== prevMonth;
        const rel = relativeDay(day, today);
        return (
          <React.Fragment key={day}>
            {showMonth && groups.length > 1 && (
              <div className="flex items-center gap-3">
                <span className="sc-eyebrow">{monthLabel(day)}</span>
                <hr className="sc-divider flex-1" />
              </div>
            )}
            <section className="sc-agenda-day">
              <div className="sc-agenda-date">
                <span className="sc-agenda-daynum" style={day === today ? { color: "var(--s-accent-text)" } : undefined}>
                  {dayOfMonth(day)}
                </span>
                <span className="sc-agenda-dayname">
                  {weekdayOf(day)} · {fmtDate(day, { year: false }).split(" ")[1]}
                </span>
                {rel && <span className="sc-agenda-rel">{rel}</span>}
              </div>
              <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
                {list.map((shoot) => (
                  <ShootCard key={shoot._id} shoot={shoot} onOpen={onOpen} conflicts={conflicts.get(shoot._id)} today={today} />
                ))}
              </div>
            </section>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/* Table ------------------------------------------------------------------- */

const SORTERS = {
  date: compareShoots,
  client: (a, b) => clientName(a).localeCompare(clientName(b)) || compareShoots(a, b),
  status: (a, b) => ALL_STATUSES.indexOf(a.status) - ALL_STATUSES.indexOf(b.status) || compareShoots(a, b),
  type: (a, b) => String(a.shootType).localeCompare(String(b.shootType)) || compareShoots(a, b),
};

function SortHeader({ label, column, sort, onSort }) {
  const active = sort.key === column;
  const Icon = !active ? LuArrowUpDown : sort.dir === "asc" ? LuArrowUp : LuArrowDown;
  return (
    <button type="button" className="sc-th-sort" onClick={() => onSort(column)} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      {label}
      <Icon style={{ opacity: active ? 1 : 0.45 }} />
    </button>
  );
}

export function TableView({ shoots, conflicts, today, onOpen, loading, compact, filtered }) {
  const sel = React.useContext(SelectionContext);
  const [sort, setSort] = useState({ key: "date", dir: "asc" });
  const [limit, setLimit] = useState(PAGE);

  const sorted = useMemo(() => {
    const list = [...shoots].sort(SORTERS[sort.key] || compareShoots);
    return sort.dir === "desc" ? list.reverse() : list;
  }, [shoots, sort]);

  const onSort = (key) =>
    setSort((current) => (current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  if (loading && !shoots.length) return <LoadingTable />;
  if (!shoots.length) return <NoResults filtered={filtered} />;

  const visible = sorted.slice(0, limit);
  const more = sorted.length - visible.length;
  const showMore = more > 0 && (
    <div className="flex justify-center pt-3">
      <button type="button" className="sc-btn" onClick={() => setLimit((value) => value + PAGE)}>
        Show {Math.min(more, PAGE)} more
      </button>
    </div>
  );

  if (compact) {
    return (
      <div className="flex flex-col gap-2.5">
        {visible.map((shoot) => (
          <ShootCard key={shoot._id} shoot={shoot} onOpen={onOpen} conflicts={conflicts.get(shoot._id)} today={today} showDate />
        ))}
        {showMore}
      </div>
    );
  }

  return (
    <div className="sc-card overflow-hidden">
      <div className="sc-table-wrap">
        <table className="sc-table">
          <thead>
            <tr>
              <th style={{ minWidth: "16rem" }}>
                <SortHeader label="Shoot" column="client" sort={sort} onSort={onSort} />
              </th>
              <th>
                <SortHeader label="Date & time" column="date" sort={sort} onSort={onSort} />
              </th>
              <th>
                <SortHeader label="Type" column="type" sort={sort} onSort={onSort} />
              </th>
              <th>Location</th>
              <th>Production team</th>
              <th>SMM</th>
              <th>
                <SortHeader label="Status" column="status" sort={sort} onSort={onSort} />
              </th>
              <th>Client</th>
              <th className="sc-num">Planned</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((shoot) => {
              const day = shootKey(shoot);
              const TypeIcon = SHOOT_TYPE_ICONS[shoot.shootType] || SHOOT_TYPE_ICONS.Other;
              const crew = teamOf(shoot).filter((member) => member.key.startsWith("crew-")).map((member) => member.user);
              const clash = conflicts.get(shoot._id);
              const confirmation = shoot.clientConfirmation?.status || "Pending";
              const rel = relativeDay(day, today);
              return (
                <tr key={shoot._id} className={selClass(sel, shoot)} data-shoot-id={shoot._id} onClick={() => onOpen(shoot)} style={{ "--tone": statusTone(shoot.status) }}>
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClientMark client={clientOf(shoot)} size={1.75} />
                      <div className="min-w-0">
                        <p className="sc-strong font-semibold sc-truncate" style={{ maxWidth: "18rem" }}>
                          {shootTitle(shoot)}
                        </p>
                        <p className="sc-subtle text-[0.75rem] sc-truncate" style={{ maxWidth: "18rem" }}>
                          {clientName(shoot)} · <span className="sc-mono">{shootCode(shoot)}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap">
                    <p className="sc-strong font-semibold">
                      {fmtDate(day, { weekday: true, year: false })}
                      {rel && <span className="sc-accent-text text-[0.6875rem] font-bold ml-1.5">{rel}</span>}
                    </p>
                    <p className="sc-subtle text-[0.75rem]">{timeRange(shoot.schedule) || "—"}</p>
                  </td>
                  <td className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <TypeIcon className="h-3.5 w-3.5 sc-subtle" />
                      {shoot.shootType}
                      {shoot.pubShoot ? (
                        <span className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.625rem] font-bold" style={{ background: "#FEF3C7", color: "#B45309", borderColor: "#FCD34D" }} title="Pub shoot">
                          <LuBeer className="h-3 w-3" /> Pub
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.625rem] font-bold" style={{ background: "#E0F2FE", color: "#0369A1", borderColor: "#7DD3FC" }} title="Normal shoot">
                          <LuClapperboard className="h-3 w-3" /> Normal
                        </span>
                      )}
                    </span>
                  </td>
                  <td>
                    <span className="block sc-truncate" style={{ maxWidth: "12rem" }} title={shoot.location}>
                      {shoot.location || <span className="sc-muted">—</span>}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {shoot.assignedTo ? (
                        <>
                          <Avatar user={shoot.assignedTo} size={1.5} />
                          <span className="sc-truncate" style={{ maxWidth: "8rem" }}>
                            {shoot.assignedTo.name}
                          </span>
                        </>
                      ) : (
                        <span className="sc-muted">Unassigned</span>
                      )}
                      {crew.length > 0 && <AvatarStack users={crew} max={3} size={1.375} />}
                    </div>
                  </td>
                  <td>
                    {shoot.smm ? (
                      <span className="inline-flex items-center gap-2">
                        <Avatar user={shoot.smm} size={1.5} />
                        <span className="sc-truncate" style={{ maxWidth: "8rem" }}>
                          {shoot.smm.name}
                        </span>
                      </span>
                    ) : (
                      <span className="sc-muted">—</span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <StatusPill status={shoot.status} />
                      {clash && <LuTriangleAlert className="h-3.5 w-3.5" style={{ color: "var(--s-warning)" }} title="Team clash" />}
                      {shoot.rescheduleCount > 0 && (
                        <LuCalendarClock className="h-3.5 w-3.5" style={{ color: "#f97316" }} title={`Rescheduled ${shoot.rescheduleCount}×`} />
                      )}
                    </div>
                  </td>
                  <td>
                    <Pill tone={CONFIRMATION_TONES[confirmation]} dot>
                      {confirmation}
                    </Pill>
                  </td>
                  <td className="sc-num whitespace-nowrap">
                    <span className="sc-strong font-semibold">{shoot.plannedReels || 0}</span>
                    <span className="sc-subtle text-[0.75rem]"> reels · </span>
                    <span className="sc-strong font-semibold">{shoot.plannedPhotos || 0}</span>
                    <span className="sc-subtle text-[0.75rem]"> photos</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showMore && <div className="border-t pb-3" style={{ borderColor: "var(--s-border)" }}>{showMore}</div>}
    </div>
  );
}

/* Deliverables table view ------------------------------------------------ */

const CATEGORY_COLS = [
  { key: "Photos", label: "Photos", icon: LuImage, tone: "#059669", soft: "rgba(16,185,129,0.12)" },
  { key: "Carousel", label: "Carousel", icon: LuImages, tone: "#0284c7", soft: "rgba(14,165,233,0.12)" },
  { key: "Reels", label: "Reels", icon: LuFilm, tone: "#7c3aed", soft: "rgba(139,92,246,0.12)" },
];

const monthLabelOf = (key) => new Date(`${key}-01T00:00:00`).toLocaleString(undefined, { month: "short", year: "numeric" });

// Per shoot: regular Photos / Carousel / Reels (with names), extras and what is carried forward.
const summarizeShoot = (shoot) => {
  const all = [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])];
  const regular = Object.fromEntries(CATEGORY_COLS.map((col) => [col.key, { done: 0, total: 0, names: [] }]));
  const extras = [];
  all.forEach((item) => {
    const bucket = !item.extra && regular[item.category];
    if (bucket) {
      bucket.total += 1;
      if (item.done) bucket.done += 1;
      bucket.names.push({ text: item.text, done: Boolean(item.done), carriedTo: !item.done ? item.carriedTo || "" : "" });
    }
    const carried = !item.done && item.carriedTo;
    if (item.extra || carried) extras.push({ category: item.category, text: item.text, done: item.done, extra: Boolean(item.extra), carriedTo: carried ? item.carriedTo : "" });
  });
  return { regular, extras };
};

const pctOf = (done, total) => (total ? Math.round((done / total) * 100) : 0);

function ItemChip({ item }) {
  const base = "inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.75rem] font-medium leading-snug";
  if (item.done) {
    return (
      <span className={`${base} border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300`}>
        <LuCheck className="h-3 w-3 shrink-0" strokeWidth={3} />
        <span className="truncate">{item.text}</span>
      </span>
    );
  }
  if (item.carriedTo) {
    return (
      <span className={`${base} border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300`} title={`Carried to ${monthLabelOf(item.carriedTo)}`}>
        <span className="truncate">{item.text}</span>
        <span className="shrink-0 font-bold">→ {monthLabelOf(item.carriedTo)}</span>
      </span>
    );
  }
  return (
    <span className={`${base} border-dashed sc-body`} style={{ borderColor: "var(--s-border-strong)" }}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
      <span className="truncate">{item.text}</span>
    </span>
  );
}

function CategoryCell({ value, col }) {
  if (!value.total) return <span className="sc-muted">—</span>;
  const allDone = value.done === value.total;
  const tone = allDone ? "#059669" : col.tone;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="rounded-md px-1.5 py-0.5 text-[0.8125rem] font-black tabular-nums" style={{ background: allDone ? "rgba(16,185,129,0.15)" : col.soft, color: tone }}>
          {value.done}/{value.total}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/5 dark:bg-white/10" style={{ minWidth: "3rem" }}>
          <div className="h-full rounded-full transition-all" style={{ width: `${pctOf(value.done, value.total)}%`, background: tone }} />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {value.names.map((item, index) => (
          <ItemChip key={index} item={item} />
        ))}
      </div>
    </div>
  );
}

export function DeliverablesTableView({ shoots: allShoots, loading }) {
  const sel = React.useContext(SelectionContext);
  const [dateAsc, setDateAsc] = useState(true);
  const [clientFilter, setClientFilter] = useState("");
  const [leadFilter, setLeadFilter] = useState("");

  const clientOptions = useMemo(() => {
    const map = new Map();
    allShoots.forEach((shoot) => {
      const id = String(clientOf(shoot)?._id || "");
      if (id) map.set(id, clientName(shoot));
    });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [allShoots]);
  const leadOptions = useMemo(() => {
    const map = new Map();
    allShoots.forEach((shoot) => {
      if (shoot.assignedTo?._id) map.set(String(shoot.assignedTo._id), shoot.assignedTo.name || "Unnamed");
    });
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [allShoots]);
  const shoots = useMemo(
    () =>
      allShoots.filter(
        (shoot) =>
          (!clientFilter || String(clientOf(shoot)?._id || "") === clientFilter) &&
          (!leadFilter || String(shoot.assignedTo?._id || "") === leadFilter),
      ),
    [allShoots, clientFilter, leadFilter],
  );

  // A continuous (multi-day) shoot is one row: deliverables of every day are added together.
  const merged = useMemo(() => {
    const groups = new Map();
    shoots.forEach((shoot) => {
      const key = shoot.seriesId ? `s-${shoot.seriesId}` : `o-${shoot._id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(shoot);
    });
    return [...groups.values()].map((days) => {
      if (days.length === 1) return days[0];
      const ordered = [...days].sort((x, y) => shootKey(x).localeCompare(shootKey(y)));
      return {
        ...ordered[0],
        commitmentTasks: ordered.flatMap((day) => day.commitmentTasks || []),
        nonCommitmentTasks: ordered.flatMap((day) => day.nonCommitmentTasks || []),
      };
    });
  }, [shoots]);

  const rows = useMemo(
    () =>
      merged
        .map((shoot) => ({ shoot, ...summarizeShoot(shoot) }))
        .sort((a, b) => {
          const cmp = `${shootKey(a.shoot)} ${a.shoot.schedule?.startTime || ""}`.localeCompare(`${shootKey(b.shoot)} ${b.shoot.schedule?.startTime || ""}`);
          return dateAsc ? cmp : -cmp;
        }),
    [merged, dateAsc],
  );

  if (loading && !allShoots.length) {
    return (
      <div className="sc-card p-4 flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (!allShoots.length) {
    return (
      <div className="sc-card">
        <EmptyState icon={LuListChecks} title="No shoots yet" text="Scheduled shoots and their deliverables will appear here." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="sc-card flex flex-wrap items-center gap-2.5 p-3">
        <select className="sc-input sc-input-sm" style={{ minWidth: "12rem", width: "auto" }} value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} aria-label="Filter by client">
          <option value="">All clients</option>
          {clientOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select className="sc-input sc-input-sm" style={{ minWidth: "12rem", width: "auto" }} value={leadFilter} onChange={(event) => setLeadFilter(event.target.value)} aria-label="Filter by lead cinematographer">
          <option value="">All lead cinematographers</option>
          {leadOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {(clientFilter || leadFilter) && (
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={() => { setClientFilter(""); setLeadFilter(""); }}>
            Clear
          </button>
        )}
        <span className="ml-auto text-[0.75rem] sc-subtle">{rows.length} shoot{rows.length === 1 ? "" : "s"}</span>
      </div>

      <div className="sc-card overflow-hidden">
        <div className="sc-table-wrap sc-deliv">
          <table className="sc-table sc-table-plain">
            <thead>
              <tr>
                <th style={{ minWidth: "14rem" }}>Shoot / Client</th>
                <th>
                  <button type="button" className="sc-sort" onClick={() => setDateAsc((v) => !v)}>
                    Start / End
                    {dateAsc ? <LuArrowUp className="h-3.5 w-3.5" /> : <LuArrowDown className="h-3.5 w-3.5" />}
                  </button>
                </th>
                {CATEGORY_COLS.map((col) => {
                  const Icon = col.icon;
                  return (
                    <th key={col.key} style={{ minWidth: "13rem" }}>
                      <span className="inline-flex items-center gap-1.5" style={{ color: col.tone }}>
                        <Icon className="h-3.5 w-3.5" />
                        {col.label}
                      </span>
                    </th>
                  );
                })}
                <th style={{ minWidth: "14rem" }}>Extra / Carried</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center sc-muted">
                    No shoots match these filters.
                  </td>
                </tr>
              )}
              {rows.map(({ shoot, regular, extras }) => {
                const day = shootKey(shoot);
                const range = seriesRange(shoot);
                const cObj = clientOf(shoot);
                return (
                  <tr key={shoot._id} className={selClass(sel, shoot)} data-shoot-id={shoot._id} style={{ "--tone": statusTone(shoot.status) }}>
                    <td className="align-top">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <ClientMark client={cObj} size={2} />
                        <div className="min-w-0">
                          <p className="sc-strong font-bold sc-truncate" style={{ maxWidth: "15rem" }}>
                            {clientName(shoot)}
                          </p>
                          <p className="sc-subtle text-[0.75rem] sc-truncate" style={{ maxWidth: "15rem" }}>
                            {shootTitle(shoot)} · <span className="sc-mono">{shootCode(shoot)}</span>
                          </p>
                          {shoot.assignedTo && (
                            <span className="mt-1.5 inline-flex items-center gap-1.5 text-[0.75rem] sc-subtle">
                              <Avatar user={shoot.assignedTo} size={1.25} />
                              {shoot.assignedTo.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="align-top whitespace-nowrap">
                      <p className="text-[0.8125rem] font-bold sc-strong">
                        {fmtDate(range?.start || day, { weekday: true, year: false })}
                        {range && (
                          <>
                            <span className="mx-1 sc-muted">→</span>
                            {fmtDate(range.end, { weekday: true, year: false })}
                          </>
                        )}
                      </p>
                      <p className="mt-0.5 text-[0.75rem] sc-subtle">
                        {fmtTime(shoot.schedule?.startTime) || "—"} – {fmtTime(shoot.schedule?.endTime) || "—"}
                        {range && shoot.seriesTotal ? <span className="ml-1.5 rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[0.625rem] font-bold text-indigo-600">{shoot.seriesTotal} days</span> : null}
                      </p>
                    </td>
                    {CATEGORY_COLS.map((col) => (
                      <td key={col.key} className="align-top">
                        <CategoryCell value={regular[col.key]} col={col} />
                      </td>
                    ))}
                    <td className="align-top">
                      {extras.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {extras.map((entry, index) => {
                            const col = CATEGORY_COLS.find((item) => item.key === entry.category);
                            const Icon = col?.icon;
                            return (
                              <span
                                key={index}
                                className={`inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.75rem] font-medium ${
                                  entry.carriedTo ? "border-sky-500/30 bg-sky-500/10 text-sky-800" : "border-amber-500/30 bg-amber-500/10 text-amber-900"
                                } ${entry.done ? "line-through opacity-70" : ""}`}
                              >
                                {Icon && <Icon className="h-3 w-3 shrink-0" />}
                                <span className="truncate">{entry.text}</span>
                                {entry.extra && <span className="shrink-0 text-[0.625rem] font-black uppercase">Extra</span>}
                                {entry.carriedTo && <span className="shrink-0 font-bold">→ {monthLabelOf(entry.carriedTo)}</span>}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="sc-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
