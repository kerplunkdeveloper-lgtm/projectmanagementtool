import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { useSelector, useDispatch } from "react-redux";
import { userProfileUpdated } from "../features/users/userSlice";

const SocketContext = createContext(null);

// Same ids (order ignored)? Used to skip presence broadcasts that change nothing.
const sameIdList = (a, b) => {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
};

// Helper to compute clean socket URL
const getSocketUrl = () => {
  let baseUrl = import.meta.env.VITE_API_BASE_URL;

  // In live production browser environment (not running on localhost):
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    // If baseUrl is pointing to localhost or missing, fallback to current origin
    if (!baseUrl || baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1")) {
      return window.location.origin;
    }
  }

  if (!baseUrl) {
    return typeof window !== "undefined" ? window.location.origin : "http://localhost:5001";
  }

  // Strip trailing /api and trailing slashes so Socket.io connects to root namespace
  return baseUrl.replace(/\/api\/?$/, "").replace(/\/+$/, "");
};

/**
 * SocketProvider — App-level single socket connection.
 * DashboardLayout-ல் wrap பண்ணு → எல்லா pages-லயும் same socket use ஆகும்.
 *
 * FIX: socket is stored in STATE (not just ref) so child components
 * re-render when the socket becomes available after async connect.
 */
export const SocketProvider = ({ children }) => {
  const dispatch = useDispatch();
  const { user, originalAdminUser } = useSelector((state) => state.auth);
  const userId = user?._id || user?.id;
  const isImpersonating = Boolean(
    originalAdminUser ||
    (typeof window !== "undefined" && localStorage.getItem("originalAdminUser"))
  );

  // socket stored in STATE so children re-render when it's ready
  const [socket, setSocket] = useState(null);

  // Global online presence state — all pages share this
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [userPresence, setUserPresence] = useState({}); // userId -> { status, lastSeen }

  useEffect(() => {
    if (!userId) return;

    const socketUrl = getSocketUrl();

    // Create socket only once per user session
    const socketInstance = io(socketUrl, {
      // The server takes the user from this token. Read on every (re)connect, so it is never stale
      auth: (cb) => cb({ token: localStorage.getItem("token") }),
      transports: ["websocket", "polling"],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    // Store in state → triggers re-render so children can access it
    setSocket(socketInstance);

    // socket.io does not retry a refused connection by itself (e.g. the database was briefly down)
    let retryTimer;
    socketInstance.on("connect_error", () => {
      if (!socketInstance.active) retryTimer = setTimeout(() => socketInstance.connect(), 10000);
    });

    // Emit join when connected (and on reconnect)
    socketInstance.on("connect", () => {
      socketInstance.emit("join", { userId: userId.toString(), isImpersonating });
    });

    if (socketInstance.io) {
      socketInstance.io.on("reconnect", () => {
        socketInstance.emit("join", { userId: userId.toString(), isImpersonating });
      });
    }

    // Full online list broadcast (sent to everyone whenever anyone joins/leaves).
    // Keep the previous state when nothing changed so the whole app doesn't re-render.
    socketInstance.on("online_users_list", (userIds) => {
      const ids = Array.isArray(userIds) ? userIds.map((id) => id.toString()) : [];
      const idSet = new Set(ids);
      setOnlineUserIds((prev) => (sameIdList(prev, ids) ? prev : ids));
      setUserPresence((prev) => {
        let changed = false;
        const next = { ...prev };
        Object.keys(next).forEach((uid) => {
          if (!idSet.has(uid) && next[uid]?.status === "online") {
            next[uid] = { ...next[uid], status: "offline" };
            changed = true;
          }
        });
        ids.forEach((uid) => {
          if (!next[uid] || next[uid].status !== "online") {
            next[uid] = { ...next[uid], status: "online", lastSeen: new Date() };
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    });

    // Full presence snapshot (sent on join)
    socketInstance.on("presence_state", (presenceMap) => {
      if (presenceMap && typeof presenceMap === "object") {
        setUserPresence(presenceMap);
      }
    });

    // Individual presence update
    socketInstance.on("user:presence", ({ userId: targetId, status, lastSeen }) => {
      if (!targetId) return;
      const idStr = targetId.toString();

      setUserPresence((prev) => ({
        ...prev,
        [idStr]: { status, lastSeen: lastSeen ? new Date(lastSeen) : new Date() },
      }));

      // "away" still treated as online — user may be in another software
      setOnlineUserIds((prev) => {
        if (status === "online" || status === "away") {
          return prev.includes(idStr) ? prev : [...prev, idStr];
        } else {
          // Only "offline" removes from online list
          return prev.includes(idStr) ? prev.filter((id) => id !== idStr) : prev;
        }
      });
    });

    // Real-time user profile / photo update
    socketInstance.on("user_profile_updated", ({ userId: targetId, profile }) => {
      if (!targetId || !profile) return;
      dispatch(userProfileUpdated({ userId: targetId, profile }));
    });

    return () => {
      clearTimeout(retryTimer);
      socketInstance.disconnect();
      setSocket(null);
    };
  }, [userId, isImpersonating]);

  // O(1) online lookups ("away" users are in this list too, so they count as online)
  const onlineIdSet = useMemo(
    () => new Set(onlineUserIds.map((id) => id.toString())),
    [onlineUserIds],
  );
  const isOnline = useCallback(
    (targetId) => {
      if (!targetId) return false;
      const idStr = (targetId?._id || targetId?.id || targetId).toString();
      return onlineIdSet.has(idStr);
    },
    [onlineIdSet],
  );

  // Stable value: consumers only re-render when socket/presence actually change,
  // not every time the layout above re-renders.
  const value = useMemo(
    () => ({
      socket, // STATE-based → children re-render when socket is ready ✅
      onlineUserIds,
      userPresence,
      isOnline,
    }),
    [socket, onlineUserIds, userPresence, isOnline],
  );

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

/** Hook to consume socket context */
export const useSocketContext = () => useContext(SocketContext);
