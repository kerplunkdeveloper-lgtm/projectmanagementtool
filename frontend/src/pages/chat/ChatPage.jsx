import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useSelector, useDispatch, shallowEqual } from "react-redux";
import { useSearchParams, useOutletContext } from "react-router-dom";
import { getUsers } from "../../features/users/userSlice";
import {
  fetchDirectMessages,
  fetchGroupMessages,
  sendMessageAction,
  removeMessage,
  clearMessages,
  deleteMessageAction,
  fetchRooms,
  createRoomAction,
  updateRoomAction,
  deleteRoomAction,
  markChatAsRead,
  markChatAsReadAction,
  fetchLastMessages,
  fetchUnreadChatCounts,
  setActiveChatId,
  roomUpserted,
  clearChatAction,
  clearChatLocal,
  updateMessageSeen,
  toggleReactionAction,
  updateMessageReaction,
  updateMessagePoll,
  markMessageDeleted,
  votePollAction,
  closePollAction,
  prefetchChatMessages,
} from "../../features/chat/chatSlice";
import {
  FiSend,
  FiUser,
  FiPhone,
  FiSmile,
  FiSearch,
  FiChevronLeft,
  FiCalendar,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiCamera,
  FiMessageSquare,
  FiLayers,
  FiPlus,
  FiSettings,
  FiX,
  FiUsers,
  FiTrash2,
  FiLogOut,
  FiDownload,
  FiFileText,
  FiPaperclip,
  FiBarChart2,
  FiImage,
  FiCornerUpLeft,
  FiArrowRight,
  FiShare2,
  FiMonitor,
  FiCopy,
  FiAtSign,
  FiCheck,
  FiCheckCircle,
  FiMoreVertical,
} from "react-icons/fi";
import { useSocketContext } from "../../context/SocketContext";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { motion, AnimatePresence } from "framer-motion";
import { FiMail, FiInfo, FiEye } from "react-icons/fi";
import grouplogo from "../../assets/grouplogo.png";
import { playDirectMessageSound, playGroupMessageSound, playMessageSentSound } from "../../utils/sound";
import ChatSidebar from "./ChatSidebar";
import MessageList from "./MessageList";
import CreatePollModal from "./CreatePollModal";
import GroupAvatarPicker, { GroupAvatarImg } from "./GroupAvatar";
import { IMAGE_STICKERS, stickerCode, stickerLabel } from "./stickerPacks";
import PresenceDot from "../../components/common/PresenceDot";
import {
  isDifferentDay,
  displayRole,
  EMOJIS,
} from "./chatHelpers";

const STICKERS = [
  "👾",
  "🛸",
  "🦄",
  "🐼",
  "🦊",
  "🦁",
  "🐰",
  "🐱",
  "🐶",
  "🐯",
  "🐨",
  "🐷",
  "🐸",
  "🐵",
  "🐒",
  "🐔",
  "🐧",
  "🐦",
  "🦆",
  "🦅",
  "🦉",
  "🦇",
  "🐺",
  "🐗",
  "🐴",
  "🐝",
  "🐛",
  "🦋",
  "🐌",
  "🐞",
  "🐜",
  "🕷️",
  "🦂",
  "🐢",
  "🐍",
  "🦎",
  "🐙",
  "🦑",
  "🦞",
  "🦀",
  "🐡",
  "🐠",
  "🐟",
  "🐬",
  "🐳",
  "🐋",
  "🦈",
  "🐊",
  "🐅",
  "🐆",
  "🦓",
  "🦍",
  "🐘",
  "🦛",
  "🦏",
  "🐪",
  "🐫",
  "🦒",
  "🦘",
  "🐃",
  "🐂",
  "🐄",
  "🐎",
  "🐖",
  "🐏",
  "🐑",
  "🐐",
  "🦌",
  "🐕",
  "🐩",
  "🐈",
  "🐓",
  "🦃",
  "🕊️",
  "🐇",
  "🐁",
  "🐀",
  "🐿️",
  "🦔",
];

// Bubble-shaped placeholder shown while a conversation loads (instead of plain text)
const SKELETON_ROWS = [
  { me: false, w: "w-48" },
  { me: false, w: "w-64" },
  { me: true, w: "w-40" },
  { me: false, w: "w-56" },
  { me: true, w: "w-64" },
  { me: true, w: "w-32" },
];
const ChatMessagesSkeleton = () => (
  <div aria-busy="true" aria-label="Loading conversation" className="space-y-4 py-2">
    {SKELETON_ROWS.map((row, i) => (
      <div
        key={i}
        className={`flex items-end gap-2.5 ${row.me ? "flex-row-reverse" : ""}`}
      >
        {!row.me && (
          <div className="w-7 h-7 rounded-lg shrink-0 animate-pulse bg-slate-200/80 dark:bg-[#1e293b]" />
        )}
        <div
          className={`h-9 ${row.w} max-w-[70%] rounded-[1.1rem] animate-pulse ${
            row.me
              ? "rounded-tr-none bg-(--accent-color)/20"
              : "rounded-tl-none bg-slate-200/80 dark:bg-[#1e293b]"
          }`}
        />
      </div>
    ))}
  </div>
);

