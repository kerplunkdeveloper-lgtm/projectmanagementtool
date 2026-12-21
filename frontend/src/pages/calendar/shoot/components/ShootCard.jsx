import { memo, useContext } from "react";
import { ChipDensityContext } from "./chipDensity";
import { useSelClass } from "./selection";
import { LuVideo, LuClock, LuMapPin, LuTriangleAlert, LuCalendarClock, LuHourglass, LuClipboardCheck, LuBeer } from "react-icons/lu";
import { SHOOT_TYPE_ICONS, STATUS_ICONS, statusTone, statusLabel, INACTIVE_STATUSES } from "../shootConfig";
import {
  clientName,
  clientOf,
  fmtDate,
  fmtTime,
  hasReport,
  isoToKey,
  shootCode,
  shootKey,
  shootTitle,
  teamOf,
  timeRange,
  relativeDay,
  dayLabel,
  seriesRangeText,
} from "../shootUtils";
import { AvatarStack, ClientMark, StatusPill, Pill } from "./ui";

// Camera icon for DSLR, phone icon for phone shoots (missing type counts as DSLR).
export function ShootTypeIcon({ shoot, className = "" }) {
  const type = shoot?.shootType === "Phone Shoot" ? "Phone Shoot" : "DSLR";
  const Icon = SHOOT_TYPE_ICONS[type];
  return (
    <span className={`sc-type-icon ${type === "Phone Shoot" ? "is-phone" : "is-dslr"} ${className}`} title={type === "Phone Shoot" ? "Phone shoot" : "DSLR shoot"}>
      <Icon />
    </span>
  );
}

const REPORT_DUE_STATUSES = ["Confirmed", "Ready to Shoot", "In Progress"];

export function ShootFlags({ shoot, conflicts, today, compact = false }) {
  const flags = [];
  if (conflicts?.length) {
    flags.push(
      <span key="clash" className="sc-warning" title={conflicts.map((item) => `${item.names.join(", ")} – ${shootTitle(item.shoot)}`).join("\n")}>
        <LuTriangleAlert />
        {compact ? "Clash" : `Team clash${conflicts.length > 1 ? ` ×${conflicts.length}` : ""}`}
      </span>,
    );
  }
  if (shoot.status === "Planning" || shoot.clientConfirmation?.status === "Pending") {
    if (!INACTIVE_STATUSES.includes(shoot.status)) {
      flags.push(
        <Pill key="confirm" tone="#f59e0b" icon={LuHourglass}>
          {compact ? "Unconfirmed" : "Awaiting client"}
        </Pill>,
      );
    }
  }
  if (dayLabel(shoot)) {
    flags.push(
      <Pill key="day" tone="#6366f1" title="Multi-day shoot">
        {dayLabel(shoot)}
      </Pill>,
    );
  }
  if (isRescheduledNow(shoot)) {
    flags.push(
      <Pill key="resched" tone="#ec4899" icon={LuCalendarClock} title={`Rescheduled ${shoot.rescheduleCount} time(s)`}>
        {compact ? `×${shoot.rescheduleCount}` : `Rescheduled${shoot.rescheduleCount > 1 ? ` ×${shoot.rescheduleCount}` : ""}`}
      </Pill>,
    );
  }
  if (today && shootKey(shoot) < today && REPORT_DUE_STATUSES.includes(shoot.status) && !hasReport(shoot)) {
    flags.push(
      <Pill key="report" tone="#e11d48" icon={LuClipboardCheck}>
        Report due
      </Pill>,
    );
  }
  if (!flags.length) return null;
  return <div className="flex flex-wrap items-center gap-1.5">{flags}</div>;
}

// "Rescheduled" shows only until the workflow status is changed after the last reschedule;
// from then on the chip shows the current workflow status and its normal colour.
export function isRescheduledNow(shoot) {
  if (!shoot?.rescheduleCount) return false;
  const history = Array.isArray(shoot.rescheduleHistory) ? shoot.rescheduleHistory : [];
  const lastAt = history.length ? new Date(history[history.length - 1]?.at).getTime() : NaN;
  const statusAt = shoot.statusChangedAt ? new Date(shoot.statusChangedAt).getTime() : NaN;
  if (Number.isNaN(lastAt) || Number.isNaN(statusAt)) return true;
  return statusAt <= lastAt + 1000;
}

