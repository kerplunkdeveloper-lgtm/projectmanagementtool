// Points, levels and badges, worked out from the habit records. Nothing extra is stored,
// so they always match what is ticked on the sheet.
import { habitStreak, isDone, isDue, perfectStreak } from "./habitStats";

export const XP_PER_TICK = 10;
export const XP_PER_PERFECT_DAY = 30;

// Each level is the next stage of the same plant
export const LEVELS = [
  { at: 0, name: "Seed", icon: "🌰" },
  { at: 100, name: "Sprout", icon: "🌱" },
  { at: 300, name: "Seedling", icon: "🌿" },
  { at: 700, name: "Sapling", icon: "🪴" },
  { at: 1500, name: "Young tree", icon: "🌲" },
  { at: 3000, name: "Tree", icon: "🌳" },
  { at: 5000, name: "In bloom", icon: "🌸" },
  { at: 8000, name: "Fruit tree", icon: "🍎" },
  { at: 12000, name: "Grove", icon: "🏡" },
  { at: 18000, name: "Forest", icon: "🏞️" },
];

const BADGES = [
  { id: "first-tick", icon: "👣", title: "First step", how: "Tick your first habit", target: 1, stat: "ticks" },
  { id: "ticks-50", icon: "🎈", title: "Warming up", how: "Tick habits 50 times", target: 50, stat: "ticks" },
  { id: "ticks-100", icon: "💯", title: "Century", how: "Tick habits 100 times", target: 100, stat: "ticks" },
  { id: "perfect-1", icon: "⭐", title: "Perfect day", how: "Finish every planned habit in one day", target: 1, stat: "perfectDays" },
  { id: "streak-7", icon: "🔥", title: "On fire", how: "Keep one habit going for 7 planned days", target: 7, stat: "habitRun" },
  { id: "mood-7", icon: "🧠", title: "Self aware", how: "Rate your mood on 7 days", target: 7, stat: "moodDays" },
  { id: "all-rounder", icon: "🌈", title: "All-rounder", how: "Finish 5 or more habits on a perfect day", target: 5, stat: "bigDay" },
  { id: "run-7", icon: "🌟", title: "Perfect week", how: "7 perfect days in a row", target: 7, stat: "perfectRun" },
  { id: "perfect-10", icon: "🏅", title: "Ten out of ten", how: "Reach 10 perfect days", target: 10, stat: "perfectDays" },
  { id: "ticks-500", icon: "🚀", title: "Lift off", how: "Tick habits 500 times", target: 500, stat: "ticks" },
  { id: "streak-30", icon: "⚡", title: "Unstoppable", how: "Keep one habit going for 30 planned days", target: 30, stat: "habitRun" },
  { id: "run-30", icon: "🏆", title: "Perfect month", how: "30 perfect days in a row", target: 30, stat: "perfectRun" },
  { id: "streak-100", icon: "👑", title: "Legend", how: "Keep one habit going for 100 planned days", target: 100, stat: "habitRun" },
  { id: "ticks-1000", icon: "💎", title: "Diamond", how: "Tick habits 1000 times", target: 1000, stat: "ticks" },
];

export const levelFor = (xp) => {
  let at = 0;
  while (at + 1 < LEVELS.length && xp >= LEVELS[at + 1].at) at += 1;
  const next = LEVELS[at + 1] || null;
  return {
    number: at + 1,
    ...LEVELS[at],
    next,
    progress: next ? (xp - LEVELS[at].at) / (next.at - LEVELS[at].at) : 1,
  };
};

// Totals over everything recorded up to today
const tally = (habits, index, today) => {
  const stats = { ticks: 0, perfectDays: 0, moodDays: 0, bigDay: 0 };
  for (const [date, record] of index) {
    if (date > today) continue;
    if (record.mood !== null) stats.moodDays += 1;
    if (!record.done.size) continue;
    const due = habits.filter((h) => isDue(h, date));
    const done = due.filter((h) => isDone(index, date, h._id)).length;
    stats.ticks += done;
    if (due.length && done === due.length) {
      stats.perfectDays += 1;
      stats.bigDay = Math.max(stats.bigDay, done);
    }
  }
  stats.habitRun = habits.reduce((best, h) => Math.max(best, habitStreak(h, index, today).best), 0);
  stats.perfectRun = perfectStreak(habits, index, today).best;
  return stats;
};

export const computeRewards = (habits, index, today) => {
  const stats = tally(habits, index, today);
  const xp = stats.ticks * XP_PER_TICK + stats.perfectDays * XP_PER_PERFECT_DAY;
  const level = levelFor(xp);
  const badges = BADGES.map((badge) => {
    const value = Math.min(stats[badge.stat], badge.target);
    return { ...badge, value, earned: value >= badge.target };
  });
  const earned = badges.filter((b) => b.earned);
  // The locked badge closest to being earned
  const nextBadge = badges.filter((b) => !b.earned).sort((a, b) => b.value / b.target - a.value / a.target)[0] || null;
  return { xp, level, badges, earned, nextBadge, stats };
};

// Everything that deserves a celebration the first time it happens
export const unlocksOf = ({ earned, level }) => [
  ...earned.map((b) => ({ id: b.id, icon: b.icon, title: b.title, detail: b.how, kind: "Badge unlocked" })),
  ...LEVELS.slice(1, level.number).map((l, i) => ({
    id: `level-${i + 2}`,
    icon: l.icon,
    title: `Level ${i + 2}: ${l.name}`,
    detail: "Your plant has grown",
    kind: "Level up",
  })),
];
