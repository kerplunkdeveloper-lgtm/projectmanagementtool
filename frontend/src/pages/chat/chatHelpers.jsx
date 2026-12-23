import React from "react";

export const formatDateSeparator = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isToday =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();

  if (isToday) return "Today";

  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return "Yesterday";

  const isSameYear = d.getFullYear() === today.getFullYear();
  if (isSameYear) {
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const isDifferentDay = (d1Str, d2Str) => {
  if (!d1Str || !d2Str) return true;
  const d1 = new Date(d1Str);
  const d2 = new Date(d2Str);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return true;
  return (
    d1.getDate() !== d2.getDate() ||
    d1.getMonth() !== d2.getMonth() ||
    d1.getFullYear() !== d2.getFullYear()
  );
};

export const displayRole = (role) => {
  if (!role) return "Member";
  if (role === "admin") return "Admin";
  if (role === "client") return "Client";
  if (role === "operationmanager") return "Operations Manager";
  if (role === "humanresource") return "Human Resource";
  if (role === "team") return "Team Member";
  return role.charAt(0).toUpperCase() + role.slice(1);
};

export const formatLastMessageText = (msg, currentUserId) => {
  if (!msg) return "";
  const senderId = msg.sender?._id
    ? msg.sender._id.toString()
    : msg.sender?.toString() || "";
  const myId = currentUserId ? currentUserId.toString() : "";
  const isMe = senderId && myId && senderId === myId;
  const prefix = isMe ? "You: " : "";

  if (msg.deletedForEveryone)
    return isMe ? "🚫 You deleted this message" : "🚫 This message was deleted";
  if (msg.messageType === "poll") return `${prefix}📊 ${msg.poll?.question || "Poll"}`;
  if (msg.messageType === "sticker") return `${prefix}🎨 Sticker`;
  if (msg.messageType === "file")
    return `${prefix}📁 ${msg.file?.filename || "Attachment"}`;
  if (msg.messageType === "call") return `${prefix}📞 Live Call Meet`;
  return `${prefix}${msg.text || ""}`;
};

export const formatRelativeTime = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";

  const now = new Date();
  const diffInSeconds = Math.floor((now - d) / 1000);

  if (diffInSeconds < 60) return "Just now";
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes}m`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays}d`;

  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const URL_REGEX = /(https?:\/\/[^\s<]+)/gi;

// Turn plain text into text + clickable links
const linkify = (text, keyPrefix) =>
  text.split(URL_REGEX).map((chunk, i) => {
    if (/^https?:\/\//i.test(chunk)) {
      // keep trailing punctuation out of the link
      const trail = chunk.match(/[.,;:!?)\]]+$/)?.[0] || "";
      const href = trail ? chunk.slice(0, -trail.length) : chunk;
      return (
        <React.Fragment key={`${keyPrefix}-${i}`}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="wa-link"
          >
            {href}
          </a>
          {trail}
        </React.Fragment>
      );
    }
    return chunk;
  });

export const renderMessageContentWithMentions = (text, messageMentions) => {
  if (!text) return null;
  const allMentions = messageMentions || [];
  const mentionNames = allMentions.map((m) => m.username).filter(Boolean);

  if (!mentionNames.includes("all")) mentionNames.push("all");
  if (!mentionNames.includes("everyone")) mentionNames.push("everyone");

  const regex = new RegExp(
    `(@(?:${mentionNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`,
    "gi",
  );
  const parts = text.split(regex);

  return parts.map((part, i) => {
    if (part.startsWith("@")) {
      const lowerPart = part.toLowerCase();
      if (
        lowerPart === "@all" ||
        lowerPart === "@everyone" ||
        lowerPart === "@channel"
      ) {
        return (
          <span key={i} className="wa-mention wa-mention-all select-none">
            {part}
          </span>
        );
      }

      const cleanName = part.slice(1).trim().toLowerCase();
      if (mentionNames.some((n) => n.toLowerCase() === cleanName)) {
        return (
          <span key={i} className="wa-mention select-none">
            {part}
          </span>
        );
      }
    }
    return <React.Fragment key={i}>{linkify(part, i)}</React.Fragment>;
  });
};

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "🙏"];

export const EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇",
  "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚",
  "😋", "😛", "😝", "😜", "🧐", "🤓", "😎", "🤩", "🥳", "😏",
  "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫",
  "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳",
  "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🤭",
  "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "🔥", "👍", "👎",
  "👏", "🙌", "🙏", "🤝", "❤️", "💔", "💖", "✨", "🎉", "🚀",
  "💡", "💯",
];
