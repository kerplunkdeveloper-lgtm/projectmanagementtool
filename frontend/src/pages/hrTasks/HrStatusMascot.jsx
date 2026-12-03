import React from "react";

// Same character as the reference mascot (leaf sprout robot with a dark screen
// face and a chest badge), re-coloured and re-posed for each HR task status.
// Pure SVG, so no image files are needed.
const THEME = {
  notStarted: { light: "#e0e7ff", base: "#818cf8", dark: "#4f46e5", eye: "#c7d2fe", leaf: "#a5b4fc" },
  inProgress: { light: "#bbf7d0", base: "#4ade80", dark: "#16a34a", eye: "#67e8f9", leaf: "#22c55e" },
  onHold: { light: "#fde68a", base: "#fbbf24", dark: "#d97706", eye: "#fef3c7", leaf: "#f59e0b" },
  overdue: { light: "#fecdd3", base: "#fb7185", dark: "#e11d48", eye: "#ffe4e6", leaf: "#f43f5e" },
  completed: { light: "#a7f3d0", base: "#34d399", dark: "#059669", eye: "#67e8f9", leaf: "#10b981" },
};

// Arm end points: [left hand, right hand]
const POSE = {
  notStarted: [[28, 81], [72, 81]],
  inProgress: [[28, 81], [78, 55]], // waving
  onHold: [[31, 83], [69, 83]],
  overdue: [[23, 58], [77, 58]], // both arms up
  completed: [[23, 58], [77, 56]], // cheering
};

const Eyes = ({ mood, eye }) => {
  const stroke = { fill: "none", stroke: eye, strokeWidth: 3.2, strokeLinecap: "round" };
  switch (mood) {
    case "notStarted": // sleepy
      return (
        <g {...stroke}>
          <path d="M34 42 q5 4 10 0" />
          <path d="M56 42 q5 4 10 0" />
        </g>
      );
    case "inProgress": // wink
      return (
        <g>
          <circle cx="39" cy="41" r="5" fill={eye} />
          <circle cx="40.6" cy="39.4" r="1.6" fill="#0f172a" opacity="0.5" />
          <path d="M56 42 q5 -5 10 0" {...stroke} />
        </g>
      );
    case "completed": // happy ^ ^
      return (
        <g {...stroke}>
          <path d="M34 44 q5 -8 10 0" />
          <path d="M56 44 q5 -8 10 0" />
        </g>
      );
    case "overdue": // wide, worried
      return (
        <g>
          <circle cx="39" cy="41" r="6" fill={eye} />
          <circle cx="61" cy="41" r="6" fill={eye} />
          <circle cx="39" cy="42" r="2.6" fill="#0f172a" />
          <circle cx="61" cy="42" r="2.6" fill="#0f172a" />
        </g>
      );
    default: // onHold: calm dots
      return (
        <g fill={eye}>
          <circle cx="39" cy="41" r="4.5" />
          <circle cx="61" cy="41" r="4.5" />
        </g>
      );
  }
};

const Mouth = ({ mood, eye }) => {
  const s = { fill: "none", stroke: eye, strokeWidth: 2.6, strokeLinecap: "round" };
  if (mood === "completed" || mood === "inProgress") return <path d="M44 50 q6 5 12 0" {...s} />;
  if (mood === "overdue") return <ellipse cx="50" cy="51" rx="3" ry="2.6" fill={eye} />;
  if (mood === "onHold") return <path d="M45 51 h10" {...s} />;
  return null;
};

