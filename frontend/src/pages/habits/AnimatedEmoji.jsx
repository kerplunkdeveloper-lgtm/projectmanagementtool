// Each habit emoji moves the way its activity does: the clock rings, the weight lifts,
// the shower drips. The motions themselves are in habitsMotion.css.
const MOTIONS = {
  ring: ["⏰", "🔔"],
  lift: ["🏋️", "🏋", "💪", "🎈", "🚀"],
  flip: ["📚", "📖", "🗓️", "🗓", "💎"],
  coin: ["💰", "🪙", "🏅", "🏆", "💯"],
  type: ["💻", "⌨️", "📱"],
  shake: ["🚱", "📵", "🚭", "🚫", "⚡"],
  drip: ["🚿", "💧", "🌧️"],
  write: ["📝", "✏️", "🎨", "🎸"],
  run: ["🏃", "🚶", "🚴", "👣"],
  breathe: ["🧘", "😴", "🙏", "🧠", "🌈"],
  grow: ["🌱", "🌿", "🥗", "🌳", "🌲", "🪴", "🌰", "🌸", "🍎", "🏡", "🏞️"],
  flicker: ["🔥"],
  spin: ["⭐", "🌟", "🎯", "👑"],
};

const LOOKUP = new Map(Object.entries(MOTIONS).flatMap(([motion, list]) => list.map((emoji) => [emoji, motion])));

// loop: plays now and then on its own; index staggers neighbours so they take turns
const AnimatedEmoji = ({ char, loop = false, index = 0, className = "" }) => (
  <span aria-hidden="true" className={`ht-em ht-em-${LOOKUP.get(char) || "pop"} ${loop ? "is-looping" : ""} ${className}`} style={{ "--i": index }}>
    {char}
  </span>
);

export default AnimatedEmoji;
