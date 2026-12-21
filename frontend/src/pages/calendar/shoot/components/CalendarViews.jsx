import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ChipDensityContext } from "./chipDensity";
import { LuPlus, LuCalendarPlus, LuCalendarDays, LuCalendarClock, LuVideo } from "react-icons/lu";
import { statusTone, statusLabel, INACTIVE_STATUSES } from "../shootConfig";
import {
  WEEKDAYS_SHORT,
  canRescheduleShoot,
  dayOfMonth,
  fmtDate,
  fmtMinutes,
  isWeekend,
  minutesOf,
  monthGrid,
  parseKey,
  relativeDay,
  sameMonth,
  shootKey,
  shootTitle,
  clientName,
  shootWindow,
  weekDays,
  weekdayOf,
  timeRange,
  fmtTime,
  dayLabel,
} from "../shootUtils";
import { SelectionContext, selClass } from "./selection";
import { ShootCard, ShootChip, ShootTypeIcon, rescheduleSummary } from "./ShootCard";
import { Dot, EmptyState, Popover, Skeleton } from "./ui";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* Shared ------------------------------------------------------------------ */

function MoreShoots({ day, shoots, onOpen, limit = 3 }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className="sc-more"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        +{shoots.length - limit} more
      </button>
      <Popover anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} width="17rem">
        <div className="sc-menu-label">{fmtDate(day, { weekday: true })}</div>
        <div className="flex flex-col gap-1.5 p-1.5">
          {shoots.map((shoot) => (
            <ShootChip
              key={shoot._id}
              shoot={shoot}
              onOpen={(item) => {
                setOpen(false);
                onOpen(item);
              }}
            />
          ))}
        </div>
      </Popover>
    </>
  );
}

export function DayList({ day, shoots, conflicts, today, onOpen, onCreate, canCreate }) {
  const rel = relativeDay(day, today);
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="sc-strong text-[0.9375rem] font-bold">{fmtDate(day, { weekday: true })}</p>
          <p className="sc-subtle text-[0.75rem]">
            {rel ? `${rel} · ` : ""}
            {shoots.length ? `${shoots.length} shoot${shoots.length === 1 ? "" : "s"}` : "No shoots"}
          </p>
        </div>
        {canCreate && (
          <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={() => onCreate(day)}>
            <LuPlus />
            Schedule
          </button>
        )}
      </div>
      {shoots.length === 0 ? (
        <div className="sc-card">
          <EmptyState
            compact
            icon={LuCalendarDays}
            title="Nothing scheduled"
            text={canCreate ? "Tap Schedule to plan a shoot on this day." : "No shoots on this day."}
          />
        </div>
      ) : (
        shoots.map((shoot) => (
          <ShootCard key={shoot._id} shoot={shoot} onOpen={onOpen} conflicts={conflicts.get(shoot._id)} today={today} />
        ))
      )}
    </section>
  );
}

const ensureDayInRange = (selected, days, today) => {
  if (selected && days.includes(selected)) return selected;
  if (days.includes(today)) return today;
  return days[0];
};

/* Month ------------------------------------------------------------------- */