// Glyph inside the chest badge (centered at 50,76)
const Glyph = ({ mood, color }) => {
  const p = { fill: "none", stroke: color, strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" };
  switch (mood) {
    case "notStarted":
      return (
        <g {...p} strokeWidth="2">
          <path d="M45.5 73 h1.5 M45.5 76 h1.5 M45.5 79 h1.5" />
          <path d="M49 73 h5 M49 76 h5 M49 79 h5" />
        </g>
      );
    case "inProgress":
      return (
        <g {...p} strokeWidth="2">
          <circle cx="50" cy="76" r="4.6" />
          <path d="M50 73.5 v2.8 l2 1.2" />
        </g>
      );
    case "onHold":
      return (
        <g {...p} strokeWidth="2.8">
          <path d="M47.8 73 v6 M52.2 73 v6" />
        </g>
      );
    case "overdue":
      return (
        <g {...p} strokeWidth="2.8">
          <path d="M50 72.6 v4" />
          <circle cx="50" cy="80" r="0.5" />
        </g>
      );
    default:
      return (
        <g {...p} strokeWidth="2.8">
          <path d="M46.6 76.2 l2.6 2.8 l4.8 -5.6" />
        </g>
      );
  }
};

const HrStatusMascot = ({ mood = "notStarted", className = "" }) => {
  const t = THEME[mood] || THEME.notStarted;
  const [lHand, rHand] = POSE[mood] || POSE.notStarted;
  const gid = `hrm-${mood}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.light} />
          <stop offset="0.55" stopColor={t.base} />
          <stop offset="1" stopColor={t.dark} />
        </linearGradient>
      </defs>

      {/* ground shadow */}
      <ellipse cx="50" cy="94" rx="24" ry="3.6" fill="#0f172a" opacity="0.13" />

      {/* leaf sprout */}
      <path d="M50 21 Q50 14 50 11" stroke={t.dark} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <ellipse cx="43" cy="11" rx="8" ry="4.2" fill={t.leaf} transform="rotate(-28 43 11)" />
      <ellipse cx="57" cy="10" rx="8" ry="4.2" fill={t.base} transform="rotate(24 57 10)" />
      <path d="M38 11 q4 -2 8 0" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" fill="none" transform="rotate(-28 43 11)" />

      {/* arms (behind the body) */}
      <g stroke={`url(#${gid})`} strokeWidth="7.5" strokeLinecap="round" fill="none">
        <line x1="35" y1="72" x2={lHand[0]} y2={lHand[1]} />
        <line x1="65" y1="72" x2={rHand[0]} y2={rHand[1]} />
      </g>
      {mood === "inProgress" && (
        <g stroke={t.dark} strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.8">
          <path d="M84 50 q3 3 1 7" />
          <path d="M87 46 q5 5 2 11" />
        </g>
      )}

      {/* feet */}
      <ellipse cx="42" cy="90" rx="6" ry="3.4" fill={t.dark} />
      <ellipse cx="58" cy="90" rx="6" ry="3.4" fill={t.dark} />

      {/* body */}
      <rect x="34" y="62" width="32" height="27" rx="13" fill={`url(#${gid})`} />
      <path d="M39 68 q4 -3 9 -3" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />

      {/* chest badge */}
      <circle cx="50" cy="76" r="7.5" fill="#fff" />
      <Glyph mood={mood} color={t.dark} />

      {/* ear nubs */}
      <rect x="11" y="33" width="9" height="16" rx="4.5" fill={t.dark} />
      <rect x="80" y="33" width="9" height="16" rx="4.5" fill={t.dark} />

      {/* head */}
      <rect x="16" y="20" width="68" height="46" rx="21" fill={`url(#${gid})`} />
      <path d="M24 29 q8 -6 20 -5" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.65" />

      {/* screen face */}
      <rect x="23" y="27" width="54" height="32" rx="15" fill="#0b1220" />
      <rect x="23" y="27" width="54" height="32" rx="15" fill="none" stroke={t.base} strokeWidth="0.8" opacity="0.5" />
      <Eyes mood={mood} eye={t.eye} />
      <Mouth mood={mood} eye={t.eye} />
      <circle cx="30" cy="51" r="2.3" fill="#fb7185" opacity="0.5" />
      <circle cx="70" cy="51" r="2.3" fill="#fb7185" opacity="0.5" />

      {mood === "notStarted" && (
        <text x="76" y="22" fontSize="11" fontWeight="800" fill={t.dark} opacity="0.85">z</text>
      )}
      {mood === "overdue" && (
        <g>
          <circle cx="82" cy="16" r="8" fill="#fff" stroke={t.dark} strokeWidth="1.6">
            <animate attributeName="opacity" values="1;0.4;1" dur="1s" repeatCount="indefinite" />
          </circle>
          <path d="M82 11.5 v5" stroke={t.dark} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="82" cy="20" r="1.1" fill={t.dark} />
        </g>
      )}
    </svg>
  );
};

export default HrStatusMascot;
