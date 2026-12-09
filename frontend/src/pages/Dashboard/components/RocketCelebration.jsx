import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import supermanImg from "../../../assets/superman.png";

const DURATION_MS = 1800;

// Preload + decode once so the first play has no texture-decode jank.
let preloaded = false;
const preload = () => {
  if (preloaded || typeof Image === "undefined") return;
  preloaded = true;
  const img = new Image();
  img.src = supermanImg;
  img.decode?.().catch(() => {});
};

/**
 * Isolated celebration overlay. It owns its own state, so triggering it
 * never re-renders the (huge) parent dashboard. Call ref.current.play().
 */
const RocketCelebration = forwardRef(function RocketCelebration(_, ref) {
  const [runId, setRunId] = useState(0); // 0 = hidden
  const timerRef = useRef(null);

  useEffect(() => {
    preload();
    return () => clearTimeout(timerRef.current);
  }, []);

  const play = useCallback(() => {
    clearTimeout(timerRef.current);
    // new key restarts the CSS animation if clicked again mid-flight
    setRunId((n) => n + 1);
    timerRef.current = setTimeout(() => setRunId(0), DURATION_MS + 50);
  }, []);

  useImperativeHandle(ref, () => ({ play }), [play]);

  if (!runId || typeof document === "undefined") return null;

  return createPortal(
    <div
      key={runId}
      className="fixed inset-0 z-[999999] pointer-events-none overflow-hidden select-none"
    >
      <style>{`
        @keyframes launchSuperman {
          0%   { transform: translate3d(-12vw, 85vh, 0) rotate(-8deg) scale(0.7); opacity: 0; }
          15%  { opacity: 1; }
          50%  { transform: translate3d(46vw, 38vh, 0) rotate(-12deg) scale(1.1); opacity: 1; }
          85%  { opacity: 1; }
          100% { transform: translate3d(108vw, -22vh, 0) rotate(-14deg) scale(0.8); opacity: 0; }
        }
        .superman-container {
          position: absolute;
          top: 0;
          left: 0;
          width: 260px;
          height: 260px;
          animation: launchSuperman ${DURATION_MS}ms cubic-bezier(0.45, 0.05, 0.4, 0.95) forwards;
          will-change: transform, opacity;
          backface-visibility: hidden;
        }
      `}</style>
      <div className="superman-container">
        <img
          src={supermanImg}
          alt=""
          decoding="async"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    </div>,
    document.body,
  );
});

export default memo(RocketCelebration);
