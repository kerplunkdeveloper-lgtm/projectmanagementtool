import { useEffect, useRef } from "react";
import { useSocketContext } from "../../../context/SocketContext";

/**
 * Live refresh for Quality pages, without refetch storms.
 *  - only reacts to the given record types ("errors" | "escalations" | "qc"); empty = all
 *  - bursts of updates are collapsed into one refetch (debounced)
 *  - while the browser tab is hidden nothing is fetched; one refetch runs when it is shown again
 */
export default function useQualitySync(types, onUpdate, delay = 500) {
  const { socket } = useSocketContext() || {};
  const callbackRef = useRef(onUpdate);
  const typesKey = (types || []).join(",");

  useEffect(() => {
    callbackRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!socket) return undefined;
    const wanted = typesKey ? typesKey.split(",") : null;
    let timer = null;
    let stale = false;

    const run = () => {
      if (document.hidden) {
        stale = true;
        return;
      }
      stale = false;
      callbackRef.current?.();
    };
    const onEvent = (payload) => {
      if (wanted && payload?.type && !wanted.includes(payload.type)) return;
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    };
    const onVisible = () => {
      if (!document.hidden && stale) run();
    };

    socket.on("quality_updated", onEvent);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      socket.off("quality_updated", onEvent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [socket, typesKey, delay]);
}