const ChatPage = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { setSidebarOpen } = useOutletContext() || {};
  const { users } = useSelector((s) => s.users);
  const { user } = useSelector((s) => s.auth);
  const currentUserId = user?._id || user?.id;
  // Pick only the fields this page renders (the message cache etc. changing shouldn't re-render it)
  const {
    messages,
    rooms,
    loading,
    loadingOlder,
    hasMoreGroupMessages,
    unreadCounts = {},
    lastMessages = {},
  } = useSelector(
    (s) => ({
      messages: s.chat.messages,
      rooms: s.chat.rooms,
      loading: s.chat.loading,
      loadingOlder: s.chat.loadingOlder,
      hasMoreGroupMessages: s.chat.hasMoreGroupMessages,
      unreadCounts: s.chat.unreadCounts,
      lastMessages: s.chat.lastMessages,
    }),
    shallowEqual,
  );

  // Deep links (?id=...) open that chat directly instead of loading the main group first
  const [activeChat, setActiveChat] = useState(
    () => searchParams.get("id") || "group",
  ); // 'group' or custom roomId or userId
  // True once this visit's rooms request has finished (fresh list, even if it failed)
  const [roomsReady, setRoomsReady] = useState(false);
  const [sidebarTab, setSidebarTab] = useState("groups"); // 'groups' | 'direct'
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [inputText, setInputText] = useState("");
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [stickerTab, setStickerTab] = useState("stickers"); // "stickers" | "emojis"
  const [showChatWindowMobile, setShowChatWindowMobile] = useState(false);
  // Online presence from shared SocketContext (single socket, no duplicates)
  const { socket: ctxSocket, onlineUserIds, userPresence, isOnline } = useSocketContext() || {};
  const onlineUsers = onlineUserIds || [];


  // Group Member Presence Panel State
  const [showMembersDrawer, setShowMembersDrawer] = useState(false);
  const [memberSearchTerm, setMemberSearchTerm] = useState("");

  // Group @Mention System State (Group Chat Only)
  const [mentionQuery, setMentionQuery] = useState(null); // string or null
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentions, setMentions] = useState([]); // [{ userId, username }]

  // Seen By Modal State (Group Chat Only)
  const [seenModalMessage, setSeenModalMessage] = useState(null);

  const groupUnreadTotal = React.useMemo(() => {
    let count = unreadCounts["group"] || 0;
    (rooms || []).forEach((r) => {
      count += unreadCounts[r._id] || 0;
    });
    return count;
  }, [unreadCounts, rooms]);

  const directUnreadTotal = React.useMemo(() => {
    let count = 0;
    (users || []).forEach((u) => {
      if (u._id !== currentUserId) {
        count += unreadCounts[u._id] || 0;
      }
    });
    return count;
  }, [unreadCounts, users, currentUserId]);

  // New Reply, Forward & Share State
  const [replyingToMessage, setReplyingToMessage] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [forwardSearchTerm, setForwardSearchTerm] = useState("");
  const [showShareMenu, setShowShareMenu] = useState(null);
  const [sharingMessage, setSharingMessage] = useState(null);

  // Message Options & Reaction State
  const [reactionPickerMessage, setReactionPickerMessage] = useState(null);
  const [activeOptionsDropdown, setActiveOptionsDropdown] = useState(null);
  const [showFullEmojiReactionModal, setShowFullEmojiReactionModal] =
    useState(null);

  // Group Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  // Group Form Data
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);

  // Manage Group Form Data
  const [manageGroupName, setManageGroupName] = useState("");
  const [manageGroupDesc, setManageGroupDesc] = useState("");
  const [groupAvatarFile, setGroupAvatarFile] = useState(null);
  const [manageAvatarFile, setManageAvatarFile] = useState(null);
  const [manageAvatarRemoved, setManageAvatarRemoved] = useState(false);
  const [savingGroup, setSavingGroup] = useState(false);
  const [manageSelectedMembers, setManageSelectedMembers] = useState([]);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [activeMessageMenu, setActiveMessageMenu] = useState(null);
  const [profileModalUser, setProfileModalUser] = useState(null);

  const socketRef = useRef();
  const activeChatRef = useRef(activeChat);
  useEffect(() => {
    activeChatRef.current = activeChat;
  }, [activeChat]);

  const onlineUserSet = useMemo(
    () => new Set((onlineUsers || []).map((id) => id.toString())),
    [onlineUsers],
  );

  const messagesEndRef = useRef();
  const messagesContainerRef = useRef(null);

  // Rests the looping decorations app-wide while chatting (see .chat-calm in index.css)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("chat-calm");
    return () => root.classList.remove("chat-calm");
  }, []);

  // Kept stable so typing does not redraw the whole chat list
  const openAppMenu = useCallback(() => setSidebarOpen?.(true), [setSidebarOpen]);

  // MOBILE: when a chat is open, pin the chat to the *visual* viewport so the
  // header stays fixed on top and the composer rides above the on-screen keyboard.
  const [mobileViewport, setMobileViewport] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const mq = window.matchMedia("(max-width: 767px)");
    if (!vv || !showChatWindowMobile) {
      setMobileViewport(null);
      return undefined;
    }
    let lastHeight = vv.height;
    const update = () => {
      if (!mq.matches) {
        setMobileViewport(null);
        return;
      }
      setMobileViewport({ height: vv.height, top: vv.offsetTop });
      // keyboard opened -> keep latest message in view
      if (vv.height < lastHeight - 80) {
        requestAnimationFrame(() => {
          const el = messagesContainerRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }
      lastHeight = vv.height;
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    mq.addEventListener("change", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      mq.removeEventListener("change", update);
    };
  }, [showChatWindowMobile]);
  const fileInputRef = useRef();
  const inputRef = useRef(null);
  const isGroupType =
    activeChat === "group" || rooms.some((r) => r._id === activeChat);

  const isActiveChatUser = (u) => {
    if (!u || u.isDeleted) return false;
    if ((u.employmentStatus || "").toLowerCase().trim() === "relieved") return false;
    if ((u.accountStatus || "").toLowerCase().trim() === "inactive") return false;
    return true;
  };

  // Group Members calculation
  const currentGroupMembers = React.useMemo(() => {
    if (!isGroupType) return [];
    if (activeChat === "group") {
      return (users || []).filter(isActiveChatUser);
    }
    const room = rooms.find((r) => r._id === activeChat);
    return (room?.members || []).filter(isActiveChatUser);
  }, [isGroupType, activeChat, users, rooms]);

  // Local filter for @mentions (Group chat only, zero API calls)
  const filteredMentionMembers = React.useMemo(() => {
    if (mentionQuery === null || !isGroupType) return [];
    const q = mentionQuery.toLowerCase();
    const members = currentGroupMembers.filter(
      (m) =>
        m._id !== currentUserId &&
        (m.name?.toLowerCase().includes(q) ||
          m.role?.toLowerCase().includes(q) ||
          m.department?.toLowerCase().includes(q)),
    );

    // If query is empty or matches 'all' / 'everyone', include special @all option at top
    const showAllOption =
      "all".includes(q) || "everyone".includes(q) || q === "";
    if (showAllOption) {
      const allOption = {
        _id: "all",
        isAll: true,
        name: "all",
        role: "Notify everyone in this room",
      };
      return [allOption, ...members];
    }

    return members;
  }, [mentionQuery, isGroupType, currentGroupMembers, currentUserId]);

  // Live Presence Helpers
  const isMemberOnline = useCallback(
    (memberId) => {
      if (!memberId) return false;
      const idStr = memberId.toString();
      return (
        onlineUserSet.has(idStr) ||
        (typeof isOnline === "function" && isOnline(idStr)) ||
        userPresence[idStr]?.status === "online"
      );
    },
    [onlineUserSet, userPresence, isOnline],
  );

  const formatMemberLastSeen = useCallback(
    (memberId, fallbackLastSeen) => {
      if (!memberId) return "Offline";
      const idStr = memberId.toString();
      if (isMemberOnline(idStr)) return "Online";
      const lastSeenDate = userPresence[idStr]?.lastSeen || fallbackLastSeen;
      if (!lastSeenDate) return "Offline";
      const d = new Date(lastSeenDate);
      if (isNaN(d.getTime())) return "Offline";
      const diffMs = Date.now() - d.getTime();
      const diffMin = Math.floor(diffMs / 60000);
      if (diffMin < 1) return "Just now";
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHrs = Math.floor(diffMin / 60);
      if (diffHrs < 24) return `${diffHrs}h ago`;
      return d.toLocaleDateString([], { month: "short", day: "numeric" });
    },
    [isMemberOnline, userPresence],
  );

  // Batch and debounce seen message emissions
  const seenBufferRef = useRef(new Set());
  const seenTimeoutRef = useRef(null);

  const flushSeenBuffer = useCallback(() => {
    if (seenBufferRef.current.size > 0 && socketRef.current) {
      const messageIds = Array.from(seenBufferRef.current);
      seenBufferRef.current.clear();
      socketRef.current.emit("message:seen", {
        messageIds,
        chatRoom: isGroupType ? activeChat : "direct",
      });
    }
  }, [activeChat, isGroupType]);

  const markMessageAsSeen = useCallback(
    (messageId) => {
      if (!messageId) return;
      seenBufferRef.current.add(messageId);
      if (seenTimeoutRef.current) clearTimeout(seenTimeoutRef.current);
      seenTimeoutRef.current = setTimeout(flushSeenBuffer, 300);
    },
    [flushSeenBuffer],
  );

  // Sync active chat ID to Redux state so the reducer can route messages properly
  useEffect(() => {
    dispatch(setActiveChatId(activeChat));
  }, [activeChat, dispatch]);

  // Whenever a chat is opened (sidebar click, mobile window shown, deep link), put the cursor in the message box.
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [activeChat, showChatWindowMobile]);

  // Open the chat given in the URL (?id=...)
  useEffect(() => {
    const queryId = searchParams.get("id");
    if (queryId) {
      setActiveChat(queryId);
      setShowChatWindowMobile(true);
      const isGroup = queryId === "group" || roomsRef.current.some((r) => r._id === queryId);
      if (!isGroup) {
        setSidebarTab("direct");
      } else {
        setSidebarTab("groups");
      }
      setTimeout(() => {
        inputRef.current?.focus();
      }, 300);
    }
  }, [searchParams]);

  // Auto-mark chat as read when active chat is open
  useEffect(() => {
    if (activeChat) {
      dispatch(setActiveChatId(activeChat));
      dispatch(markChatAsRead(activeChat));
      dispatch(markChatAsReadAction(activeChat));
    }
  }, [activeChat, dispatch]);

  // Reset activeChatId when leaving ChatPage
  useEffect(() => {
    return () => {
      dispatch(setActiveChatId(null));
    };
  }, [dispatch]);

  // Load directories and rooms
  useEffect(() => {
    dispatch(getUsers());
    dispatch(fetchRooms()).finally(() => setRoomsReady(true));
    dispatch(fetchLastMessages());
    dispatch(fetchUnreadChatCounts());
  }, [dispatch]);

  // Use a ref for rooms so the chat loading effect doesn't re-run when rooms list updates
  const roomsRef = useRef(rooms);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);
  const usersRef = useRef(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  // An id that is neither the main group, a known room nor a known user may be a custom
  // group whose room list hasn't arrived yet (e.g. opened from a notification link).
  const isWaitingForRooms = useMemo(() => {
    if (roomsReady || activeChat === "group") return false;
    if (rooms.some((r) => r._id === activeChat)) return false;
    return !(users || []).some((u) => u._id === activeChat);
  }, [roomsReady, activeChat, rooms, users]);

  // Load chat history when the active chat changes (not on every rooms update).
  // Unknown ids wait for the rooms list so a custom group isn't fetched as a direct chat.
  const lastLoadedChatRef = useRef(null);
  useEffect(() => {
    const isGroupType =
      activeChat === "group" ||
      roomsRef.current.some((r) => r._id === activeChat);
    const isKnownUser = (usersRef.current || []).some((u) => u._id === activeChat);
    if (!isGroupType && !isKnownUser && !roomsReady) return;
    if (lastLoadedChatRef.current === activeChat) return;
    lastLoadedChatRef.current = activeChat;
    if (isGroupType) {
      dispatch(fetchGroupMessages(activeChat));
    } else {
      dispatch(fetchDirectMessages(activeChat));
    }
  }, [activeChat, roomsReady, dispatch]);

  // Auto-scroll to bottom only on chat switch or when a new message is appended (not when loading older messages)
  const prevLastMessageIdRef = useRef(null);
  const prevScrolledChatRef = useRef(null);
  const stickToBottomRef = useRef(true); // true while the user is at (or near) the newest message
  useEffect(() => {
    const lastId = messages.length > 0 ? messages[messages.length - 1]?._id : null;
    const chatChanged = prevScrolledChatRef.current !== activeChat;
    const newMsgAppended = lastId && lastId !== prevLastMessageIdRef.current;

    if (chatChanged || newMsgAppended) {
      stickToBottomRef.current = true;
      // A conversation that just loaded (list was empty) jumps to the bottom instantly;
      // only a genuinely new message scrolls smoothly.
      const wasEmpty = !prevLastMessageIdRef.current;
      messagesEndRef.current?.scrollIntoView({
        behavior: chatChanged || wasEmpty ? "auto" : "smooth",
      });
    }
    prevLastMessageIdRef.current = lastId;
    prevScrolledChatRef.current = activeChat;
  }, [messages, activeChat]);

  // Photos/videos load after the jump to the bottom and push the content up. While the
  // user is at the bottom, keep them there as media finishes loading.
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const onMediaLoad = () => {
      if (stickToBottomRef.current) el.scrollTop = el.scrollHeight;
    };
    // load / loadedmetadata don't bubble, so listen in the capture phase
    el.addEventListener("load", onMediaLoad, true);
    el.addEventListener("loadedmetadata", onMediaLoad, true);
    return () => {
      el.removeEventListener("load", onMediaLoad, true);
      el.removeEventListener("loadedmetadata", onMediaLoad, true);
    };
  }, []);

  // Single shared IntersectionObserver for message seen receipts (prevents memory/CPU leak)
  const seenObserverRef = useRef(null);
  const markMessageAsSeenRef = useRef(markMessageAsSeen);
  useEffect(() => {
    markMessageAsSeenRef.current = markMessageAsSeen;
  }, [markMessageAsSeen]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const msgId = entry.target.getAttribute("data-msg-id");
            if (msgId) {
              markMessageAsSeenRef.current(msgId);
            }
            observer.unobserve(entry.target);
          }
        });
      },
      { root: messagesContainerRef.current, threshold: 0.5 },
    );
    seenObserverRef.current = observer;
    return () => {
      observer.disconnect();
      seenObserverRef.current = null;
    };
  }, [activeChat]);

  const observeSeenNode = useCallback((el) => {
    if (el && seenObserverRef.current) {
      seenObserverRef.current.observe(el);
    }
  }, []);

  const unobserveSeenNode = useCallback((el) => {
    if (el && seenObserverRef.current) {
      seenObserverRef.current.unobserve(el);
    }
  }, []);

  // Socket Connection & Real-Time Listeners
  // Uses shared socket from SocketContext — no duplicate io() call
  // Note: receiveMessage is already dispatched globally in useSocket.jsx
  useEffect(() => {
    if (!ctxSocket) return; // wait until socket is ready (state-based)
    socketRef.current = ctxSocket;

    // A message that lands in the chat the user is looking at is read on arrival.
    // Debounced + delayed so the server has finished creating the Notification doc.
    let readTimer = null;
    const markActiveChatReadSoon = (chatId) => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(readTimer);
      readTimer = setTimeout(() => {
        if (activeChatRef.current === chatId) {
          dispatch(markChatAsReadAction(chatId));
        }
      }, 800);
    };

    const onDirectMessage = (msg) => {
      if (msg?.sender?._id !== currentUserId && activeChatRef.current === msg?.sender?._id) {
        playDirectMessageSound();
        markActiveChatReadSoon(msg.sender._id);
      }
    };
    const onGroupMessage = (msg) => {
      if (msg?.sender?._id !== currentUserId && activeChatRef.current === msg?.chatRoom) {
        playGroupMessageSound();
        markActiveChatReadSoon(msg.chatRoom);
      }
    };
    const onMessageDeleted = ({ messageId }) => dispatch(removeMessage(messageId));
    const onChatCleared = ({ otherUserId }) => dispatch(clearChatLocal(otherUserId));
    const onMessageSeen = (data) => dispatch(updateMessageSeen(data));
    const onMessageReaction = (data) => dispatch(updateMessageReaction(data));
    const onMessageDeletedEveryone = (data) => dispatch(markMessageDeleted(data));
    const onMessagePoll = (data) => dispatch(updateMessagePoll(data));
    const onRoomUpdated = ({ room }) => dispatch(roomUpserted({ room, currentUserId }));

    // Messages that arrived while the tab was hidden are read once the user comes back
    const onVisible = () => {
      if (document.visibilityState === "visible" && activeChatRef.current) {
        markActiveChatReadSoon(activeChatRef.current);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    ctxSocket.on("direct_message",    onDirectMessage);
    ctxSocket.on("group_message",     onGroupMessage);
    ctxSocket.on("message_deleted",   onMessageDeleted);
    ctxSocket.on("chat_cleared",      onChatCleared);
    ctxSocket.on("message:seen:update", onMessageSeen);
    ctxSocket.on("message:reaction",  onMessageReaction);
    ctxSocket.on("message:poll", onMessagePoll);
    ctxSocket.on("message:deleted-everyone", onMessageDeletedEveryone);
    ctxSocket.on("room_updated",      onRoomUpdated);

    return () => {
      clearTimeout(readTimer);
      document.removeEventListener("visibilitychange", onVisible);
      // Remove only our listeners — don't disconnect shared socket
      ctxSocket.off("direct_message",    onDirectMessage);
      ctxSocket.off("group_message",     onGroupMessage);
      ctxSocket.off("message_deleted",   onMessageDeleted);
      ctxSocket.off("chat_cleared",      onChatCleared);
      ctxSocket.off("message:seen:update", onMessageSeen);
      ctxSocket.off("message:reaction",  onMessageReaction);
      ctxSocket.off("message:poll", onMessagePoll);
      ctxSocket.off("message:deleted-everyone", onMessageDeletedEveryone);
      ctxSocket.off("room_updated",      onRoomUpdated);
      socketRef.current = null;
    };
  }, [currentUserId, dispatch, ctxSocket]);



  // Click outside to close message dropdowns & reaction bars
  useEffect(() => {
    const handleDocClick = () => {
      setActiveOptionsDropdown(null);
      setReactionPickerMessage(null);
    };
    window.addEventListener("click", handleDocClick);
    return () => window.removeEventListener("click", handleDocClick);
  }, []);

  // Messages form handles
  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      return toast.error("File is too large. Max size is 50MB.");
    }

    const isGroupType =
      activeChat === "group" || rooms.some((r) => r._id === activeChat);
    const formData = new FormData();
    formData.append("file", file);

    setUploadingFile(true);
    const toastId = toast.loading(`Uploading "${file.name}"...`);

    try {
      const res = await axiosInstance.post("/messages/upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const fileData = res.data.data;

      const payload = {
        recipient: isGroupType ? null : activeChat,
        chatRoom: isGroupType ? activeChat : "direct",
        messageType: "file",
        file: fileData,
        text: `Sent a file: ${fileData.filename}`,
      };

      await dispatch(sendMessageAction(payload)).unwrap();
      playMessageSentSound();
      toast.success("File sent successfully!", { id: toastId });
    } catch (error) {
      console.error("Upload error:", error);
      toast.error(error.response?.data?.message || "File upload failed", {
        id: toastId,
      });
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    setInputText(val);

    // Mentions are only active inside Group Chats
    if (!isGroupType) {
      setMentionQuery(null);
      return;
    }

    const textBeforeCursor = val.slice(0, cursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf("@");

    if (lastAtIdx !== -1) {
      const charBeforeAt =
        lastAtIdx > 0 ? textBeforeCursor[lastAtIdx - 1] : " ";
      const textAfterAt = textBeforeCursor.slice(lastAtIdx + 1);

      // Check if cursor is right after @ or typing a query without whitespace
      if (
        (charBeforeAt === " " || charBeforeAt === "\n" || lastAtIdx === 0) &&
        !textAfterAt.includes(" ")
      ) {
        setMentionQuery(textAfterAt);
        setMentionIndex(0);
        return;
      }
    }

    setMentionQuery(null);
  };

  const handleSelectMention = (member) => {
    if (!member) return;
    const cursorPos = inputRef.current
      ? inputRef.current.selectionStart
      : inputText.length;
    const textBeforeCursor = inputText.slice(0, cursorPos);
    const textAfterCursor = inputText.slice(cursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf("@");

    if (lastAtIdx !== -1) {
      const newText =
        textBeforeCursor.slice(0, lastAtIdx) +
        `@${member.name} ` +
        textAfterCursor;
      setInputText(newText);
      setMentions((prev) => {
        const exists = prev.some((m) => m.userId === member._id);
        if (!exists) {
          return [...prev, { userId: member._id, username: member.name }];
        }
        return prev;
      });
    }

    setMentionQuery(null);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleInputKeyDown = (e) => {
    if (mentionQuery !== null && filteredMentionMembers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentionMembers.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex(
          (prev) =>
            (prev - 1 + filteredMentionMembers.length) %
            filteredMentionMembers.length,
        );
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        handleSelectMention(filteredMentionMembers[mentionIndex]);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMentionQuery(null);
      }
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    const trimmedText = inputText.trim();
    if (!trimmedText) return;
    if (isWaitingForRooms) return; // chat type not known yet — don't send to the wrong place

    const isSingleSticker =
      STICKERS.includes(trimmedText) || EMOJIS.includes(trimmedText);

    // Filter mentions to only those currently present in the text
    let activeMentions = isGroupType
      ? mentions.filter((m) => inputText.includes(`@${m.username}`))
      : [];

    // Automatically ensure @all is captured if present in text
    if (
      isGroupType &&
      (/\B@all\b/i.test(inputText) || /\B@everyone\b/i.test(inputText))
    ) {
      if (!activeMentions.some((m) => m.username === "all")) {
        activeMentions.push({ userId: "all", username: "all" });
      }
    }

    const payload = {
      recipient: isGroupType ? null : activeChat,
      chatRoom: isGroupType ? activeChat : "direct",
      ...(isSingleSticker
        ? { sticker: trimmedText, messageType: "sticker" }
        : { text: inputText, messageType: "text" }),
      replyTo: replyingToMessage?._id || null,
      mentions: activeMentions,
    };

    setInputText("");
    setMentions([]);
    setMentionQuery(null);
    setReplyingToMessage(null);
    try {
      await dispatch(sendMessageAction(payload)).unwrap();
      playMessageSentSound();
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Message failed to send");
    }
  };

  // Tap a built-in image sticker: sends straight away as its own message
  const handleSendImageSticker = async (s) => {
    if (isWaitingForRooms) return;
    const payload = {
      recipient: isGroupType ? null : activeChat,
      chatRoom: isGroupType ? activeChat : "direct",
      sticker: stickerCode(s),
      messageType: "sticker",
      replyTo: replyingToMessage?._id || null,
      mentions: [],
    };
    setShowStickerPicker(false);
    setReplyingToMessage(null);
    try {
      await dispatch(sendMessageAction(payload)).unwrap();
      playMessageSentSound();
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Sticker failed to send");
    }
  };

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    stickToBottomRef.current = scrollHeight - scrollTop - clientHeight < 120;
    if (
      scrollTop < 40 &&
      hasMoreGroupMessages &&
      !loadingOlder &&
      messages.length > 0
    ) {
      const oldestMessage = messages[0];
      if (oldestMessage && oldestMessage.createdAt) {
        const prevScrollHeight = scrollHeight;
        dispatch(
          isGroupType
            ? fetchGroupMessages({
                roomId: activeChat,
                before: oldestMessage.createdAt,
                isLoadMore: true,
              })
            : fetchDirectMessages({
                userId: activeChat,
                before: oldestMessage.createdAt,
                isLoadMore: true,
              }),
        ).then(() => {
          if (messagesContainerRef.current) {
            const newScrollHeight = messagesContainerRef.current.scrollHeight;
            messagesContainerRef.current.scrollTop =
              newScrollHeight - prevScrollHeight;
          }
        });
      }
    }
  };


  const handleToggleReaction = useCallback(
    async (messageId, emoji) => {
      try {
        await dispatch(toggleReactionAction({ messageId, emoji })).unwrap();
      } catch (err) {
        toast.error(err || "Failed to update reaction");
      }
    },
    [dispatch],
  );

  const handleVotePoll = useCallback(
    async (messageId, optionId) => {
      try {
        await dispatch(votePollAction({ messageId, optionId })).unwrap();
      } catch (err) {
        toast.error(typeof err === "string" ? err : "Failed to vote");
      }
    },
    [dispatch],
  );

  const handleClosePoll = useCallback(
    async (messageId) => {
      try {
        await dispatch(closePollAction(messageId)).unwrap();
        toast.success("Poll ended");
      } catch (err) {
        toast.error(typeof err === "string" ? err : "Failed to end poll");
      }
    },
    [dispatch],
  );

  const handleCreatePoll = async (poll) => {
    try {
      await dispatch(
        sendMessageAction({
          recipient: isGroupType ? null : activeChat,
          chatRoom: isGroupType ? activeChat : "direct",
          messageType: "poll",
          poll,
        }),
      ).unwrap();
      playMessageSentSound();
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to create poll");
      throw err;
    }
  };

  const handleDeleteMessage = useCallback(
    async (messageId, scope = "everyone") => {
      try {
        await dispatch(deleteMessageAction({ messageId, scope })).unwrap();
        toast.success(scope === "me" ? "Message deleted for you" : "Message deleted for everyone");
      } catch (err) {
        toast.error(typeof err === "string" ? err : "Failed to delete message");
      }
    },
    [dispatch],
  );

  const handleForwardSubmit = async (targetId, type) => {
    if (!forwardingMessage) return;

    const payload = {
      recipient: type === "direct" ? targetId : null,
      chatRoom: type === "group" ? targetId : "direct",
      messageType: forwardingMessage.messageType,
      text: forwardingMessage.text,
      sticker: forwardingMessage.sticker,
      file: forwardingMessage.file,
    };

    // A forwarded poll is sent as a fresh poll (same question/options, zero votes)
    if (forwardingMessage.messageType === "poll" && forwardingMessage.poll) {
      const src = forwardingMessage.poll;
      payload.poll = {
        question: src.question,
        options: src.options.map((o) => o.text),
        allowMultiple: !!src.allowMultiple,
        closesAt: null,
      };
      delete payload.text;
    }

    try {
      await dispatch(sendMessageAction(payload)).unwrap();
      toast.success("Message forwarded");
      setShowForwardModal(false);
      setForwardingMessage(null);
      setForwardSearchTerm("");
    } catch (err) {
      toast.error(err || "Failed to forward message");
    }
  };

  const handleShareExternal = useCallback((msg, platform) => {
    let shareText = "";
    if (msg.messageType === "file" && msg.file) {
      shareText = `Shared File: ${msg.file.filename}\nLink: ${msg.file.url}`;
    } else if (msg.messageType === "sticker") {
      shareText = `Shared Sticker: ${stickerLabel(msg.sticker)}`;
    } else {
      shareText = msg.text;
    }

    if (platform === "whatsapp") {
      const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
      window.open(url, "_blank");
    } else if (platform === "email") {
      const url = `mailto:?subject=Shared Chat Message&body=${encodeURIComponent(shareText)}`;
      window.open(url, "_blank");
    }
    setShowShareMenu(null);
  }, []);

  const uploadGroupAvatar = async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await axiosInstance.post("/messages/upload", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data.url;
  };

  // Create Group Room Action
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) {
      return toast.error("Please enter a group name");
    }

    setSavingGroup(true);
    try {
      const avatar = groupAvatarFile ? await uploadGroupAvatar(groupAvatarFile) : "";
      const result = await dispatch(
        createRoomAction({
          name: groupName,
          description: groupDesc,
          members: selectedMembers,
          avatar,
        }),
      ).unwrap();

      toast.success("Group created successfully!");
      setActiveChat(result._id);
      setShowCreateModal(false);
      setGroupAvatarFile(null);
      setGroupName("");
      setGroupDesc("");
      setSelectedMembers([]);
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to create group");
    } finally {
      setSavingGroup(false);
    }
  };

  // Open Manage Members overlay
  const handleOpenManageModal = () => {
    const activeRoomObj = rooms.find((r) => r._id === activeChat);
    if (!activeRoomObj) return;

    setManageGroupName(activeRoomObj.name);
    setManageGroupDesc(activeRoomObj.description || "");
    setManageSelectedMembers(activeRoomObj.members.map((m) => m._id));
    setManageAvatarFile(null);
    setManageAvatarRemoved(false);
    setShowManageModal(true);
  };

  // Update Group Room Details / Members
  const handleUpdateGroup = async (e) => {
    e.preventDefault();
    if (!manageGroupName.trim()) {
      return toast.error("Group name cannot be empty");
    }

    setSavingGroup(true);
    try {
      const roomData = {
        name: manageGroupName,
        description: manageGroupDesc,
        members: manageSelectedMembers,
      };
      if (manageAvatarFile) roomData.avatar = await uploadGroupAvatar(manageAvatarFile);
      else if (manageAvatarRemoved) roomData.avatar = "";

      await dispatch(updateRoomAction({ id: activeChat, roomData })).unwrap();

      toast.success("Group updated successfully!");
      setShowManageModal(false);
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to update group");
    } finally {
      setSavingGroup(false);
    }
  };

  // Leave Group
  const handleLeaveGroup = async () => {
    const activeRoomObj = rooms.find((r) => r._id === activeChat);
    if (!activeRoomObj) return;

    // Filter myself out
    const updatedMembers = activeRoomObj.members
      .map((m) => m._id)
      .filter((id) => id !== currentUserId);

    try {
      await dispatch(
        updateRoomAction({
          id: activeChat,
          roomData: {
            members: updatedMembers,
          },
        }),
      ).unwrap();

      toast.success("You left the group");
      setActiveChat("group");
      setShowManageModal(false);
    } catch (err) {
      toast.error(err || "Failed to leave group");
    }
  };

  // Delete Group
  const handleDeleteGroup = async () => {
    if (!window.confirm("Are you sure you want to delete this group?")) return;

    try {
      await dispatch(deleteRoomAction(activeChat)).unwrap();
      toast.success("Group deleted successfully");
      setActiveChat("group");
      setShowManageModal(false);
    } catch (err) {
      toast.error(err || "Failed to delete group");
    }
  };

  // Clear Direct Message conversation
  const handleClearChat = async (targetUserId, targetUserName) => {
    if (
      !window.confirm(
        `Are you sure you want to delete all messages with ${targetUserName}?`,
      )
    )
      return;

    try {
      await dispatch(clearChatAction(targetUserId)).unwrap();
      toast.success("Conversation deleted successfully");
      if (activeChat === targetUserId) {
        setActiveChat("group");
      }
    } catch (err) {
      toast.error(err || "Failed to delete conversation");
    }
  };

  const handleToggleMember = (userId) => {
    if (selectedMembers.includes(userId)) {
      setSelectedMembers((prev) => prev.filter((id) => id !== userId));
    } else {
      setSelectedMembers((prev) => [...prev, userId]);
    }
  };

  const handleToggleManageMember = (userId) => {
    // Creator cannot be removed
    const activeRoomObj = rooms.find((r) => r._id === activeChat);
    if (activeRoomObj && activeRoomObj.creator._id === userId) return;

    if (manageSelectedMembers.includes(userId)) {
      setManageSelectedMembers((prev) => prev.filter((id) => id !== userId));
    } else {
      setManageSelectedMembers((prev) => [...prev, userId]);
    }
  };

  // Get active conversation target metadata (memoized)
  const activeCustomRoom = useMemo(
    () => rooms.find((r) => r._id === activeChat),
    [rooms, activeChat],
  );
  const activeChatUser = useMemo(
    () =>
      activeChat !== "group" && !activeCustomRoom
        ? users?.find((u) => u._id === activeChat)
        : null,
    [activeChat, activeCustomRoom, users],
  );

  const onlineGroupCount = useMemo(
    () => currentGroupMembers.filter((m) => isMemberOnline(m._id)).length,
    [currentGroupMembers, isMemberOnline],
  );

  const isCreatorOfActiveRoom =
    activeCustomRoom && activeCustomRoom.creator._id === currentUserId;
  const isAdmin = user?.role === "admin";

  // Get all unique departments from users list
  const departments = useMemo(() => {
    if (!users) return [];
    const depts = new Set();
    users.forEach((u) => {
      if (!isActiveChatUser(u)) return;
      if (u.department && u.department.trim() !== "") {
        depts.add(u.department.trim());
      }
    });
    return Array.from(depts).sort();
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (!users) return [];
    const lowerSearch = searchTerm.toLowerCase();
    return users.filter((u) => {
      if (!isActiveChatUser(u)) return false;
      if (u._id === currentUserId) return false;
      if (!u.name.toLowerCase().includes(lowerSearch)) return false;
      if (selectedDept !== "All") {
        return u.department === selectedDept;
      }
      return true;
    });
  }, [users, currentUserId, searchTerm, selectedDept]);

  const sortedDMs = useMemo(() => {
    if (!filteredUsers.length) return [];
    return [...filteredUsers].sort((a, b) => {
      const unreadA = unreadCounts[a._id] || 0;
      const unreadB = unreadCounts[b._id] || 0;

      if (unreadA > 0 && unreadB === 0) return -1;
      if (unreadB > 0 && unreadA === 0) return 1;

      const msgA = lastMessages[a._id];
      const msgB = lastMessages[b._id];
      const timeA = msgA?.createdAt ? new Date(msgA.createdAt).getTime() : 0;
      const timeB = msgB?.createdAt ? new Date(msgB.createdAt).getTime() : 0;

      if (timeA !== timeB) return timeB - timeA;

      const onlineA = onlineUserSet.has(a._id?.toString()) ? 1 : 0;
      const onlineB = onlineUserSet.has(b._id?.toString()) ? 1 : 0;
      if (onlineA !== onlineB) return onlineB - onlineA;

      return (a.name || "").localeCompare(b.name || "");
    });
  }, [filteredUsers, unreadCounts, lastMessages, onlineUserSet]);

  const sortedRooms = useMemo(() => {
    if (!rooms?.length) return [];
    return [...rooms].sort((a, b) => {
      const unreadA = unreadCounts[a._id] || 0;
      const unreadB = unreadCounts[b._id] || 0;

      if (unreadA > 0 && unreadB === 0) return -1;
      if (unreadB > 0 && unreadA === 0) return 1;

      const msgA = lastMessages[a._id];
      const msgB = lastMessages[b._id];
      const timeA = msgA ? new Date(msgA.createdAt).getTime() : 0;
      const timeB = msgB ? new Date(msgB.createdAt).getTime() : 0;

      if (timeA !== timeB) return timeB - timeA;

      return a.name.localeCompare(b.name);
    });
  }, [rooms, unreadCounts, lastMessages]);

  // Stable callbacks for ChatSidebar & MessageItem
  const handleSelectChat = useCallback(
    (chatId) => {
      setActiveChat(chatId);
      dispatch(setActiveChatId(chatId));
      // Badge clears instantly; the server-side mark-as-read is sent once by the activeChat effect
      dispatch(markChatAsRead(chatId));
      setShowChatWindowMobile(true);
    },
    [dispatch],
  );

  // Hovering a sidebar row warms that chat's message cache so the click opens instantly
  const handlePrefetchChat = useCallback(
    (chatId, isGroup) => {
      dispatch(prefetchChatMessages({ chatId, isGroup }));
    },
    [dispatch],
  );

  const handleOpenCreateModal = useCallback(() => {
    setShowCreateModal(true);
  }, []);

  const handleToggleMessageMenu = useCallback((msgId) => {
    setActiveMessageMenu((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleToggleReactionPicker = useCallback((msgId) => {
    setReactionPickerMessage((prev) => (prev === msgId ? null : msgId));
    setActiveOptionsDropdown(null);
  }, []);

  const handleOpenFullEmojiModal = useCallback((msgId) => {
    setShowFullEmojiReactionModal(msgId);
    setReactionPickerMessage(null);
  }, []);

  const handleReplyMessage = useCallback((msg) => {
    setReplyingToMessage(msg);
    setActiveOptionsDropdown(null);
    setReactionPickerMessage(null);
  }, []);

  const handleForwardMessage = useCallback((msg) => {
    setForwardingMessage(msg);
    setShowForwardModal(true);
    setActiveOptionsDropdown(null);
    setReactionPickerMessage(null);
  }, []);

  const handleToggleOptionsDropdown = useCallback((msgId) => {
    setActiveOptionsDropdown((prev) => (prev === msgId ? null : msgId));
    setReactionPickerMessage(null);
  }, []);

  return (
    <div
      style={
        mobileViewport
          ? {
              position: "fixed",
              top: mobileViewport.top,
              left: 0,
              right: 0,
              height: mobileViewport.height,
              zIndex: 30,
            }
          : undefined
      }
      className="flex h-full w-full theme-bg-card overflow-hidden border-0 md:border theme-border dark:border-0 shadow-sm relative transition-colors duration-300"
    >
      {/* LEFT PANEL: CHATS & DIRECT MESSAGE DIRECTORY */}
      <ChatSidebar
        showChatWindowMobile={showChatWindowMobile}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        onOpenCreateModal={handleOpenCreateModal}
        activeChat={activeChat}
        onSelectChat={handleSelectChat}
        onPrefetchChat={handlePrefetchChat}
        unreadCounts={unreadCounts}
        lastMessages={lastMessages}
        sortedRooms={sortedRooms}
        sortedDMs={sortedDMs}
        departments={departments}
        selectedDept={selectedDept}
        onSelectDept={setSelectedDept}
        onlineUserSet={onlineUserSet}
        currentUserId={currentUserId}
        onOpenMenu={setSidebarOpen ? openAppMenu : undefined}
      />

      {/* RIGHT PANEL: ACTIVE CHAT SCREEN */}
      <div
        className={`flex-1 flex flex-col theme-bg-main transition-colors duration-300 h-full ${
          showChatWindowMobile ? "flex" : "hidden md:flex"
        }`}
      >
        {/* HEADER */}
        <div className="wa-bar px-2 sm:px-4 py-2 sm:py-3 theme-bg-card border-b theme-border dark:border-0 flex items-center justify-between gap-2 shrink-0 transition-colors duration-300">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            <button
              onClick={() => setShowChatWindowMobile(false)}
              aria-label="Back to chats"
              className="md:hidden w-9 h-9 -ml-0.5 flex items-center justify-center rounded-full active:bg-slate-200/70 dark:active:bg-slate-700/60 theme-icon transition-all shrink-0 cursor-pointer"
            >
              <FiChevronLeft size={18} />
            </button>

            {activeChat === "group" ? (
              <>
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white dark:bg-[#3b82f6] dark:text-black flex items-center justify-center font-bold shadow-md shrink-0">
                  <img src={grouplogo} alt="" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black theme-text-primary leading-tight truncate max-w-[50vw] sm:max-w-xs">
                    Kerplunk Group Chat
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowMembersDrawer(true)}
                    className="text-[9px] text-emerald-500 hover:text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider leading-none mt-1 flex items-center gap-1 cursor-pointer transition-colors"
                    title="View Group Members & Presence"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>
                      {currentGroupMembers.length} members ·{" "}
                      {onlineGroupCount}{" "}
                      online
                    </span>
                  </button>
                </div>
              </>
            ) : activeCustomRoom ? (
              <>
                <GroupAvatarImg
                  src={activeCustomRoom.avatar}
                  size={40}
                  className="bg-gradient-to-tr from-amber-500 to-orange-600 shadow-md"
                />
                <div className="min-w-0">
                  <h3 className="text-xs font-black theme-text-primary leading-tight truncate max-w-[50vw] sm:max-w-xs">
                    {activeCustomRoom.name}
                  </h3>
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-1">
                    <button
                      type="button"
                      onClick={() => setShowMembersDrawer(true)}
                      className="text-[9px] text-emerald-500 hover:text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider leading-none flex items-center gap-1 cursor-pointer transition-colors"
                      title="View Group Members & Presence"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>
                        {currentGroupMembers.length} members ·{" "}
                        {onlineGroupCount}{" "}
                        online
                      </span>
                    </button>
                    <span className="text-[9px] text-slate-300 dark:text-slate-700">
                      •
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenManageModal}
                      className="text-[9px] text-indigo-500 dark:text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 font-bold uppercase tracking-wider leading-none flex items-center gap-1 cursor-pointer"
                    >
                      <FiSettings size={10} /> Manage
                    </button>
                  </div>
                </div>
              </>
            ) : activeChatUser ? (
              <>
                <div className="relative shrink-0">
                  {activeChatUser.profile?.profileImage?.url ? (
                    <img
                      src={activeChatUser.profile.profileImage.url}
                      alt="profile"
                      className="w-10 h-10 rounded-2xl object-cover border theme-border cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                      onClick={() => setProfileModalUser(activeChatUser)}
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-900/40 border border-indigo-100 dark:border-indigo-800/60 flex items-center justify-center font-black text-indigo-600 dark:text-indigo-400 text-xs cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                      onClick={() => setProfileModalUser(activeChatUser)}
                    >
                      {activeChatUser.name.charAt(0)}
                    </div>
                  )}
                  {/* Online / Offline dot on header */}
                  <PresenceDot
                    online={onlineUsers.includes(activeChatUser._id)}
                    size={14}
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black theme-text-primary leading-tight truncate max-w-[50vw] sm:max-w-xs">
                    {activeChatUser.name}
                  </h3>
                  <p
                    className={`text-[9px] font-bold capitalize mt-0.5 leading-none truncate max-w-[50vw] sm:max-w-xs flex items-center gap-1 ${
                      onlineUsers.includes(activeChatUser._id)
                        ? "text-emerald-500"
                        : "text-red-500"
                    }`}
                  >
                    <PresenceDot
                      online={onlineUsers.includes(activeChatUser._id)}
                      size={8}
                      floating={false}
                      className="[&>span]:border-0"
                    />
                    {onlineUsers.includes(activeChatUser._id)
                      ? "Online"
                      : "Offline"}
                  </p>
                </div>
              </>
            ) : null}
          </div>

          {/* CALL & ACTION TRIGGER BUTTONS */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isGroupType && (
              <button
                type="button"
                onClick={() => setShowMembersDrawer(true)}
                className="w-8 h-8 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-blue-600 dark:text-[#3b82f6] flex items-center justify-center transition-all cursor-pointer shadow-sm"
                title="Group Members & Live Presence"
              >
                <FiUsers size={14} />
              </button>
            )}
            {activeChatUser && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Are you sure you want to clear this conversation history? This cannot be undone.",
                    )
                  ) {
                    dispatch(clearChatAction(activeChatUser._id));
                  }
                }}
                className="w-8 h-8 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/45 dark:hover:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center transition-all cursor-pointer shadow-sm mr-1"
                title="Clear Chat History"
              >
                <FiTrash2 size={13} />
              </button>
            )}
          </div>
        </div>

        {/* MESSAGES LIST AREA */}
        <div className="wa-stage flex-1 min-h-0">
        <div className="wa-backdrop" aria-hidden="true" />
          <div
            ref={messagesContainerRef}
            onScroll={handleScroll}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-6 lg:px-[6%] py-3 scrollbar-thin bg-chat-wallpaper"
          >
            {loadingOlder && (
              <div className="flex justify-center py-2">
                <div className="text-[10px] font-bold theme-text-secondary bg-white/70 dark:bg-slate-800/70 border theme-border px-3 py-1 rounded-full shadow-xs flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
                  Loading older messages...
                </div>
              </div>
            )}
            {loading || isWaitingForRooms ? (
              <ChatMessagesSkeleton />
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full theme-text-secondary">
                <FiMessageSquare size={32} className="opacity-20 mb-2" />
                <p className="text-xs font-bold">Start the conversation</p>
                <p className="text-[10px] opacity-70 mt-0.5">
                  Send stickers, call details, or messages
                </p>
              </div>
            ) : (
              <MessageList
                messages={messages}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
                isGroupType={isGroupType}
                isMemberOnline={isMemberOnline}
                reactionPickerMessage={reactionPickerMessage}
                activeOptionsDropdown={activeOptionsDropdown}
                onToggleMessageMenu={handleToggleMessageMenu}
                onSetProfileModalUser={setProfileModalUser}
                onToggleReaction={handleToggleReaction}
                onSetSeenModalMessage={setSeenModalMessage}
                onToggleReactionPicker={handleToggleReactionPicker}
                onOpenFullEmojiModal={handleOpenFullEmojiModal}
                onReplyMessage={handleReplyMessage}
                onForwardMessage={handleForwardMessage}
                onToggleOptionsDropdown={handleToggleOptionsDropdown}
                onShareExternal={handleShareExternal}
                onDeleteMessage={handleDeleteMessage}
                onVotePoll={handleVotePoll}
                onClosePoll={handleClosePoll}
                observeSeenNode={observeSeenNode}
                unobserveSeenNode={unobserveSeenNode}
              />
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* INPUT FORM CONTAINER */}
        <div className="wa-bar wa-composer px-2 sm:px-4 py-2.5 sm:py-3 theme-bg-card border-t theme-border dark:border-0 relative shrink-0 transition-colors duration-300">
          {/* @Mention Suggestion Popup (GROUP CHAT ONLY) */}
          {isGroupType &&
            mentionQuery !== null &&
            filteredMentionMembers.length > 0 && (
              <div className="absolute bottom-full left-2 right-2 sm:right-auto sm:left-4 mb-2 sm:w-80 theme-bg-card border theme-border rounded-2xl shadow-2xl z-40 overflow-hidden animate-slide-up backdrop-blur-xl">
                <div className="px-3 py-2 border-b theme-border flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/70">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <FiAtSign size={12} className="text-blue-500" /> Mention
                    Member
                  </span>
                  <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">
                    ↑↓ Navigate · ↵ Select
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto p-1.5 space-y-1 scrollbar-thin">
                  {filteredMentionMembers.map((m, idx) => {
                    const isSelected = idx === mentionIndex;
                    const isOnline = m.isAll ? true : isMemberOnline(m._id);
                    return (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => handleSelectMention(m)}
                        className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-all cursor-pointer ${
                          m.isAll
                            ? isSelected
                              ? "bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700/80"
                              : "hover:bg-amber-50/80 dark:hover:bg-amber-950/30 text-amber-900 dark:text-amber-200 border border-amber-200/60 dark:border-amber-800/40 bg-amber-50/40 dark:bg-amber-950/20"
                            : isSelected
                              ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 border border-transparent"
                        }`}
                      >
                        {m.isAll ? (
                          <div className="relative shrink-0">
                            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-amber-500 to-orange-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                              📢
                            </div>
                          </div>
                        ) : (
                          <div className="relative shrink-0">
                            {m.profile?.profileImage?.url ? (
                              <img
                                src={m.profile.profileImage.url}
                                alt={m.name}
                                className="w-7 h-7 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center">
                                {m.name?.charAt(0) || "U"}
                              </div>
                            )}
                            <PresenceDot online={isOnline} size={11} className="-mb-0.5 -mr-0.5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate leading-tight flex items-center gap-1.5">
                            {m.isAll ? (
                              <>
                                <span className="text-amber-700 dark:text-amber-300 font-black">
                                  @all
                                </span>
                                <span className="text-[8px] font-black uppercase px-1 py-0.2 rounded bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                                  Everyone
                                </span>
                              </>
                            ) : (
                              m.name
                            )}
                          </p>
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 truncate capitalize mt-0.5">
                            {m.role} {m.department ? `• ${m.department}` : ""}
                          </p>
                        </div>
                        <span
                          className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md ${
                            m.isAll
                              ? "text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60"
                              : isOnline
                                ? "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30"
                                : "text-red-500 dark:text-red-400"
                          }`}
                        >
                          {m.isAll
                            ? "All Members"
                            : isOnline
                              ? "Online"
                              : "Offline"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Sticker Picker Drawer */}
          {showStickerPicker && (
            <div className="absolute bottom-16 left-2 right-2 sm:left-4 sm:right-auto theme-bg-card border theme-border rounded-2xl p-3 shadow-xl z-20 w-auto sm:w-96">
              <div className="flex items-center justify-between mb-2 pb-2 border-b theme-border">
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/5">
                  {[
                    { key: "stickers", label: "Stickers" },
                    { key: "emojis", label: "Emojis" },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setStickerTab(t.key)}
                      className={`px-3 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                        stickerTab === t.key
                          ? "bg-white dark:bg-white/15 theme-text-primary shadow-sm"
                          : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowStickerPicker(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <FiX size={12} />
                </button>
              </div>
              {stickerTab === "stickers" ? (
                <div className="grid grid-cols-3 gap-1.5 max-h-72 overflow-y-auto pr-1">
                  {IMAGE_STICKERS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      title={`Send "${s.label}"`}
                      onClick={() => handleSendImageSticker(s)}
                      className="group p-1.5 rounded-xl hover:theme-bg-main hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all cursor-pointer flex flex-col items-center gap-1"
                    >
                      <img
                        src={s.src}
                        alt={s.label}
                        loading="lazy"
                        draggable={false}
                        className="w-full h-20 object-contain transition-transform group-hover:scale-105"
                      />
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {s.label}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-1">
                  {EMOJIS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setInputText((prev) => prev + s);
                      }}
                      className="text-2xl p-1 hover:theme-bg-main active:scale-90 transition-all rounded-lg cursor-pointer flex items-center justify-center"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Replying To Preview Bar */}
          {replyingToMessage && (
            <div className="mb-2 p-2.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between z-10 animate-slide-up shadow-sm">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
                <FiCornerUpLeft
                  className="text-indigo-500 shrink-0"
                  size={12}
                />
                <div className="truncate font-medium">
                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                    Replying to {replyingToMessage.sender?.name || "User"}:
                  </span>{" "}
                  <span className="italic text-slate-500 dark:text-slate-400 font-medium">
                    {replyingToMessage.messageType === "file"
                      ? `📁 ${replyingToMessage.file?.filename}`
                      : replyingToMessage.messageType === "sticker"
                        ? `🎨 Sticker: ${stickerLabel(replyingToMessage.sticker)}`
                        : replyingToMessage.text}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyingToMessage(null)}
                className="w-5 h-5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
              >
                <FiX size={10} className="stroke-[3]" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            className="flex items-center gap-2"
          >
            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="relative shrink-0">
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => setShowAttachMenu((v) => !v)}
                className={`wa-icon-btn transition-all ${
                  uploadingFile ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                } ${showAttachMenu ? "!bg-[rgba(134,150,160,0.25)]" : ""}`}
                title="Attach"
              >
                <FiPaperclip size={16} className={uploadingFile ? "animate-pulse" : ""} />
              </button>
              {showAttachMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowAttachMenu(false)} />
                  <div className="wa-attach-menu">
                    {[
                      { k: "doc", label: "Document", icon: FiFileText, color: "#7c6cf5", accept: "" },
                      { k: "media", label: "Photos & videos", icon: FiImage, color: "#2f8bff", accept: "image/*,video/*" },
                      { k: "poll", label: "Poll", icon: FiBarChart2, color: "#f5b301" },
                    ].map(({ k, label, icon: Icon, color, accept }) => (
                      <button
                        key={k}
                        type="button"
                        className="wa-attach-item btn-secondary"
                        disabled={k === "poll" && isWaitingForRooms}
                        onClick={() => {
                          setShowAttachMenu(false);
                          if (k === "poll") return setShowPollModal(true);
                          if (fileInputRef.current) {
                            fileInputRef.current.accept = accept;
                            fileInputRef.current.click();
                          }
                        }}
                      >
                        <Icon size={18} style={{ color }} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowStickerPicker(!showStickerPicker)}
              className={`wa-icon-btn cursor-pointer ${
                showStickerPicker ? "!bg-[rgba(134,150,160,0.25)]" : ""
              }`}
              title="Stickers"
            >
              <FiSmile size={16} />
            </button>

            <input
              ref={inputRef}
              type="text"
              placeholder={
                isGroupType
                  ? "Type a message, or @ to mention"
                  : "Type a message"
              }
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleInputKeyDown}
              className="wa-input"
            />

            <button
              type="submit"
              title="Send"
              disabled={!inputText.trim() || isWaitingForRooms}
              className="wa-send btn-secondary cursor-pointer"
            >
              <FiSend size={14} />
            </button>
          </form>
        </div>
      </div>

      {showPollModal && (
        <CreatePollModal onClose={() => setShowPollModal(false)} onCreate={handleCreatePoll} />
      )}

      {/* FORWARD MESSAGE MODAL */}
      {showForwardModal && forwardingMessage && (
        <div className="fixed inset-0 z-[250] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fade-in">
          <div className="theme-bg-card w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border theme-border flex flex-col max-h-[80vh]">
            {/* Modal Header */}
            <div className="px-4 py-3.5 border-b theme-border flex items-center justify-between theme-bg-main">
              <div>
                <h2 className="text-[13px] font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <FiArrowRight size={14} className="text-blue-500" />
                  Forward Message
                </h2>
                <p className="text-slate-400 dark:text-slate-500 text-[9px] font-semibold mt-0.5">
                  Select a recipient or group to forward this message to.
                </p>
              </div>
              <button
                onClick={() => {
                  setShowForwardModal(false);
                  setForwardingMessage(null);
                  setForwardSearchTerm("");
                }}
                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-transparent flex items-center justify-center text-slate-400 dark:text-slate-350 hover:text-rose-500 transition-all cursor-pointer shadow-sm"
              >
                <FiX size={12} className="stroke-[3]" />
              </button>
            </div>

            {/* Recipients Search & List */}
            <div className="p-4 flex-1 overflow-y-auto space-y-4">
              <div className="relative">
                <FiSearch
                  size={12}
                  className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Search rooms or people..."
                  value={forwardSearchTerm}
                  onChange={(e) => setForwardSearchTerm(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Group Rooms */}
              <div className="space-y-2">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                  Group Rooms
                </p>
                <div className="space-y-1.5">
                  {rooms
                    .filter((r) =>
                      r.name
                        .toLowerCase()
                        .includes(forwardSearchTerm.toLowerCase()),
                    )
                    .map((r) => (
                      <div
                        key={r._id}
                        className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 border border-transparent dark:border-transparent dark:hover:border-slate-800 transition-all"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {r.name}
                          </p>
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                            {r.members?.length || 0} members
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleForwardSubmit(r._id, "group")}
                          className="bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                    ))}
                </div>
              </div>

              {/* Direct Contacts */}
              <div className="space-y-2 pt-2">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                  Direct Contacts
                </p>
                <div className="space-y-1.5">
                  {filteredUsers
                    .filter((u) =>
                      u.name
                        .toLowerCase()
                        .includes(forwardSearchTerm.toLowerCase()),
                    )
                    .map((u) => (
                      <div
                        key={u._id}
                        className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 border border-transparent dark:border-transparent dark:hover:border-slate-800 transition-all"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {u.name}
                          </p>
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 truncate capitalize">
                            {u.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleForwardSubmit(u._id, "direct")}
                          className="bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE CUSTOM GROUP MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[200] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="theme-bg-card w-full max-w-md rounded-2xl sm:rounded-3xl overflow-hidden border theme-border shadow-2xl flex flex-col max-h-[90vh] p-4 sm:p-6 theme-text-primary">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
              <h3 className="text-base font-black text-slate-800 dark:text-blue-500 flex items-center gap-2">
                <FiUsers className="text-blue-500" /> Create Custom Group
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setGroupAvatarFile(null);
                  setGroupName("");
                  setGroupDesc("");
                  setSelectedMembers([]);
                }}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-all cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateGroup}
              className="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin"
            >
              <GroupAvatarPicker
                file={groupAvatarFile}
                onPick={setGroupAvatarFile}
                onRemove={() => setGroupAvatarFile(null)}
              />
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  Group Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Frontend Devs"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all text-slate-700 dark:text-slate-200"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  Description (Optional)
                </label>
                <textarea
                  placeholder="What is this group for?"
                  rows={2}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all text-slate-700 dark:text-slate-200 resize-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  Select Members
                </label>
                <div className="max-h-40 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl p-2 space-y-1 bg-slate-50/50 dark:bg-slate-950/20 scrollbar-thin">
                  {filteredUsers?.map((u) => (
                    <label
                      key={u._id}
                      className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(u._id)}
                        onChange={() => handleToggleMember(u._id)}
                        className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 dark:border-slate-700 focus:ring-blue-500"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block truncate">
                          {u.name}
                        </span>
                        <span className="text-[9px] text-slate-400 dark:text-slate-500 capitalize block leading-none">
                          {u.role}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setGroupAvatarFile(null);
                    setGroupName("");
                    setGroupDesc("");
                    setSelectedMembers([]);
                  }}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-100 hover:shadow-blue-200 transition-all cursor-pointer"
                >
                  {savingGroup ? "Creating..." : "Create Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE GROUP MEMBERS & DETAILS MODAL */}
      {showManageModal && activeCustomRoom && (
        <div className="fixed inset-0 z-[200] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="theme-bg-card w-full max-w-md rounded-2xl sm:rounded-3xl overflow-hidden border theme-border shadow-2xl flex flex-col max-h-[90vh] p-4 sm:p-6 theme-text-primary">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
              <h3 className="text-base font-black text-slate-800 dark:text-blue-500 flex items-center gap-2">
                <FiSettings className="text-blue-500" /> Manage Custom Group
              </h3>
              <button
                onClick={() => setShowManageModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-650 dark:hover:text-slate-300 transition-all cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <form
              onSubmit={handleUpdateGroup}
              className="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin"
            >
              <GroupAvatarPicker
                file={manageAvatarFile}
                currentUrl={activeCustomRoom.avatar}
                removed={manageAvatarRemoved}
                disabled={!isCreatorOfActiveRoom && !isAdmin}
                onPick={(f) => {
                  setManageAvatarFile(f);
                  setManageAvatarRemoved(false);
                }}
                onRemove={() => {
                  setManageAvatarFile(null);
                  setManageAvatarRemoved(true);
                }}
              />
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  Group Name
                </label>
                <input
                  type="text"
                  value={manageGroupName}
                  disabled={!isCreatorOfActiveRoom && !isAdmin}
                  onChange={(e) => setManageGroupName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all text-slate-700 dark:text-slate-200 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={manageGroupDesc}
                  disabled={!isCreatorOfActiveRoom && !isAdmin}
                  onChange={(e) => setManageGroupDesc(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all text-slate-700 dark:text-slate-200 resize-none disabled:opacity-60"
                />
              </div>

              {/* Members Checklist / Viewer */}
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider block mb-1">
                  {isCreatorOfActiveRoom || isAdmin
                    ? "Add/Remove Members"
                    : "Group Members"}
                </label>
                <div className="max-h-40 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl p-2 space-y-1 bg-slate-50/50 dark:bg-slate-950/20 scrollbar-thin">
                  {filteredUsers?.map((u) => {
                    const isChecked = manageSelectedMembers.includes(u._id);
                    const isRoomCreator =
                      activeCustomRoom.creator._id === u._id;

                    // Non-creator/Non-admin just see members
                    if (!isCreatorOfActiveRoom && !isAdmin) {
                      if (!isChecked) return null;
                      return (
                        <div
                          key={u._id}
                          className="flex items-center gap-3 p-2 rounded-lg bg-white dark:bg-slate-850 border border-slate-100 dark:border-slate-850"
                        >
                          <div className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold">
                            {u.name.charAt(0)}
                          </div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {u.name} ({u.role})
                          </span>
                        </div>
                      );
                    }

                    // Creator/Admin see checkboxes to toggle
                    return (
                      <label
                        key={u._id}
                        className={`flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer select-none ${
                          isRoomCreator ? "opacity-55 cursor-not-allowed" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked || isRoomCreator}
                          disabled={isRoomCreator}
                          onChange={() => handleToggleManageMember(u._id)}
                          className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 dark:border-slate-700 focus:ring-blue-500"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block truncate">
                            {u.name}{" "}
                            {isRoomCreator && (
                              <span className="text-[9px] text-amber-500 font-bold ml-1">
                                (Creator)
                              </span>
                            )}
                          </span>
                          <span className="text-[9px] text-slate-400 dark:text-slate-500 capitalize block leading-none">
                            {u.role}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* ACTION FOOTER */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                {/* Delete / Leave Actions */}
                <div className="flex items-center gap-2">
                  {isCreatorOfActiveRoom || isAdmin ? (
                    <button
                      type="button"
                      onClick={handleDeleteGroup}
                      className="px-3.5 py-2 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Delete Group"
                    >
                      <FiTrash2 size={13} /> Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveGroup}
                      className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Leave Group"
                    >
                      <FiLogOut size={13} /> Leave Group
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowManageModal(false)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Close
                  </button>
                  {(isCreatorOfActiveRoom || isAdmin) && (
                    <button
                      type="submit"
                      disabled={savingGroup}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-100 hover:shadow-blue-200 transition-all cursor-pointer"
                    >
                      {savingGroup ? "Saving..." : "Save Changes"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* USER DETAILS MODAL */}
      <AnimatePresence>
        {profileModalUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setProfileModalUser(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="relative w-full max-w-sm md:max-w-2xl overflow-hidden bg-white dark:bg-[#0f172a] border border-slate-200/80 rounded-3xl shadow-2xl z-10 flex flex-col md:flex-row transition-colors duration-300"
            >
              {/* Left Section - Full Image / Initials */}
              <div className="w-full md:w-[42%] min-h-[220px] md:min-h-[380px] bg-slate-50 dark:bg-slate-900/50 relative flex items-center justify-center shrink-0 overflow-hidden">
                {profileModalUser.profile?.profileImage?.url ? (
                  <>
                    <img
                      src={profileModalUser.profile.profileImage.url}
                      alt={profileModalUser.name}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-black/50 md:from-black/30 via-transparent to-transparent" />
                  </>
                ) : (
                  <div className="w-full h-full min-h-[220px] md:min-h-[380px] bg-gradient-to-tr from-indigo-500 to-purple-600 dark:from-[#3b82f6]/20 dark:to-emerald-500/20 flex items-center justify-center text-white dark:text-[#3b82f6] text-6xl font-black shadow-inner">
                    {profileModalUser.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>

              {/* Right Section - Details */}
              <div className="w-full md:w-[58%] p-6 md:p-8 flex flex-col justify-center relative bg-white dark:bg-[#0f172a]">
                {/* Close Button */}
                <button
                  onClick={() => setProfileModalUser(null)}
                  className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 transition-colors"
                >
                  <FiX size={18} />
                </button>

                <div>
                  {/* Header Badge */}
                  <span className="inline-block text-[9px] font-extrabold tracking-widest text-indigo-600 dark:text-[#3b82f6] uppercase bg-indigo-50 dark:bg-[#3b82f6]/10 px-2.5 py-1 rounded-full mb-4">
                    Member Profile
                  </span>

                  {/* Basic Info */}
                  <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                    {profileModalUser.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 mb-6">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md">
                      {profileModalUser.role}
                    </span>
                    {profileModalUser.department && (
                      <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-650 dark:text-[#3b82f6] bg-indigo-50 dark:bg-[#3b82f6]/10 px-2.5 py-0.5 rounded-md">
                        {profileModalUser.department}
                      </span>
                    )}
                  </div>

                  {/* Details List */}
                  <div className="space-y-4 border-t border-slate-100 pt-5">
                    {/* Email */}
                    <div className="flex items-start gap-3">
                      <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-450 shrink-0">
                        <FiMail
                          size={14}
                          className="text-indigo-600 dark:text-[#3b82f6]"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[8px] font-extrabold uppercase tracking-wider text-slate-500">
                          Email Address
                        </p>
                        <p className="text-xs font-semibold text-slate-700 truncate mt-0.5 select-all">
                          {profileModalUser.email}
                        </p>
                      </div>
                    </div>

                    {/* Phone */}
                    {profileModalUser.profile?.phone ? (
                      <div className="flex items-start gap-3">
                        <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-450 shrink-0">
                          <FiPhone
                            size={14}
                            className="text-indigo-600 dark:text-[#3b82f6]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[8px] font-extrabold uppercase tracking-wider text-slate-500">
                            Phone Number
                          </p>
                          <p className="text-xs font-semibold text-slate-700 mt-0.5">
                            {profileModalUser.profile.phone}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {/* Bio */}
                    {profileModalUser.profile?.bio ? (
                      <div className="flex items-start gap-3">
                        <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-450 shrink-0">
                          <FiInfo
                            size={14}
                            className="text-indigo-600 dark:text-[#3b82f6]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[8px] font-extrabold uppercase tracking-wider text-slate-500">
                            About / Bio
                          </p>
                          <p className="text-[11px] font-medium text-slate-600 leading-relaxed mt-0.5 whitespace-pre-line italic">
                            "{profileModalUser.profile.bio}"
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* GROUP MEMBERS PRESENCE DRAWER (GROUP CHAT ONLY) */}
      {isGroupType && showMembersDrawer && (
        <div className="fixed inset-0 z-[220] bg-slate-950/50 backdrop-blur-xs flex justify-end animate-fade-in">
          <div className="theme-bg-card w-full max-w-sm h-full shadow-2xl border-l theme-border flex flex-col animate-slide-left">
            {/* Drawer Header */}
            <div className="p-4 border-b theme-border flex items-center justify-between theme-bg-main">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:bg-[#3b82f6]/10 dark:text-[#3b82f6] flex items-center justify-center font-bold">
                  <FiUsers size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black theme-text-primary leading-tight">
                    Group Members
                  </h3>
                  <p className="text-[10px] text-emerald-500 font-bold mt-0.5">
                    {currentGroupMembers.length} members ·{" "}
                    {
                      currentGroupMembers.filter((m) => isMemberOnline(m._id))
                        .length
                    }{" "}
                    online
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMembersDrawer(false)}
                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiX size={16} />
              </button>
            </div>

            {/* Member Search */}
            <div className="p-3 border-b theme-border theme-bg-main">
              <div className="relative">
                <FiSearch
                  size={12}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Search members..."
                  value={memberSearchTerm}
                  onChange={(e) => setMemberSearchTerm(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-blue-500/20 theme-text-primary"
                />
              </div>
            </div>

            {/* Members List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 scrollbar-thin">
              {currentGroupMembers
                .filter(
                  (m) =>
                    !memberSearchTerm ||
                    m.name
                      ?.toLowerCase()
                      .includes(memberSearchTerm.toLowerCase()) ||
                    m.role
                      ?.toLowerCase()
                      .includes(memberSearchTerm.toLowerCase()),
                )
                .sort((a, b) => {
                  const onlineA = isMemberOnline(a._id) ? 1 : 0;
                  const onlineB = isMemberOnline(b._id) ? 1 : 0;
                  return onlineB - onlineA;
                })
                .map((m) => {
                  const isOnline = isMemberOnline(m._id);
                  const lastSeenText = formatMemberLastSeen(m._id, m.lastSeen);
                  const isSelf = m._id === currentUserId;

                  return (
                    <div
                      key={m._id}
                      className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/40 border border-transparent hover:border-slate-100 dark:hover:border-slate-800 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {m.profile?.profileImage?.url ? (
                            <img
                              src={m.profile.profileImage.url}
                              alt={m.name}
                              className="w-10 h-10 rounded-2xl object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center">
                              {m.name?.charAt(0) || "U"}
                            </div>
                          )}
                          <PresenceDot online={isOnline} size={14} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate flex items-center gap-1.5">
                            {m.name}{" "}
                            {isSelf && (
                              <span className="text-[9px] text-blue-500 font-bold">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate capitalize mt-0.5">
                            {m.role} {m.department ? `• ${m.department}` : ""}
                          </p>
                          <p
                            className={`text-[9px] font-semibold mt-0.5 ${
                              isOnline
                                ? "text-emerald-500"
                                : "text-red-500"
                            }`}
                          >
                            {isOnline ? "🟢 Online" : `🔴 ${lastSeenText}`}
                          </p>
                        </div>
                      </div>

                      {!isSelf && (
                        <div className="flex items-center gap-1 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowMembersDrawer(false);
                              setActiveChat(m._id);
                              setShowChatWindowMobile(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-blue-600 dark:hover:text-[#3b82f6] transition-colors cursor-pointer"
                            title="Direct Chat"
                          >
                            <FiMessageSquare size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowMembersDrawer(false);
                              handleSelectMention(m);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-blue-600 dark:hover:text-[#3b82f6] transition-colors cursor-pointer"
                            title="Mention in message"
                          >
                            <FiAtSign size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* SEEN BY DETAILS MODAL (GROUP CHAT ONLY) */}
      {seenModalMessage &&
        (() => {
          const seenUserIds = (seenModalMessage.seenBy || []).map((s) =>
            (s.userId?._id || s.userId || s).toString(),
          );
          const senderId = (
            seenModalMessage.sender?._id ||
            seenModalMessage.sender ||
            ""
          ).toString();

          const notSeenMembers = currentGroupMembers.filter(
            (m) =>
              m._id.toString() !== senderId &&
              !seenUserIds.includes(m._id.toString()),
          );

          return (
            <div className="fixed inset-0 z-[250] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 animate-fade-in">
              <div className="theme-bg-card w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl border theme-border flex flex-col max-h-[85vh]">
                {/* Modal Header */}
                <div className="px-4 py-3.5 border-b theme-border flex items-center justify-between theme-bg-main">
                  <div>
                    <h3 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-2">
                      <FiCheckCircle size={14} className="text-blue-500" />
                      Message Info & Read Status
                    </h3>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 truncate max-w-[220px]">
                      "
                      {seenModalMessage.text ||
                        (seenModalMessage.messageType === "file"
                          ? seenModalMessage.file?.filename
                          : "Attachment")}
                      "
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSeenModalMessage(null)}
                    className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <FiX size={14} />
                  </button>
                </div>

                {/* Message Sent Preview */}
                <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-b theme-border flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    Sent at{" "}
                    {new Date(seenModalMessage.createdAt).toLocaleTimeString(
                      [],
                      { hour: "2-digit", minute: "2-digit" },
                    )}
                  </span>
                  <span className="font-extrabold text-blue-600 dark:text-[#3b82f6]">
                    {seenModalMessage.seenBy?.length || 0} of{" "}
                    {
                      currentGroupMembers.filter(
                        (m) => m._id.toString() !== senderId,
                      ).length
                    }{" "}
                    read
                  </span>
                </div>

                {/* Readers List */}
                <div className="p-3 flex-1 overflow-y-auto space-y-3 scrollbar-thin">
                  {/* READ BY SECTION */}
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 flex items-center gap-1.5">
                      <span className="flex items-center text-blue-500">
                        <FiCheck size={11} className="stroke-[3]" />
                        <FiCheck size={11} className="-ml-1.5 stroke-[3]" />
                      </span>
                      Read by ({seenModalMessage.seenBy?.length || 0})
                    </h4>

                    {!seenModalMessage.seenBy ||
                    seenModalMessage.seenBy.length === 0 ? (
                      <p className="text-xs text-center text-slate-400 py-3 font-semibold">
                        No one has read this message yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {seenModalMessage.seenBy.map((item, idx) => {
                          const reader = item.userId || item;
                          const isOnline = isMemberOnline(reader._id);
                          const seenTime = item.seenAt
                            ? new Date(item.seenAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "Recently";

                          return (
                            <div
                              key={item._id || idx}
                              className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-all border border-transparent hover:border-slate-100 dark:hover:border-slate-800"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative shrink-0">
                                  {reader.profile?.profileImage?.url ? (
                                    <img
                                      src={reader.profile.profileImage.url}
                                      alt={reader.name}
                                      className="w-8 h-8 rounded-xl object-cover"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-500 to-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                                      {reader.name?.charAt(0) || "U"}
                                    </div>
                                  )}
                                  <span
                                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-1.5 ring-white dark:ring-slate-900 ${
                                      isOnline
                                        ? "bg-emerald-500"
                                        : "bg-slate-400 dark:bg-slate-600"
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                    {reader.name}
                                  </p>
                                  <p className="text-[9px] text-slate-400 dark:text-slate-500 capitalize">
                                    {reader.role || "Member"}{" "}
                                    {reader.department
                                      ? `• ${reader.department}`
                                      : ""}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-[10px] font-bold text-blue-600 dark:text-[#3b82f6] flex items-center gap-1 justify-end">
                                  <FiCheck size={11} /> {seenTime}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* NOT READ YET SECTION */}
                  {notSeenMembers.length > 0 && (
                    <div className="pt-2 border-t theme-border">
                      <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 flex items-center gap-1.5">
                        <FiCheck size={11} className="text-slate-400" />
                        Delivered / Not read yet ({notSeenMembers.length})
                      </h4>
                      <div className="space-y-1.5">
                        {notSeenMembers.map((m) => {
                          const isOnline = isMemberOnline(m._id);
                          return (
                            <div
                              key={m._id}
                              className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-all opacity-80"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative shrink-0">
                                  {m.profile?.profileImage?.url ? (
                                    <img
                                      src={m.profile.profileImage.url}
                                      alt={m.name}
                                      className="w-8 h-8 rounded-xl object-cover"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs flex items-center justify-center">
                                      {m.name?.charAt(0) || "U"}
                                    </div>
                                  )}
                                  <span
                                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-1.5 ring-white dark:ring-slate-900 ${
                                      isOnline
                                        ? "bg-emerald-500"
                                        : "bg-slate-400 dark:bg-slate-600"
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                                    {m.name}
                                  </p>
                                  <p className="text-[9px] text-slate-400 dark:text-slate-500 capitalize">
                                    {m.role || "Member"}
                                  </p>
                                </div>
                              </div>

                              <span className="text-[9px] font-bold text-slate-400 bg-slate-100 dark:bg-red-500 dark:text-white px-2 py-0.5 rounded-full">
                                Delivered
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* Full Emoji Reaction Picker Modal */}
      {showFullEmojiReactionModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setShowFullEmojiReactionModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xl max-w-xs w-full animate-scale-up"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
              <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                <FiSmile size={14} className="text-amber-500" /> React to
                Message
              </span>
              <button
                type="button"
                onClick={() => setShowFullEmojiReactionModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <FiX size={14} />
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2 max-h-60 overflow-y-auto pr-1">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    handleToggleReaction(showFullEmojiReactionModal, emoji);
                    setShowFullEmojiReactionModal(null);
                  }}
                  className="text-2xl p-1 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all rounded-lg cursor-pointer flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