// Multi-day (series) shoots are drawn as one continuous bar across the days, like a
// multi-day event in Google Calendar. Returns, per day, one slot per lane (bar piece or null spacer).
const buildSeriesBars = (days, shootsByDay) => {
  const bySeries = new Map();
  days.forEach((day) =>
    (shootsByDay.get(day) || []).forEach((shoot) => {
      if (!shoot.seriesId) return;
      const id = String(shoot.seriesId);
      if (!bySeries.has(id)) bySeries.set(id, { id, byDay: new Map(), shoots: [], total: 0 });
      const entry = bySeries.get(id);
      entry.total = Math.max(entry.total, Number(shoot.seriesTotal) || 0);
      entry.shoots.push(shoot);
      if (!entry.byDay.has(day)) entry.byDay.set(day, shoot);
    }),
  );
  const series = [...bySeries.values()].filter((item) => item.byDay.size > 1 || item.total > 1);
  // One colour for the whole bar: the first day still open, otherwise the last day.
  series.forEach((item) => {
    const ordered = [...item.byDay.keys()].sort().map((key) => item.byDay.get(key));
    const open = ordered.find((shoot) => !INACTIVE_STATUSES.includes(shoot.status) && !["Shoot Completed", "Post Production", "Delivered", "Closed"].includes(shoot.status));
    item.status = (open || ordered[ordered.length - 1]).status;
  });
  const hidden = new Set();
  series.forEach((item) => item.shoots.forEach((shoot) => hidden.add(String(shoot._id))));
  const pieces = new Map();
  for (let weekStart = 0; weekStart < days.length; weekStart += 7) {
    const week = days.slice(weekStart, weekStart + 7);
    const segments = [];
    series.forEach((item) => {
      const keys = [...item.byDay.keys()].sort();
      const first = keys[0];
      const last = keys[keys.length - 1];
      const cols = week.map((day, col) => (day >= first && day <= last ? col : -1)).filter((col) => col >= 0);
      if (!cols.length) return;
      segments.push({ item, first, last, start: cols[0], end: cols[cols.length - 1] });
    });
    segments.sort((a, b) => a.start - b.start || b.end - a.end);
    const laneEnds = [];
    segments.forEach((segment) => {
      let lane = laneEnds.findIndex((end) => end < segment.start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = segment.end;
      segment.lane = lane;
    });
    week.forEach((day) => pieces.set(day, Array(laneEnds.length).fill(null)));
    segments.forEach((segment) => {
      const { item, first, last } = segment;
      const span = segment.end - segment.start + 1;
      for (let col = segment.start; col <= segment.end; col += 1) {
        const day = week[col];
        let anchor = item.byDay.get(day);
        if (!anchor) {
          // Day inside the range with no shoot (e.g. a skipped Sunday): borrow the previous day's shoot.
          const earlier = [...item.byDay.keys()].filter((key) => key < day).sort();
          anchor = item.byDay.get(earlier[earlier.length - 1]);
        }
        pieces.get(day)[segment.lane] = {
          key: `${item.id}-${day}`,
          shoot: anchor,
          isGap: !item.byDay.has(day),
          status: item.status,
          joinLeft: col > segment.start,
          joinRight: col < segment.end,
          roundLeft: col === segment.start && segment.start >= 0 && week[segment.start] === first,
          roundRight: col === segment.end && week[segment.end] === last,
          showLabel: col === segment.start,
          span,
          total: item.total || item.byDay.size,
          first,
          last,
        };
      }
    });
  }
  return { pieces, hidden };
};

const pieceRange = (piece) => `${fmtDate(piece.first, { year: false })} → ${fmtDate(piece.last, { year: false })}`;

function SeriesBar({ piece, onOpen }) {
  const { shoot } = piece;
  const muted = INACTIVE_STATUSES.includes(shoot.status);
  const classes = [
    "sc-span",
    piece.joinLeft ? "join-left" : "",
    piece.joinRight ? "join-right" : "",
    piece.roundLeft ? "round-left" : "",
    piece.roundRight ? "round-right" : "",
    muted ? "is-muted" : "",
  ].join(" ");
  return (
    <button
      type="button"
      className={classes}
      style={{ "--tone": statusTone(piece.status), "--span": piece.span }}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(shoot);
      }}
      title={`${clientName(shoot)} · ${shootTitle(shoot)} · ${pieceRange(piece)} · ${piece.total} day shoot · ${timeRange(shoot.schedule)} · ${statusLabel(piece.status)}`}
    >
      {piece.showLabel && (
        <span className={`sc-span-label ${piece.span > 1 ? "is-wide" : ""}`}>
          {clientName(shoot)}
          <em>{pieceRange(piece)}</em>
        </span>
      )}
    </button>
  );
}

