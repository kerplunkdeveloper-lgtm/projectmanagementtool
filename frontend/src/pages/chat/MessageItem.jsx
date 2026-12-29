import React, { memo, useEffect, useRef, useState } from "react";
import {
  FiVideo,
  FiPhone,
  FiDownload,
  FiFileText,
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
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import {
  QUICK_REACTIONS,
  formatDateSeparator,
  renderMessageContentWithMentions,
} from "./chatHelpers";
import PresenceDot from "../../components/common/PresenceDot";
import PollCard from "./PollCard";
import DeleteMessageModal from "./DeleteMessageModal";
import { FiSlash } from "react-icons/fi";
import { getImageSticker, stickerLabel } from "./stickerPacks";

// WhatsApp-style delivery ticks
const SingleTick = () => (
  <svg viewBox="0 0 16 11" width="16" height="11" fill="currentColor" aria-hidden="true">
    <path d="M11.07.65a.5.5 0 0 0-.7.06L4.9 7.37 2.64 5.1a.5.5 0 0 0-.7.7l2.64 2.65a.5.5 0 0 0 .75-.05l5.8-6.8a.5.5 0 0 0-.06-.95z" />
  </svg>
);
const DoubleTick = () => (
  <svg viewBox="0 0 16 11" width="16" height="11" fill="currentColor" aria-hidden="true">
    <path d="M11.07.65a.5.5 0 0 0-.7.06L4.9 7.37 2.64 5.1a.5.5 0 0 0-.7.7l2.64 2.65a.5.5 0 0 0 .75-.05l5.8-6.8a.5.5 0 0 0-.06-.95z" />
    <path d="M14.97.65a.5.5 0 0 0-.7.06L8.8 7.37l-.35-.35-.7.7.7.7a.5.5 0 0 0 .75-.05l5.8-6.8a.5.5 0 0 0-.03-.92z" />
  </svg>
);

// Stable per-sender colour for names in group chats
const senderTone = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 8;
};

// Slides a message popup sideways when it would hang past the edge of the list
const keepInView = (el) => {
  const list = el?.closest(".bg-chat-wallpaper");
  if (!list) return;
  const box = list.getBoundingClientRect();
  const left = el.offsetParent.getBoundingClientRect().left + el.offsetLeft;
  const shift = Math.max(box.left + 8 - left, 0) || Math.min(box.right - 8 - (left + el.offsetWidth), 0);
  el.style.translate = shift ? `${shift}px` : "";
};

