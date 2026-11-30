import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { LuStickyNote, LuPhoneCall } from "react-icons/lu";
import ClientCalls from "../client-calls/ClientCalls";
import {
  FiPlus,
  FiTrash2,
  FiFileText,
  FiFilter,
  FiSearch,
  FiCalendar,
  FiChevronDown,
  FiUser,
  FiCheck,
  FiDownload,
  FiArrowRight,
  FiX,
  FiCopy,
  FiEdit2,
} from "react-icons/fi";
import axiosInstance from "../../services/axiosInstance";
import { toast } from "react-hot-toast";
import { useSelector, useDispatch } from "react-redux";
import { markAsRead } from "../../features/notifications/notificationSlice";
import { getClientBranding } from "../../components/common/ClientBadge";

const formatDeptName = (dept) => {
  if (!dept) return "";
  const d = dept.toString().trim();
  if (
    d.toLowerCase() === "social media manager" ||
    d.toLowerCase() === "socialmediamanager"
  ) {
    return "Social Media Executive";
  }
  return d;
};

const momTypes = [
  "Task / Action",
  "Client Decision",
  "Follow-up",
  "Discussion",
  "Information",
  "Client Feedback",
  "Design Change",
  "Content Requirement",
  "Correction",
  "Approval / Decision",
  "Issue / Blocker",
];

const statuses = [
  "Not Started",
  "Inprogress",
  "In-Review",
  "Completed",
  "Rejected",
];

const formatCreatedTime = (dateStr) => {
  if (!dateStr) return { dateFormatted: "-", timeFormatted: "" };
  try {
    const d = new Date(dateStr);
    const dateFormatted = d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const timeFormatted = d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    return { dateFormatted, timeFormatted };
  } catch {
    return { dateFormatted: "-", timeFormatted: "" };
  }
};

const getProfileImage = (u) => {
  if (!u) return null;
  return (
    (typeof u.profile?.profileImage === "object"
      ? u.profile?.profileImage?.url
      : u.profile?.profileImage) ||
    (typeof u.profileImage === "object"
      ? u.profileImage?.url
      : u.profileImage)
  );
};

const getTypeColor = (t) => {
  switch (t) {
    case "Task / Action":
      return "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30";
    case "Client Decision":
      return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30";
    case "Follow-up":
      return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
    case "Issue / Blocker":
      return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
    case "Discussion":
      return "bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30";
    case "Information":
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/20";
    case "Client Feedback":
      return "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30";
    case "Design Change":
      return "bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30";
    case "Content Requirement":
      return "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30";
    case "Correction":
      return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
    case "Approval / Decision":
      return "bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/20";
  }
};

const getStatusColor = (s) => {
  switch (s) {
    case "Completed":
      return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35";
    case "Inprogress":
    case "In Progress":
      return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/35";
    case "In-Review":
    case "In Review":
      return "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/35";
    case "Not Started":
    case "Not started":
    case "Pending":
      return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35";
    case "On Hold":
      return "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/35";
    case "Rejected":
    case "Cancelled":
      return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/20";
  }
};

// Skeleton loader rows matching the exact 10-column table layout
const SKELETON_ROWS = Array.from({ length: 10 }, (_, i) => i);

const MomTableSkeleton = memo(() => (
  <>
    {SKELETON_ROWS.map((idx) => (
      <tr
        key={`skel-${idx}`}
        className="border-b border-slate-200 dark:border-white/5 bg-white dark:bg-[#111115]"
      >
        <td
          className="px-2 py-1.5 min-w-[200px] md:min-w-[260px]"
          style={{ borderLeft: "2.5px solid rgba(99, 102, 241, 0.35)" }}
        >
          <div className="pl-3.5 space-y-1">
            <div
              className="skel h-2.5 rounded"
              style={{ width: `${65 + ((idx * 13) % 28)}%` }}
            />
          </div>
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-5 w-20 rounded-md" />
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-4 w-20 rounded-full" />
        </td>
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-1.5">
            <div className="skel w-4 h-4 rounded-full shrink-0" />
            <div className="space-y-1 flex-1">
              <div className="skel h-2 w-14 rounded" />
              <div className="skel h-1.5 w-10 rounded" />
            </div>
          </div>
        </td>
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-1.5">
            <div className="skel w-5 h-5 rounded-full shrink-0" />
            <div className="space-y-1 flex-1">
              <div className="skel h-2 w-14 rounded" />
              <div className="skel h-1.5 w-11 rounded" />
            </div>
          </div>
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-4 w-14 rounded-md" />
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-4 w-14 rounded-md" />
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-4 w-16 rounded-xl" />
        </td>
        <td className="px-2 py-1.5">
          <div className="space-y-1">
            <div className="skel h-2 w-14 rounded" />
            <div className="skel h-1.5 w-10 rounded" />
          </div>
        </td>
        <td className="px-2 py-1.5">
          <div className="skel h-4 w-4 rounded mx-auto" />
        </td>
      </tr>
    ))}
  </>
));

