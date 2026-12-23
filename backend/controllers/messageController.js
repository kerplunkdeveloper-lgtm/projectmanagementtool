const mongoose = require("mongoose");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const User = require("../models/User");
const ChatRoom = require("../models/ChatRoom");
const { uploadMedia } = require("../config/s3");

// Populate only what the chat UI renders, so chat payloads stay small and fast.
// The sender keeps phone/bio for the profile modal; everyone else only needs the avatar.
const SENDER_POPULATE = {
  path: "sender",
  select: "name email role profile",
  populate: { path: "profile", select: "profileImage phone bio" },
};
const RECIPIENT_POPULATE = {
  path: "recipient",
  select: "name email role profile",
  populate: { path: "profile", select: "profileImage" },
};
const REPLY_TO_POPULATE = {
  path: "replyTo",
  select: "sender text sticker messageType file",
  populate: { path: "sender", select: "name" },
};
const SEEN_BY_POPULATE = {
  path: "seenBy.userId",
  select: "name role profile",
  populate: { path: "profile", select: "profileImage" },
};
const MENTIONS_POPULATE = { path: "mentions.userId", select: "name role" };
const ROOM_MEMBERS_POPULATE = {
  path: "members",
  select: "name email role profile",
  populate: { path: "profile", select: "profileImage" },
};
// Sidebar previews never show read receipts, reactions or mentions
const LAST_MESSAGE_EXCLUDE = "-seenBy -reactions -mentions -poll";

