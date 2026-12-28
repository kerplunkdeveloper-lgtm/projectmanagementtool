import { useEffect, useMemo, useRef } from "react";
import AnimatedEmoji from "./AnimatedEmoji";
import { fromKey, historyWeeks, monthInsights, percent } from "./habitStats";

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const Finding = ({ title, value, detail }) => (
  <div className="py-2.5 border-b last:border-b-0" style={{ borderColor: "var(--ht-line)" }}>
    <div className="ht-muted text-[11px] font-semibold">{title}</div>
    <div className="text-sm font-bold truncate">{value}</div>
    <div className="ht-muted text-[11px]">{detail}</div>
  </div>
);

const Named = ({ habit }) => (
  <>
    <AnimatedEmoji char={habit.icon} loop /> {habit.name}
  </>
);

const Insights = ({ view, habits, index, today }) => {
  const found = useMemo(() => monthInsights(view), [view]);
  const weeks = useMemo(() => historyWeeks(habits, index, today), [habits, index, today]);
  const scrollRef = useRef(null);
  const empty = !found.strongest && !found.bestDay && !found.mood;

  // Newest weeks are on the right
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, []);

  return (
    <div className="ht-rise grid gap-3 xl:grid-cols-[minmax(260px,340px)_1fr]" style={{ "--i": 4 }}>
      <section className="ht-panel p-4">
        <h2 className="text-sm font-bold mb-1">What this month shows</h2>
        {empty && <p className="ht-muted text-xs py-2">Tick a few days and your patterns will show up here.</p>}
        {found.strongest && (
          <>
            <Finding
              title="Strongest habit"
              value={<Named habit={found.strongest.habit} />}
              detail={`${percent(found.strongest.pctSoFar)}% of planned days`}
            />
            <Finding
              title="Needs attention"
              value={<Named habit={found.weakest.habit} />}
              detail={`${percent(found.weakest.pctSoFar)}% of planned days`}
            />
          </>
        )}
        {found.bestDay && (
          <Finding title="Best weekday" value={WEEKDAY_NAMES[found.bestDay.dow]} detail={`${percent(found.bestDay.pct)}% done on average`} />
        )}
        {found.mood && (
          <Finding
            title="Mood and habits"
            value={`${found.mood.good.toFixed(1)} against ${found.mood.rest.toFixed(1)} of 10`}
            detail="Average mood on days with 70% or more done, against other days"
          />
        )}
      </section>

      <section className="ht-panel p-4 min-w-0">
        <h2 className="text-sm font-bold mb-3">The last 12 months</h2>
        <div ref={scrollRef} className="overflow-x-auto pb-1">
          <div className="ht-heat" role="img" aria-label="Calendar of how much was done each day over the last year">
            {weeks.map((week, w) => (
              <div key={week[0].key} style={{ "--w": w }}>
                {week.map((day) =>
                  day.level === null ? (
                    <span key={day.key} />
                  ) : (
                    <span
                      key={day.key}
                      data-level={day.level}
                      title={`${fromKey(day.key).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}: ${day.due ? `${day.done} of ${day.due} done` : "nothing planned"}`}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="ht-muted text-[11px] flex items-center justify-end gap-1 mt-2">
          Less
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className="ht-heat-key" data-level={level} />
          ))}
          More
        </div>
      </section>
    </div>
  );
};

export default Insights;
