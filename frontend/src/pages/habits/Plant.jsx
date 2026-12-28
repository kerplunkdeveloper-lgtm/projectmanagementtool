// The level, drawn: one plant that grows from a seed to a fruiting tree as points add up
const LEAF = "M0 0 C5 -9 18 -9 23 0 C18 8 5 8 0 0 Z";

// [x, y, angle] for the leaves of the first four stages
const LEAVES = [
  [],
  [[60, 80, -35], [60, 80, 215]],
  [[60, 82, -20], [60, 82, 200], [60, 68, -45], [60, 68, 225]],
  [[60, 84, -15], [60, 84, 195], [60, 70, -35], [60, 70, 215], [60, 56, -55], [60, 56, 235]],
];
const BLOSSOMS = [[42, 38], [63, 22], [80, 41], [52, 55], [72, 57], [60, 39]];
const FRUITS = [[46, 50], [74, 31], [56, 29], [78, 54], [36, 42]];

const Plant = ({ level, size = 112 }) => {
  const stage = Math.min(level, 4);
  const tree = level >= 5;
  const spread = Math.min(1, 0.68 + (level - 5) * 0.08);

  return (
    // The key restarts the growing animation at every new level
    <svg key={level} className="ht-plant" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`Your plant at level ${level}`}>
      {level >= 9 && <circle className="ht-sun" cx="100" cy="18" r="9" fill="#facc15" />}

      {level === 1 && (
        <g className="ht-grow" style={{ "--i": 1 }}>
          <ellipse cx="60" cy="92" rx="8" ry="6" fill="#a9744a" />
          <g transform="translate(60 87) rotate(-60)">
            <path className="ht-leaf" d="M0 0 C3 -5 9 -5 12 0 C9 4 3 4 0 0 Z" fill="var(--ht-leaf)" />
          </g>
        </g>
      )}

      {!tree && level > 1 && (
        <g className="ht-grow" style={{ "--i": 1 }}>
          <path d={`M60 96 Q57 80 60 ${94 - stage * 12}`} stroke="var(--ht-leaf)" strokeWidth="4" fill="none" strokeLinecap="round" />
          {LEAVES[stage - 1].map(([x, y, angle], i) => (
            <g key={`${y}${angle}`} transform={`translate(${x} ${y}) rotate(${angle})`}>
              <path className="ht-leaf" style={{ "--i": i }} d={LEAF} fill="var(--ht-leaf)" opacity={i % 2 ? 0.8 : 1} />
            </g>
          ))}
        </g>
      )}

      {tree && (
        <g className="ht-grow" style={{ "--i": 1 }}>
          <path d="M55 96 C58 78 57 66 56 56 L64 56 C63 66 62 78 66 96 Z" fill="#8b5e3c" />
          <g className="ht-canopy">
            <g transform={`translate(60 56) scale(${spread}) translate(-60 -56)`}>
              <circle cx="40" cy="46" r="19" fill="var(--ht-leaf)" opacity="0.75" />
              <circle cx="80" cy="46" r="19" fill="var(--ht-leaf)" opacity="0.75" />
              <circle cx="60" cy="32" r="23" fill="var(--ht-leaf)" />
              <circle cx="60" cy="52" r="21" fill="var(--ht-leaf)" opacity="0.9" />
              {level >= 7 && BLOSSOMS.map(([x, y], i) => <circle key={x + y} className="ht-bud" style={{ "--i": i }} cx={x} cy={y} r="3.6" fill="#f9a8d4" />)}
              {level >= 8 && FRUITS.map(([x, y], i) => <circle key={x + y} className="ht-bud" style={{ "--i": i + 3 }} cx={x} cy={y} r="4.2" fill="#ef4444" />)}
            </g>
          </g>
        </g>
      )}

      {level >= 10 && (
        <g className="ht-bird" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M10 24 q5 -6 10 0 q5 -6 10 0" />
          <path d="M22 40 q4 -5 8 0 q4 -5 8 0" />
        </g>
      )}

      <ellipse cx="60" cy="96" rx="28" ry="5" fill="#5b3f2a" />
      <path d="M32 96 L38 115 Q39 118 43 118 L77 118 Q81 118 82 115 L88 96 Z" fill="#c9773f" />
      <rect x="29" y="93" width="62" height="7" rx="3" fill="#de8a4c" />
    </svg>
  );
};

export default Plant;
