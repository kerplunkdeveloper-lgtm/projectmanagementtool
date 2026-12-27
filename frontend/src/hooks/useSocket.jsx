import { useEffect, useRef } from "react";
import { getBaseTitle } from "../utils/pageTitle";
import { io } from "socket.io-client";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useNavigate } from "react-router-dom";
import { addNotification } from "../features/notifications/notificationSlice";
import { logoutUser } from "../features/auth/authSlice";
import { apiSlice } from "../features/api/apiSlice";
import { incrementUnreadCount, receiveMessage } from "../features/chat/chatSlice";
import toast from "react-hot-toast";
import { FiBell, FiX, FiMessageSquare, FiFileText, FiBriefcase } from "react-icons/fi";
import { useSocketContext } from "../context/SocketContext";

import { playNotificationSound, playDirectMessageSound, playMomSound, setCustomSounds } from "../utils/sound";
import axiosInstance from "../services/axiosInstance";
import { showDesktopNotification, isTabInBackground } from "../utils/desktopNotify";

const getSenderAvatar = (sender) => {
  if (!sender) return "";
  return (
    (typeof sender?.profile?.profileImage === "object"
      ? sender?.profile?.profileImage?.url
      : sender?.profile?.profileImage) ||
    (typeof sender?.profileImage === "object"
      ? sender?.profileImage?.url
      : sender?.profileImage) ||
    sender?.avatar ||
    ""
  );
};

// "?shoot=<id>" opens the shoot directly on the shoot calendar.
const shootQuery = (notification) => {
  const id = typeof notification?.shoot === "object" ? notification.shoot?._id : notification?.shoot;
  return id ? `?shoot=${id}` : "";
};

let titleFlashInterval = null;
let originalTitle =
  typeof document !== "undefined" ? document.title : "Project Management Tool";

const flashTabTitle = (message) => {
  if (typeof window === "undefined") return;

  // Pages that name their tab (setBaseTitle) are read live below, so a flash never restores a page the user has left
  const currentDocTitle = document.title;
  if (currentDocTitle && !currentDocTitle.startsWith("🔔")) {
    originalTitle = currentDocTitle;
  }

  if (window.titleFlashInterval) {
    clearInterval(window.titleFlashInterval);
  }

  let showFlash = true;
  window.titleFlashInterval = setInterval(() => {
    document.title = showFlash
      ? `🔔 ${message}`
      : getBaseTitle() || originalTitle || "Project Management Tool";
    showFlash = !showFlash;
  }, 1200);
};

const clearTabTitleFlash = () => {
  if (typeof window === "undefined") return;
  if (window.titleFlashInterval) {
    clearInterval(window.titleFlashInterval);
    window.titleFlashInterval = null;
    document.title = getBaseTitle() || originalTitle || "Project Management Tool";
  }
};

// Clear title flash on user activity / focus (BUG-12 FIX: prevent duplicate listeners)
if (typeof window !== "undefined" && !window.__titleFlashListenersAttached) {
  window.__titleFlashListenersAttached = true;
  window.addEventListener("focus", clearTabTitleFlash);
  window.addEventListener("click", clearTabTitleFlash);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      clearTabTitleFlash();
    }
  });
}

const getSocketUrl = () => {
  let baseUrl = import.meta.env.VITE_API_BASE_URL;
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    if (!baseUrl || baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1")) {
      return window.location.origin;
    }
  }
  if (!baseUrl) {
    return typeof window !== "undefined" ? window.location.origin : "http://localhost:5001";
  }
  return baseUrl.replace(/\/api\/?$/, "").replace(/\/+$/, "");
};

