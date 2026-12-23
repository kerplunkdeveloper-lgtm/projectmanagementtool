import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "../../services/axiosInstance";

export const fetchLastMessages = createAsyncThunk(
  "chat/fetchLastMessages",
  async (_, thunkAPI) => {
    try {
      const response = await axiosInstance.get("/messages/last");
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to load last messages");
    }
  }
);

export const fetchDirectMessages = createAsyncThunk(
  "chat/fetchDirectMessages",
  async (arg, thunkAPI) => {
    try {
      const userId = typeof arg === "string" ? arg : arg?.userId;
      const before = typeof arg === "object" ? arg?.before : null;
      const limit = (typeof arg === "object" && arg?.limit) || 50;
      const qs = `limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ""}`;
      const response = await axiosInstance.get(`/messages/direct/${userId}?${qs}`);
      return {
        data: response.data.data,
        hasMore: !!response.data.hasMore,
        userId,
        isLoadMore: typeof arg === "object" ? !!arg.isLoadMore : false,
        fetchedAt: Date.now(),
      };
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to load direct messages");
    }
  }
);

export const fetchGroupMessages = createAsyncThunk(
  "chat/fetchGroupMessages",
  async (arg, thunkAPI) => {
    try {
      const roomId = typeof arg === "string" ? arg : arg?.roomId || "group";
      const before = typeof arg === "object" ? arg?.before : null;
      const limit = typeof arg === "object" ? arg?.limit || 50 : 50;

      let url = roomId && roomId !== "group" ? `/messages/group/${roomId}` : "/messages/group";
      const params = [];
      if (before) params.push(`before=${encodeURIComponent(before)}`);
      if (limit) params.push(`limit=${limit}`);
      if (params.length > 0) url += `?${params.join("&")}`;

      const response = await axiosInstance.get(url);
      return {
        data: response.data.data,
        hasMore: response.data.hasMore,
        roomId,
        isLoadMore: typeof arg === "object" ? !!arg.isLoadMore : false,
        fetchedAt: Date.now(),
      };
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to load group messages");
    }
  }
);

// Hover-intent prefetch: loads a chat's latest page into the cache before it is clicked,
// so opening it is instant. Skips the open chat, fresh caches and requests already running.
const PREFETCH_FRESH_MS = 60 * 1000;
const prefetchInFlight = new Set();
export const prefetchChatMessages = createAsyncThunk(
  "chat/prefetchChatMessages",
  async ({ chatId, isGroup }) => {
    prefetchInFlight.add(chatId);
    try {
      const url = !isGroup
        ? `/messages/direct/${chatId}?limit=50`
        : chatId === "group"
          ? "/messages/group?limit=50"
          : `/messages/group/${chatId}?limit=50`;
      const response = await axiosInstance.get(url);
      return {
        chatId,
        data: response.data.data || [],
        hasMore: !!response.data.hasMore,
        fetchedAt: Date.now(),
      };
    } finally {
      prefetchInFlight.delete(chatId);
    }
  },
  {
    condition: ({ chatId } = {}, { getState }) => {
      if (!chatId || prefetchInFlight.has(chatId)) return false;
      const { activeChatId, messageCache } = getState().chat;
      if (activeChatId === chatId) return false;
      const cached = messageCache[chatId];
      return !(cached?.fetchedAt && Date.now() - cached.fetchedAt < PREFETCH_FRESH_MS);
    },
  }
);

export const sendMessageAction = createAsyncThunk(
  "chat/sendMessageAction",
  async (messageData, thunkAPI) => {
    try {
      const response = await axiosInstance.post("/messages", messageData);
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to send message");
    }
  }
);

// Get all custom groups the user belongs to
export const fetchRooms = createAsyncThunk(
  "chat/fetchRooms",
  async (_, thunkAPI) => {
    try {
      const response = await axiosInstance.get("/messages/rooms");
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to fetch custom groups");
    }
  }
);

