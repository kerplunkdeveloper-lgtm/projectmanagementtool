import React from "react";

// Presence dot: online = green with a blinking ripple, offline = red.
// Colours are inline (fixed) so accent themes / global dark-mode overrides can't remap them.
const ONLINE = "#22c55e";
const OFFLINE = "#ef4444";

const PresenceDot = ({ online, size = 12, floating = true, className = "" }) => {
  const color = online ? ONLINE : OFFLINE;
  return (
    <span
      className={`${floating ? "absolute bottom-0 right-0" : "relative shrink-0"} inline-flex ${className}`}
      style={{ width: size, height: size }}
      title={online ? "Online" : "Offline"}
      aria-label={online ? "Online" : "Offline"}
    >
      {online && (
        <span
          className="absolute inline-flex w-full h-full rounded-full opacity-75 animate-ping motion-reduce:animate-none"
          style={{ backgroundColor: ONLINE }}
        />
      )}
      <span
        className="relative inline-flex w-full h-full rounded-full border-2 border-white dark:border-slate-900"
        style={{
          backgroundColor: color,
          boxShadow: `0 0 ${online ? 6 : 4}px ${color}${online ? "e6" : "99"}`,
        }}
      />
    </span>
  );
};

export default React.memo(PresenceDot);
