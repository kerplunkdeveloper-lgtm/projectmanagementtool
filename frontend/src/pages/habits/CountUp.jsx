import { useEffect, useRef, useState } from "react";

// A number that rolls from what it showed before to its new value
const CountUp = ({ value, suffix = "", duration = 700 }) => {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    const jump = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    let began;
    const step = (time) => {
      began ??= time;
      const t = jump ? 1 : Math.min(1, (time - began) / duration);
      const next = Math.round(start + (value - start) * (1 - (1 - t) ** 3));
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return `${shown}${suffix}`;
};

export default CountUp;
