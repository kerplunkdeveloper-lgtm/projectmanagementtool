import { useEffect, useRef } from "react";
import { useSocketContext } from "../context/SocketContext";

// Subscribes to live HR events ("hr_realtime") pushed by the server.
// payload: { kind: "candidate" | "feedback", action: "created" | "changed", id?, name?, actor? }
const useHrRealtime = (handler) => {
  const { socket } = useSocketContext() || {};
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!socket) return undefined;
    const on = (payload) => ref.current?.(payload);
    socket.on("hr_realtime", on);
    return () => socket.off("hr_realtime", on);
  }, [socket]);
};

export default useHrRealtime;