export function rescheduleSummary(shoot) {
  if (!shoot?.rescheduleCount) return null;
  if (!isRescheduledNow(shoot)) return null;
  const history = Array.isArray(shoot.rescheduleHistory) ? shoot.rescheduleHistory : [];
  const last = history[history.length - 1];
  const prevDate = last?.previous?.shootDate ? fmtDate(isoToKey(last.previous.shootDate), { year: false }) : "";
  const prevTime = last?.previous?.startTime ? fmtTime(last.previous.startTime) : "";
  const reason = last?.reasonCategory ? `${last.reasonCategory}${last.reason ? `: ${last.reason}` : ""}` : "";
  const parts = [`Rescheduled ×${shoot.rescheduleCount}`];
  if (prevDate) parts.push(`From ${prevDate}${prevTime ? ` ${prevTime}` : ""}`);
  if (reason) parts.push(reason);
  return {
    count: shoot.rescheduleCount,
    prevDate,
    reason,
    tooltip: parts.join(" · "),
  };
}

// Month-cell chip
export const ShootChip = memo(function ShootChip({ shoot, onOpen, conflict, draggable = false, isDragging = false, onDragStart, onDragEnd }) {
  const muted = INACTIVE_STATUSES.includes(shoot.status);
  const client = clientOf(shoot);
  const detailed = useContext(ChipDensityContext) === "detailed";
  const StatusIcon = STATUS_ICONS[shoot.status];
  const selCls = useSelClass(shoot);
  const resched = rescheduleSummary(shoot);
  const isReshoot = Boolean(shoot.reshootOf);
  if (!detailed) {
    return (
      <button
        type="button"
        draggable={draggable}
        className={`sc-chip is-compact ${selCls} ${resched ? "is-rescheduled" : ""} ${isReshoot ? "is-reshoot" : ""} ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
        style={{ "--tone": statusTone(shoot.status) }}
        onDragStart={draggable ? (event) => onDragStart?.(event, shoot) : undefined}
        onDragEnd={draggable ? onDragEnd : undefined}
        onClick={(event) => {
          event.stopPropagation();
          onOpen(shoot);
        }}
        title={`${shootTitle(shoot)} · ${clientName(shoot)} · ${seriesRangeText(shoot) ? `${seriesRangeText(shoot)} · ` : ""}${timeRange(shoot.schedule)} · ${statusLabel(shoot.status)}${shoot.assignedTo?.name ? ` · Lead: ${shoot.assignedTo.name}` : ""}${resched ? ` · ${resched.tooltip}` : ""}${draggable ? " (drag to move)" : ""}`}
      >
        {StatusIcon && <StatusIcon className="sc-chip-status-icon" aria-hidden="true" />}
        <span className="sc-chip-label sc-chip-client">{client?.companyName || shootTitle(shoot)}</span>
        {dayLabel(shoot) && <span className="inline-flex items-center shrink-0 rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[0.625rem] font-bold text-indigo-600 dark:text-indigo-300" title="Multi-day shoot">{dayLabel(shoot)}</span>}
        {resched && (
          <span
            className="inline-flex items-center gap-1 shrink-0 rounded-full bg-pink-500/15 px-1.5 py-0.5 text-[0.625rem] font-bold text-pink-600 dark:text-pink-400"
            title={resched.tooltip}
          >
            <LuCalendarClock className="h-3 w-3 shrink-0" />
            <span>Rescheduled{resched.count > 1 ? ` ×${resched.count}` : ""}</span>
          </span>
        )}
        {!resched && shoot.rescheduleCount > 0 && (
          <span
            className="inline-flex items-center shrink-0 rounded-full px-1.5 py-0.5 text-[0.625rem] font-bold"
            style={{ color: statusTone(shoot.status), background: `color-mix(in srgb, ${statusTone(shoot.status)} 15%, transparent)` }}
            title={`Status: ${statusLabel(shoot.status)}`}
          >
            {statusLabel(shoot.status)}
          </span>
        )}
        {conflict && <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--s-warning)" }} />}
        {shoot.assignedTo?.name && <span className="sc-chip-lead-right">{shoot.assignedTo.name}</span>}
      </button>
    );
  }
  return (
    <button
      type="button"
      draggable={draggable}
      className={`sc-chip ${selCls} ${resched ? "is-rescheduled" : ""} ${isReshoot ? "is-reshoot" : ""} ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{ "--tone": statusTone(shoot.status) }}
      onDragStart={draggable ? (event) => onDragStart?.(event, shoot) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(shoot);
      }}
      title={`${shootTitle(shoot)} · ${clientName(shoot)} · ${timeRange(shoot.schedule)} · ${statusLabel(shoot.status)}${resched ? ` · ${resched.tooltip}` : ""}${draggable ? " (drag to move)" : ""}`}
    >
      <span className="sc-chip-label sc-chip-label-icon">
        {StatusIcon && <StatusIcon className="sc-chip-status-icon" aria-hidden="true" />}
        <span className="sc-truncate">{client?.companyName || shootTitle(shoot)}</span>
        {dayLabel(shoot) && (
          <span className="ml-auto inline-flex items-center shrink-0 rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[0.625rem] font-bold text-indigo-600 dark:text-indigo-300" title="Multi-day shoot">
            {dayLabel(shoot)}
          </span>
        )}
      </span>
      <span className="sc-chip-meta">
        <ShootTypeIcon shoot={shoot} />
        <span className="sc-chip-time">{fmtTime(shoot.schedule?.startTime).replace(":00", "")}</span>
        <span className="sc-chip-status">{statusLabel(shoot.status)}</span>
      </span>
      {seriesRangeText(shoot) && (
        <span className="sc-truncate text-[0.625rem] font-semibold text-indigo-600 dark:text-indigo-300" title="Start → End date">
          {seriesRangeText(shoot)}
        </span>
      )}
      {resched && (
        <span
          className="inline-flex items-center gap-1 text-[0.625rem] font-semibold text-pink-600 dark:text-pink-400 sc-truncate"
          title={resched.tooltip}
        >
          <LuCalendarClock className="h-3 w-3 shrink-0" />
          <span className="sc-truncate">
            Rescheduled{resched.count > 1 ? ` ×${resched.count}` : ""}
            {resched.prevDate ? ` · from ${resched.prevDate}` : ""}
          </span>
        </span>
      )}
      {(shoot.assignedTo?.name || conflict) && (
        <span className="sc-chip-foot">
          {shoot.assignedTo?.name ? (
            <span className="sc-chip-lead" title={`Lead cinematographer: ${shoot.assignedTo.name}`}>
              <LuVideo />
              <span className="sc-truncate">{shoot.assignedTo.name}</span>
            </span>
          ) : (
            <span />
          )}
          {conflict && <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--s-warning)" }} />}
        </span>
      )}
    </button>
  );
});