// Create a custom group room
export const createRoomAction = createAsyncThunk(
  "chat/createRoomAction",
  async (roomData, thunkAPI) => {
    try {
      const response = await axiosInstance.post("/messages/rooms", roomData);
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to create group");
    }
  }
);

// Update custom group room details (name, description, or members)
export const updateRoomAction = createAsyncThunk(
  "chat/updateRoomAction",
  async ({ id, roomData }, thunkAPI) => {
    try {
      const response = await axiosInstance.put(`/messages/rooms/${id}`, roomData);
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to update group");
    }
  }
);

// Delete custom group room
export const deleteRoomAction = createAsyncThunk(
  "chat/deleteRoomAction",
  async (id, thunkAPI) => {
    try {
      await axiosInstance.delete(`/messages/rooms/${id}`);
      return id;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to delete group");
    }
  }
);

export const deleteMessageAction = createAsyncThunk(
  "chat/deleteMessageAction",
  async ({ messageId, scope = "everyone" }, thunkAPI) => {
    try {
      const res = await axiosInstance.delete(`/messages/${messageId}`, { params: { scope } });
      return { messageId, scope, deletedAt: res.data?.data?.deletedAt };
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to delete message");
    }
  }
);

export const clearChatAction = createAsyncThunk(
  "chat/clearChatAction",
  async (userId, thunkAPI) => {
    try {
      await axiosInstance.delete(`/messages/direct/${userId}`);
      return userId;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to clear chat");
    }
  }
);

export const toggleReactionAction = createAsyncThunk(
  "chat/toggleReactionAction",
  async ({ messageId, emoji }, thunkAPI) => {
    try {
      const response = await axiosInstance.post(`/messages/${messageId}/reaction`, { emoji });
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to update reaction");
    }
  }
);

export const votePollAction = createAsyncThunk(
  "chat/votePollAction",
  async ({ messageId, optionId }, thunkAPI) => {
    try {
      const response = await axiosInstance.post(`/messages/${messageId}/poll/vote`, { optionId });
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to vote");
    }
  }
);

export const closePollAction = createAsyncThunk(
  "chat/closePollAction",
  async (messageId, thunkAPI) => {
    try {
      const response = await axiosInstance.post(`/messages/${messageId}/poll/close`);
      return response.data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to end poll");
    }
  }
);

// Fetch unread chat counts from server (persisted in DB)
export const fetchUnreadChatCounts = createAsyncThunk(
  "chat/fetchUnreadChatCounts",
  async (_, thunkAPI) => {
    try {
      const response = await axiosInstance.get("/notifications/unread-chat-counts");
      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to fetch unread counts");
    }
  }
);

// Mark specific chat room notifications as read in DB
export const markChatAsReadAction = createAsyncThunk(
  "chat/markChatAsReadAction",
  async (chatRoomId, thunkAPI) => {
    try {
      const response = await axiosInstance.put(`/notifications/chat/${encodeURIComponent(chatRoomId)}/read`);
      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to mark chat as read");
    }
  }
);

// Helper to safely get a string ID from a field that could be an object or string
const getIdString = (field) => {
  if (!field) return "";
  if (typeof field === "string") return field;
  if (field._id) return field._id.toString();
  return field.toString();
};

// Keep the last page of the 15 most recently opened chats so switching back is instant.
const writeCache = (state, key, data, hasMore, fetchedAt = 0) => {
  const keys = Object.keys(state.messageCache);
  if (!(key in state.messageCache) && keys.length >= 15) delete state.messageCache[keys[0]];
  delete state.messageCache[key]; // re-insert => most recent last
  state.messageCache[key] = { data: data.slice(-50), hasMore, fetchedAt };
};

// Apply a change to a message in the open list AND in every cached page, so switching
// back to a chat never shows stale reactions / read receipts.
const patchMessage = (state, messageId, patch) => {
  const id = String(messageId);
  Object.values(state.lastMessages).forEach((lm) => {
    if (lm && String(lm._id) === id) patch(lm);
  });
  const live = state.messages.find((m) => String(m._id) === id);
  if (live) patch(live);
  Object.values(state.messageCache).forEach((entry) => {
    const cached = entry.data.find((m) => String(m._id) === id);
    if (cached) patch(cached);
  });
};

