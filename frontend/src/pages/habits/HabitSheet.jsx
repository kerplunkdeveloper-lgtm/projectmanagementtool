import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCheck } from "react-icons/fi";
import { LuFlame } from "react-icons/lu";
import AnimatedEmoji from "./AnimatedEmoji";
import { fromKey, isActiveOn, isDone, percent, smoothPath } from "./habitStats";

const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const ANALYSIS_COLUMNS = 4;

const longDate = (key) => fromKey(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

const columnClass = (column, i) => `${column.isToday ? "is-today" : ""} ${i % 7 === 0 ? "is-week-start" : ""}`;

// Daily progress as an area under the day columns, so each point sits over its own date
const DailyChart = ({ columns }) => {
  const [hover, setHover] = useState(null);
  const count = columns.length;
  const yOf = (pct) => 8 + (1 - pct) * 88;
  const points = columns.flatMap((c, i) => (c.isFuture || !c.due ? [] : [{ x: i + 0.5, y: yOf(c.pct) }]));
  const line = smoothPath(points);

  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.floor(((event.clientX - box.left) / box.width) * count);
    const column = columns[i];
    setHover(column && !column.isFuture && column.due ? i : null);
  };

  const column = hover === null ? null : columns[hover];
  const left = column ? `${((hover + 0.5) / count) * 100}%` : 0;
  const shift = hover < 3 ? "0" : hover > count - 4 ? "-100%" : "-50%";

  return (
    <div className="ht-chart" onPointerMove={move} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" role="img" aria-label="Daily progress for the month">
        {[1, 0.5, 0].map((level) => (
          <line key={level} className="is-grid" x1="0" x2={count} y1={yOf(level)} y2={yOf(level)} vectorEffect="non-scaling-stroke" />
        ))}
        {line && (
          <>
            <path className="is-area" d={`${line} L ${points[points.length - 1].x} ${yOf(0)} L ${points[0].x} ${yOf(0)} Z`} />
            <path className="is-line" d={line} vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      {points.length === 1 && (
        <span className="ht-chart-dot" style={{ left: `${(points[0].x / count) * 100}%`, top: `${points[0].y}%` }} />
      )}
      {column && (
        <>
          <span className="ht-chart-cross" style={{ left }} />
          <span className="ht-chart-dot" style={{ left, top: `${yOf(column.pct)}%` }} />
          <div className="ht-tip ht-num" style={{ left, transform: `translateX(${shift})` }}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>{percent(column.pct)}%</div>
            <div className="ht-muted">
              {column.done} of {column.due} done on {longDate(column.key)}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// A small 1 to 10 picker next to the cell that was clicked
const ScorePicker = ({ anchor, value, label, onPick, onClose }) => {
  const ref = useRef(null);
  useEffect(() => {
    const away = (event) => !ref.current?.contains(event.target) && onClose();
    const key = (event) => event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);

  const width = 192;
  const style = {
    left: Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8)),
    top: anchor.top > 130 ? anchor.top - 122 : anchor.bottom + 6,
  };

  return createPortal(
    <div ref={ref} className="ht ht-pop ht-panel" style={style} role="dialog" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => (
        <button key={score} type="button" className="ht-score" aria-pressed={value === score} onClick={() => onPick(score)}>
          {score}
        </button>
      ))}
      <button type="button" className="ht-score" style={{ gridColumn: "span 5" }} onClick={() => onPick(null)}>
        Clear
      </button>
    </div>,
    document.body,
  );
};

const ScoreRow = ({ field, label, columns, onOpen }) => (
  <tr>
    <th scope="row" className="ht-name">{label}</th>
    {columns.map((column, i) => {
      const value = column[field];
      return (
        <td key={column.key} className={columnClass(column, i)}>
          <button
            type="button"
            className="ht-cell ht-num"
            disabled={column.isFuture}
            aria-label={`${label} on ${longDate(column.key)}: ${value ?? "not set"}`}
            style={value ? { background: `color-mix(in srgb, var(--ht-done) ${value * 5}%, transparent)` } : undefined}
            onClick={(event) => onOpen({ field, label, key: column.key, value, anchor: event.currentTarget.getBoundingClientRect() })}
          >
            {value ?? (column.isFuture ? "" : <span className="ht-rest" />)}
          </button>
        </td>
      );
    })}
    <td colSpan={ANALYSIS_COLUMNS} className="is-analysis-start ht-muted">
      {(() => {
        const scores = columns.map((c) => c[field]).filter((v) => v !== null);
        return scores.length
          ? `Average ${(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)} of 10`
          : "Tap a day to rate it";
      })()}
    </td>
  </tr>
);

const HabitSheet = ({ view, index, onToggle, onScore, onEdit }) => {
  const { columns, rows, totals } = view;
  const [cursor, setCursor] = useState(null);
  const [picker, setPicker] = useState(null);
  const [revealing, setRevealing] = useState(true);
  const scrollRef = useRef(null);
  const closePicker = useCallback(() => setPicker(null), []);
  const month = columns[0].key.slice(0, 7);

  // The sheet is remounted for each month; its ticks arrive in a wave the first time only
  useEffect(() => {
    const timer = setTimeout(() => setRevealing(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  // On narrow screens open the sheet at today, not at the 1st
  useEffect(() => {
    const scroller = scrollRef.current;
    const today = scroller?.querySelector("th[data-today]");
    if (!scroller) return;
    if (!today) {
      scroller.scrollLeft = 0;
      return;
    }
    const nameWidth = scroller.querySelector(".ht-name")?.offsetWidth || 0;
    scroller.scrollLeft = Math.max(0, today.offsetLeft - nameWidth - (scroller.clientWidth - nameWidth) * 0.7);
  }, [month]);

  const canTick = (row, column) =>
    !column.isFuture && isActiveOn(row.habit, column.key) && row.habit.weekdays.includes(column.dow);

  // One tab stop for the whole grid; the arrow keys move around inside it
  const fallback = () => {
    const todayAt = columns.findIndex((c) => c.isToday);
    const order = [...(todayAt >= 0 ? [todayAt] : []), ...columns.keys()];
    for (const c of order) {
      const r = rows.findIndex((row) => canTick(row, columns[c]));
      if (r >= 0) return { r, c };
    }
    return { r: -1, c: -1 };
  };
  const stored = cursor && rows[cursor.r] && columns[cursor.c] && canTick(rows[cursor.r], columns[cursor.c]);
  const active = stored ? cursor : fallback();

  const onKeyDown = (event) => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    const from = event.target.dataset.cell;
    if (!step || !from) return;
    event.preventDefault();
    let [r, c] = from.split(":").map(Number);
    do {
      r += step[0];
      c += step[1];
    } while (rows[r] && columns[c] && !canTick(rows[r], columns[c]));
    event.currentTarget.querySelector(`[data-cell="${r}:${c}"]`)?.focus();
  };

  const weeks = [];
  for (let i = 0; i < columns.length; i += 7) weeks.push(columns.slice(i, i + 7));

  return (
    <div className="ht-scroll" ref={scrollRef}>
      <table className={`ht-sheet ${revealing ? "is-revealing" : ""}`} style={{ "--ht-days": columns.length }}>
        <colgroup>
          <col className="ht-col-name" />
          {columns.map((c) => (
            <col key={c.key} />
          ))}
          <col style={{ width: 40 }} />
          <col style={{ width: 40 }} />
          <col style={{ width: 104 }} />
          <col style={{ width: 48 }} />
        </colgroup>

        <thead>
          <tr>
            <th rowSpan={3} className="ht-name" style={{ fontSize: 13, fontWeight: 800 }}>
              My habits
            </th>
            {weeks.map((week, i) => (
              <th key={week[0].key} colSpan={week.length} className="is-week-start">
                {week.length > 2 ? `Week ${i + 1}` : ""}
              </th>
            ))}
            <th colSpan={ANALYSIS_COLUMNS} className="is-analysis-start">Analysis</th>
          </tr>
          <tr>
            {columns.map((c, i) => (
              <th key={c.key} className={columnClass(c, i)}>{DAY_NAMES[c.dow]}</th>
            ))}
            <th rowSpan={2} className="is-analysis-start">Goal</th>
            <th rowSpan={2}>Done</th>
            <th rowSpan={2}>Progress</th>
            <th rowSpan={2} title="Planned days done in a row">Streak</th>
          </tr>
          <tr>
            {columns.map((c, i) => (
              <th key={c.key} className={`ht-num ${columnClass(c, i)}`} data-today={c.isToday || undefined}>
                {c.day}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="ht-habits" onKeyDown={onKeyDown}>
          {rows.map((row, r) => (
            <tr key={row.habit._id}>
              <th scope="row" className="ht-name">
                <button type="button" className="ht-row-label" onClick={() => onEdit(row.habit)} title={`Edit ${row.habit.name}`}>
                  <AnimatedEmoji char={row.habit.icon} />
                  <span className="truncate">{row.habit.name}</span>
                </button>
              </th>
              {columns.map((column, c) => {
                const done = isDone(index, column.key, row.habit._id);
                const planned = row.habit.weekdays.includes(column.dow);
                const running = isActiveOn(row.habit, column.key);
                return (
                  <td key={column.key} className={columnClass(column, c)} style={{ "--c": c }}>
                    {running && !planned ? (
                      <span className="ht-cell" title="Rest day">
                        <span className="ht-rest" />
                      </span>
                    ) : (
                      running && (
                        <button
                          type="button"
                          className="ht-cell"
                          data-cell={`${r}:${c}`}
                          tabIndex={active.r === r && active.c === c ? 0 : -1}
                          disabled={column.isFuture}
                          aria-pressed={done}
                          aria-label={`${row.habit.name}, ${longDate(column.key)}`}
                          onFocus={() => setCursor({ r, c })}
                          onClick={(event) => onToggle(row.habit, column.key, event.currentTarget)}
                        >
                          <span className={`ht-box ${done ? "is-done" : ""}`}>{done && <FiCheck size={12} strokeWidth={3.5} />}</span>
                        </button>
                      )
                    )}
                  </td>
                );
              })}
              <td className="ht-num is-analysis-start">{row.goal}</td>
              <td className="ht-num">{row.actual}</td>
              <td title={`${percent(row.pct)}% of this month's goal`}>
                <div className="ht-mini"><span style={{ width: `${row.pct * 100}%` }} /></div>
              </td>
              <td className="ht-num" title={`Best: ${row.streak.best}`}>
                <span className="inline-flex items-center gap-0.5" style={{ color: row.streak.current ? undefined : "var(--ht-muted)" }}>
                  <LuFlame size={12} />
                  {row.streak.current}
                </span>
              </td>
            </tr>
          ))}
        </tbody>

        <tbody>
          {[
            { label: "Progress %", value: (c) => (c.pct === null ? "" : percent(c.pct)), total: `${percent(totals.pct)}%` },
            { label: "Done", value: (c) => (c.due ? c.done : ""), total: totals.actual },
            { label: "Not done", value: (c) => (c.due ? c.missed : ""), total: totals.goal - totals.actual },
          ].map((line) => (
            <tr key={line.label}>
              <th scope="row" className="ht-name">{line.label}</th>
              {columns.map((c, i) => (
                <td key={c.key} className={`ht-num ${columnClass(c, i)}`} style={{ fontSize: 10 }}>
                  {c.isFuture ? "" : line.value(c)}
                </td>
              ))}
              <td className="ht-num is-analysis-start" colSpan={ANALYSIS_COLUMNS}>{line.total}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="ht-name">
              <div className="flex items-stretch justify-between" style={{ height: 116 }}>
                <span className="self-center">Daily progress</span>
                <span className="ht-muted ht-num flex flex-col justify-between text-right" style={{ fontSize: 9, padding: "3px 0 0" }}>
                  <span>100%</span>
                  <span>50%</span>
                  <span>0%</span>
                </span>
              </div>
            </th>
            <td colSpan={columns.length}>
              <DailyChart columns={columns} />
            </td>
            <td colSpan={ANALYSIS_COLUMNS} className="is-analysis-start">
              <div className="ht-num" style={{ fontSize: 30, fontWeight: 800 }}>{percent(totals.pctSoFar)}%</div>
              <div className="ht-muted" style={{ padding: "0 8px" }}>consistency on days so far</div>
            </td>
          </tr>
          <ScoreRow field="mood" label="Mood" columns={columns} onOpen={setPicker} />
          <ScoreRow field="motivation" label="Motivation" columns={columns} onOpen={setPicker} />
        </tbody>
      </table>

      {picker && (
        <ScorePicker
          anchor={picker.anchor}
          value={picker.value}
          label={`${picker.label} on ${longDate(picker.key)}`}
          onClose={closePicker}
          onPick={(score) => {
            onScore(picker.key, picker.field, score);
            closePicker();
          }}
        />
      )}
    </div>
  );
};

export default HabitSheet;