// @desc    Get direct messages between logged in user and another user
// @route   GET /api/messages/direct/:userId
// @access  Private
exports.getDirectMessages = async (req, res) => {
  try {
    const otherUserId = req.params.userId;
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const before = req.query.before ? new Date(req.query.before) : null;
    const cursor = before && !Number.isNaN(before.getTime()) ? { createdAt: { $lt: before } } : {};

    // Newest page first (indexed), then flipped to chronological order below
    const rawMessages = await Message.find({
      $or: [
        { sender: req.user.id, recipient: otherUserId, chatRoom: "direct", ...cursor },
        { sender: otherUserId, recipient: req.user.id, chatRoom: "direct", ...cursor },
      ],
      deletedFor: { $ne: req.user.id },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate(SENDER_POPULATE)
      .populate(RECIPIENT_POPULATE)
      .populate(REPLY_TO_POPULATE)
      .lean();

    res.status(200).json({
      success: true,
      data: rawMessages.reverse(),
      hasMore: rawMessages.length === limit,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get group messages (accepts roomId parameter with optional pagination)
// @route   GET /api/messages/group/:roomId
// @access  Private
exports.getGroupMessages = async (req, res) => {
  try {
    const roomId = req.params.roomId || "group";
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const beforeDate = req.query.before ? new Date(req.query.before) : null;
    const before = beforeDate && !Number.isNaN(beforeDate.getTime()) ? beforeDate : null;

    // If it's a custom group room, verify user is a member
    if (roomId !== "group") {
      const room = await ChatRoom.findById(roomId).select("members").lean();
      if (!room) {
        return res.status(404).json({ success: false, message: "Group room not found" });
      }
      const isMember = room.members.some(
        (memberId) => memberId.toString() === req.user.id.toString()
      );
      if (!isMember && req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Not authorized to access this room" });
      }
    }

    const query = { chatRoom: roomId, deletedFor: { $ne: req.user.id } };
    if (before) {
      query.createdAt = { $lt: before };
    }

    const rawMessages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate(SENDER_POPULATE)
      .populate(REPLY_TO_POPULATE)
      .populate(SEEN_BY_POPULATE)
      .populate(MENTIONS_POPULATE)
      .lean();

    // Reverse to chronological order (oldest to newest)
    const messages = rawMessages.reverse();

    res.status(200).json({
      success: true,
      data: messages,
      hasMore: rawMessages.length === limit,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send a message (REST API)
// @route   POST /api/messages
// @access  Private
exports.sendMessage = async (req, res) => {
  try {
    const { recipient, chatRoom, sticker, messageType, file, callStatus, callDuration, replyTo, mentions, poll: pollInput } = req.body;
    let text = req.body.text;

    // Poll: validate + normalise, and use "📊 question" as the text so previews/notifications work
    let pollData;
    if (messageType === "poll") {
      const question = String(pollInput?.question || "").trim().slice(0, 250);
      const optionTexts = (Array.isArray(pollInput?.options) ? pollInput.options : [])
        .map((o) => String(typeof o === "string" ? o : o?.text || "").trim().slice(0, 100))
        .filter(Boolean);
      const uniqueOptions = [...new Set(optionTexts)];
      if (!question) return res.status(400).json({ success: false, message: "Poll question is required" });
      if (uniqueOptions.length < 2) return res.status(400).json({ success: false, message: "A poll needs at least 2 different options" });
      if (uniqueOptions.length > 12) return res.status(400).json({ success: false, message: "A poll can have at most 12 options" });
      let closesAt = null;
      if (pollInput?.closesAt) {
        closesAt = new Date(pollInput.closesAt);
        if (Number.isNaN(closesAt.getTime()) || closesAt <= new Date()) {
          return res.status(400).json({ success: false, message: "Poll end time must be in the future" });
        }
      }
      pollData = {
        question,
        allowMultiple: !!pollInput?.allowMultiple,
        closesAt,
        options: uniqueOptions.map((t) => ({ text: t, votes: [] })),
      };
      text = `📊 ${question}`;
    }

    let validMentions = [];
    const isMentionAll =
      (typeof text === "string" && (/\B@all\b/i.test(text) || /\B@everyone\b/i.test(text))) ||
      (Array.isArray(mentions) && mentions.some((m) => m?.username === "all" || m?.userId === "all"));

    if (isMentionAll) {
      validMentions.push({
        username: "all",
      });
    }

    let customRoom = null; // reused for delivery below (saves a second lookup)
    if (chatRoom !== "direct" && chatRoom !== "group") {
      const room = await ChatRoom.findById(chatRoom);
      customRoom = room;
      if (!room || (!room.members.some((m) => m.toString() === req.user.id.toString()) && req.user.role !== "admin")) {
        return res.status(403).json({
          message: "You are not a member of this chat room",
        });
      }

      if (Array.isArray(mentions) && mentions.length > 0) {
        const memberIdSet = new Set(room.members.map((m) => m.toString()));
        const seenMentionIds = new Set();
        for (const m of mentions) {
          const mUserId = m?.userId?.toString() || m?.id?.toString() || m?._id?.toString();
          if (mUserId && mUserId !== "all" && memberIdSet.has(mUserId) && mUserId !== req.user.id.toString() && !seenMentionIds.has(mUserId)) {
            seenMentionIds.add(mUserId);
            validMentions.push({
              userId: mUserId,
              username: m.username || m.name || "User",
            });
          }
        }
      }
    } else if (chatRoom === "group") {
      // Validate mentions for general group chat
      if (Array.isArray(mentions) && mentions.length > 0) {
        const seenMentionIds = new Set();
        for (const m of mentions) {
          const mUserId = m?.userId?.toString() || m?.id?.toString() || m?._id?.toString();
          if (mUserId && mUserId !== "all" && mUserId !== req.user.id.toString() && !seenMentionIds.has(mUserId)) {
            seenMentionIds.add(mUserId);
            validMentions.push({
              userId: mUserId,
              username: m.username || m.name || "User",
            });
          }
        }
      }
    }

    const message = await Message.create({
      sender: req.user.id,
      recipient: (chatRoom === "group" || chatRoom !== "direct") ? null : recipient,
      chatRoom: chatRoom || "direct",
      text,
      sticker,
      messageType: messageType || "text",
      file,
      ...(pollData ? { poll: pollData } : {}),
      callStatus,
      callDuration,
      replyTo,
      mentions: validMentions,
      seenBy: [],
    });

    const populatedMessage = await Message.findById(message._id)
      .populate(SENDER_POPULATE)
      .populate(RECIPIENT_POPULATE)
      .populate(REPLY_TO_POPULATE)
      .populate(SEEN_BY_POPULATE)
      .populate(MENTIONS_POPULATE)
      .lean();

    // Reply to the sender right away. Real-time delivery and the notification fan-out
    // (one notification per member) continue below without keeping the sender waiting.
    res.status(201).json({
      success: true,
      data: populatedMessage,
    });

    try {
      const io = req.app.get("io");
      const mentionedUserIds = new Set(validMentions.filter((m) => m.userId).map((m) => m.userId.toString()));
      const notificationText = messageType === 'poll' ? `📊 Poll: ${pollData?.question}` : text || (messageType === 'sticker' ? 'Sent a sticker' : messageType === 'file' ? `Sent a file: ${file?.filename || 'Attachment'}` : 'Call log');

      if (chatRoom === "group") {
        if (io) {
          io.to("group_chat").emit("group_message", populatedMessage);

          // insertMany skips the Notification pre-save hook, so replicate its
          // "no notifications for relieved/inactive users" rule in the query.
          const allUsers = await User.find({
            _id: { $ne: req.user.id },
            accountStatus: { $ne: 'inactive' },
            employmentStatus: { $ne: 'relieved' },
          }).select('_id').lean();

          // Bulk path: one insertMany + one sender lookup instead of 2 DB calls per user.
          const notificationDocs = allUsers.map((otherUser) => {
            const isMentioned = isMentionAll || mentionedUserIds.has(otherUser._id.toString());
            return {
              recipient: otherUser._id,
              sender: req.user.id,
              type: isMentioned ? "mention_received" : "message_received",
              message: isMentionAll
                ? `📢 ${req.user.name} mentioned @all in Kerplunk Group: "${notificationText}"`
                : isMentioned
                ? `${req.user.name} mentioned you in Kerplunk Group: "${notificationText}"`
                : `New message in General Group Chat from ${req.user.name}: "${notificationText}"`,
              chatRoomId: "group",
              chatRoomType: "group",
              roomName: "Kerplunk Group",
              messageData: {
                text: notificationText,
                messageType: messageType || "text",
                filename: file?.filename || "",
                sticker: sticker || "",
              },
              messageId: message._id,
            };
          });

          const createdNotifications = notificationDocs.length
            ? await Notification.insertMany(notificationDocs)
            : [];
          const senderDoc = await User.findById(req.user.id)
            .select("name profile role department profileImage")
            .populate({ path: "profile", select: "profileImage" })
            .lean();

          for (const created of createdNotifications) {
            const otherUserIdStr = created.recipient.toString();
            const isMentioned = isMentionAll || mentionedUserIds.has(otherUserIdStr);
            const populatedNotification = { ...created.toObject(), sender: senderDoc };

            io.to(otherUserIdStr).emit("notification", populatedNotification);

            if (isMentioned) {
              io.to(otherUserIdStr).emit("mention:notification", {
                messageId: message._id,
                chatRoomId: "group",
                sender: { _id: req.user.id, name: req.user.name, profile: req.user.profile },
                groupName: "Kerplunk Group",
                text: notificationText,
                isAll: isMentionAll,
              });
            }
          }
        }
      } else if (chatRoom !== "direct") {
        // Custom Group Chat Room
        const room = customRoom || (await ChatRoom.findById(chatRoom));
        if (room && io) {
          const senderIdStr = req.user.id.toString();

          // Deliver the message to every member first (no DB work in between)
          for (const memberId of room.members) {
            io.to(memberId.toString()).emit("group_message", populatedMessage);
          }

          // Bulk path: one insertMany + one sender lookup instead of 2 DB calls per member.
          // Same relieved/inactive rule as the Notification pre-save hook (skipped by insertMany).
          const eligibleUsers = await User.find({
            _id: { $in: room.members.filter((m) => m.toString() !== senderIdStr) },
            accountStatus: { $ne: 'inactive' },
            employmentStatus: { $ne: 'relieved' },
          }).select('_id').lean();
          const recipients = eligibleUsers.map((u) => u._id);
          const notificationDocs = recipients.map((memberId) => {
            const isMentioned = isMentionAll || mentionedUserIds.has(memberId.toString());
            return {
              recipient: memberId,
              sender: req.user.id,
              type: isMentioned ? "mention_received" : "message_received",
              message: isMentionAll
                ? `📢 ${req.user.name} mentioned @all in ${room.name}: "${notificationText}"`
                : isMentioned
                ? `${req.user.name} mentioned you in ${room.name}: "${notificationText}"`
                : `New message in ${room.name} from ${req.user.name}: "${notificationText}"`,
              chatRoomId: room._id.toString(),
              chatRoomType: "group",
              roomName: room.name,
              messageData: {
                text: notificationText,
                messageType: messageType || "text",
                filename: file?.filename || "",
                sticker: sticker || "",
              },
              messageId: message._id,
            };
          });

          if (notificationDocs.length) {
            const createdNotifications = await Notification.insertMany(notificationDocs);
            const senderDoc = await User.findById(req.user.id)
              .select("name profile role department profileImage")
              .populate({ path: "profile", select: "profileImage" })
              .lean();

            for (const created of createdNotifications) {
              const memberIdStr = created.recipient.toString();
              const isMentioned = isMentionAll || mentionedUserIds.has(memberIdStr);

              io.to(memberIdStr).emit("notification", { ...created.toObject(), sender: senderDoc });

              if (isMentioned) {
                io.to(memberIdStr).emit("mention:notification", {
                  messageId: message._id,
                  chatRoomId: room._id.toString(),
                  sender: { _id: req.user.id, name: req.user.name, profile: req.user.profile },
                  groupName: room.name,
                  text: notificationText,
                  isAll: isMentionAll,
                });
              }
            }
          }
        }
      } else {
        // Direct message
        if (io) {
          io.to(req.user.id.toString()).emit("direct_message", populatedMessage);
          io.to(recipient.toString()).emit("direct_message", populatedMessage);
        
          const notification = await Notification.create({
            recipient,
            sender: req.user.id,
            type: "message_received",
            message: `New message from ${req.user.name}: "${notificationText}"`,
            chatRoomId: req.user.id.toString(),
            chatRoomType: "direct",
            roomName: req.user.name,
            messageData: {
              text: notificationText,
              messageType: messageType || "text",
              filename: file?.filename || "",
              sticker: sticker || "",
            },
            messageId: message._id,
          });
        
          const populatedNotification = await Notification.findById(notification._id).populate({
            path: "sender",
            select: "name profile role department profileImage",
            populate: { path: "profile", select: "profileImage" }
          });
          io.to(recipient.toString()).emit("notification", populatedNotification);
        }
      }
    } catch (fanOutError) {
      // The response is already sent — just log delivery/notification failures
      console.error("[sendMessage] delivery/notification error:", fanOutError);
    }
  } catch (error) {
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: error.message });
    } else {
      console.error("[sendMessage] error after response:", error);
    }
  }
};

// @desc    Get all custom groups the user is member of
// @route   GET /api/messages/rooms
// @access  Private
exports.getRooms = async (req, res) => {
  try {
    const rooms = await ChatRoom.find({ members: req.user.id })
      .populate("creator", "name email role")
      .populate(ROOM_MEMBERS_POPULATE)
      .lean();

    res.status(200).json({
      success: true,
      data: rooms,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a custom group
// @route   POST /api/messages/rooms
// @access  Private
// Push a room change to every affected member's personal socket room.
const emitRoomUpdate = (req, populatedRoom, extraUserIds = []) => {
  const io = req.app.get("io");
  if (!io || !populatedRoom) return;
  const ids = new Set(extraUserIds.map(String));
  populatedRoom.members.forEach((m) => ids.add(String(m._id || m)));
  const payload = { room: populatedRoom };
  ids.forEach((id) => io.to(id).emit("room_updated", payload));
};

exports.createRoom = async (req, res) => {
  try {
    const { name, description, members, avatar } = req.body;
    
    // Always include creator as member
    const uniqueMembers = Array.from(new Set([...members, req.user.id]));

    const room = await ChatRoom.create({
      name,
      description,
      avatar: typeof avatar === "string" ? avatar : "",
      creator: req.user.id,
      members: uniqueMembers,
    });

    const populatedRoom = await ChatRoom.findById(room._id)
      .populate("creator", "name email role")
      .populate(ROOM_MEMBERS_POPULATE);

    emitRoomUpdate(req, populatedRoom);

    res.status(201).json({
      success: true,
      data: populatedRoom,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update room details or members list
// @route   PUT /api/messages/rooms/:id
// @access  Private
exports.updateRoom = async (req, res) => {
  try {
    const { name, description, members, avatar } = req.body;
    const room = await ChatRoom.findById(req.params.id);

    if (!room) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    const previousMemberIds = room.members.map((m) => m.toString());
    if (!previousMemberIds.includes(String(req.user.id)) && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not authorized to update this group" });
    }

    // Update fields
    if (name) room.name = name;
    if (description !== undefined) room.description = description;
    if (typeof avatar === "string") room.avatar = avatar;
    if (members) {
      // Ensure creator is always in the room
      room.members = Array.from(new Set([...members, room.creator.toString()]));
    }

    await room.save();

    const populatedRoom = await ChatRoom.findById(room._id)
      .populate("creator", "name email role")
      .populate(ROOM_MEMBERS_POPULATE);

    // Also notify members who were just removed so their list drops the group.
    emitRoomUpdate(req, populatedRoom, previousMemberIds);

    res.status(200).json({
      success: true,
      data: populatedRoom,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete custom group
// @route   DELETE /api/messages/rooms/:id
// @access  Private
exports.deleteRoom = async (req, res) => {
  try {
    const room = await ChatRoom.findById(req.params.id);
    if (!room) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    // Only creator or admin can delete
    if (room.creator.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not authorized to delete this group" });
    }

    await room.deleteOne();
    // Don't leave orphaned messages behind
    await Message.deleteMany({ chatRoom: req.params.id });

    res.status(200).json({
      success: true,
      data: req.params.id,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Upload file for chat attachment
// @route   POST /api/messages/upload
// @access  Private
exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file provided" });
    }

    const result = await uploadMedia(req.file, "chat_attachments");

    let fileType = "document";
    const mime = req.file.mimetype;
    if (mime.startsWith("image/")) {
      fileType = "image";
    } else if (mime.startsWith("video/")) {
      fileType = "video";
    } else if (mime.startsWith("audio/")) {
      fileType = "audio";
    }

    res.status(200).json({
      success: true,
      data: {
        url: result.secure_url,
        public_id: result.public_id,
        filename: req.file.originalname,
        fileType,
        size: req.file.size,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a message
// @route   DELETE /api/messages/:messageId
// @access  Private
exports.deleteMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const scope = req.query.scope === "me" ? "me" : "everyone";
    const messageId = message._id;

    // "Delete for me": hide it only for the requesting user
    if (scope === "me") {
      await Message.updateOne({ _id: messageId }, { $addToSet: { deletedFor: req.user.id } });
      return res.status(200).json({ success: true, data: { messageId, scope: "me" } });
    }

    // "Delete for everyone": only the sender (or an admin)
    if (message.sender.toString() !== req.user.id.toString() && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not authorized to delete this message" });
    }

    const chatRoom = message.chatRoom;
    const senderId = message.sender;
    const recipientId = message.recipient;

    if (!message.deletedForEveryone) {
      await Message.updateOne(
        { _id: messageId },
        {
          $set: {
            deletedForEveryone: true,
            deletedAt: new Date(),
            text: "",
            sticker: "",
            reactions: [],
            mentions: [],
            replyTo: null,
          },
          $unset: { file: "", poll: "" },
        }
      );
    }

    const io = req.app.get("io");
    if (io) {
      const payload = { messageId, deletedAt: new Date() };
      if (chatRoom === "group") {
        io.to("group_chat").emit("message:deleted-everyone", payload);
      } else if (chatRoom !== "direct") {
        const room = await ChatRoom.findById(chatRoom).select("members").lean();
        if (room) {
          room.members.forEach((memberId) => {
            io.to(memberId.toString()).emit("message:deleted-everyone", payload);
          });
        }
      } else {
        io.to(senderId.toString()).emit("message:deleted-everyone", payload);
        if (recipientId) {
          io.to(recipientId.toString()).emit("message:deleted-everyone", payload);
        }
      }
    }

    res.status(200).json({ success: true, data: { messageId, scope: "everyone", deletedAt: new Date() } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get the last message for each direct chat and group room
// @route   GET /api/messages/last
// @access  Private
exports.getLastMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const userObjectId = new mongoose.Types.ObjectId(String(req.user._id || userId));

    // Previously this loaded every direct message AND the whole group history just to keep
    // the newest one per chat. Now the database returns only one message per chat.
    const [directLast, userRooms] = await Promise.all([
      // Newest message of each direct conversation (grouped by the other user)
      Message.aggregate([
        {
          $match: {
            chatRoom: "direct",
            recipient: { $ne: null },
            deletedFor: { $ne: userObjectId },
            $or: [{ sender: userObjectId }, { recipient: userObjectId }],
          },
        },
        // Drop the heavy arrays before sorting so the in-memory sort stays small
        // (no allowDiskUse — it isn't supported on every MongoDB/Atlas tier)
        { $project: { seenBy: 0, reactions: 0, mentions: 0 } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: { $cond: [{ $eq: ["$sender", userObjectId] }, "$recipient", "$sender"] },
            msg: { $first: "$$ROOT" },
          },
        },
      ]),
      // Custom rooms the user is a member of
      ChatRoom.find({ members: userId }).select("_id").lean(),
    ]);

    // Newest message per room (global "group" included) — one indexed lookup each
    const roomIds = [...userRooms.map((r) => r._id.toString()), "group"];
    const roomLast = await Promise.all(
      roomIds.map((roomId) =>
        Message.findOne({ chatRoom: roomId, deletedFor: { $ne: userObjectId } })
          .sort({ createdAt: -1 })
          .select(LAST_MESSAGE_EXCLUDE)
          .lean()
      )
    );

    const lastMessagesMap = {};
    for (const { _id: otherUserId, msg } of directLast) {
      if (otherUserId && msg) lastMessagesMap[otherUserId.toString()] = msg;
    }
    roomIds.forEach((roomId, i) => {
      if (roomLast[i]) lastMessagesMap[roomId] = roomLast[i];
    });

    res.status(200).json({
      success: true,
      data: lastMessagesMap
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Clear all direct messages between logged-in user and another user
// @route   DELETE /api/messages/direct/:userId
// @access  Private
exports.clearDirectMessages = async (req, res) => {
  try {
    const otherUserId = req.params.userId;
    const userId = req.user.id;

    // Delete all messages between these two users
    await Message.deleteMany({
      chatRoom: "direct",
      $or: [
        { sender: userId, recipient: otherUserId },
        { sender: otherUserId, recipient: userId }
      ]
    });

    const io = req.app.get("io");
    if (io) {
      // Notify both users that the conversation has been cleared
      io.to(userId.toString()).emit("chat_cleared", { otherUserId });
      io.to(otherUserId.toString()).emit("chat_cleared", { otherUserId: userId });
    }

    res.status(200).json({ success: true, message: "Chat history cleared successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add or toggle emoji reaction on a message
// @route   POST /api/messages/:messageId/reaction
// @access  Private
exports.toggleReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user.id;
    const userName = req.user.name;

    if (!emoji) {
      return res.status(400).json({ success: false, message: "Emoji is required" });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    // Direct messages can only be reacted to by the two people in them
    if (
      message.chatRoom === "direct" &&
      String(message.sender) !== String(userId) &&
      String(message.recipient) !== String(userId)
    ) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    if (!message.reactions) {
      message.reactions = [];
    }

    // Check if this emoji group already exists
    let emojiGroup = message.reactions.find((r) => r.emoji === emoji);

    let isAdded = false;

    if (!emojiGroup) {
      // User adds new reaction with this emoji
      message.reactions.push({
        emoji,
        users: [{ userId, name: userName }],
      });
      isAdded = true;
    } else {
      // Check if this user already reacted with this emoji
      const userIndex = emojiGroup.users.findIndex(
        (u) => u.userId && u.userId.toString() === userId.toString()
      );

      if (userIndex > -1) {
        // User already reacted -> remove reaction (toggle off)
        emojiGroup.users.splice(userIndex, 1);
        // If no users left for this emoji, remove the emojiGroup
        if (emojiGroup.users.length === 0) {
          message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
        }
      } else {
        // User reacts with this emoji
        emojiGroup.users.push({ userId, name: userName });
        isAdded = true;
      }
    }

    await message.save();

    const io = req.app.get("io");
    if (io) {
      const payload = {
        messageId: message._id.toString(),
        reactions: message.reactions,
        chatRoom: message.chatRoom,
      };

      if (message.chatRoom === "group") {
        io.to("group_chat").emit("message:reaction", payload);
      } else if (message.chatRoom !== "direct") {
        const room = await ChatRoom.findById(message.chatRoom).select("members").lean();
        if (room) {
          room.members.forEach((mId) => {
            io.to(mId.toString()).emit("message:reaction", payload);
          });
        }
      } else {
        io.to(message.sender.toString()).emit("message:reaction", payload);
        if (message.recipient) {
          io.to(message.recipient.toString()).emit("message:reaction", payload);
        }
      }

      // Send Notification to message owner if someone else reacted
      if (isAdded && message.sender && message.sender.toString() !== userId.toString()) {
        try {
          const messagePreview = message.text
            ? (message.text.length > 35 ? message.text.substring(0, 35) + "..." : message.text)
            : (message.messageType === "file" ? message.file?.filename || "Attachment" : message.messageType === "sticker" ? (String(message.sticker || "").startsWith("img:") ? "Sticker" : message.sticker || "Sticker") : "Message");

          let roomName = "";
          if (message.chatRoom === "group") {
            roomName = "Kerplunk Group";
          } else if (message.chatRoom !== "direct") {
            const roomObj = await ChatRoom.findById(message.chatRoom);
            roomName = roomObj?.name || "Group";
          }

          const notificationText = roomName
            ? `${req.user.name} reacted with ${emoji} in ${roomName}: "${messagePreview}"`
            : `${req.user.name} reacted with ${emoji} to your message: "${messagePreview}"`;

          const notification = await Notification.create({
            recipient: message.sender,
            sender: req.user.id,
            type: "reaction_received",
            message: notificationText,
            messageId: message._id,
            chatRoomId: message.chatRoom === "direct" ? req.user.id.toString() : message.chatRoom,
            chatRoomType: message.chatRoom === "direct" ? "direct" : "group",
          });

          const populatedNotification = await Notification.findById(notification._id).populate({
            path: "sender",
            select: "name profile",
            populate: { path: "profile" },
          });

          io.to(message.sender.toString()).emit("notification", populatedNotification);
        } catch (notifErr) {
          console.error("Failed to create reaction notification:", notifErr);
        }
      }
    }

    res.status(200).json({
      success: true,
      data: {
        messageId: message._id.toString(),
        reactions: message.reactions,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};




// ---------------------------------------------------------------------------
// Polls
// ---------------------------------------------------------------------------

// Who may see / vote on a message (same rule as reactions)
const canAccessMessage = async (message, user) => {
  if (message.chatRoom === "direct") {
    return [String(message.sender), String(message.recipient)].includes(String(user.id));
  }
  if (message.chatRoom === "group") return true;
  const room = await ChatRoom.findById(message.chatRoom).select("members").lean();
  return !!room && (room.members.some((m) => m.toString() === user.id.toString()) || user.role === "admin");
};

// Push an updated poll to everybody who can see the message
const emitPollUpdate = async (req, message) => {
  const io = req.app.get("io");
  if (!io) return;
  const payload = { messageId: message._id.toString(), poll: message.poll, chatRoom: message.chatRoom };
  if (message.chatRoom === "group") {
    io.to("group_chat").emit("message:poll", payload);
  } else if (message.chatRoom !== "direct") {
    const room = await ChatRoom.findById(message.chatRoom).select("members").lean();
    room?.members.forEach((id) => io.to(id.toString()).emit("message:poll", payload));
  } else {
    io.to(message.sender.toString()).emit("message:poll", payload);
    if (message.recipient) io.to(message.recipient.toString()).emit("message:poll", payload);
  }
};

const isPollClosed = (poll) =>
  !!poll && (poll.closed || (poll.closesAt && new Date(poll.closesAt) <= new Date()));

// @desc    Vote (or un-vote) on a poll option
// @route   POST /api/messages/:messageId/poll/vote   body: { optionId }
exports.votePoll = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { optionId } = req.body;
    const message = await Message.findById(messageId);
    if (!message || message.messageType !== "poll" || !message.poll) {
      return res.status(404).json({ success: false, message: "Poll not found" });
    }
    if (!(await canAccessMessage(message, req.user))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }
    if (isPollClosed(message.poll)) {
      return res.status(400).json({ success: false, message: "This poll is closed" });
    }
    const option = message.poll.options.id(optionId);
    if (!option) return res.status(404).json({ success: false, message: "Option not found" });

    const uid = req.user.id.toString();
    const idx = option.votes.findIndex((v) => v.userId && v.userId.toString() === uid);
    if (idx > -1) {
      option.votes.splice(idx, 1); // tap again = remove my vote
    } else {
      if (!message.poll.allowMultiple) {
        // single choice: moving to a new option removes the earlier vote
        message.poll.options.forEach((o) => {
          o.votes = o.votes.filter((v) => !(v.userId && v.userId.toString() === uid));
        });
      }
      option.votes.push({ userId: req.user.id, name: req.user.name, votedAt: new Date() });
    }
    message.markModified("poll");
    await message.save();

    await emitPollUpdate(req, message);
    res.status(200).json({ success: true, data: { messageId: message._id, poll: message.poll } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    End a poll early (poll creator or admin)
// @route   POST /api/messages/:messageId/poll/close
exports.closePoll = async (req, res) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message || message.messageType !== "poll" || !message.poll) {
      return res.status(404).json({ success: false, message: "Poll not found" });
    }
    if (String(message.sender) !== String(req.user.id) && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Only the poll creator can end it" });
    }
    if (!message.poll.closed) {
      message.poll.closed = true;
      message.poll.closedAt = new Date();
      await message.save();
      await emitPollUpdate(req, message);
    }
    res.status(200).json({ success: true, data: { messageId: message._id, poll: message.poll } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
