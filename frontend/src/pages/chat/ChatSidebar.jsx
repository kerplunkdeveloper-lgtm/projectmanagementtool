import React, { memo } from "react";
import { FiPlus, FiUsers, FiUser } from "react-icons/fi";
import { GroupAvatarImg } from "./GroupAvatar";
import grouplogo from "../../assets/grouplogo.png";
import {
  displayRole,
  formatLastMessageText,
  formatRelativeTime,
} from "./chatHelpers";

const ChatSidebar = memo(
  ({
    showChatWindowMobile,
    searchTerm,
    onSearchChange,
    onOpenCreateModal,
    activeChat,
    onSelectChat,
    unreadCounts,
    lastMessages,
    sortedRooms,
    sortedDMs,
    departments,
    selectedDept,
    onSelectDept,
    onlineUserSet,
    currentUserId,
  }) => {
    return (
      <div
        className={`w-full md:w-80 shrink-0 theme-bg-main border-r theme-border flex flex-col h-full transition-colors duration-300 ${
          showChatWindowMobile ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="p-4 border-b theme-border theme-bg-main">
          <div className="flex items-center justify-between gap-2">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search team member..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs outline-none focus:ring-2 focus:ring-[var(--accent-color)]/20 transition-all theme-text-primary placeholder:theme-text-secondary"
              />
            </div>

            <div>
              <button
                onClick={onOpenCreateModal}
                className="w-7 h-7 rounded-lg text-white flex items-center justify-center transition-all cursor-pointer shadow-sm"
                style={{
                  backgroundColor: "var(--accent-color)",
                  color: "#ffffff",
                }}
                title="Create Custom Group"
              >
                <FiPlus size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* DIRECTORY LIST */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 scrollbar-thin">
          {/* GROUPS SECTION */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-2 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <FiUsers size={12} /> Groups
              </span>
            </div>

            {/* Global Group Chat */}
            <div>
              <button
                onClick={() => onSelectChat("group")}
                className={`chat-sidebar-item transition-all ${
                  activeChat === "group"
                    ? "chat-sidebar-item-active"
                    : unreadCounts["group"] > 0
                      ? "chat-sidebar-item-unread ring-1 ring-blue-500/20 dark:ring-blue-400/25"
                      : ""
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold shrink-0 text-white shadow-sm relative transition-all ${
                    unreadCounts["group"] > 0 ? "ring-2 ring-blue-500/30" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--accent-color)",
                    color: "#ffffff",
                  }}
                >
                  <img src={grouplogo} alt="" loading="lazy" decoding="async" />
                  {unreadCounts["group"] > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 pointer-events-none">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-blue-600 dark:bg-blue-500 border-2 border-white dark:border-slate-900"></span>
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span
                      className={`item-title truncate ${
                        unreadCounts["group"] > 0
                          ? "font-black text-slate-900 dark:text-white"
                          : ""
                      }`}
                    >
                      Kerplunk Group
                    </span>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span
                        className={`text-[10px] tracking-tight ${
                          unreadCounts["group"] > 0
                            ? "font-bold text-blue-600 dark:text-blue-400"
                            : "font-medium text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {lastMessages["group"]
                          ? formatRelativeTime(lastMessages["group"].createdAt)
                          : "Global"}
                      </span>
                      {unreadCounts["group"] > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[20px] h-4.5 px-1.5 text-[10px] font-black text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full shadow-sm shadow-blue-500/30 animate-pulse">
                          {unreadCounts["group"]}
                        </span>
                      )}
                    </div>
                  </div>
                  <p
                    className={`item-subtitle truncate mt-0.5 flex items-center gap-1 ${
                      unreadCounts["group"] > 0
                        ? "font-semibold text-blue-700 dark:text-blue-300"
                        : ""
                    }`}
                  >
                    {unreadCounts["group"] > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0 inline-block"></span>
                    )}
                    <span className="truncate">
                      {lastMessages["group"]
                        ? formatLastMessageText(lastMessages["group"], currentUserId)
                        : "All developers and admins"}
                    </span>
                  </p>
                </div>
              </button>
            </div>

            {/* CUSTOM GROUP CHATS */}
            <div className="pt-2 border-t theme-border">
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Custom Groups
                </span>
                <button
                  onClick={onOpenCreateModal}
                  className="text-[10px] font-extrabold hover:underline flex items-center gap-1 cursor-pointer"
                  style={{ color: "var(--accent-color)" }}
                >
                  <FiPlus size={11} /> Create
                </button>
              </div>

              {sortedRooms.length === 0 ? (
                <div className="text-center py-6 px-3 bg-slate-50/50 dark:bg-slate-900/40 rounded-2xl border border-dashed theme-border">
                  <p className="text-[11px] font-bold theme-text-secondary">
                    No Custom Groups
                  </p>
                  <p className="text-[9px] theme-text-secondary opacity-70 mt-0.5">
                    Create a group to chat with select team members
                  </p>
                </div>
              ) : (
                sortedRooms.map((r) => {
                  const unread = unreadCounts[r._id] || 0;
                  const hasUnread = unread > 0;
                  const lastMsg = lastMessages[r._id];
                  return (
                    <button
                      key={r._id}
                      onClick={() => onSelectChat(r._id)}
                      className={`chat-sidebar-item transition-all ${
                        activeChat === r._id
                          ? "chat-sidebar-item-active"
                          : hasUnread
                            ? "chat-sidebar-item-unread ring-1 ring-blue-500/20 dark:ring-blue-400/25"
                            : ""
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-2xl shrink-0 shadow-sm relative transition-all ${
                          hasUnread ? "ring-2 ring-blue-500/30" : ""
                        }`}
                      >
                        <GroupAvatarImg
                          src={r.avatar}
                          size={40}
                          style={{ backgroundColor: "var(--accent-color)", color: "#ffffff" }}
                        />
                        {hasUnread && (
                          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 pointer-events-none">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-blue-600 dark:bg-blue-500 border-2 border-white dark:border-slate-900"></span>
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span
                            className={`item-title truncate ${
                              hasUnread
                                ? "font-black text-slate-900 dark:text-white"
                                : ""
                            }`}
                          >
                            {r.name}
                          </span>
                          <div className="flex flex-col items-end gap-0.5 shrink-0">
                            <span
                              className={`text-[10px] tracking-tight ${
                                hasUnread
                                  ? "font-bold text-blue-600 dark:text-blue-400"
                                  : "font-medium text-slate-400 dark:text-slate-500"
                              }`}
                            >
                              {lastMsg
                                ? formatRelativeTime(lastMsg.createdAt)
                                : `${r.members.length} members`}
                            </span>
                            {hasUnread && (
                              <span className="inline-flex items-center justify-center min-w-[20px] h-4.5 px-1.5 text-[10px] font-black text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full shadow-sm shadow-blue-500/30 animate-pulse">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                        <p
                          className={`item-subtitle truncate mt-0.5 flex items-center gap-1 ${
                            hasUnread
                              ? "font-semibold text-blue-700 dark:text-blue-300"
                              : ""
                          }`}
                        >
                          {hasUnread && (
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0 inline-block"></span>
                          )}
                          <span className="truncate">
                            {lastMsg
                              ? formatLastMessageText(lastMsg, currentUserId)
                              : r.description || "No description"}
                          </span>
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* DIRECT CHATS SECTION */}
          <div className="pt-3 border-t theme-border space-y-3">
            <div className="flex items-center justify-between px-2 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <FiUser size={12} /> Direct Messages
              </span>
            </div>

            {/* Department Filters */}
            <div className="px-1 mb-1">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none snap-x">
                <button
                  type="button"
                  onClick={() => onSelectDept("All")}
                  className={`dept-filter-tab snap-start ${
                    selectedDept === "All"
                      ? "dept-filter-tab-active"
                      : "dept-filter-tab-inactive"
                  }`}
                >
                  All
                </button>
                {departments.map((dept) => (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => onSelectDept(dept)}
                    className={`dept-filter-tab snap-start ${
                      selectedDept === dept
                        ? "dept-filter-tab-active"
                        : "dept-filter-tab-inactive"
                    }`}
                  >
                    {dept}
                  </button>
                ))}
              </div>
            </div>

            {/* Direct Message User List */}
            {sortedDMs.length === 0 ? (
              <p className="text-[10px] theme-text-secondary text-center py-6 font-semibold">
                No team members found
              </p>
            ) : (
              sortedDMs.map((u) => {
                const unread = unreadCounts[u._id] || 0;
                const hasUnread = unread > 0;
                const lastMsg = lastMessages[u._id];
                const isUserOnline = onlineUserSet.has(u._id?.toString());
                return (
                  <div
                    key={u._id}
                    onClick={() => onSelectChat(u._id)}
                    className={`chat-sidebar-item group relative flex items-center gap-3 cursor-pointer select-none transition-all ${
                      activeChat === u._id
                        ? "chat-sidebar-item-active"
                        : hasUnread
                          ? "chat-sidebar-item-unread ring-1 ring-blue-500/20 dark:ring-blue-400/25"
                          : ""
                    }`}
                  >
                    <div className="relative shrink-0">
                      {u.profile?.profileImage?.url ? (
                        <img
                          src={u.profile.profileImage.url}
                          alt={u.name}
                          loading="lazy"
                          decoding="async"
                          className={`w-10 h-10 rounded-2xl object-cover border transition-all ${
                            activeChat === u._id
                              ? "border-blue-600/40 dark:border-blue-400/50 ring-2 ring-blue-500/20"
                              : hasUnread
                                ? "border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/30"
                                : "theme-border"
                          }`}
                        />
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-2xl border flex items-center justify-center font-bold text-xs transition-all ${
                            activeChat === u._id
                              ? "bg-blue-600/10 border-blue-600/30 text-blue-600 dark:bg-blue-500/20 dark:border-blue-400/40 dark:text-blue-300 font-bold"
                              : hasUnread
                                ? "bg-blue-500/15 border-blue-500/40 text-blue-700 dark:bg-blue-600/25 dark:border-blue-400/50 dark:text-blue-200 font-black ring-2 ring-blue-500/20"
                                : "bg-indigo-100 dark:bg-indigo-900/40 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400"
                          }`}
                        >
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 shadow-sm transition-colors duration-300 ${
                          isUserOnline
                            ? "bg-emerald-500"
                            : "bg-slate-400 dark:bg-slate-600"
                        } ${
                          activeChat === u._id || hasUnread
                            ? "border-white dark:border-slate-900 ring-1 ring-emerald-500/20"
                            : "border-white dark:border-slate-900"
                        }`}
                        title={isUserOnline ? "Online" : "Offline"}
                      />
                      {hasUnread && (
                        <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 pointer-events-none">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-blue-600 dark:bg-blue-500 border-2 border-white dark:border-slate-900"></span>
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 justify-between">
                        <span
                          className={`item-title truncate ${
                            hasUnread
                              ? "font-black text-slate-900 dark:text-white"
                              : ""
                          }`}
                        >
                          {u.name}
                        </span>
                        <div className="flex flex-col items-end gap-0.5 shrink-0">
                          <span
                            className={`text-[10px] tracking-tight ${
                              hasUnread
                                ? "font-bold text-blue-600 dark:text-blue-400"
                                : "font-medium text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {lastMsg
                              ? formatRelativeTime(lastMsg.createdAt)
                              : u.role === "team"
                                ? u.department || "Team"
                                : displayRole(u.role)}
                          </span>
                          {hasUnread && (
                            <span className="inline-flex items-center justify-center min-w-[20px] h-4.5 px-1.5 text-[10px] font-black text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full shadow-sm shadow-blue-500/30 animate-pulse">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                      <p
                        className={`item-subtitle truncate mt-0.5 flex items-center gap-1 ${
                          hasUnread
                            ? "font-semibold text-blue-700 dark:text-blue-300"
                            : ""
                        }`}
                      >
                        {hasUnread && (
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0 inline-block"></span>
                        )}
                        <span className="truncate">
                          {lastMsg
                            ? formatLastMessageText(lastMsg, currentUserId)
                            : u.role === "team"
                              ? u.department || "Team"
                              : displayRole(u.role)}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  },
);

ChatSidebar.displayName = "ChatSidebar";

export default ChatSidebar;