const MessageItem = memo(
  ({
    m,
    showDateSeparator,
    currentUserId,
    isAdmin,
    isGroupType,
    isFirstInGroup,
    isSenderOnline,
    isReactionPickerOpen,
    isOptionsOpen,
    onToggleMessageMenu,
    onSetProfileModalUser,
    onToggleReaction,
    onSetSeenModalMessage,
    onToggleReactionPicker,
    onOpenFullEmojiModal,
    onReplyMessage,
    onForwardMessage,
    onToggleOptionsDropdown,
    onShareExternal,
    onDeleteMessage,
    onVotePoll,
    onClosePoll,
    observeSeenNode,
    unobserveSeenNode,
  }) => {
    const rowRef = useRef(null);
    const [showDelete, setShowDelete] = useState(false);
    const [sheetOpen, setSheetOpen] = useState(false);
    const pressTimer = useRef(null);
    const pressStart = useRef({ x: 0, y: 0 });
    const didLongPress = useRef(false);

    const isTouchLayout = () =>
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none), (pointer: coarse), (max-width: 767px)").matches;

    const openSheet = () => {
      didLongPress.current = true;
      if (navigator.vibrate) navigator.vibrate(15);
      setSheetOpen(true);
    };
    const cancelPress = () => {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    };
    const longPressHandlers = {
      onTouchStart: (e) => {
        if (m.deletedForEveryone) return;
        const t = e.touches[0];
        pressStart.current = { x: t.clientX, y: t.clientY };
        didLongPress.current = false;
        cancelPress();
        pressTimer.current = setTimeout(openSheet, 420);
      },
      onTouchMove: (e) => {
        const t = e.touches[0];
        if (
          Math.abs(t.clientX - pressStart.current.x) > 10 ||
          Math.abs(t.clientY - pressStart.current.y) > 10
        )
          cancelPress();
      },
      onTouchEnd: (e) => {
        cancelPress();
        if (didLongPress.current && e.cancelable) e.preventDefault();
      },
      onTouchCancel: cancelPress,
      onContextMenu: (e) => {
        if (m.deletedForEveryone || !isTouchLayout()) return;
        e.preventDefault();
        if (!sheetOpen) openSheet();
      },
    };
    useEffect(() => () => clearTimeout(pressTimer.current), []);
    // Messages created in the last few seconds animate in (pop for mine, pop + blink for incoming)
    const [isFresh] = useState(
      () => m.createdAt && Date.now() - new Date(m.createdAt).getTime() < 4000
    );
    const isMe = m.sender?._id === currentUserId;
    const senderInitial = m.sender?.name?.charAt(0) || "?";
    const photo = m.sender?.profile?.profileImage?.url;
    const [brokenPhoto, setBrokenPhoto] = useState(null); // a photo that would not load shows the initial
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

    const timeText = new Date(m.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const senderName = m.sender?.name || "User";
    const nameTone = `wa-n${senderTone(senderName)}`;
    const hasSeenByOthers = m.seenBy && m.seenBy.length > 0;
    const hasReactions = m.reactions && m.reactions.length > 0;

    // Time + delivery ticks (WhatsApp style, sits inside the bubble)
    const renderMeta = ({ overlay = false, flat = false } = {}) => (
      <span
        className={`wa-meta ${overlay ? "wa-meta-overlay" : ""} ${flat ? "wa-meta-flat" : ""}`}
      >
        <span>{timeText}</span>
        {isMe &&
          (isGroupType && hasSeenByOthers ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSetSeenModalMessage(m);
              }}
              className="wa-tick read inline-flex items-center gap-0.5 cursor-pointer"
              title={`Seen by ${m.seenBy.length} — click for details`}
            >
              <DoubleTick />
              <span className="text-[9px] font-semibold">{m.seenBy.length}</span>
            </button>
          ) : !isGroupType && hasSeenByOthers ? (
            <span className="wa-tick read" title="Seen">
              <DoubleTick />
            </span>
          ) : isGroupType ? (
            <span className="wa-tick" title="Sent to group">
              <SingleTick />
            </span>
          ) : (
            <span className="wa-tick" title="Delivered">
              <DoubleTick />
            </span>
          ))}
      </span>
    );

    const renderReplyPreview = (replyTo) => (
      <div className={`wa-reply wa-n${senderTone(replyTo.sender?.name || "User")}-bar`}>
        <div className={`wa-reply-name wa-n${senderTone(replyTo.sender?.name || "User")}`}>
          {replyTo.sender?._id === currentUserId ? "You" : replyTo.sender?.name || "User"}
        </div>
        <div className="wa-reply-text">
          {replyTo.messageType === "file"
            ? `📁 ${replyTo.file?.filename || "Attachment"}`
            : replyTo.messageType === "sticker"
              ? `🎨 Sticker: ${stickerLabel(replyTo.sticker)}`
              : replyTo.text}
        </div>
      </div>
    );

    const bubbleCls = `wa-bubble ${isMe ? "wa-out" : "wa-in"} ${isFirstInGroup ? "wa-tail" : ""}`;
    const groupName =
      !isMe && isGroupType && isFirstInGroup ? (
        <div className={`wa-sender ${nameTone}`}>{senderName}</div>
      ) : null;

    return (
      <>
        {showDateSeparator && dateLabel && (
          <div className="flex items-center justify-center my-3 select-none sticky top-2 z-20">
            <div className="wa-pill">{dateLabel}</div>
          </div>
        )}

        {isCallMsg ? (
          <div className="flex justify-center my-2">
            <div className="wa-pill flex items-center gap-2">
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
            onClick={() => {
              if (didLongPress.current) {
                didLongPress.current = false;
                return;
              }
              onToggleMessageMenu(m._id);
            }}
            {...longPressHandlers}
            className={`msg-row flex items-start gap-2 ${isMe ? "flex-row-reverse" : ""} group cursor-pointer ${
              isFirstInGroup ? "wa-row-first" : "wa-row"
            } ${hasReactions ? "mb-3" : ""} ${
              isFresh ? (isMe ? "msg-pop-me" : "msg-pop-in msg-blink") : ""
            }`}
          >
            {isGroupType &&
              !isMe &&
              (isFirstInGroup ? (
                <div
                  className={`wa-avatar ${isSenderOnline ? "is-online" : ""}`}
                  title={`${senderName} · ${isSenderOnline ? "Online" : "Offline"}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetProfileModalUser(m.sender);
                  }}
                >
                  {photo && photo !== brokenPhoto ? (
                    <img
                      src={photo}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => setBrokenPhoto(photo)}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-[#6b7c85] text-[13px] font-bold text-white flex items-center justify-center">
                      {senderInitial}
                    </div>
                  )}
                  <PresenceDot online={isSenderOnline} size={12} className="-mb-0.5 -mr-0.5" />
                </div>
              ) : (
                <div className="w-9 shrink-0" />
              ))}

            <div
              className={`max-w-[85%] md:max-w-[65%] flex flex-col ${isMe ? "items-end" : ""}`}
            >
              <div className="relative group/msg-bubble max-w-full">
                {m.deletedForEveryone ? (
                  <div className={`${bubbleCls} wa-deleted`}>
                    {groupName}
                    <span className="wa-text">
                      <FiSlash size={12} className="wa-deleted-ic" />
                      {isMe ? "You deleted this message" : "This message was deleted"}
                    </span>
                    {renderMeta()}
                  </div>
                ) : m.messageType === "poll" && m.poll ? (
                  <div className={`${bubbleCls} wa-bubble-poll`}>
                    {groupName}
                    <PollCard
                      m={m}
                      isMe={isMe}
                      currentUserId={currentUserId}
                      canEnd={isMe || isAdmin}
                      onVote={onVotePoll}
                      onClose={onClosePoll}
                      renderMeta={renderMeta}
                    />
                  </div>
                ) : m.messageType === "sticker" && getImageSticker(m.sticker) ? (
                  <div className="relative">
                    <img
                      src={getImageSticker(m.sticker).src}
                      alt={getImageSticker(m.sticker).label}
                      title={getImageSticker(m.sticker).label}
                      loading="lazy"
                      draggable={false}
                      className="w-40 sm:w-44 h-auto select-none py-1 transform active:scale-95 transition-transform"
                    />
                    {renderMeta({ overlay: true })}
                  </div>
                ) : m.messageType === "sticker" ? (
                  <div className="relative">
                    <div className="text-5xl select-none py-1 pb-5 filter drop-shadow-md transform active:scale-90 transition-transform">
                      {m.sticker}
                    </div>
                    {renderMeta({ overlay: true })}
                  </div>
                ) : m.messageType === "file" && m.file ? (
                  <div
                    className={`${bubbleCls} ${m.file.fileType === "image" ? "wa-bubble-media" : ""} w-full`}
                    style={{ minWidth: m.file.fileType === "image" ? undefined : 260 }}
                  >
                    {groupName}
                    {m.replyTo && renderReplyPreview(m.replyTo)}
                    {m.file.fileType === "image" ? (
                      <a
                        href={m.file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="block relative group cursor-pointer"
                        title={m.file.filename}
                      >
                        <img
                          src={m.file.url}
                          alt={m.file.filename}
                          loading="lazy"
                          decoding="async"
                          className="max-h-72 w-full object-cover rounded-md"
                        />
                        <div className="absolute inset-0 rounded-md bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[12px] font-semibold gap-1.5">
                          <FiDownload size={14} /> Open Photo
                        </div>
                        {renderMeta({ overlay: true })}
                      </a>
                    ) : m.file.fileType === "video" ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <video
                          src={m.file.url}
                          controls
                          preload="metadata"
                          className="w-full max-h-72 rounded-md object-cover bg-black"
                        />
                        <div className="flex justify-end">{renderMeta({ flat: true })}</div>
                      </div>
                    ) : m.file.fileType === "audio" ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <div className="text-[12px] font-medium truncate mb-1.5">
                          {m.file.filename}
                        </div>
                        <audio src={m.file.url} controls preload="metadata" className="w-full h-9" />
                        <div className="flex justify-end">{renderMeta({ flat: true })}</div>
                      </div>
                    ) : (
                      <div onClick={(e) => e.stopPropagation()}>
                        <div className="wa-doc">
                          <div className="wa-doc-icon">
                            <FiFileText size={20} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] font-medium truncate leading-tight">
                              {m.file.filename}
                            </div>
                            <div className="wa-doc-sub">
                              {(m.file.size / 1024 / 1024).toFixed(2)} MB •{" "}
                              {(m.file.filename?.split(".").pop() || "file").toUpperCase()}
                            </div>
                          </div>
                        </div>
                        <div className="flex justify-end">{renderMeta({ flat: true })}</div>
                        <div className="wa-actions">
                          <a href={m.file.url} target="_blank" rel="noopener noreferrer">
                            View
                          </a>
                          <a href={m.file.url} download={m.file.filename} target="_blank" rel="noopener noreferrer">
                            Save as...
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={bubbleCls}>
                    {groupName}
                    {m.replyTo && renderReplyPreview(m.replyTo)}
                    {/* Calls were removed from chat — old call invites now show as plain text */}
                    <span className="wa-text">
                      {renderMessageContentWithMentions(m.text, m.mentions)}
                    </span>
                    {renderMeta()}
                  </div>
                )}

                {hasReactions && (
                  <div className={`wa-reactions absolute -bottom-3.5 ${isMe ? "right-2" : "left-2"} z-10 flex items-center gap-1 select-none`}>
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
                          className={`wa-reaction ${hasReacted ? "mine" : ""}`}
                          title={`Reacted by: ${userNames}`}
                        >
                          <span>{r.emoji}</span>
                          {r.users?.length > 1 && (
                            <span className="text-[10px] font-semibold">
                              {r.users.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Message Options Hover Action Bar */}
            <div
              className={`msg-desktop-bar flex items-center gap-1 transition-opacity self-center shrink-0 ${
                m.deletedForEveryone ? "hidden" : ""
              } ${isMe ? "flex-row-reverse" : ""} ${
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
                    ref={keepInView}
                    onClick={(e) => e.stopPropagation()}
                    className={`wa-pop absolute bottom-full mb-1.5 ${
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
                      className="wa-pop-more w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer text-xs ml-0.5"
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

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDelete(true);
                }}
                className="p-1 rounded-lg theme-bg-main hover:!bg-rose-50 dark:hover:!bg-rose-950/40 theme-text-secondary hover:!text-rose-500 border theme-border cursor-pointer transition-colors"
                title="Delete"
              >
                <FiTrash2 size={11} />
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
                      ? "wa-act-on bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "theme-bg-main hover:theme-bg-card theme-text-secondary hover:theme-text-primary"
                  }`}
                  title="More Options"
                >
                  <FiMoreVertical size={11} />
                </button>

                {isOptionsOpen && (
                  <div
                    ref={keepInView}
                    onClick={(e) => e.stopPropagation()}
                    className={`wa-pop absolute top-full mt-1.5 ${
                      isMe ? "right-0" : "left-0"
                    } w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-1 shadow-2xl z-50 backdrop-blur-xl animate-scale-up overflow-hidden`}
                  >
                    {m.text && (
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

                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {sheetOpen &&
          createPortal(
            <div
              className="fixed inset-0 z-[300] bg-black/55 flex flex-col justify-end"
              onClick={() => setSheetOpen(false)}
            >
              <div
                className="p-3 flex flex-col gap-2.5 animate-slide-up"
                style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* message preview */}
                <div className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div className={`${bubbleCls} max-w-[85%] !my-0 pointer-events-none`}>
                    <span className="wa-text line-clamp-3 break-words">
                      {m.messageType === "file"
                        ? `📁 ${m.file?.filename || "Attachment"}`
                        : m.messageType === "sticker"
                          ? `🎨 Sticker: ${stickerLabel(m.sticker)}`
                          : m.messageType === "poll"
                            ? "📊 Poll"
                            : m.text}
                    </span>
                  </div>
                </div>

                {/* quick reactions */}
                <div className="wa-pop self-stretch bg-white dark:bg-slate-900 rounded-full shadow-2xl px-3 py-2 flex items-center justify-between">
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onToggleReaction(m._id, emoji);
                        setSheetOpen(false);
                      }}
                      className="text-[28px] leading-none w-10 h-10 flex items-center justify-center active:scale-125 transition-transform cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="More reactions"
                    onClick={() => {
                      setSheetOpen(false);
                      onOpenFullEmojiModal(m._id);
                    }}
                    className="wa-pop-more w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
                  >
                    <FiPlus size={18} />
                  </button>
                </div>

                {/* actions */}
                <div className="wa-pop bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    { label: "Reply", icon: FiCornerUpLeft, run: () => onReplyMessage(m) },
                    { label: "Forward", icon: FiArrowRight, run: () => onForwardMessage(m) },
                    {
                      label: "Copy",
                      icon: FiCopy,
                      show: !!m.text,
                      run: () => {
                        navigator.clipboard.writeText(m.text);
                        toast.success("Text copied");
                      },
                    },
                    {
                      label: "Info (Seen by)",
                      icon: FiEye,
                      show: !!isGroupType,
                      run: () => onSetSeenModalMessage(m),
                    },
                    {
                      label: "Share on WhatsApp",
                      icon: FiShare2,
                      run: () => onShareExternal(m, "whatsapp"),
                    },
                    {
                      label: "Share via Email",
                      icon: FiMail,
                      run: () => onShareExternal(m, "email"),
                    },
                    {
                      label: "Delete",
                      icon: FiTrash2,
                      danger: true,
                      run: () => setShowDelete(true),
                    },
                  ]
                    .filter((i) => i.show !== false)
                    .map(({ label, icon: Icon, danger, run }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setSheetOpen(false);
                          run();
                        }}
                        className={`w-full px-5 py-3.5 flex items-center gap-4 text-[15px] font-medium text-left active:bg-slate-100 dark:active:bg-slate-800 cursor-pointer ${
                          danger ? "text-rose-600" : "text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        <Icon size={19} className={danger ? "text-rose-500" : "text-slate-500 dark:text-slate-400"} />
                        {label}
                      </button>
                    ))}
                </div>
              </div>
            </div>,
            document.body,
          )}
        {showDelete && (
          <DeleteMessageModal
            canDeleteForEveryone={isMe || isAdmin}
            onClose={() => setShowDelete(false)}
            onConfirm={(scope) => onDeleteMessage(m._id, scope)}
          />
        )}
      </>
    );
  },
);

MessageItem.displayName = "MessageItem";

export default MessageItem;
