import { useEffect, useState } from "react";
import AnimatedEmoji from "./AnimatedEmoji";
import CountUp from "./CountUp";
import Plant from "./Plant";
import { Dialog } from "./HabitDialogs";
import { confettiRain } from "./celebrate";
import { XP_PER_PERFECT_DAY, XP_PER_TICK, unlocksOf } from "./habitRewards";

const BadgeTile = ({ badge, index }) => (
  <li className={`ht-badge ht-rise ${badge.earned ? "is-earned" : ""}`} style={{ "--i": index / 2 }}>
    <AnimatedEmoji char={badge.icon} index={index} loop={badge.earned} className="ht-badge-icon" />
    <div className="text-[13px] font-bold mt-1">{badge.title}</div>
    <div className="ht-muted text-[11px]">{badge.how}</div>
    {badge.earned ? (
      <div className="text-[11px] font-bold mt-1.5" style={{ color: "var(--ht-done)" }}>Earned</div>
    ) : (
      <>
        <div className="ht-bar mt-1.5" style={{ height: 6 }}>
          <span style={{ width: `${(badge.value / badge.target) * 100}%` }} />
        </div>
        <div className="ht-muted ht-num text-[11px] mt-0.5">
          {badge.value} of {badge.target}
        </div>
      </>
    )}
  </li>
);

// The level, the points and the badges. Upright beside today's check-in, wide on its own
export const RewardsCard = ({ rewards }) => {
  const [open, setOpen] = useState(false);
  const { xp, level, badges, earned, nextBadge } = rewards;

  return (
    <section className="ht-panel ht-rise @container p-3 flex flex-col" style={{ "--i": 2 }} aria-label="Rewards">
      <div className="flex-1 grid grid-cols-1 content-between gap-2.5 @2xl:grid-cols-2 @2xl:content-center @2xl:items-center @2xl:gap-6">
        <div className="flex items-center gap-3">
          <div className="ht-stage">
            <Plant level={level.number} size={72} />
          </div>
          <div className="min-w-0 w-full">
            <div className="ht-muted text-xs font-bold">Level {level.number}</div>
            <h2 className="text-base font-extrabold leading-tight">
              {level.name} <AnimatedEmoji char={level.icon} loop />
            </h2>
            <div className="ht-bar mt-1.5" style={{ height: 7 }} role="progressbar" aria-label="Progress to the next level" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${level.progress * 100}%` }} />
            </div>
            <div className="ht-num text-xs font-bold mt-1">
              <CountUp value={xp} suffix=" XP" />
              <span className="ht-muted font-semibold">
                {level.next ? `, ${level.next.at - xp} more to ${level.next.name}` : ", top level"}
              </span>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-2">
          {nextBadge && (
            <div className="ht-next">
              <span className="ht-locked text-2xl">
                <AnimatedEmoji char={nextBadge.icon} loop />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-bold">Next: {nextBadge.title}</span>
                  <span className="ht-muted ht-num text-xs font-bold">
                    {nextBadge.value}/{nextBadge.target}
                  </span>
                </div>
                <div className="ht-muted text-[11px]">{nextBadge.how}</div>
                <div className="ht-bar mt-1.5" style={{ height: 6 }}>
                  <span style={{ width: `${(nextBadge.value / nextBadge.target) * 100}%` }} />
                </div>
              </div>
            </div>
          )}
          {earned.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 @2xl:justify-start">
              {earned.slice(-6).map((badge, i) => (
                <span key={badge.id} className="ht-medal" title={`${badge.title}: ${badge.how}`} tabIndex={0} aria-label={badge.title}>
                  <AnimatedEmoji char={badge.icon} index={i} loop />
                </span>
              ))}
            </div>
          )}
          <button type="button" className="ht-btn w-full" onClick={() => setOpen(true)}>
            All badges, {earned.length} of {badges.length}
          </button>
        </div>
      </div>

      {open && (
        <Dialog title="Your badges" onClose={() => setOpen(false)} wide>
          <p className="ht-muted text-xs mb-3">
            {XP_PER_TICK} XP for each tick, {XP_PER_PERFECT_DAY} more for a perfect day.
          </p>
          <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3">
            {badges.map((badge, i) => (
              <BadgeTile key={badge.id} badge={badge} index={i} />
            ))}
          </ul>
        </Dialog>
      )}
    </section>
  );
};

const readSeen = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

// Pops up once for each new badge or level. The first visit only notes what was already earned.
export const Celebrations = ({ userId, rewards }) => {
  const key = `habit_seen_${userId}`;
  const unlocks = unlocksOf(rewards);
  const [seen, setSeen] = useState(() => readSeen(key) ?? unlocks.map((u) => u.id));
  const [shownId, setShownId] = useState(null);

  const fresh = unlocks.filter((u) => !seen.includes(u.id));
  const nextId = fresh[0]?.id;
  const item = fresh.find((u) => u.id === shownId);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(seen));
    } catch {
      // Private browsing: the popup may repeat next time
    }
  }, [key, seen]);

  // A short pause, so the tick animation is seen first
  useEffect(() => {
    if (!nextId) return undefined;
    const timer = setTimeout(() => setShownId(nextId), 800);
    return () => clearTimeout(timer);
  }, [nextId]);

  useEffect(() => {
    if (item?.id) confettiRain(90);
  }, [item?.id]);

  if (!item) return null;
  // The button steps through them one by one; closing the window dismisses them all
  const next = () => setSeen((list) => [...list, item.id]);
  const closeAll = () => setSeen((list) => [...list, ...fresh.map((u) => u.id)]);

  return (
    <Dialog title={item.kind} onClose={closeAll} keepOnBackdrop>
      <div className="text-center" role="status">
        <div key={item.id} className="ht-unlock-art">
          <span className="ht-unlock-emoji">
            <AnimatedEmoji char={item.icon} loop />
          </span>
        </div>
        <div className="text-2xl font-extrabold mt-2">{item.title}</div>
        <p className="ht-muted text-sm mt-1">{item.detail}</p>
        <button data-autofocus type="button" className="ht-btn ht-btn-solid mt-5 px-8" onClick={next}>
          {fresh.length > 1 ? `Next, ${fresh.length - 1} more` : "Nice!"}
        </button>
      </div>
    </Dialog>
  );
};
