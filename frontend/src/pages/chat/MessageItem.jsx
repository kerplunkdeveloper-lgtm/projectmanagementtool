import React, { memo, useEffect, useRef, useState } from "react";
import {
  FiCalendar,
  FiVideo,
  FiPhone,
  FiDownload,
  FiFileText,
  FiCheck,
  FiEye,
  FiSmile,
  FiPlus,
  FiCornerUpLeft,
  FiArrowRight,
  FiMoreVertical,
  FiCopy,
  FiShare2,
  FiMail,
  FiTrash2,
} from "react-icons/fi";
import toast from "react-hot-toast";
import {
  QUICK_REACTIONS,
  formatDateSeparator,
  renderMessageContentWithMentions,
} from "./chatHelpers";

const MessageItem = memo(
  ({
    m,
    showDateSeparator,
    currentUserId,
    isAdmin,
    isGroupType,
    isReactionPickerOpen,
    isOptionsOpen,
    onToggleMessageMenu,
    onSetProfileModalUser,
    onJoinCallRoom,
    onToggleReaction,
    onSetSeenModalMessage,
    onToggleReactionPicker,
    onOpenFullEmojiModal,
    onReplyMessage,
    onForwardMessage,
    onToggleOptionsDropdown,
    onShareExternal,
    onDeleteMessage,
    observeSeenNode,
    unobserveSeenNode,
  }) => {
    const rowRef = useRef(null);
    // Messages created in the last few seconds animate in (pop for mine, pop + blink for incoming)
    const [isFresh] = useState(
      () => m.createdAt && Date.now() - new Date(m.createdAt).getTime() < 4000
    );
    const isMe = m.sender?._id === currentUserId;
    const senderInitial = m.sender?.name?.charAt(0) || "?";
    const dateLabel = showDateSeparator
      ? formatDateSeparator(m?.createdAt)
      : null;

    const hasSeen =
      m.seenBy &&
      m.seenBy.some((s) => {
        const sId = s?.userId?._id || s?.userId || s;
        return sId?.toString() === currentUserId?.toString();
      });

    const isCallMsg = m.messageType === "call";

    useEffect(() => {
      const el = rowRef.current;
      if (!el || isMe || hasSeen || isCallMsg || !m._id) return;
      observeSeenNode(el, m._id);
      return () => {
        unobserveSeenNode(el);
      };
    }, [m._id, isMe, hasSeen, isCallMsg, observeSeenNode, unobserveSeenNode]);

    const renderReplyPreview = (replyTo) => (
      <div
        className={`mb-2 p-2 rounded-lg border-l-[3px] text-[9px] text-left transition-all ${
          isMe
            ? "bg-black/30 text-white border-white/80"
            : "bg-slate-200/80 dark:bg-[#0f172a] text-slate-800 dark:text-slate-100 border-[var(--accent-color)]"
        }`}
      >
        <div
          className={`font-black text-[9px] mb-0.5 uppercase tracking-wider ${
            isMe ? "text-white" : "text-[var(--accent-color)]"
          }`}
        >
          ↩ Replying to {replyTo.sender?.name || "User"}
        </div>
        <div
          className={`truncate font-semibold text-[9px] ${
            isMe ? "text-white/90" : "text-slate-700 dark:text-slate-200"
          }`}
        >
          {replyTo.messageType === "file"
            ? `📁 ${replyTo.file?.filename || "Attachment"}`
            : replyTo.messageType === "sticker"
              ? `🎨 Sticker: ${replyTo.sticker}`
              : replyTo.text}
        </div>
      </div>
    );

    return (
      <>
        {showDateSeparator && dateLabel && (
          <div className="flex items-center justify-center my-3.5 select-none sticky top-2 z-20">
            <div className="bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white border border-slate-200 dark:border-0 px-4 py-1.5 rounded-full text-[10px] font-extrabold tracking-widest uppercase shadow-md flex items-center gap-2">
              <FiCalendar size={12} style={{ color: "var(--accent-color)" }} />
              <span className="text-slate-900 dark:text-white font-extrabold">
                {dateLabel}
              </span>
            </div>
          </div>
        )}

        {isCallMsg ? (
          <div className="flex justify-center my-2">
            <div className="theme-bg-main border theme-border dark:border-0 rounded-full px-4 py-1.5 flex items-center gap-2 text-[10px] font-bold theme-text-secondary shadow-sm">
              {m.text.includes("Video") ? (
                <FiVideo size={12} />
              ) : (
                <FiPhone size={12} />
              )}
              <span>{m.text}</span>
            </div>
          </div>
        ) : (
          <div
            ref={rowRef}
            data-msg-id={m._id}
            onClick={() => onToggleMessageMenu(m._id)}
            className={`flex items-start gap-2.5 ${isMe ? "flex-row-reverse" : ""} group cursor-pointer ${
              isFresh ? (isMe ? "msg-pop-me" : "msg-pop-in msg-blink") : ""
            }`}
          >
            {!isMe &&
              (m.sender?.profile?.profileImage?.url ? (
                <img
                  src={m.sender.profile.profileImage.url}
                  alt="profile"
                  loading="lazy"
                  decoding="async"
                  className="w-7 h-7 rounded-lg object-cover border border-slate-300 dark:border-0 shrink-0 cursor-pointer hover:scale-110 active:scale-90 transition-transform duration-200"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetProfileModalUser(m.sender);
                  }}
                />
              ) : (
                <div
                  className="w-7 h-7 rounded-lg bg-blue-300 dark:bg-[#3b82f6] text-[10px] font-black text-slate-900 dark:text-slate-900 flex items-center justify-center shrink-0 cursor-pointer hover:scale-110 active:scale-90 transition-transform duration-200"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetProfileModalUser(m.sender);
                  }}
                >
                  {senderInitial}
                </div>
              ))}

            <div
              className={`max-w-[85%] md:max-w-[70%] flex flex-col ${isMe ? "items-end" : ""}`}
            >
              {!isMe && (
                <span className="text-[9px] text-[#38bdf8] font-black uppercase tracking-wider mb-0.5 ml-1">
                  {m.sender?.name} ({m.sender?.role})
                </span>
              )}

              <div className="relative group/msg-bubble">
                {m.messageType === "sticker" ? (
                  <div className="text-5xl select-none py-1 filter drop-shadow-md transform active:scale-90 transition-transform">
                    {m.sticker}
                  </div>
                ) : m.messageType === "file" && m.file ? (
                  <div
                    className={`rounded-[1.25rem] overflow-hidden shadow-sm border dark:border-0 max-w-xs md:max-w-sm ${
                      isMe
                        ? "chat-bubble-me rounded-tr-none"
                        : "theme-bg-card theme-text-primary theme-border rounded-tl-none"
                    }`}
                  >
                    {m.replyTo && (
                      <div className="p-2 pb-1">
                        {renderReplyPreview(m.replyTo)}
                      </div>
                    )}
                    {m.file.fileType === "image" ? (
                      <a
                        href={m.file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="block relative group cursor-pointer"
                      >
                        <img
                          src={m.file.url}
                          alt={m.file.filename}
                          loading="lazy"
                          decoding="async"
                          className="max-h-60 w-full object-cover rounded-t-[1.25rem]"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[11px] font-bold gap-1.5">
                          <FiDownload size={14} /> Open Photo
                        </div>
                        <div className="p-3 bg-black/5 dark:bg-white/5 border-t border-slate-200/10 text-xs font-semibold truncate flex items-center gap-1.5 justify-between">
                          <span className="truncate">{m.file.filename}</span>
                          <span className="text-[9px] opacity-60 font-medium shrink-0">
                            {(m.file.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                        </div>
                      </a>
                    ) : m.file.fileType === "video" ? (
                      <div className="p-1" onClick={(e) => e.stopPropagation()}>
                        <video
                          src={m.file.url}
                          controls
                          preload="metadata"
                          className="w-full max-h-60 rounded-[1rem] object-cover bg-black"
                        />
                        <div className="p-2 text-xs font-semibold truncate flex items-center gap-1.5 justify-between">
                          <span className="truncate">{m.file.filename}</span>
                          <span className="text-[9px] opacity-60 font-medium shrink-0">
                            {(m.file.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                        </div>
                      </div>
                    ) : m.file.fileType === "audio" ? (
                      <div className="p-3 w-64" onClick={(e) => e.stopPropagation()}>
                        <div className="text-xs font-bold truncate mb-2">
                          {m.file.filename}
                        </div>
                        <audio src={m.file.url} controls preload="metadata" className="w-full h-8" />
                      </div>
                    ) : (
                      <a
                        href={m.file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={m.file.filename}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-3 p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-all text-xs cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl theme-bg-main theme-text-primary border theme-border flex items-center justify-center shrink-0">
                          <FiFileText size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold truncate leading-tight">
                            {m.file.filename}
                          </div>
                          <div className="text-[9px] opacity-60 mt-0.5">
                            {(m.file.size / 1024 / 1024).toFixed(2)} MB • File
                          </div>
                        </div>
                        <div className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/10 theme-text-secondary flex items-center justify-center shrink-0">
                          <FiDownload size={12} />
                        </div>
                      </a>
                    )}
                  </div>
                ) : (
                  <div
                    className={`px-3.5 py-2 rounded-[1.1rem] text-[11px] font-medium leading-snug break-words shadow-sm border dark:border-0 ${
                      isMe
                        ? "text-white font-semibold rounded-tr-none border-white/20"
                        : "bg-slate-100 dark:bg-[#1e293b] text-slate-900 dark:text-white border-slate-200 rounded-tl-none"
                    }`}
                    style={
                      isMe
                        ? {
                            backgroundColor: "var(--accent-color)",
                            color: "#ffffff",
                          }
                        : {}
                    }
                  >
                    {m.replyTo && renderReplyPreview(m.replyTo)}
                    {m.text.includes("Join my live") ? (
                      <div className="flex flex-col gap-2.5 p-0.5">
                        <span className="font-semibold">{m.text}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const match = m.text.match(
                              /Room ID:\s*([a-zA-Z0-9\-_]+)/,
                            );
                            if (match) {
                              onJoinCallRoom(
                                match[1],
                                m.text.includes("Video") ? "video" : "voice",
                              );
                            }
                          }}
                          className={`w-full py-1.5 px-3 rounded-lg text-[10px] font-black uppercase tracking-wider text-center cursor-pointer transition-all ${
                            isMe
                              ? "bg-white text-indigo-600 hover:bg-white/95 dark:bg-red-500 dark:text-white dark:font-bold"
                              : "bg-blue-600 text-white hover:bg-blue-700 dark:bg-[#3b82f6] dark:text-black dark:font-bold dark:hover:bg-[#d4ec00] shadow shadow-blue-600/20 dark:shadow-[#3b82f6]/20"
                          }`}
                        >
                          Join Call Meeting
                        </button>
                      </div>
                    ) : (
                      renderMessageContentWithMentions(m.text, m.mentions)
                    )}
                  </div>
                )}

                {m.reactions && m.reactions.length > 0 && (
                  <div className="absolute -bottom-3 right-2 z-10 flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-1.5 py-0.5 rounded-full border border-slate-200/90 dark:border-0 shadow-md transition-all hover:scale-105 select-none">
                    {m.reactions.map((r, rIdx) => {
                      const hasReacted = r.users?.some(
                        (u) =>
                          (u.userId?._id || u.userId || u).toString() ===
                          currentUserId?.toString(),
                      );
                      const userNames = r.users
                        ?.map((u) =>
                          (u.userId?._id || u.userId || u).toString() ===
                          currentUserId?.toString()
                            ? "You"
                            : u.name || "User",
                        )
                        .join(", ");
                      return (
                        <button
                          key={r.emoji || rIdx}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleReaction(m._id, r.emoji);
                          }}
                          className={`flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full transition-all cursor-pointer ${
                            hasReacted
                              ? "bg-blue-100/90 dark:bg-blue-900/60 text-blue-700 dark:text-[#3b82f6] font-bold ring-1 ring-blue-500/40"
                              : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                          }`}
                          title={`Reacted by: ${userNames}`}
                        >
                          <span>{r.emoji}</span>
                          {r.users?.length > 1 && (
                            <span className="text-[9px] font-black opacity-90">
                              {r.users.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div
                className={`flex items-center gap-1.5 ${
                  m.reactions && m.reactions.length > 0 ? "mt-2.5" : "mt-1"
                } px-1 flex-wrap ${isMe ? "justify-end" : "justify-start"}`}
              >
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-semibold">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>

                {isGroupType ? (
                  m.seenBy && m.seenBy.length > 0 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetSeenModalMessage(m);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border dark:border-0 transition-all cursor-pointer select-none ${
                        isMe
                          ? "bg-blue-50/90 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border-blue-200/80 text-blue-700 dark:text-[#3b82f6]"
                          : "bg-slate-100/90 dark:bg-slate-800/70 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 border-slate-200 text-slate-600 dark:text-slate-300"
                      }`}
                      title="Click to view who read this message"
                    >
                      <span className="flex items-center text-blue-600 dark:text-[#3b82f6]">
                        <FiCheck size={11} className="stroke-[3]" />
                        <FiCheck size={11} className="-ml-1.5 stroke-[3]" />
                      </span>
                      <div className="flex -space-x-1.5 overflow-hidden py-0.5 items-center">
                        {m.seenBy.slice(0, 3).map((reader, idx) => {
                          const rUser = reader.userId || reader;
                          const rProfileImg = rUser?.profile?.profileImage?.url;
                          const rName = rUser?.name || "Member";
                          return rProfileImg ? (
                            <img
                              key={reader._id || idx}
                              src={rProfileImg}
                              alt={rName}
                              loading="lazy"
                              decoding="async"
                              className="inline-block h-3.5 w-3.5 rounded-full ring-1.5 ring-white dark:ring-slate-900 object-cover shadow-2xs"
                            />
                          ) : (
                            <div
                              key={reader._id || idx}
                              className="inline-flex h-3.5 w-3.5 rounded-full ring-1.5 ring-white dark:ring-slate-900 bg-gradient-to-tr from-blue-500 to-indigo-600 text-white text-[7px] font-black items-center justify-center shadow-2xs"
                            >
                              {rName.charAt(0).toUpperCase()}
                            </div>
                          );
                        })}
                      </div>
                      <span className="text-[9px] font-extrabold">
                        Seen by {m.seenBy.length}
                      </span>
                    </button>
                  ) : isMe ? (
                    <span
                      className="inline-flex items-center gap-0.5 text-[9px] text-slate-400 dark:text-slate-500 font-bold px-1.5 py-0.5 rounded-full bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50 select-none"
                      title="Sent to group"
                    >
                      <FiCheck size={10} className="stroke-[2.5]" /> Sent
                    </span>
                  ) : null
                ) : (
                  isMe &&
                  (m.seenBy && m.seenBy.length > 0 ? (
                    <span
                      className="inline-flex items-center gap-0.5 text-[9px] text-blue-500 font-bold px-1.5 py-0.5 rounded-full select-none"
                      title="Seen"
                    >
                      <span className="flex items-center text-blue-500">
                        <FiCheck size={11} className="stroke-[3]" />
                        <FiCheck size={11} className="-ml-1.5 stroke-[3]" />
                      </span>
                      Seen
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-0.5 text-[9px] text-slate-400 dark:text-slate-500 font-bold px-1.5 py-0.5 rounded-full select-none"
                      title="Delivered"
                    >
                      <span className="flex items-center">
                        <FiCheck size={11} className="stroke-[3]" />
                        <FiCheck size={11} className="-ml-1.5 stroke-[3]" />
                      </span>
                      Delivered
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Message Options Hover Action Bar */}
            <div
              className={`flex items-center gap-1 transition-opacity self-center shrink-0 ${
                isMe ? "flex-row-reverse" : ""
              } ${
                isOptionsOpen || isReactionPickerOpen
                  ? "opacity-100"
                  : "opacity-0 md:group-hover:opacity-100"
              }`}
            >
              {isGroupType && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetSeenModalMessage(m);
                  }}
                  className="p-1 rounded-lg theme-bg-main hover:theme-bg-card text-blue-600 dark:text-[#3b82f6] border theme-border cursor-pointer transition-colors"
                  title="Seen By / Message Info"
                >
                  <FiEye size={11} />
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReactionPicker(m._id);
                  }}
                  className={`p-1 rounded-lg border theme-border cursor-pointer transition-colors ${
                    isReactionPickerOpen
                      ? "bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700"
                      : "theme-bg-main hover:theme-bg-card text-slate-400 hover:text-amber-500"
                  }`}
                  title="React with Emoji"
                >
                  <FiSmile size={11} />
                </button>

                {isReactionPickerOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute bottom-full mb-1.5 ${
                      isMe ? "right-0" : "left-0"
                    } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-1 shadow-2xl z-50 flex items-center gap-1.5 backdrop-blur-xl animate-scale-up`}
                  >
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleReaction(m._id, emoji);
                          onToggleReactionPicker(null);
                        }}
                        className="text-base p-0.5 hover:scale-125 active:scale-95 transition-transform cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFullEmojiModal(m._id);
                      }}
                      className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer text-xs ml-0.5"
                      title="More Reactions"
                    >
                      <FiPlus size={11} />
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReplyMessage(m);
                }}
                className="p-1 rounded-lg theme-bg-main hover:theme-bg-card theme-text-secondary hover:theme-text-primary border theme-border cursor-pointer transition-colors"
                title="Reply"
              >
                <FiCornerUpLeft size={11} />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onForwardMessage(m);
                }}
                className="p-1 rounded-lg theme-bg-main hover:theme-bg-card theme-text-secondary hover:theme-text-primary border theme-border cursor-pointer transition-colors"
                title="Forward"
              >
                <FiArrowRight size={11} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleOptionsDropdown(m._id);
                  }}
                  className={`p-1 rounded-lg border theme-border cursor-pointer transition-colors ${
                    isOptionsOpen
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "theme-bg-main hover:theme-bg-card theme-text-secondary hover:theme-text-primary"
                  }`}
                  title="More Options"
                >
                  <FiMoreVertical size={11} />
                </button>

                {isOptionsOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-full mt-1.5 ${
                      isMe ? "right-0" : "left-0"
                    } w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-1 shadow-2xl z-50 backdrop-blur-xl animate-scale-up overflow-hidden`}
                  >
                    {m.text && !m.text.includes("Join my live") && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(m.text);
                          toast.success("Text copied");
                          onToggleOptionsDropdown(null);
                        }}
                        className="w-full px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-left text-xs font-semibold theme-text-primary flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <FiCopy size={12} className="text-slate-400" />
                        Copy Text
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareExternal(m, "whatsapp");
                        onToggleOptionsDropdown(null);
                      }}
                      className="w-full px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-left text-xs font-semibold theme-text-primary flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <FiShare2 size={12} className="text-emerald-500" />
                      Share WhatsApp
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareExternal(m, "email");
                        onToggleOptionsDropdown(null);
                      }}
                      className="w-full px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-left text-xs font-semibold theme-text-primary flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <FiMail size={12} className="text-blue-500" />
                      Share Email
                    </button>

                    {(isMe || isAdmin) && (
                      <>
                        <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteMessage(m._id);
                            onToggleOptionsDropdown(null);
                          }}
                          className="w-full px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <FiTrash2 size={12} className="text-rose-500" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  },
);

MessageItem.displayName = "MessageItem";

export default MessageItem;