export const ShootCard = memo(function ShootCard({ shoot, onOpen, conflicts, today, showDate = false, showStatus = true, isDragging = false, dragProps }) {
  const TypeIcon = SHOOT_TYPE_ICONS[shoot.shootType] || SHOOT_TYPE_ICONS.DSLR;
  const client = clientOf(shoot);
  const team = teamOf(shoot).filter((member) => member.key !== "smm").map((member) => member.user);
  const muted = INACTIVE_STATUSES.includes(shoot.status);
  const day = shootKey(shoot);
  const rel = showDate ? relativeDay(day, today) : "";
  const selCls = useSelClass(shoot);

  return (
    <div
      role="button"
      tabIndex={0}
      className={`sc-shoot-card ${selCls} ${shoot.reshootOf ? "is-reshoot" : ""} ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{ "--tone": statusTone(shoot.status) }}
      data-shoot-id={shoot._id} onClick={() => onOpen(shoot)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(shoot);
        }
      }}
      {...dragProps}
    >
      <div className="flex items-center gap-2 min-w-0">
        <ClientMark client={client} size={1.75} />
        <span className="sc-truncate flex-1 text-[0.75rem] font-semibold sc-subtle">{clientName(shoot)}</span>
        {showStatus ? <StatusPill status={shoot.status} /> : <span className="sc-mono sc-muted">{shootCode(shoot)}</span>}
      </div>
      <p className="sc-strong sc-clamp-2 text-[0.875rem] font-bold leading-snug">{shootTitle(shoot)}</p>
      <div className="sc-meta-row">
        {showDate && (
          <span className="sc-meta font-semibold" style={{ color: rel === "Today" ? "var(--s-accent-text)" : undefined }}>
            {rel || fmtDate(day, { weekday: true, year: false })}
          </span>
        )}
        {seriesRangeText(shoot) && (
          <span className="sc-meta font-semibold text-indigo-600 dark:text-indigo-300" title="Start → End date">
            <LuCalendarClock />
            {seriesRangeText(shoot)}
          </span>
        )}
        <span className="sc-meta">
          <LuClock />
          {timeRange(shoot.schedule) || "Time not set"}
        </span>
        <span className="sc-meta">
          {shoot.pubShoot ? <LuBeer /> : <TypeIcon />}
          {shoot.pubShoot ? `Pub · ${shoot.shootType}` : shoot.shootType}
        </span>
        {shoot.location && (
          <span className="sc-meta min-w-0 max-w-full">
            <LuMapPin />
            <span className="sc-truncate">{shoot.location}</span>
          </span>
        )}
      </div>
      {(team.length > 0 || conflicts?.length || shoot.rescheduleCount > 0 || shoot.status === "Planning") && (
        <div className="sc-card-foot flex flex-wrap items-center justify-between gap-2">
          <ShootFlags shoot={shoot} conflicts={conflicts} today={today} compact />
          {team.length > 0 && <AvatarStack users={team} max={4} size={1.5} />}
        </div>
      )}
    </div>
  );
});