function MonthViewBase({ cursor, shootsByDay, conflicts, today, onOpen, onCreate, onMoveShoot, canCreate, compact, selectedDay, onSelectDay, loading }) {
  const chipLimit = useContext(ChipDensityContext) === "detailed" ? 3 : Infinity;
  const days = useMemo(() => monthGrid(cursor), [cursor]);
  const monthDays = useMemo(() => days.filter((day) => sameMonth(day, cursor)), [days, cursor]);
  const [dragShoot, setDragShoot] = useState(null);
  const [dragOverDay, setDragOverDay] = useState("");
  const seriesBars = useMemo(() => (compact ? null : buildSeriesBars(days, shootsByDay)), [compact, days, shootsByDay]);

  const shootsById = useMemo(() => {
    const map = new Map();
    shootsByDay.forEach((list) => list.forEach((shoot) => map.set(String(shoot._id), shoot)));
    return map;
  }, [shootsByDay]);

  // Stable handlers keep the memoised chips from re-rendering while dragging.
  const clearDrag = useCallback(() => {
    setDragShoot(null);
    setDragOverDay("");
  }, []);
  const startChipDrag = useCallback((event, shoot) => {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(shoot._id));
    setDragShoot(shoot);
  }, []);

  if (compact) {
    const selected = ensureDayInRange(selectedDay, monthDays, today);
    return (
      <div className="flex flex-col gap-4">
        <div className="sc-card sc-month sc-month-compact">
          <div className="sc-month-head">
            {WEEKDAYS_SHORT.map((name) => (
              <div key={name}>{name.slice(0, 1)}</div>
            ))}
          </div>
          <div className="sc-month-grid">
            {days.map((day) => {
              const list = shootsByDay.get(day) || [];
              const outside = !sameMonth(day, cursor);
              return (
                <div
                  key={day}
                  role="button"
                  tabIndex={0}
                  aria-label={`${fmtDate(day, { weekday: true })}, ${list.length} shoots`}
                  aria-pressed={day === selected}
                  className={`sc-day ${outside ? "is-outside" : ""} ${day === today ? "is-today" : ""} ${day === selected ? "is-selected" : ""}`}
                  onClick={() => onSelectDay(day)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectDay(day);
                    }
                  }}
                >
                  <div className="sc-day-top">
                    <span className="sc-day-num">{dayOfMonth(day)}</span>
                  </div>
                  <div className="sc-day-dots">
                    {list.slice(0, 3).map((shoot) => (
                      <Dot key={shoot._id} tone={statusTone(shoot.status)} />
                    ))}
                    {list.length > 3 && <span className="sc-muted text-[0.5625rem] font-bold leading-none">+{list.length - 3}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <DayList
          day={selected}
          shoots={shootsByDay.get(selected) || []}
          conflicts={conflicts}
          today={today}
          onOpen={onOpen}
          onCreate={onCreate}
          canCreate={canCreate}
        />
      </div>
    );
  }

  return (
    <div className="sc-card sc-month">
      <div className="sc-month-head">
        {WEEKDAYS_SHORT.map((name) => (
          <div key={name}>{name}</div>
        ))}
      </div>
      <div className="sc-month-grid">
        {days.map((day) => {
          const list = (shootsByDay.get(day) || []).filter((shoot) => !seriesBars.hidden.has(String(shoot._id)));
          const bars = seriesBars.pieces.get(day) || [];
          const outside = !sameMonth(day, cursor);
          const number = dayOfMonth(day);
          const sourceDay = dragShoot ? shootKey(dragShoot) : "";
          const canDropHere = Boolean(onMoveShoot && dragShoot && day !== sourceDay);
          const isDropTarget = canDropHere && dragOverDay === day;
          return (
            <div
              key={day}
              className={`sc-day ${outside ? "is-outside" : ""} ${isWeekend(day) ? "is-weekend" : ""} ${day === today ? "is-today" : ""} ${isDropTarget ? "is-drop-target" : ""}`}
              onDoubleClick={canCreate ? () => onCreate(day) : undefined}
              onDragOver={(event) => {
                if (!canDropHere) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (dragOverDay !== day) setDragOverDay(day);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget) && dragOverDay === day) {
                  setDragOverDay("");
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData("text/plain") || dragShoot?._id;
                const shoot = (id && shootsById.get(String(id))) || dragShoot;
                clearDrag();
                if (!shoot || !onMoveShoot || !canRescheduleShoot(shoot) || shootKey(shoot) === day) return;
                onMoveShoot(shoot, { date: day });
              }}
            >
              <div className="sc-day-top">
                <span className="sc-day-num">
                  {number === 1 ? `${number} ${MONTH_SHORT[parseKey(day).getMonth()]}` : number}
                </span>
                {canCreate && (
                  <button
                    type="button"
                    className="sc-day-add"
                    onClick={() => onCreate(day)}
                    aria-label={`Schedule a shoot on ${fmtDate(day)}`}
                    title="Schedule a shoot"
                  >
                    <LuPlus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {!loading &&
                bars.map((piece, lane) =>
                  piece ? <SeriesBar key={piece.key} piece={piece} onOpen={onOpen} /> : <span key={`gap-${lane}`} className="sc-span-gap" aria-hidden="true" />,
                )}
              {loading && !outside ? (
                // 0-2 placeholder chips, varied per day so the grid doesn't look uniform.
                Array.from({ length: (number * 7) % 3 }, (_, index) => <Skeleton key={index} className="sc-skel-chip" />)
              ) : (
                list.slice(0, chipLimit).map((shoot) => {
                  const draggable = Boolean(onMoveShoot && canRescheduleShoot(shoot));
                  return (
                    <ShootChip
                      key={shoot._id}
                      shoot={shoot}
                      onOpen={onOpen}
                      conflict={conflicts.has(shoot._id)}
                      draggable={draggable}
                      isDragging={dragShoot?._id === shoot._id}
                      onDragStart={startChipDrag}
                      onDragEnd={clearDrag}
                    />
                  );
                })
              )}
              {list.length > chipLimit && <MoreShoots day={day} shoots={list} onOpen={onOpen} limit={chipLimit} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Week -------------------------------------------------------------------- */

// Places overlapping shoots side by side.
const layoutDay = (shoots) => {
  const items = shoots
    .map((shoot) => {
      const window = shootWindow(shoot.schedule);
      return window ? { shoot, start: window.start, end: Math.max(window.to, window.start + 30) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const placed = [];
  let cluster = [];
  let laneEnds = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = cluster.reduce((max, item) => Math.max(max, item.lane + 1), 1);
    cluster.forEach((item) => placed.push({ ...item, lanes }));
    cluster = [];
    laneEnds = [];
    clusterEnd = -1;
  };
  items.forEach((item) => {
    if (cluster.length && item.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }
    cluster.push({ ...item, lane });
    clusterEnd = Math.max(clusterEnd, item.end);
  });
  if (cluster.length) flush();
  return placed;
};

function WeekViewBase({ cursor, shootsByDay: allByDay, conflicts, today, onOpen, onCreate, onMoveShoot, canCreate, compact, selectedDay, onSelectDay, nowMinutes }) {
  const sel = useContext(SelectionContext);
  const days = useMemo(() => weekDays(cursor), [cursor]);
  const seriesBars = useMemo(() => buildSeriesBars(days, allByDay), [days, allByDay]);
  // Multi-day shoots live in the all-day bar row, not in the timed grid.
  const shootsByDay = useMemo(() => {
    const map = new Map();
    days.forEach((day) => map.set(day, (allByDay.get(day) || []).filter((shoot) => !seriesBars.hidden.has(String(shoot._id)))));
    return map;
  }, [days, allByDay, seriesBars]);
  const barLanes = Math.max(0, ...days.map((day) => (seriesBars.pieces.get(day) || []).length));
  const scrollRef = useRef(null);
  const [dragShoot, setDragShoot] = useState(null);
  const [dropSlot, setDropSlot] = useState(null);

  const shootsById = useMemo(() => {
    const map = new Map();
    allByDay.forEach((list) => list.forEach((shoot) => map.set(String(shoot._id), shoot)));
    return map;
  }, [allByDay]);

  const clearDrag = useCallback(() => {
    setDragShoot(null);
    setDropSlot(null);
  }, []);
  const startChipDrag = useCallback((event, shoot) => {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(shoot._id));
    setDragShoot(shoot);
  }, []);

  const { startHour, endHour, firstStart } = useMemo(() => {
    let min = 8 * 60;
    let max = 20 * 60;
    let first = null;
    days.forEach((day) =>
      (shootsByDay.get(day) || []).forEach((shoot) => {
        const window = shootWindow(shoot.schedule);
        if (!window) return;
        min = Math.min(min, window.start);
        max = Math.max(max, window.to);
        first = first === null ? window.start : Math.min(first, window.start);
      }),
    );
    return {
      startHour: Math.max(0, Math.floor(min / 60) - 1),
      endHour: Math.min(24, Math.ceil(max / 60) + 1),
      firstStart: first,
    };
  }, [days, shootsByDay]);

  const layouts = useMemo(() => {
    const map = new Map();
    days.forEach((day) => map.set(day, layoutDay(shootsByDay.get(day) || [])));
    return map;
  }, [days, shootsByDay]);

  const untimed = useMemo(() => {
    const map = new Map();
    days.forEach((day) => map.set(day, (shootsByDay.get(day) || []).filter((shoot) => minutesOf(shoot.schedule?.startTime) === null)));
    return map;
  }, [days, shootsByDay]);
  const hasUntimed = [...untimed.values()].some((list) => list.length);

  useEffect(() => {
    if (compact) return;
    const container = scrollRef.current;
    if (!container) return;
    const targetHour = Math.max(startHour, Math.floor((firstStart ?? 9 * 60) / 60) - 1);
    const row = container.querySelector(`[data-hour="${targetHour}"]`);
    if (row) container.scrollTop = row.offsetTop;
  }, [cursor, compact, startHour, firstStart]);

  if (compact) {
    const selected = ensureDayInRange(selectedDay, days, today);
    return (
      <div className="flex flex-col gap-4">
        <div className="sc-card p-1.5">
          <div className="sc-daystrip">
            {days.map((day) => {
              const count = (shootsByDay.get(day) || []).length;
              return (
                <button
                  key={day}
                  type="button"
                  className={`sc-daypill ${day === selected ? "is-selected" : ""} ${day === today ? "is-today" : ""}`}
                  onClick={() => onSelectDay(day)}
                  aria-pressed={day === selected}
                >
                  <span className="sc-daypill-name">{weekdayOf(day)}</span>
                  <span className="sc-daypill-num">{dayOfMonth(day)}</span>
                  <span className="flex h-1.5 items-center gap-0.5">
                    {count > 0 && <Dot tone="var(--s-accent)" />}
                    {count > 1 && <Dot tone="var(--s-accent)" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <DayList
          day={selected}
          shoots={shootsByDay.get(selected) || []}
          conflicts={conflicts}
          today={today}
          onOpen={onOpen}
          onCreate={onCreate}
          canCreate={canCreate}
        />
      </div>
    );
  }

  const startMinutes = startHour * 60;
  const totalMinutes = (endHour - startHour) * 60;
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);

  const handleColumnClick = (event, day) => {
    if (!canCreate || event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - rect.top) / rect.height;
    const minutes = startMinutes + Math.floor((ratio * totalMinutes) / 30) * 30;
    onCreate(day, fmtMinutes(Math.min(minutes, 23 * 60 + 30)));
  };

  const slotMinutesFromPointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    return Math.min(startMinutes + Math.floor((ratio * totalMinutes) / 30) * 30, 23 * 60 + 30);
  };

  const handleColumnDrop = (event, day) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain") || dragShoot?._id;
    const shoot = (id && shootsById.get(String(id))) || dragShoot;
    const snapped = slotMinutesFromPointer(event);
    clearDrag();
    if (!shoot || !onMoveShoot || !canRescheduleShoot(shoot)) return;

    const origStart = minutesOf(shoot.schedule?.startTime);
    const origEnd = minutesOf(shoot.schedule?.endTime);
    const origCall = minutesOf(shoot.schedule?.callTime);
    if (shootKey(shoot) === day && origStart === snapped) return;

    const duration = origStart !== null && origEnd !== null && origEnd > origStart ? origEnd - origStart : 0;
    const callOffset = origStart !== null && origCall !== null && origCall <= origStart ? origStart - origCall : null;

    onMoveShoot(shoot, {
      date: day,
      startTime: fmtMinutes(snapped),
      endTime: duration ? fmtMinutes(Math.min(snapped + duration, 23 * 60 + 59)) : undefined,
      callTime: callOffset !== null ? fmtMinutes(Math.max(0, snapped - callOffset)) : undefined,
    });
  };

  return (
    <div className="sc-card sc-week">
      <div className="sc-week-head">
        <div />
        {days.map((day) => (
          <div key={day} className={day === today ? "is-today" : ""}>
            <div className="sc-week-dayname">{weekdayOf(day)}</div>
            <div className="sc-week-daynum">{dayOfMonth(day)}</div>
          </div>
        ))}
      </div>
      {barLanes > 0 && (
        <div className="sc-spanrow">
          <div className="sc-spanrow-label">All day</div>
          {days.map((day, col) =>
            (seriesBars.pieces.get(day) || []).map((piece, lane) => {
              if (!piece || !piece.showLabel) return null;
              const endPiece = (seriesBars.pieces.get(days[col + piece.span - 1]) || [])[lane] || piece;
              const { shoot } = piece;
              return (
                <button
                  key={piece.key}
                  type="button"
                  className={`sc-span ${piece.roundLeft ? "round-left" : ""} ${endPiece.roundRight ? "round-right" : ""} ${INACTIVE_STATUSES.includes(shoot.status) ? "is-muted" : ""}`}
                  style={{ "--tone": statusTone(piece.status), gridColumn: `${col + 2} / span ${piece.span}`, gridRow: lane + 1 }}
                  data-shoot-id={shoot._id} onClick={() => onOpen(shoot)}
                  title={`${clientName(shoot)} · ${shootTitle(shoot)} · ${pieceRange(piece)} · ${piece.total} day shoot · ${timeRange(shoot.schedule)} · ${statusLabel(piece.status)}`}
                >
                  <span className="sc-span-label">
                    {clientName(shoot)}
                    <em>{pieceRange(piece)}</em>
                    {timeRange(shoot.schedule) && <em>{timeRange(shoot.schedule)}</em>}
                  </span>
                </button>
              );
            }),
          )}
        </div>
      )}
      {hasUntimed && (
        <div className="sc-allday">
          <div>No time</div>
          {days.map((day) => {
            const canDropDay = Boolean(onMoveShoot && dragShoot && shootKey(dragShoot) !== day);
            const isDrop = canDropDay && dropSlot?.day === day && dropSlot?.allDay;
            return (
              <div
                key={day}
                className={isDrop ? "is-drop-target" : undefined}
                onDragOver={(event) => {
                  if (!canDropDay) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (dropSlot?.day !== day || !dropSlot?.allDay) setDropSlot({ day, allDay: true });
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget) && dropSlot?.day === day && dropSlot?.allDay) {
                    setDropSlot(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/plain") || dragShoot?._id;
                  const shoot = (id && shootsById.get(String(id))) || dragShoot;
                  clearDrag();
                  if (!shoot || !onMoveShoot || !canRescheduleShoot(shoot) || shootKey(shoot) === day) return;
                  onMoveShoot(shoot, { date: day });
                }}
              >
                {(untimed.get(day) || []).map((shoot) => {
                  const draggable = Boolean(onMoveShoot && canRescheduleShoot(shoot));
                  return (
                    <ShootChip
                      key={shoot._id}
                      shoot={shoot}
                      onOpen={onOpen}
                      conflict={conflicts.has(shoot._id)}
                      draggable={draggable}
                      isDragging={dragShoot?._id === shoot._id}
                      onDragStart={startChipDrag}
                      onDragEnd={clearDrag}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
      <div className="sc-week-scroll" ref={scrollRef}>
        <div className="sc-week-body">
          <div className="sc-week-gutter">
            {hours.map((hour) => (
              <div key={hour} data-hour={hour} className="sc-week-hour-label">
                {hour === startHour ? "" : fmtMinutes(hour * 60).replace(":00", "")}
              </div>
            ))}
          </div>
          {days.map((day) => {
            const isColDrop = Boolean(onMoveShoot && dragShoot && dropSlot && !dropSlot.allDay && dropSlot.day === day);
            return (
              <div
                key={day}
                className={`sc-week-col ${isWeekend(day) ? "is-weekend" : ""} ${day === today ? "is-today" : ""}`}
                style={{ height: `calc(var(--hour) * ${hours.length})`, cursor: canCreate ? "copy" : undefined }}
                onClick={(event) => handleColumnClick(event, day)}
                onDragOver={(event) => {
                  if (!onMoveShoot || !dragShoot) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  const snapped = slotMinutesFromPointer(event);
                  if (dropSlot?.day !== day || dropSlot?.minutes !== snapped || dropSlot?.allDay) {
                    setDropSlot({ day, minutes: snapped, allDay: false });
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget) && dropSlot?.day === day && !dropSlot?.allDay) {
                    setDropSlot(null);
                  }
                }}
                onDrop={(event) => handleColumnDrop(event, day)}
                title={canCreate ? "Click an empty slot to schedule a shoot" : undefined}
              >
                {day === today && nowMinutes >= startMinutes && nowMinutes <= endHour * 60 && (
                  <div className="sc-now-line" style={{ top: `calc(var(--hour) * ${(nowMinutes - startMinutes) / 60})` }} />
                )}
                {isColDrop && (
                  <div
                    className="sc-drop-slot"
                    style={{ top: `calc(var(--hour) * ${(dropSlot.minutes - startMinutes) / 60})` }}
                  >
                    <span>Move to {fmtTime(fmtMinutes(dropSlot.minutes))}</span>
                  </div>
                )}
                {(layouts.get(day) || []).map(({ shoot, start, end, lane, lanes }) => {
                  const muted = INACTIVE_STATUSES.includes(shoot.status);
                  const tall = end - start >= 75;
                  const draggable = Boolean(onMoveShoot && canRescheduleShoot(shoot));
                  const isDragging = dragShoot?._id === shoot._id;
                  const resched = rescheduleSummary(shoot);
                  return (
                    <button
                      key={shoot._id}
                      type="button"
                      draggable={draggable}
                      className={`sc-event ${selClass(sel, shoot)} ${resched ? "is-rescheduled" : ""} ${shoot.reshootOf ? "is-reshoot" : ""} ${isDragging ? "is-dragging" : ""}`}
                      style={{
                        "--tone": statusTone(shoot.status),
                        top: `calc(var(--hour) * ${(start - startMinutes) / 60} + 1px)`,
                        height: `calc(var(--hour) * ${(end - start) / 60} - 2px)`,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                        opacity: muted ? 0.6 : 1,
                      }}
                      onDragStart={
                        draggable
                          ? (event) => {
                              event.stopPropagation();
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", String(shoot._id));
                              setDragShoot(shoot);
                            }
                          : undefined
                      }
                      onDragEnd={draggable ? clearDrag : undefined}
                      data-shoot-id={shoot._id} onClick={() => onOpen(shoot)}
                      title={`${clientName(shoot)} · ${shootTitle(shoot)} · ${timeRange(shoot.schedule)} · ${statusLabel(shoot.status)}${resched ? ` · ${resched.tooltip}` : ""}${draggable ? " (drag to move)" : ""}`}
                    >
                      <span className="sc-event-title flex items-center gap-1 min-w-0" style={muted ? { textDecoration: "line-through" } : undefined}>
                        <ShootTypeIcon shoot={shoot} className="shrink-0" />
                        <span className="sc-truncate flex-1">{clientName(shoot)}</span>
                        {dayLabel(shoot) && <span className="shrink-0 rounded-full bg-indigo-500/15 px-1 text-[0.5625rem] font-bold text-indigo-600 dark:text-indigo-300">{dayLabel(shoot)}</span>}
                        {resched && (
                          <LuCalendarClock className="h-3 w-3 shrink-0 text-pink-500" title={resched.tooltip} />
                        )}
                      </span>
                      <span className="sc-event-meta flex items-center justify-between gap-2 min-w-0">
                        <span className="sc-truncate">{timeRange(shoot.schedule)}</span>
                        {shoot.assignedTo?.name && (
                          <span className="sc-chip-lead" title={`Lead cinematographer: ${shoot.assignedTo.name}`}>
                            <LuVideo />
                            <span className="sc-truncate">{shoot.assignedTo.name}</span>
                          </span>
                        )}
                      </span>
                      {tall && <span className="sc-event-meta sc-truncate block">{shootTitle(shoot)}</span>}
                      {tall && conflicts.has(shoot._id) && (
                        <span className="sc-event-meta block font-semibold" style={{ color: "var(--s-warning)" }}>
                          Team clash
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* Small status legend used under calendar views --------------------------- */

export function StatusLegend({ statuses }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {statuses.map((status) => (
        <span key={status} className="inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold sc-subtle">
          <Dot tone={statusTone(status)} />
          {statusLabel(status)}
        </span>
      ))}
    </div>
  );
}

export function CalendarEmptyHint({ canCreate, onCreate, today }) {
  return (
    <div className="sc-card">
      <EmptyState
        icon={LuCalendarPlus}
        title="No shoots in this period"
        text={canCreate ? "Plan the next client shoot — it will show up here with its team and status." : "Shoots you are part of will appear here."}
        action={
          canCreate ? (
            <button type="button" className="sc-btn sc-btn-primary" onClick={() => onCreate(today)}>
              <LuPlus />
              Schedule shoot
            </button>
          ) : null
        }
      />
    </div>
  );
}


export const MonthView = memo(MonthViewBase);
export const WeekView = memo(WeekViewBase);