// "Delete for everyone": the bubble stays as a "This message was deleted" placeholder
const markDeleted = (msg, deletedAt) => {
  msg.deletedForEveryone = true;
  msg.deletedAt = deletedAt || new Date().toISOString();
  msg.text = "";
  msg.sticker = "";
  msg.reactions = [];
  msg.mentions = [];
  msg.replyTo = null;
  delete msg.file;
  delete msg.poll;
};

// Keep messages that arrived over the socket while a (slower, older) page request was in flight
const mergeLiveMessages = (fetched, current) => {
  if (!current.length || !fetched.length) return fetched;
  const lastTime = new Date(fetched[fetched.length - 1].createdAt).getTime();
  const ids = new Set(fetched.map((m) => m._id));
  const extra = current.filter((m) => !ids.has(m._id) && new Date(m.createdAt).getTime() > lastTime);
  return extra.length ? [...fetched, ...extra] : fetched;
};

// A deleted message disappears from every cached chat too
const dropFromCaches = (state, messageId) => {
  Object.values(state.messageCache).forEach((entry) => {
    const idx = entry.data.findIndex((m) => m._id === messageId);
    if (idx !== -1) entry.data.splice(idx, 1);
  });
};

const createInitialChatState = () => ({
  messages: [],
  rooms: [],
  loading: false,
  loadingOlder: false,
  hasMoreGroupMessages: false,
  messageCache: {}, // chatId -> { data, hasMore, fetchedAt } shown instantly while the fresh page loads
  error: null,
  activeChatId: null, // Track the current active chat for proper message routing
  unreadCounts: {},
  totalUnreadCount: 0,
  lastMessages: {},
});

// Logout / login / switching accounts happen without a page reload, so the previous
// user's messages and caches must be wiped (otherwise they could flash for the next user).
const SESSION_CHANGE_ACTIONS = new Set([
  "auth/loginUser/fulfilled",
  "auth/logoutUser/fulfilled",
  "auth/logoutUser/rejected",
  "auth/impersonateUser/fulfilled",
  "auth/exitImpersonation",
]);