const useSocket = (externalSocket) => {
  const socket = useRef();
  const dispatch = useDispatch();
  const store = useStore();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { activeChatId } = useSelector((state) => state.chat);
  const activeChatIdRef = useRef(activeChatId);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  const userId = user?._id || user?.id;
  const userRole = user?.role;
  const socketContext = useSocketContext?.();

  // If externalSocket was passed explicitly (even if null while waiting), prioritize it.
  // Otherwise, fallback to the socket from SocketContext.
  const activeSocket = externalSocket !== undefined ? externalSocket : socketContext?.socket;
  const isExternal = externalSocket !== undefined || Boolean(socketContext);

  useEffect(() => {
    if (userId) {
      // If an external/shared socket is expected but still connecting, wait for it
      if (isExternal && !activeSocket) {
        return;
      }

      let socketInstance = activeSocket;

      if (!isExternal) {
        const socketUrl = getSocketUrl();
        socketInstance = io(socketUrl, {
          auth: (cb) => cb({ token: localStorage.getItem("token") }),
          transports: ["websocket", "polling"],
          withCredentials: true,
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
        });

        socketInstance.on("connect", () => {
          const isImpersonating = Boolean(
          typeof window !== "undefined" && localStorage.getItem("originalAdminUser")
        );
        socketInstance.emit("join", { userId: userId.toString(), isImpersonating });
        });
      }

      socket.current = socketInstance;
      if (!socketInstance) return;

      let taskDebounceTimer = null;
      // A socket payload may carry a bare user id; never replace an already populated user with it.
      const keepPopulatedUser = (current, incoming) =>
        incoming && typeof incoming !== "object" && current && typeof current === "object" &&
        String(current._id || current.id) === String(incoming)
          ? current
          : incoming;
      const mergeIncomingTask = (current, incoming) => {
        const merged = { ...current, ...incoming };
        if ("assignedTo" in incoming) merged.assignedTo = keepPopulatedUser(current.assignedTo, incoming.assignedTo);
        if (Array.isArray(incoming.subtasks) && Array.isArray(current.subtasks)) {
          merged.subtasks = incoming.subtasks.map((sub) => {
            const before = current.subtasks.find((item) => String(item._id) === String(sub?._id));
            return before && sub ? { ...sub, assignedTo: keepPopulatedUser(before.assignedTo, sub.assignedTo) } : sub;
          });
        }
        return merged;
      };
      const patchCachedTasksFromSocket = (payload) => {
        if (!payload) return;
        const queries = store.getState()?.api?.queries || {};
        const seenArgs = new Set();

        const applyToArgs = (args) => {
          const keyStr = JSON.stringify(args ?? null);
          if (seenArgs.has(keyStr)) return;
          seenArgs.add(keyStr);

          dispatch(
            apiSlice.util.updateQueryData("getTasks", args, (draft) => {
              if (!Array.isArray(draft)) return;
              if (payload.action === "delete" && payload.taskId) {
                const delId = String(payload.taskId);
                const idx = draft.findIndex((t) => String(t._id) === delId);
                if (idx !== -1) draft.splice(idx, 1);
                return;
              }
              const incomingTask = payload.task;
              if (incomingTask && incomingTask._id) {
                const incomingId = String(incomingTask._id);
                const idx = draft.findIndex((t) => String(t._id) === incomingId);
                if (idx !== -1) {
                  draft[idx] = mergeIncomingTask(draft[idx], incomingTask);
                } else if (payload.action === "create") {
                  draft.unshift(incomingTask);
                }
              }
            })
          );
        };

        Object.keys(queries).forEach((k) => {
          const q = queries[k];
          if (q && q.endpointName === "getTasks" && q.status === "fulfilled") {
            applyToArgs(q.originalArgs);
          }
        });
      };

      const handleSocketReconnectSync = () => {
        if (taskDebounceTimer) clearTimeout(taskDebounceTimer);
        taskDebounceTimer = setTimeout(() => {
          dispatch(apiSlice.util.invalidateTags(["Task"]));
        }, 150);
      };
      const handleTaskUpdated = (payload) => {
        patchCachedTasksFromSocket(payload);
        if (taskDebounceTimer) clearTimeout(taskDebounceTimer);
        taskDebounceTimer = setTimeout(() => {
          dispatch(apiSlice.util.invalidateTags(["Task"]));
        }, 150);
      };

      const handleAccountDeactivated = (data) => {
        toast.error(
          data?.message || "Your account has been deactivated. Please contact your administrator.",
          { duration: 6000, id: "account-deactivated-toast" }
        );
        dispatch(logoutUser());
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        localStorage.removeItem("originalRole");
        localStorage.removeItem("originalAdminUser");
        localStorage.removeItem("originalAdminToken");
        window.location.href = "/";
      };

      const handleDirectMessage = (msg) => {
        if (!msg) return;
        dispatch(receiveMessage({ message: msg, currentUserId: userId }));
      };

      const handleGroupMessage = (msg) => {
        if (!msg) return;
        dispatch(receiveMessage({ message: msg, currentUserId: userId }));
      };

      const handleNotification = (notification) => {
        if (!notification) return;

        // Skip own message notifications if looped back
        const senderId = notification.sender?._id || notification.sender;
        if (senderId && senderId.toString() === userId?.toString()) {
          return;
        }

        const isChatRelated =
          notification.type === "message_received" ||
          notification.type === "mention_received" ||
          notification.type === "reaction_received";

        if (isChatRelated) {
          // Play premium chat chime
          playDirectMessageSound();

          const isMention = notification.type === "mention_received";
          const isReaction = notification.type === "reaction_received";

          // Unread count is already accurately maintained by receiveMessage on direct_message / group_message events

          // If the user is currently viewing this exact chat conversation, suppress the popup
          if (
            !isTabInBackground() &&
            activeChatIdRef.current &&
            notification.chatRoomId &&
            activeChatIdRef.current.toString() === notification.chatRoomId.toString()
          ) {
            return;
          }

          const senderName = notification.sender?.name || "Team Member";
          const senderAvatar = getSenderAvatar(notification.sender);
          const isGroup = notification.chatRoomType === "group" || notification.chatRoomId === "group";
          const roomName = notification.roomName || (isGroup ? "Kerplunk Group" : "Direct Message");

          // Clean message text preview
          let displayMessage = notification.messageData?.text || notification.message || "";
          if (notification.messageData?.messageType === "file") {
            displayMessage = `📁 Sent file: ${notification.messageData?.filename || "Attachment"}`;
          } else if (notification.messageData?.messageType === "sticker") {
            displayMessage = `🎨 Sent a sticker: ${notification.messageData?.sticker || "Sticker"}`;
          } else if (notification.messageData?.messageType === "call") {
            displayMessage = "📞 Started a Video/Audio Meeting";
          } else {
            displayMessage = displayMessage.replace(/^New message( in [^:]+)? from [^:]+: /, "");
            if (displayMessage.startsWith('"') && displayMessage.endsWith('"')) {
              displayMessage = displayMessage.slice(1, -1);
            }
          }

          // Flash tab title
          flashTabTitle(
            isReaction
              ? `${senderName} reacted to your message`
              : isMention
              ? `🔔 ${senderName} mentioned you!`
              : `New message from ${senderName}`
          );

          // OS pop-up when the user is on another tab / app
          showDesktopNotification({
            title: isReaction
              ? `${senderName} reacted to your message`
              : isGroup
              ? `${senderName} in ${roomName}`
              : isMention
              ? `${senderName} mentioned you`
              : senderName,
            body: isReaction ? displayMessage || "Reacted to your message" : displayMessage,
            icon: senderAvatar || undefined,
            tag: `chat-${notification.chatRoomId || senderId || "dm"}`,
            sticky: isMention,
            onClick: () =>
              navigate(
                `/${userRole || "team"}/chat?id=${notification.chatRoomId || ""}${
                  notification.messageId ? `&messageId=${notification.messageId}` : ""
                }`
              ),
          });

          // macOS-style glass notification card (top-right)
          const openChat = () =>
            navigate(
              `/${userRole || "team"}/chat?id=${notification.chatRoomId || ""}${
                notification.messageId ? `&messageId=${notification.messageId}` : ""
              }`
            );
          const subtitle = isReaction
            ? "Reacted to your message"
            : isMention
            ? `Mentioned you${isGroup ? ` in ${roomName}` : ""}`
            : isGroup
            ? roomName
            : "";

          toast.custom(
            (t) => (
              <div
                role="status"
                className={`mac-toast ${t.visible ? "mac-toast-in" : "mac-toast-out"}`}
                onClick={() => {
                  toast.dismiss(t.id);
                  openChat();
                }}
              >
                <div className="flex items-start gap-3">
                  {/* Avatar — always a perfect circle, falls back to initial if the image fails */}
                  <div className="mac-toast-avatar-wrap">
                    {senderAvatar && (
                      <img
                        src={senderAvatar}
                        alt={senderName}
                        className="mac-toast-avatar"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          if (e.currentTarget.nextSibling) e.currentTarget.nextSibling.style.display = "flex";
                        }}
                      />
                    )}
                    <div
                      className="mac-toast-avatar mac-toast-initial"
                      style={senderAvatar ? { display: "none" } : undefined}
                    >
                      {senderName.charAt(0).toUpperCase()}
                    </div>
                    <span className={`mac-toast-badge ${isMention || isReaction ? "warn" : ""}`}>
                      {isReaction ? "♥" : isMention ? "@" : <FiMessageSquare size={9} />}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="mac-toast-title truncate">{senderName}</span>
                      <span className="mac-toast-time">now</span>
                    </div>
                    {subtitle && (
                      <div className={`mac-toast-sub truncate ${isMention || isReaction ? "warn" : ""}`}>
                        {subtitle}
                      </div>
                    )}
                    <p className="mac-toast-body">{displayMessage}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toast.dismiss(t.id);
                  }}
                  className="mac-toast-close"
                  title="Dismiss"
                >
                  <FiX size={11} />
                </button>
              </div>
            ),
            {
              duration: 5000,
              position: "top-right",
              id: `chat-${notification._id || Date.now()}`,
            }
          );
        } else {
          // Play notification chime (MOM points get their own bell alert)
          if (notification.type?.startsWith("mom_")) playMomSound(notification.type);
          else playNotificationSound();

          // Sync local notification store and force RTK Query refetch so the Navbar bell updates instantly
          dispatch(addNotification(notification));
          dispatch(apiSlice.util.invalidateTags(["Notification"]));

          // Flash tab title for system notifications
          flashTabTitle(`New Alert: ${notification.message}`);

          // OS pop-up when the user is on another tab / app
          showDesktopNotification({
            title: notification.sender?.name
              ? `${notification.sender.name} · ${
                  notification.type?.startsWith("task_")
                    ? "Task update"
                    : notification.type?.startsWith("mom_")
                    ? "MOM point"
                    : notification.type === "shoot_assigned"
                    ? "Shoot assigned"
                    : "Alert"
                }`
              : "Kerplunk alert",
            body: notification.message,
            icon: getSenderAvatar(notification.sender) || undefined,
            tag: `alert-${notification._id || Date.now()}`,
            onClick: () => {
              if (notification.type === "shoot_assigned") navigate(`/${userRole}/Shootcalendor${shootQuery(notification)}`);
              else if (notification.type?.startsWith("mom_")) navigate(`/${userRole}/mom-points`);
              else if (notification.type === "client_assigned") navigate(`/${userRole}/clients`);
              else if (notification.type?.startsWith("task_")) {
                const pid = typeof notification.project === "object" ? notification.project?._id : notification.project;
                navigate(pid ? `/${userRole}/projects?id=${pid}` : `/${userRole}/tasks`);
              }
            },
          });

          // Standard Alert Toast
          toast.custom(
            (t) => {
              const clientName =
                notification.clientName ||
                notification.client?.companyName ||
                notification.project?.client?.companyName ||
                notification.task?.project?.client?.companyName ||
                (notification.message?.match(/for client\s+["']?([^"'.\n]+)["']?/i)?.[1]?.trim());

              return (
                <div
                  className={`${
                    t.visible ? "mac-toast-in" : "mac-toast-out"
                  } mac-toast !flex items-start !pr-9`}
                  onClick={() => {
                    toast.dismiss(t.id);
                    if (
                      notification.type === "shoot_assigned" ||
                      notification.shoot ||
                      (notification.message &&
                        notification.message.toLowerCase().includes("shoot"))
                    ) {
                      navigate(`/${userRole}/Shootcalendor${shootQuery(notification)}`);
                    } else if (
                      notification.type?.startsWith("mom_") ||
                      notification.mom ||
                      (notification.message &&
                        notification.message.toLowerCase().includes("mom point"))
                    ) {
                      navigate(`/${userRole}/mom-points`);
                    } else if (
                      notification.type === "client_assigned" ||
                      (notification.message &&
                        notification.message.toLowerCase().includes("client:"))
                    ) {
                      navigate(`/${userRole}/clients`);
                    } else if (notification.type?.startsWith("task_")) {
                      if (notification.project) {
                        const projectId = typeof notification.project === 'object' ? notification.project._id : notification.project;
                        navigate(`/${userRole}/projects?id=${projectId}`);
                      } else {
                        navigate(`/${userRole}/tasks`);
                      }
                    }
                  }}
                >
                  {/* Sender Avatar or Icon */}
                  <div className="flex-shrink-0 relative mt-0.5">
                    {notification.sender?.profile?.profileImage?.url ? (
                      <img
                        src={notification.sender.profile.profileImage.url}
                        alt={notification.sender.name || "User"}
                        className="h-9 w-9 rounded-full object-cover border-2 border-indigo-500/20 shadow-sm"
                      />
                    ) : notification.sender?.name ? (
                      <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white text-xs font-black shadow-sm">
                        {notification.sender.name.charAt(0).toUpperCase()}
                      </div>
                    ) : (
                      <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-slate-800 flex items-center justify-center text-indigo-600 dark:text-white shadow-sm">
                        <FiBell size={14} />
                      </div>
                    )}
                  </div>

                  <div className="ml-3 flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {notification.sender?.name ? (
                        <>
                          <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 truncate">
                            {notification.sender.name}
                          </span>
                          <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">
                            • {notification.type === "shoot_assigned"
                              ? "Shoot Assigned"
                              : notification.type === "mom_assigned"
                              ? "MOM Assigned"
                              : notification.type === "mom_created"
                              ? "New MOM Point"
                              : notification.type === "mom_updated"
                              ? "MOM Updated"
                              : notification.type === "mom_overdue"
                              ? "MOM Overdue"
                              : notification.type === "task_assigned"
                              ? "Task Assigned"
                              : notification.type?.startsWith("task_")
                              ? "Task Update"
                              : "Alert"}
                          </span>
                        </>
                      ) : (
                        <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                          System Alert
                        </p>
                      )}
                      {clientName && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 shadow-xs">
                          <FiBriefcase size={8} className="text-amber-600 dark:text-amber-400" />
                          <span className="truncate max-w-[120px]">{clientName}</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-slate-800 dark:text-slate-100 leading-snug">
                      {notification.message}
                    </p>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toast.dismiss(t.id);
                    }}
                    className="absolute top-2.5 right-2.5 w-5 h-5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 transition-colors"
                  >
                    <FiX size={12} />
                  </button>
                </div>
              );
            },
            {
              duration: 3000,
              position: "top-right",
            },
          );
        }
      };

      const handleSoundsUpdated = (payload) => {
        if (payload) setCustomSounds(payload);
      };

      axiosInstance
        .get("/settings/notification-sounds")
        .then((res) => {
          if (res.data?.success && res.data?.data) {
            setCustomSounds(res.data.data);
          }
        })
        .catch(() => {});

      socketInstance.on("task_updated", handleTaskUpdated);
      socketInstance.on("task_created", handleTaskUpdated);
      socketInstance.on("task_deleted", handleTaskUpdated);
      socketInstance.on("task_status_updated", handleTaskUpdated);
      socketInstance.on("productivity_resumed", handleTaskUpdated);
      socketInstance.on("connect", handleSocketReconnectSync);
      socketInstance.on("account_deactivated", handleAccountDeactivated);
      socketInstance.on("notification", handleNotification);
      socketInstance.on("direct_message", handleDirectMessage);
      socketInstance.on("group_message", handleGroupMessage);
      socketInstance.on("notification_sounds_updated", handleSoundsUpdated);

      return () => {
        if (socketInstance) {
          if (taskDebounceTimer) clearTimeout(taskDebounceTimer);
          socketInstance.off("task_updated", handleTaskUpdated);
          socketInstance.off("task_created", handleTaskUpdated);
          socketInstance.off("task_deleted", handleTaskUpdated);
          socketInstance.off("task_status_updated", handleTaskUpdated);
          socketInstance.off("productivity_resumed", handleTaskUpdated);
          socketInstance.off("connect", handleSocketReconnectSync);
          socketInstance.off("account_deactivated", handleAccountDeactivated);
          socketInstance.off("notification", handleNotification);
          socketInstance.off("direct_message", handleDirectMessage);
          socketInstance.off("group_message", handleGroupMessage);
          socketInstance.off("notification_sounds_updated", handleSoundsUpdated);
          if (!isExternal) {
            socketInstance.disconnect();
          }
        }
      };
    }
  }, [userId, userRole, dispatch, navigate, activeSocket, isExternal]);

  return socket.current || activeSocket;
};

export default useSocket;