// Memoized table row so unrelated state changes (search, inline add, other row edits) don't re-render every row
const MomRow = memo(
  ({
    mom,
    isUnread,
    isNearBottom,
    isAssigneeDropdownOpen,
    clients,
    assignableUsers,
    currentUserId,
    onUpdateField,
    onDelete,
    onOpenTitleModal,
    onToggleAssigneeDropdown,
    onCloseAssigneeDropdown,
  }) => {
    const branding = getClientBranding(mom.client);
    const { dateFormatted, timeFormatted } = formatCreatedTime(mom.createdAt);
    const createdByImg = getProfileImage(mom.createdBy);
    const assignedToImg = getProfileImage(mom.assignedTo);

    return (
      <tr
        onClick={() => {
          if (isUnread) onUpdateField(mom._id, "isRead", true);
        }}
        className={`border-b border-slate-200 dark:border-white/5 ${
          isUnread
            ? "bg-blue-50/50 dark:bg-blue-900/10"
            : "bg-white dark:bg-[#111115]"
        } hover:bg-slate-50 dark:hover:bg-white/[0.02] group transition-colors cursor-default`}
      >
        {/* Title */}
        <td
          className="px-2 py-1 font-semibold min-w-[200px] md:min-w-[260px] relative"
          style={{ borderLeft: "2.5px solid #6366f1" }}
        >
          {isUnread && (
            <div className="absolute left-1 top-1/2 -translate-y-1/2 flex items-center justify-center">
              <span className="flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-blue-500"></span>
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 w-full pl-3.5">
            <div className="flex-grow min-w-0 flex items-center gap-1 flex-wrap">
              {isUnread && (
                <span className="px-1 py-0.5 rounded-full text-[7.5px] font-black uppercase tracking-wider bg-rose-500 text-white shadow-xs shrink-0">
                  New
                </span>
              )}
              {mom.title && mom.title.length > 48 ? (
                <div className="flex items-center gap-1 flex-wrap flex-1 min-w-0">
                  <span
                    className="font-semibold text-slate-800 dark:text-white text-[10.5px] leading-tight cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    title={mom.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTitleModal(mom);
                    }}
                  >
                    {mom.title.slice(0, 48)}...
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTitleModal(mom);
                    }}
                    className="group/btn inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/50 text-[9px] font-bold text-blue-600 dark:text-blue-400 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                    title="Click to view full MOM title"
                  >
                    <span>Read more</span>
                    <FiArrowRight
                      size={9}
                      className="group-hover/btn:translate-x-0.5 transition-transform"
                    />
                  </button>
                </div>
              ) : (
                <span
                  contentEditable={true}
                  suppressContentEditableWarning={true}
                  onBlur={(e) => {
                    const val = e.target.innerText.trim();
                    if (val && val !== mom.title) {
                      onUpdateField(mom._id, "title", val);
                    } else if (!val) {
                      e.target.innerText = mom.title || "";
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.target.blur();
                    }
                  }}
                  className="font-semibold text-slate-800 dark:text-white text-[10.5px] cursor-text outline-none block min-h-[14px] w-full focus:bg-blue-50/50 dark:focus:bg-white/5 rounded px-1 -mx-1 transition-colors"
                >
                  {mom.title}
                </span>
              )}
            </div>
          </div>
        </td>

        {/* Client */}
        <td className="px-2 py-1 font-medium">
          <div className="relative inline-block w-full">
            <select
              value={mom.client?._id || mom.client || ""}
              onChange={(e) => onUpdateField(mom._id, "client", e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            >
              <option value="">Select Client</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.companyName}
                </option>
              ))}
            </select>
            <div
              className={`flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-extrabold whitespace-nowrap shadow-2xs transition-all border shrink-0 text-black dark:text-white ${branding.bgClass} ${branding.textClass} ${branding.borderClass}`}
              style={{
                backgroundColor: mom.client ? `${branding.color}15` : "#eef2ff",
                borderColor: mom.client ? `${branding.color}30` : "#c7d2fe",
              }}
            >
              <div className="flex items-center gap-1 truncate">
                <div
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: mom.client ? branding.color : "#4338ca",
                  }}
                ></div>
                <span
                  className="truncate max-w-[85px]"
                  style={{ color: mom.client ? branding.color : "#4338ca" }}
                >
                  {mom.client?.companyName || "Select client"}
                </span>
              </div>
              <FiChevronDown
                size={9}
                className="opacity-60 shrink-0"
                style={{ color: mom.client ? branding.color : "#4338ca" }}
              />
            </div>
          </div>
        </td>

        {/* MOM Type */}
        <td className="px-2 py-1 font-medium">
          <div className="relative inline-block w-full">
            <select
              value={mom.momType || ""}
              onChange={(e) => onUpdateField(mom._id, "momType", e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            >
              {momTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <div
              className={`flex items-center justify-between gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-extrabold whitespace-nowrap ${getTypeColor(
                mom.momType
              )}`}
            >
              <span className="truncate">{mom.momType}</span>
              <FiChevronDown size={9} className="opacity-70 shrink-0" />
            </div>
          </div>
        </td>

        {/* Created By */}
        <td className="px-2 py-1 font-medium">
          <div className="flex items-center gap-1.5">
            {mom.createdBy ? (
              <>
                {createdByImg ? (
                  <img
                    src={createdByImg}
                    alt={mom.createdBy.name}
                    loading="lazy"
                    className="w-[18px] h-[18px] rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-[18px] h-[18px] rounded-full bg-slate-600 text-white flex items-center justify-center text-[8.5px] font-bold shrink-0">
                    {mom.createdBy.name?.charAt(0).toUpperCase() || "U"}
                  </div>
                )}
                <div className="flex flex-col justify-center">
                  <span className="text-[9.5px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[78px] leading-tight">
                    {mom.createdBy.name || "Unknown"}
                  </span>
                  {mom.createdBy.department && (
                    <span className="text-[8.5px] font-medium text-slate-400 dark:text-slate-500 truncate max-w-[78px] leading-tight">
                      {formatDeptName(mom.createdBy.department)}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className="text-slate-400 text-[9.5px]">-</span>
            )}
          </div>
        </td>

        {/* Assignee */}
        <td className="px-2 py-1 font-medium">
          <div className="relative inline-block w-full">
            <div
              onClick={() => onToggleAssigneeDropdown(mom._id)}
              className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5 p-0.5 rounded transition-colors"
            >
              {mom.assignedTo ? (
                <>
                  {assignedToImg ? (
                    <img
                      src={assignedToImg}
                      alt={mom.assignedTo.name}
                      loading="lazy"
                      className="w-5 h-5 rounded-full object-cover shadow-2xs shrink-0"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[9px] font-bold shadow-2xs shrink-0">
                      {mom.assignedTo.name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex flex-col justify-center text-left">
                    <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[82px] leading-tight">
                      {mom.assignedTo.name}
                    </span>
                    {mom.assignedTo.department && (
                      <span className="text-[8.5px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[82px] leading-tight">
                        {formatDeptName(mom.assignedTo.department)}
                      </span>
                    )}
                  </div>
                  <FiChevronDown
                    size={10}
                    className="text-slate-400 ml-0.5 shrink-0"
                  />
                </>
              ) : (
                <div className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed border-slate-300 text-slate-500 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 transition-colors text-[9px] font-bold whitespace-nowrap">
                  <FiUser size={10} />
                  <span>+ Assignee</span>
                </div>
              )}
            </div>

            {isAssigneeDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={onCloseAssigneeDropdown}
                ></div>
                <div
                  className={`absolute left-0 w-56 bg-white dark:bg-[#1a1a1f] border border-slate-200 dark:border-slate-700 rounded-xl shadow-[0_0_20px_rgba(0,0,0,0.2)] z-[100] overflow-hidden ${
                    isNearBottom ? "bottom-full mb-1" : "top-full mt-1"
                  }`}
                >
                  <div className="max-h-60 overflow-y-auto scrollbar-thin">
                    <div
                      onClick={() => {
                        onUpdateField(mom._id, "assignedTo", "");
                        onCloseAssigneeDropdown();
                      }}
                      className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer border-b border-slate-100 dark:border-white/5"
                    >
                      <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                        <FiUser size={14} />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Unassigned
                      </span>
                    </div>

                    {assignableUsers.map((u) => {
                      const uImg = getProfileImage(u);
                      return (
                        <div
                          key={u._id}
                          onClick={() => {
                            onUpdateField(mom._id, "assignedTo", u._id);
                            onCloseAssigneeDropdown();
                          }}
                          className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          {uImg ? (
                            <img
                              src={uImg}
                              alt={u.name}
                              loading="lazy"
                              className="w-7 h-7 rounded-full object-cover shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-bold shadow-sm shrink-0">
                              {u.name?.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="flex flex-col flex-1 min-w-0">
                            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {u.name}
                              {(u._id === currentUserId || u.id === currentUserId) &&
                                " (You)"}
                            </span>
                            <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                              {formatDeptName(u.department) ||
                                (u.role === "socialmediamanager"
                                  ? "Social Media Executive"
                                  : u.role)}
                            </span>
                          </div>
                          {mom.assignedTo?._id === u._id && (
                            <FiCheck
                              size={14}
                              className="text-indigo-600 shrink-0"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </td>

        {/* Start Date */}
        <td className="px-2 py-1">
          <div className="relative h-5 flex items-center justify-start transition-all cursor-pointer">
            {mom.startDate ? (
              <div className="flex items-center flex-nowrap gap-1 px-1.5 py-0.5 rounded border border-blue-300 text-blue-800 text-[9px] font-bold bg-blue-100 shadow-2xs tabular-nums">
                <span className="whitespace-nowrap">
                  {new Date(mom.startDate).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed border-blue-600 text-blue-600 bg-blue-50 text-[8px] font-bold whitespace-nowrap">
                <FiCalendar size={8.5} />
                <span>+ Start</span>
              </div>
            )}
            <input
              type="date"
              value={mom.startDate ? mom.startDate.split("T")[0] : ""}
              onChange={(e) =>
                onUpdateField(mom._id, "startDate", e.target.value || null)
              }
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onClick={(e) => e.target.showPicker && e.target.showPicker()}
            />
          </div>
        </td>

        {/* End Date */}
        <td className="px-2 py-1">
          <div className="relative h-5 flex items-center justify-start transition-all cursor-pointer">
            {mom.endDate ? (
              <div className="flex items-center flex-nowrap gap-1 px-1.5 py-0.5 rounded border border-rose-300 text-rose-800 text-[9px] font-bold bg-rose-100 shadow-2xs tabular-nums">
                <span className="whitespace-nowrap">
                  {new Date(mom.endDate).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed border-rose-300 text-rose-600 bg-rose-50 text-[8px] font-bold whitespace-nowrap">
                <FiCalendar size={8.5} />
                <span>+ End</span>
              </div>
            )}
            <input
              type="date"
              value={mom.endDate ? mom.endDate.split("T")[0] : ""}
              onChange={(e) =>
                onUpdateField(mom._id, "endDate", e.target.value || null)
              }
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onClick={(e) => e.target.showPicker && e.target.showPicker()}
            />
          </div>
        </td>

        {/* Status */}
        <td className="px-2 py-1 font-medium">
          <div className="relative inline-block w-full">
            <select
              value={mom.status || "Not Started"}
              onChange={(e) => onUpdateField(mom._id, "status", e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div
              className={`flex items-center justify-between gap-1 px-2 py-0.5 rounded-xl text-[9px] font-black whitespace-nowrap border ${getStatusColor(
                mom.status || "Not Started"
              )} uppercase tracking-wider`}
            >
              <span className="truncate">{mom.status || "Not Started"}</span>
              <FiChevronDown size={9} className="opacity-70 shrink-0" />
            </div>
          </div>
        </td>

        {/* Created Time */}
        <td className="px-2 py-1 whitespace-nowrap tabular-nums">
          {dateFormatted === "-" ? (
            <span className="text-slate-400 text-[9.5px]">-</span>
          ) : (
            <div className="flex flex-col justify-center">
              <span className="text-[9.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                {dateFormatted}
              </span>
              <span className="text-[8.5px] font-semibold text-slate-400 dark:text-slate-500 leading-tight">
                {timeFormatted}
              </span>
            </div>
          )}
        </td>

        {/* Actions */}
        <td className="px-2 py-1 text-center font-medium">
          <div className="flex justify-center items-center">
            <button
              type="button"
              onClick={() => onDelete(mom._id)}
              title="Delete MOM point"
              className="p-1 border border-transparent rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer"
            >
              <FiTrash2 size={12} />
            </button>
          </div>
        </td>
      </tr>
    );
  }
);

const MomPoints = () => {
  const { user } = useSelector((state) => state.auth);
  const { notifications } = useSelector((state) => state.notifications);
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab State: "mom" or "client-calls"
  const tabFromUrl =
    searchParams.get("tab") === "client-calls" ? "client-calls" : "mom";
  const [activeTab, setActiveTab] = useState(tabFromUrl);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "client-calls" || tabParam === "mom") {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = useCallback(
    (tab) => {
      setActiveTab(tab);
      setSearchParams(tab === "mom" ? {} : { tab });
    },
    [setSearchParams]
  );

  const [moms, setMoms] = useState([]);
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const momsRef = useRef(moms);
  momsRef.current = moms;

  const hasFetchedRef = useRef(false);

  // Auto-mark MOM notifications as read without triggering endless re-render loops
  const markedNotifsRef = useRef(new Set());
  useEffect(() => {
    if (notifications && notifications.length > 0) {
      notifications.forEach((n) => {
        if (
          !n.isRead &&
          !markedNotifsRef.current.has(n._id) &&
          ["mom_created", "mom_assigned", "mom_updated", "mom_overdue"].includes(
            n.type
          )
        ) {
          markedNotifsRef.current.add(n._id);
          dispatch(markAsRead(n._id));
        }
      });
    }
  }, [notifications, dispatch]);

  const [openAssigneeDropdown, setOpenAssigneeDropdown] = useState(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCreatedBy, setFilterCreatedBy] = useState("");
  const [filterAssignedTo, setFilterAssignedTo] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterCreatedBy, filterAssignedTo, filterStatus]);

  // Inline Adding
  const [inlineAdding, setInlineAdding] = useState(false);
  const [inlineTitle, setInlineTitle] = useState("");
  const inlineInputRef = useRef(null);

  // Full Title View Modal State
  const [selectedMomForModal, setSelectedMomForModal] = useState(null);
  const [isEditingModalTitle, setIsEditingModalTitle] = useState(false);
  const [modalTitleValue, setModalTitleValue] = useState("");

  const handleOpenTitleModal = useCallback((mom) => {
    setSelectedMomForModal(mom);
    setModalTitleValue(mom.title || "");
    setIsEditingModalTitle(false);
  }, []);

  useEffect(() => {
    if (!selectedMomForModal) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedMomForModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedMomForModal]);

  // Lazy load MOM data only when MOM tab is active
  useEffect(() => {
    if (activeTab !== "mom" || hasFetchedRef.current) return;

    const controller = new AbortController();
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [momsRes, clientsRes, usersRes] = await Promise.all([
          axiosInstance.get("/moms", { signal: controller.signal }),
          axiosInstance.get("/clients", { signal: controller.signal }),
          axiosInstance.get("/users", { signal: controller.signal }),
        ]);
        hasFetchedRef.current = true;
        setMoms(momsRes.data.data || []);
        setClients(clientsRes.data.data || []);
        setUsers(usersRes.data.data || []);
      } catch (error) {
        if (error.name === "CanceledError" || error.code === "ERR_CANCELED") {
          return;
        }
        console.error("Error fetching data:", error);
        toast.error("Failed to load data");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchInitialData();
    return () => controller.abort();
  }, [activeTab]);

  const deptLower = user?.department?.toLowerCase() || "";
  const roleLower = user?.role?.toLowerCase() || "";

  const isCurrentUserSocialMediaManager =
    roleLower === "socialmediamanager" ||
    roleLower === "socialmediahead" ||
    deptLower.includes("social media head");

  const isCurrentUserSocialMedia =
    deptLower.includes("social manager") ||
    deptLower.includes("social media manager") ||
    deptLower.includes("social media executive") ||
    deptLower.includes("social media") ||
    roleLower === "socialmediamanager" ||
    roleLower === "socialmediaexecutive";

  const isCurrentUserAdminOrOp =
    roleLower === "admin" ||
    roleLower === "operationmanager" ||
    deptLower.includes("managing partner") ||
    deptLower.includes("operation manager") ||
    isCurrentUserSocialMediaManager;

  const isAuthorized = isCurrentUserAdminOrOp || isCurrentUserSocialMedia;

  const assignableUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.employmentStatus !== "relieved" && u.accountStatus !== "inactive"
      ),
    [users]
  );

  // O(1) lookup maps for optimistic updates & filtering
  const clientsMap = useMemo(() => {
    const map = new Map();
    clients.forEach((c) => {
      if (c._id) map.set(c._id.toString(), c);
    });
    return map;
  }, [clients]);

  const usersMap = useMemo(() => {
    const map = new Map();
    users.forEach((u) => {
      if (u._id) map.set(u._id.toString(), u);
    });
    return map;
  }, [users]);

  const handleUpdateField = useCallback(
    async (id, field, value) => {
      if (field === "client" && !value) return;

      const previousMoms = momsRef.current;

      let optimisticValue = value;
      if (field === "client" && value) {
        optimisticValue = clientsMap.get(value) || value;
      } else if (field === "assignedTo" && value) {
        optimisticValue = usersMap.get(value) || value;
      }

      setMoms((prev) =>
        prev.map((m) => (m._id === id ? { ...m, [field]: optimisticValue } : m))
      );

      try {
        const res = await axiosInstance.put(`/moms/${id}`, { [field]: value });
        if (res.data?.data) {
          setMoms((prev) =>
            prev.map((m) => (m._id === id ? res.data.data : m))
          );
        }
      } catch (error) {
        toast.error("Failed to update");
        setMoms(previousMoms);
      }
    },
    [clientsMap, usersMap]
  );

  const handleSaveModalTitle = async () => {
    if (!selectedMomForModal) return;
    const trimmed = modalTitleValue.trim();
    if (!trimmed) {
      toast.error("Title cannot be empty");
      return;
    }
    if (trimmed !== selectedMomForModal.title) {
      await handleUpdateField(selectedMomForModal._id, "title", trimmed);
      setSelectedMomForModal((prev) =>
        prev ? { ...prev, title: trimmed } : null
      );
      toast.success("Title updated successfully");
    }
    setIsEditingModalTitle(false);
  };

  const handleDelete = useCallback(async (id) => {
    if (!window.confirm("Are you sure you want to delete this MOM point?"))
      return;
    const previousMoms = momsRef.current;
    setMoms((prev) => prev.filter((m) => m._id !== id));
    try {
      await axiosInstance.delete(`/moms/${id}`);
      toast.success("MOM point deleted");
    } catch (error) {
      toast.error("Failed to delete MOM point");
      setMoms(previousMoms);
    }
  }, []);

  const handleToggleAssigneeDropdown = useCallback((momId) => {
    setOpenAssigneeDropdown((prev) => (prev === momId ? null : momId));
  }, []);

  const handleCloseAssigneeDropdown = useCallback(() => {
    setOpenAssigneeDropdown(null);
  }, []);

  const handleInlineAddSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const title = inlineTitle.trim();
    if (!title) {
      setInlineAdding(false);
      return;
    }

    const payload = {
      title,
      momType: "Task / Action",
      status: "Not Started",
    };

    if (isCurrentUserSocialMedia && !isCurrentUserSocialMediaManager) {
      payload.assignedTo = user?._id || user?.id;
    }

    const tempId = `temp-${Date.now()}`;
    const assignedUserObj = payload.assignedTo
      ? usersMap.get(payload.assignedTo) || user
      : null;

    const optimisticMom = {
      _id: tempId,
      ...payload,
      createdBy: user,
      assignedTo: assignedUserObj,
      createdAt: new Date().toISOString(),
      isRead: true,
    };

    setMoms((prev) => [optimisticMom, ...prev]);
    setInlineTitle("");
    setInlineAdding(false);

    try {
      const res = await axiosInstance.post("/moms", payload);
      toast.success("MOM point created");
      if (res.data?.data) {
        setMoms((prev) =>
          prev.map((m) => (m._id === tempId ? res.data.data : m))
        );
      }
    } catch (err) {
      toast.error("Failed to create MOM point");
      setMoms((prev) => prev.filter((m) => m._id !== tempId));
    }
  };

  const filteredMoms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return moms.filter((mom) => {
      if (isCurrentUserSocialMediaManager && mom.client && clientsMap.size > 0) {
        const clientId = (
          typeof mom.client === "object" ? mom.client?._id : mom.client
        )?.toString();
        if (clientId && !clientsMap.has(clientId)) return false;
      }
      if (
        filterCreatedBy &&
        (mom.createdBy?._id || mom.createdBy) !== filterCreatedBy
      )
        return false;
      if (
        filterAssignedTo &&
        (mom.assignedTo?._id || mom.assignedTo) !== filterAssignedTo
      )
        return false;
      if (filterStatus && mom.status !== filterStatus) return false;
      if (query) {
        const titleMatch = mom.title?.toLowerCase().includes(query);
        const clientMatch = mom.client?.companyName
          ?.toLowerCase()
          .includes(query);
        if (!titleMatch && !clientMatch) return false;
      }
      return true;
    });
  }, [
    moms,
    clientsMap,
    isCurrentUserSocialMediaManager,
    filterCreatedBy,
    filterAssignedTo,
    filterStatus,
    searchQuery,
  ]);

  const totalPages = Math.ceil(filteredMoms.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentMoms = useMemo(
    () => filteredMoms.slice(indexOfFirstItem, indexOfLastItem),
    [filteredMoms, indexOfFirstItem, indexOfLastItem]
  );

  const hasActiveFilters = Boolean(
    searchQuery || filterCreatedBy || filterAssignedTo || filterStatus
  );

  const clearAllFilters = useCallback(() => {
    setSearchQuery("");
    setFilterCreatedBy("");
    setFilterAssignedTo("");
    setFilterStatus("");
  }, []);

  const handleDownloadExcel = () => {
    if (filteredMoms.length === 0) {
      toast.error("No MOM points to download.");
      return;
    }

    const headers = [
      "Title",
      "Client",
      "MOM Type",
      "Created By",
      "Assigned To",
      "Start Date",
      "End Date",
      "Status",
      "Created Time",
    ];

    const escapeCSV = (str) => {
      if (str === null || str === undefined) return '""';
      return `"${String(str).replace(/"/g, '""')}"`;
    };

    const csvRows = [headers.join(",")];

    filteredMoms.forEach((mom) => {
      csvRows.push(
        [
          escapeCSV(mom.title),
          escapeCSV(mom.client?.companyName || ""),
          escapeCSV(mom.momType),
          escapeCSV(mom.createdBy?.name || ""),
          escapeCSV(mom.assignedTo?.name || ""),
          escapeCSV(
            mom.startDate ? new Date(mom.startDate).toLocaleDateString() : ""
          ),
          escapeCSV(
            mom.endDate ? new Date(mom.endDate).toLocaleDateString() : ""
          ),
          escapeCSV(mom.status),
          escapeCSV(
            mom.createdAt ? new Date(mom.createdAt).toLocaleString() : ""
          ),
        ].join(",")
      );
    });

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `MOM_Points_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (user && !isAuthorized) {
    return <Navigate to={`/${user?.role || "team"}`} replace />;
  }

  const currentUserId = user?._id || user?.id;

  return (
    <div className="space-y-4 w-full max-w-8xl mx-auto px-2 md:px-0 relative">
      {/* Top Header Banner with Navigation Tabs */}
      <div className="flex flex-col theme-bg-accent text-white rounded-2xl shadow-md lg:flex-row lg:items-center lg:justify-between gap-4 p-3 sm:p-4">
        {/* Left Side: Tabs */}
        <div className="flex items-center gap-1.5 bg-black/15 dark:bg-black/30 p-1.5 rounded-xl backdrop-blur-sm self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleTabChange("mom")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === "mom"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            <LuStickyNote size={15} />
            <span>MOM Points</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("client-calls")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === "client-calls"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            <LuPhoneCall size={15} />
            <span>Client Calls</span>
          </button>
        </div>

        {/* Right Side Action Buttons (visible when in MOM Points tab) */}
        {activeTab === "mom" && (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 text-[12px] font-bold cursor-pointer transition-all shadow-sm hover:bg-emerald-100 active:scale-95 shrink-0"
            >
              <FiDownload size={14} className="stroke-[3]" />
              <span>Download to Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setInlineAdding(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white theme-text-primary text-[12px] font-bold cursor-pointer transition-all shadow-md shrink-0 hover:opacity-90 active:scale-95"
            >
              <FiPlus size={14} className="stroke-[3]" />
              <span>Add MOM Point</span>
            </button>
          </div>
        )}
      </div>

      {activeTab === "client-calls" ? (
        <div className="bg-white dark:bg-[#111115] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <ClientCalls isEmbedded={true} />
        </div>
      ) : (
        <>
          {/* SEARCH & FILTERS BAR */}
          <div className="flex flex-wrap items-center gap-2.5 p-2.5 sm:p-3 theme-bg-card border theme-border rounded-xl shadow-sm">
            {/* Quick Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <FiSearch
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or client..."
                className="w-full text-xs border theme-border rounded-lg pl-8 pr-7 py-1.5 theme-bg-element theme-text-primary outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <FiX size={12} />
                </button>
              )}
            </div>

            {(user?.role === "admin" ||
              isCurrentUserAdminOrOp ||
              isCurrentUserSocialMediaManager) && (
              <>
                <div className="hidden sm:flex items-center gap-1.5 text-slate-400 pl-1">
                  <FiFilter size={13} />
                  <span className="text-xs font-semibold theme-text-secondary">
                    Filters:
                  </span>
                </div>

                <select
                  value={filterCreatedBy}
                  onChange={(e) => setFilterCreatedBy(e.target.value)}
                  className="text-xs border theme-border rounded-lg px-2.5 py-1.5 theme-bg-element theme-text-primary outline-none cursor-pointer"
                >
                  <option value="">All Creators</option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filterAssignedTo}
                  onChange={(e) => setFilterAssignedTo(e.target.value)}
                  className="text-xs border theme-border rounded-lg px-2.5 py-1.5 theme-bg-element theme-text-primary outline-none cursor-pointer"
                >
                  <option value="">All Assignees</option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="text-xs border theme-border rounded-lg px-2.5 py-1.5 theme-bg-element theme-text-primary outline-none cursor-pointer"
            >
              <option value="">All Statuses</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs text-rose-500 hover:text-rose-600 font-semibold ml-auto px-2 py-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>

          {/* TABLE */}
          <div className="min-h-[400px] relative">
            <div
              className={`overflow-x-auto overflow-y-auto h-[calc(100vh-230px)] min-h-[400px] w-full bg-white dark:bg-[#111115] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm relative scrollbar-thin ${
                openAssigneeDropdown ? "pb-[250px]" : ""
              }`}
            >
              <table className="w-full text-left border-collapse text-[10.5px]">
                <thead className="sticky top-0 z-20 shadow-[0_1px_0_0_rgba(226,232,240,1)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.06)]">
                  <tr className="bg-slate-50 dark:bg-[#16161b] text-slate-700 dark:text-slate-300 tracking-wider text-[10.5px]">
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[200px] md:min-w-[260px]">
                      Title
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[110px]">
                      Client
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[110px]">
                      MOM Type
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[115px]">
                      Created By
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[120px]">
                      Assignee
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[78px]">
                      Start Date
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[78px]">
                      End Date
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[100px]">
                      Status
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 whitespace-nowrap min-w-[95px]">
                      Created Time
                    </th>
                    <th className="px-2 py-1.5 border-b border-slate-200 dark:border-white/5 text-center whitespace-nowrap min-w-[56px]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[10.5px]">
                  {/* Inline Add Row */}
                  <tr className="border-b border-slate-200 dark:border-white/5 bg-white dark:bg-[#111115] hover:bg-slate-50/50">
                    <td
                      className="px-2 py-1 border-b border-slate-200 dark:border-white/5 min-w-[200px] md:min-w-[260px]"
                      style={{ borderLeft: "2.5px solid #6366f1" }}
                    >
                      <div className="flex items-center gap-2 w-full pl-3.5">
                        {inlineAdding ? (
                          <form
                            onSubmit={handleInlineAddSubmit}
                            className="w-full"
                          >
                            <input
                              ref={inlineInputRef}
                              autoFocus
                              type="text"
                              placeholder="Type MOM point title and press Enter..."
                              value={inlineTitle}
                              onChange={(e) => setInlineTitle(e.target.value)}
                              onBlur={() => {
                                setTimeout(() => {
                                  if (inlineTitle.trim()) {
                                    handleInlineAddSubmit({
                                      preventDefault: () => {},
                                    });
                                  } else {
                                    setInlineAdding(false);
                                  }
                                }, 150);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  setInlineTitle("");
                                  setInlineAdding(false);
                                }
                              }}
                              className="w-full bg-transparent text-[11px] font-semibold text-slate-800 dark:text-white outline-none border-b-2 border-blue-500 dark:border-[#3b82f6] pb-1 placeholder-slate-400 transition-all focus:border-blue-600"
                            />
                          </form>
                        ) : (
                          <div className="flex items-center gap-2 text-[12px] font-bold text-slate-400 select-none">
                            <button
                              type="button"
                              onClick={() => setInlineAdding(true)}
                              className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/30 text-slate-500 hover:text-blue-600 transition-all cursor-pointer font-bold"
                            >
                              <FiPlus size={12} className="stroke-[3]" />
                              <span>Add MOM Point</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td
                      colSpan="9"
                      className="px-3 py-1.5 border-b border-slate-200 dark:border-white/5 bg-transparent"
                    ></td>
                  </tr>

                  {loading ? (
                    <MomTableSkeleton />
                  ) : filteredMoms.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="text-center py-12">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <FiFileText
                            size={28}
                            className="text-slate-300 dark:text-slate-600"
                          />
                          <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">
                            {hasActiveFilters
                              ? "No MOM points match your filters."
                              : "No MOM points found yet."}
                          </p>
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={clearAllFilters}
                              className="mt-1 px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-100 transition-colors cursor-pointer"
                            >
                              Clear all filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    currentMoms.map((mom, index, arr) => {
                      const isUnread = Boolean(
                        mom.isRead === false &&
                          (mom.assignedTo?._id === currentUserId ||
                            mom.assignedTo === currentUserId ||
                            ((user?.role === "admin" ||
                              user?.role === "operationmanager" ||
                              isCurrentUserSocialMediaManager) &&
                              mom.createdBy?._id !== currentUserId &&
                              mom.createdBy !== currentUserId))
                      );
                      const isNearBottom =
                        index >= arr.length - 3 && arr.length > 3;

                      return (
                        <MomRow
                          key={mom._id}
                          mom={mom}
                          isUnread={isUnread}
                          isNearBottom={isNearBottom}
                          isAssigneeDropdownOpen={
                            openAssigneeDropdown === mom._id
                          }
                          clients={clients}
                          assignableUsers={assignableUsers}
                          currentUserId={currentUserId}
                          onUpdateField={handleUpdateField}
                          onDelete={handleDelete}
                          onOpenTitleModal={handleOpenTitleModal}
                          onToggleAssigneeDropdown={handleToggleAssigneeDropdown}
                          onCloseAssigneeDropdown={handleCloseAssigneeDropdown}
                        />
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination UI */}
            {!loading && filteredMoms.length > 0 && (
              <div className="flex items-center justify-between px-4 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111115] rounded-xl mt-4 shadow-sm">
                <div className="flex items-center text-[11.5px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                  Showing{" "}
                  <span className="font-bold text-slate-700 dark:text-slate-200 mx-1">
                    {indexOfFirstItem + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-bold text-slate-700 dark:text-slate-200 mx-1">
                    {Math.min(indexOfLastItem, filteredMoms.length)}
                  </span>{" "}
                  of{" "}
                  <span className="font-bold text-slate-700 dark:text-slate-200 mx-1">
                    {filteredMoms.length}
                  </span>{" "}
                  entries
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer"
                  >
                    Previous
                  </button>

                  <div className="hidden sm:flex items-center gap-1.5 px-2">
                    {totalPages <= 7 ? (
                      [...Array(totalPages)].map((_, i) => (
                        <button
                          type="button"
                          key={i + 1}
                          onClick={() => setCurrentPage(i + 1)}
                          className={`w-7 h-7 flex items-center justify-center rounded-lg text-[11.5px] font-bold transition-all cursor-pointer tabular-nums ${
                            currentPage === i + 1
                              ? "bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-600"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))
                    ) : (
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        Page {currentPage} of {totalPages}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ─── FULL TITLE VIEW MODAL ─── */}
          {selectedMomForModal && (
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
              onClick={() => setSelectedMomForModal(null)}
            >
              <div
                className="relative w-full max-w-xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between bg-slate-50/80 dark:bg-[#16161c]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                      <FiFileText size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                        MOM Point Full View
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                        {selectedMomForModal.client?.companyName && (
                          <span>
                            Client:{" "}
                            <strong className="text-slate-700 dark:text-slate-300">
                              {selectedMomForModal.client.companyName}
                            </strong>
                          </span>
                        )}
                        {selectedMomForModal.momType && (
                          <>
                            <span>•</span>
                            <span>{selectedMomForModal.momType}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedMomForModal(null)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    title="Close (Esc)"
                  >
                    <FiX size={16} />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    {selectedMomForModal.status && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase tracking-wide border shadow-2xs ${getStatusColor(
                          selectedMomForModal.status
                        )}`}
                      >
                        {selectedMomForModal.status}
                      </span>
                    )}
                    {selectedMomForModal.createdBy?.name && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Created by:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {selectedMomForModal.createdBy.name}
                        </strong>
                      </span>
                    )}
                    {selectedMomForModal.assignedTo?.name && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Assigned to:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {selectedMomForModal.assignedTo.name}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Full Title Content
                      </label>
                      {!isEditingModalTitle && (
                        <button
                          type="button"
                          onClick={() => setIsEditingModalTitle(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <FiEdit2 size={11} />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>

                    {isEditingModalTitle ? (
                      <div className="space-y-2">
                        <textarea
                          autoFocus
                          rows={5}
                          value={modalTitleValue}
                          onChange={(e) => setModalTitleValue(e.target.value)}
                          className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#18181f] border-2 border-blue-500 text-slate-900 dark:text-white text-xs sm:text-sm font-medium leading-relaxed outline-none focus:ring-2 focus:ring-blue-500/20 transition-all resize-none"
                          placeholder="Enter MOM Point title..."
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setModalTitleValue(
                                selectedMomForModal.title || ""
                              );
                              setIsEditingModalTitle(false);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveModalTitle}
                            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            Save Title
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#18181f] border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap select-text break-words shadow-2xs">
                        {selectedMomForModal.title}
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-3 border-t border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#16161c]/50 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        selectedMomForModal.title || ""
                      );
                      toast.success("Title copied to clipboard!");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                  >
                    <FiCopy size={12} />
                    <span>Copy Title</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMomForModal(null)}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold transition-all cursor-pointer shadow-xs hover:opacity-90"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default MomPoints;