const chatSlice = createSlice({
  name: "chat",
  initialState: createInitialChatState(),
  reducers: {
    setActiveChatId: (state, action) => {
      state.activeChatId = action.payload;
    },
    // Real-time room change pushed over the socket. Adds, replaces, or drops (if we were removed).
    roomUpserted: (state, action) => {
      const { room, currentUserId } = action.payload || {};
      if (!room?._id) return;
      const isMember = (room.members || []).some((m) => String(m._id || m) === String(currentUserId));
      const idx = state.rooms.findIndex((r) => r._id === room._id);
      if (!isMember) {
        if (idx !== -1) state.rooms.splice(idx, 1);
        return;
      }
      if (idx === -1) state.rooms.push(room);
      else state.rooms[idx] = room;
    },
    updateMessageSeen: (state, action) => {
      const { messageIds, userId, seenAt, user } = action.payload;
      if (!Array.isArray(messageIds) || messageIds.length === 0 || !userId) return;

      const messageIdSet = new Set(messageIds.map((id) => id.toString()));
      const userIdStr = userId.toString();

      messageIdSet.forEach((id) => {
        patchMessage(state, id, (msg) => {
          if (!msg.seenBy) msg.seenBy = [];
          const alreadySeen = msg.seenBy.some((s) => getIdString(s.userId || s) === userIdStr);
          if (alreadySeen) return;
          msg.seenBy.push({
            userId: user || { _id: userId, name: "User" },
            seenAt: seenAt || new Date().toISOString(),
          });
        });
      });
    },
    receiveMessage: (state, action) => {
      const { message, currentUserId } = action.payload;
      if (!message || !message._id) return;

      const myIdStr = getIdString(currentUserId);
      const senderId = getIdString(message.sender);
      const recipientId = getIdString(message.recipient);

      // Determine which chat this message belongs to
      let chatId;
      if (message.chatRoom === "direct") {
        // Security guard: if current user is neither sender nor recipient of this direct message, ignore it!
        if (senderId !== myIdStr && recipientId !== myIdStr) {
          return;
        }
        // For direct messages, chatId is the OTHER person's ID
        chatId = senderId === myIdStr ? recipientId : senderId;
      } else {
        // For group/custom room messages, chatId is the room identifier
        chatId = message.chatRoom;
      }

      // Check if this message was already recorded as the lastMessage to prevent duplicate unread increments
      const alreadyLastMsg = state.lastMessages[chatId]?._id === message._id;

      // Don't add duplicate messages to active messages array
      const exists = state.messages.some((m) => m._id === message._id);
      if (!exists) {
        if (chatId === state.activeChatId) {
          state.messages.push(message);
        }
      }

      // Keep the chat's cache in step (open chat included, so the cache never has gaps):
      // switching back to it then shows this message instantly
      const cachedChat = state.messageCache[chatId];
      if (cachedChat && !cachedChat.data.some((m) => m._id === message._id)) {
        cachedChat.data.push(message);
        if (cachedChat.data.length > 50) cachedChat.data.shift();
      }

      // Always update last message for this chat (for instant sidebar preview & sorting)
      state.lastMessages[chatId] = message;

      // Increment unread count if:
      // 1. Not already processed as the last message
      // 2. It's not the currently active/open chat
      // 3. The sender is not the current user (don't count own messages)
      if (!alreadyLastMsg && chatId !== state.activeChatId && senderId !== myIdStr) {
        state.unreadCounts[chatId] = (state.unreadCounts[chatId] || 0) + 1;
        state.totalUnreadCount = (state.totalUnreadCount || 0) + 1;
      }
    },
    markChatAsRead: (state, action) => {
      const chatId = action.payload;
      if (chatId && state.unreadCounts[chatId]) {
        const count = state.unreadCounts[chatId];
        delete state.unreadCounts[chatId];
        state.totalUnreadCount = Math.max(0, (state.totalUnreadCount || 0) - count);
      }
    },
    clearAllUnreadCounts: (state) => {
      state.unreadCounts = {};
      state.totalUnreadCount = 0;
    },
    incrementUnreadCount: (state, action) => {
      const chatId = typeof action.payload === "object" ? action.payload?.chatId : action.payload;
      if (!chatId || state.activeChatId === chatId) return;
      state.unreadCounts[chatId] = (state.unreadCounts[chatId] || 0) + 1;
      state.totalUnreadCount = (state.totalUnreadCount || 0) + 1;
    },
    removeMessage: (state, action) => {
      state.messages = state.messages.filter((m) => m._id !== action.payload);
      dropFromCaches(state, action.payload);
    },
    clearMessages: (state) => {
      state.messages = [];
    },
    clearChatLocal: (state, action) => {
      const otherUserId = action.payload;
      if (state.activeChatId === otherUserId) {
        state.messages = [];
      }
      delete state.lastMessages[otherUserId];
      delete state.messageCache[otherUserId];
    },
    markMessageDeleted: (state, action) => {
      const { messageId, deletedAt } = action.payload || {};
      if (messageId) patchMessage(state, messageId, (msg) => markDeleted(msg, deletedAt));
    },
    updateMessagePoll: (state, action) => {
      const { messageId, poll } = action.payload || {};
      if (!messageId || !poll) return;
      patchMessage(state, messageId, (msg) => {
        msg.poll = poll;
      });
    },
    updateMessageReaction: (state, action) => {
      const { messageId, reactions } = action.payload;
      patchMessage(state, messageId, (msg) => {
        msg.reactions = reactions;
      });
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(clearChatAction.fulfilled, (state, action) => {
        const otherUserId = action.payload;
        if (state.activeChatId === otherUserId) {
          state.messages = [];
        }
        delete state.lastMessages[otherUserId];
        delete state.messageCache[otherUserId];
      })
      .addCase(fetchDirectMessages.pending, (state, action) => {
        const arg = action.meta.arg;
        const isLoadMore = typeof arg === "object" ? !!arg.isLoadMore : false;
        if (isLoadMore) {
          state.loadingOlder = true;
          return;
        }
        state.error = null;
        const cached = state.messageCache[typeof arg === "string" ? arg : arg?.userId];
        // Show the cached page instantly (no blank flash); otherwise clear to prevent cross-chat bleed
        state.messages = cached ? cached.data : [];
        state.hasMoreGroupMessages = cached ? cached.hasMore : false;
        state.loading = !cached;
      })
      .addCase(fetchDirectMessages.fulfilled, (state, action) => {
        let { data, hasMore, userId, isLoadMore, fetchedAt } = action.payload;
        // Race condition guard: only apply if this response matches the active chat
        if (state.activeChatId !== userId) {
          state.loading = false;
          state.loadingOlder = false;
          return;
        }
        state.loading = false;
        state.loadingOlder = false;
        state.hasMoreGroupMessages = hasMore;
        if (isLoadMore) {
          const existingIds = new Set(state.messages.map((m) => m._id));
          state.messages = [...data.filter((m) => !existingIds.has(m._id)), ...state.messages];
        } else {
          state.messages = mergeLiveMessages(data, state.messages);
          data = state.messages;
          writeCache(state, userId, data, hasMore, fetchedAt);
        }
      })
      .addCase(fetchDirectMessages.rejected, (state, action) => {
        state.loading = false;
        state.loadingOlder = false;
        state.error = action.payload;
      })
      .addCase(fetchGroupMessages.pending, (state, action) => {
        const isLoadMore = typeof action.meta.arg === "object" ? !!action.meta.arg.isLoadMore : false;
        if (isLoadMore) {
          state.loadingOlder = true;
        } else {
          state.error = null;
          const a = action.meta.arg;
          const key = (typeof a === "string" ? a : a?.roomId) || "group";
          const cached = state.messageCache[key];
          state.messages = cached ? cached.data : [];
          state.hasMoreGroupMessages = cached ? cached.hasMore : false;
          state.loading = !cached;
        }
      })
      .addCase(fetchGroupMessages.fulfilled, (state, action) => {
        let { data, hasMore, roomId, isLoadMore, fetchedAt } = action.payload;
        const currentActive = state.activeChatId || "group";
        
        if (currentActive === roomId) {
          state.loading = false;
          state.loadingOlder = false;
          state.hasMoreGroupMessages = !!hasMore;

          if (isLoadMore) {
            // Deduplicate and prepend older messages
            const existingIds = new Set(state.messages.map((m) => m._id));
            const newOldMessages = data.filter((m) => !existingIds.has(m._id));
            state.messages = [...newOldMessages, ...state.messages];
          } else {
            state.messages = mergeLiveMessages(data, state.messages);
            data = state.messages;
            writeCache(state, roomId, data, !!hasMore, fetchedAt);
          }
        } else {
          state.loading = false;
          state.loadingOlder = false;
        }
      })
      .addCase(fetchGroupMessages.rejected, (state, action) => {
        state.loading = false;
        state.loadingOlder = false;
        state.error = action.payload;
      })
      .addCase(sendMessageAction.fulfilled, (state, action) => {
        const message = action.payload;
        
        // Compute which chat this message belongs to
        const senderId = getIdString(message.sender);
        const recipientId = getIdString(message.recipient);
        let chatId;
        if (message.chatRoom === "direct") {
          chatId = recipientId; // Sender is always the current user when sending
        } else {
          chatId = message.chatRoom;
        }

        // Only add to messages array if this message belongs to the active chat
        const exists = state.messages.some((m) => m._id === message._id);
        if (!exists && chatId === state.activeChatId) {
          state.messages.push(message);
        }
        
        const cachedChat = state.messageCache[chatId];
        if (cachedChat && !cachedChat.data.some((m) => m._id === message._id)) {
          cachedChat.data.push(message);
          if (cachedChat.data.length > 50) cachedChat.data.shift();
        }

        // Always update lastMessages for sidebar preview
        state.lastMessages[chatId] = message;
      })
      .addCase(prefetchChatMessages.fulfilled, (state, action) => {
        const { chatId, data, hasMore, fetchedAt } = action.payload;
        // Chat page closed (or the user logged out) meanwhile — drop it
        if (!state.activeChatId) return;
        // Chat already open and showing its own (fresher) fetch — don't overwrite it with this older page
        if (state.activeChatId === chatId && !state.loading) return;
        writeCache(state, chatId, data, hasMore, fetchedAt);
        // The chat was opened while this prefetch was still loading: show it right away
        // (the regular request that is also running replaces it with the same/fresher page)
        if (state.activeChatId === chatId) {
          state.messages = data;
          state.hasMoreGroupMessages = hasMore;
          state.loading = false;
        }
      })
      // Rooms/Groups Reducers
      .addCase(fetchRooms.fulfilled, (state, action) => {
        state.rooms = action.payload;
      })
      .addCase(fetchLastMessages.fulfilled, (state, action) => {
        state.lastMessages = action.payload || {};
      })
      .addCase(createRoomAction.fulfilled, (state, action) => {
        // The socket "room_updated" event may already have added it
        if (!state.rooms.some((r) => r._id === action.payload._id)) state.rooms.push(action.payload);
      })
      .addCase(updateRoomAction.fulfilled, (state, action) => {
        state.rooms = state.rooms.map((r) =>
          r._id === action.payload._id ? action.payload : r
        );
      })
      .addCase(deleteRoomAction.fulfilled, (state, action) => {
        state.rooms = state.rooms.filter((r) => r._id !== action.payload);
      })
      .addCase(deleteMessageAction.fulfilled, (state, action) => {
        const { messageId, scope, deletedAt } = action.payload;
        if (scope === "me") {
          state.messages = state.messages.filter((m) => m._id !== messageId);
          dropFromCaches(state, messageId);
        } else {
          patchMessage(state, messageId, (msg) => markDeleted(msg, deletedAt));
        }
      })
      .addCase(toggleReactionAction.fulfilled, (state, action) => {
        const { messageId, reactions } = action.payload;
        patchMessage(state, messageId, (msg) => {
          msg.reactions = reactions;
        });
      })
      .addCase(votePollAction.fulfilled, (state, action) => {
        const { messageId, poll } = action.payload || {};
        if (messageId && poll) patchMessage(state, messageId, (msg) => { msg.poll = poll; });
      })
      .addCase(closePollAction.fulfilled, (state, action) => {
        const { messageId, poll } = action.payload || {};
        if (messageId && poll) patchMessage(state, messageId, (msg) => { msg.poll = poll; });
      })
      .addCase(fetchUnreadChatCounts.fulfilled, (state, action) => {
        state.unreadCounts = action.payload?.unreadByChat || {};
        state.totalUnreadCount = action.payload?.totalUnread || 0;
      })
      .addCase(markChatAsReadAction.fulfilled, (state, action) => {
        const { chatRoomId } = action.payload || {};
        if (chatRoomId) {
          const count = state.unreadCounts[chatRoomId] || 0;
          delete state.unreadCounts[chatRoomId];
          state.totalUnreadCount = Math.max(0, (state.totalUnreadCount || 0) - count);
        }
      })
      .addMatcher(
        (action) => SESSION_CHANGE_ACTIONS.has(action.type),
        () => createInitialChatState(),
      );
  },
});

export const {
  receiveMessage,
  removeMessage,
  clearMessages,
  markChatAsRead,
  clearAllUnreadCounts,
  setActiveChatId,
  roomUpserted,
  clearChatLocal,
  incrementUnreadCount,
  updateMessageSeen,
  updateMessageReaction,
  updateMessagePoll,
  markMessageDeleted,
} = chatSlice.actions;
export default chatSlice.reducer;
