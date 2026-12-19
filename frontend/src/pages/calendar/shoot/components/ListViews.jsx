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
  fmtDateTime,
  groupByDay,
  monthLabel,
  relativeDay,
  shootCode,
  shootKey,
  shootTitle,
  teamOf,
  timeRange,
  weekdayOf,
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
                <tr key={shoot._id} className={selClass(sel, shoot)} onClick={() => onOpen(shoot)} style={{ "--tone": statusTone(shoot.status) }}>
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

const summarizeTaskBucket = (tasks = []) => {
  const list = Array.isArray(tasks) ? tasks : [];
  const count = (cat) => {
    const group = list.filter((t) => (t.category || "") === cat);
    return { total: group.length, done: group.filter((t) => t.done).length };
  };
  return {
    total: list.length,
    done: list.filter((t) => t.done).length,
    photos: count("Photos"),
    carousel: count("Carousel"),
    reels: count("Reels"),
  };
};

function DeliverableCell({ summary, updatedAt }) {
  if (!summary.total) {
    return <span className="sc-muted text-[0.75rem]">No items</span>;
  }
  const allDone = summary.done === summary.total;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className={`text-[0.75rem] font-bold tabular-nums ${allDone ? "text-emerald-600 dark:text-emerald-400" : "sc-strong"}`}>
          {summary.done}/{summary.total} done
        </span>
        {updatedAt && (
          <span className="text-[0.625rem] sc-subtle" title={`Updated ${fmtDateTime(updatedAt)}`}>
            · {fmtDateTime(updatedAt)}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
        {summary.photos.total > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
            <LuImage className="h-3 w-3" />
            {summary.photos.done}/{summary.photos.total}
          </span>
        )}
        {summary.carousel.total > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-1.5 py-0.5 font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
            <LuImages className="h-3 w-3" />
            {summary.carousel.done}/{summary.carousel.total}
          </span>
        )}
        {summary.reels.total > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/10 px-1.5 py-0.5 font-semibold text-purple-700 dark:text-purple-300 tabular-nums">
            <LuFilm className="h-3 w-3" />
            {summary.reels.done}/{summary.reels.total}
          </span>
        )}
      </div>
    </div>
  );
}

export function DeliverablesTableView({ shoots, today, onOpen, loading, filtered }) {
  const sel = React.useContext(SelectionContext);
  const [dateAsc, setDateAsc] = useState(true);

  const sorted = useMemo(() => {
    return [...shoots].sort((a, b) => {
      const cmp = `${shootKey(a)} ${a.schedule?.startTime || ""}`.localeCompare(`${shootKey(b)} ${b.schedule?.startTime || ""}`);
      return dateAsc ? cmp : -cmp;
    });
  }, [shoots, dateAsc]);

  const totals = useMemo(() => {
    let commTotal = 0;
    let commDone = 0;
    let nonCommTotal = 0;
    let nonCommDone = 0;
    for (const s of sorted) {
      const c = summarizeTaskBucket(s.commitmentTasks);
      const n = summarizeTaskBucket(s.nonCommitmentTasks);
      commTotal += c.total;
      commDone += c.done;
      nonCommTotal += n.total;
      nonCommDone += n.done;
    }
    return { commTotal, commDone, nonCommTotal, nonCommDone };
  }, [sorted]);

  if (loading && !shoots.length) {
    return (
      <div className="sc-card p-4 flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (!shoots.length) {
    return (
      <div className="sc-card">
        <EmptyState
          icon={LuListChecks}
          title={filtered ? "No shoots match these filters" : "No shoots in this period"}
          text={filtered ? "Clear one of the filters to see deliverables." : "Scheduled shoots and their deliverables will appear here."}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="sc-card p-3 flex items-center justify-between">
          <span className="text-xs font-semibold sc-subtle">Shoots in view</span>
          <span className="text-lg font-black sc-strong tabular-nums">{sorted.length}</span>
        </div>
        <div className="sc-card p-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Commitment completed</span>
          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {totals.commDone} <span className="text-xs font-semibold sc-subtle">/ {totals.commTotal}</span>
          </span>
        </div>
        <div className="sc-card p-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Non-commitment completed</span>
          <span className="text-lg font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
            {totals.nonCommDone} <span className="text-xs font-semibold sc-subtle">/ {totals.nonCommTotal}</span>
          </span>
        </div>
      </div>

      <div className="sc-card overflow-hidden">
        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>
                  <button type="button" className="sc-sort" onClick={() => setDateAsc((v) => !v)}>
                    Date &amp; time
                    {dateAsc ? <LuArrowUp className="h-3.5 w-3.5" /> : <LuArrowDown className="h-3.5 w-3.5" />}
                  </button>
                </th>
                <th style={{ minWidth: "14rem" }}>Shoot / Client</th>
                <th>Lead</th>
                <th style={{ minWidth: "14rem" }}>Commitment</th>
                <th style={{ minWidth: "14rem" }}>Non-commitment</th>
                <th>Client Target</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((shoot) => {
                const day = shootKey(shoot);
                const rel = relativeDay(day, today);
                const comm = summarizeTaskBucket(shoot.commitmentTasks);
                const nonComm = summarizeTaskBucket(shoot.nonCommitmentTasks);
                const cObj = clientOf(shoot);
                return (
                  <tr key={shoot._id} className={selClass(sel, shoot)} onClick={() => onOpen(shoot)} style={{ "--tone": statusTone(shoot.status) }}>
                    <td className="whitespace-nowrap">
                      <p className="sc-strong font-semibold">
                        {fmtDate(day, { weekday: true, year: false })}
                        {rel && <span className="sc-accent-text text-[0.6875rem] font-bold ml-1.5">{rel}</span>}
                      </p>
                      <p className="sc-subtle text-[0.75rem]">{timeRange(shoot.schedule) || "—"}</p>
                    </td>
                    <td>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClientMark client={cObj} size={1.75} />
                        <div className="min-w-0">
                          <p className="sc-strong font-semibold sc-truncate" style={{ maxWidth: "16rem" }}>
                            {shootTitle(shoot)}
                          </p>
                          <p className="sc-subtle text-[0.75rem] sc-truncate" style={{ maxWidth: "16rem" }}>
                            {clientName(shoot)} · <span className="sc-mono">{shootCode(shoot)}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      {shoot.assignedTo ? (
                        <span className="inline-flex items-center gap-2">
                          <Avatar user={shoot.assignedTo} size={1.5} />
                          <span className="sc-truncate" style={{ maxWidth: "8rem" }}>
                            {shoot.assignedTo.name}
                          </span>
                        </span>
                      ) : (
                        <span className="sc-muted">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <DeliverableCell summary={comm} updatedAt={shoot.commitmentUpdatedAt} />
                    </td>
                    <td>
                      <DeliverableCell summary={nonComm} updatedAt={shoot.nonCommitmentUpdatedAt} />
                    </td>
                    <td className="whitespace-nowrap text-[0.75rem]">
                      <span className="sc-strong font-semibold">{Number(cObj?.posts) || 0}</span>{" "}
                      <span className="sc-subtle">posts · </span>
                      <span className="sc-strong font-semibold">{Number(cObj?.reels) || 0}</span>{" "}
                      <span className="sc-subtle">reels</span>
                    </td>
                    <td>
                      <StatusPill status={shoot.status} />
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
