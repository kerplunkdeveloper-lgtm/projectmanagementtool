import { memo, useContext } from "react";
import { ChipDensityContext } from "./chipDensity";
import { LuVideo, LuClock, LuMapPin, LuTriangleAlert, LuCalendarClock, LuHourglass, LuClipboardCheck, LuBeer } from "react-icons/lu";
import { SHOOT_TYPE_ICONS, STATUS_ICONS, statusTone, INACTIVE_STATUSES } from "../shootConfig";
import {
  clientName,
  clientOf,
  fmtDate,
  fmtTime,
  hasReport,
  shootCode,
  shootKey,
  shootTitle,
  teamOf,
  timeRange,
  relativeDay,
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
  if (shoot.rescheduleCount > 0) {
    flags.push(
      <Pill key="resched" tone="#f97316" icon={LuCalendarClock} title={`Rescheduled ${shoot.rescheduleCount} time(s)`}>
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

// Month-cell chip
export const ShootChip = memo(function ShootChip({ shoot, onOpen, conflict, draggable = false, isDragging = false, onDragStart, onDragEnd }) {
  const muted = INACTIVE_STATUSES.includes(shoot.status);
  const client = clientOf(shoot);
  const detailed = useContext(ChipDensityContext) === "detailed";
  const StatusIcon = STATUS_ICONS[shoot.status];
  if (!detailed) {
    return (
      <button
        type="button"
        draggable={draggable}
        className={`sc-chip is-compact ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
        style={{ "--tone": statusTone(shoot.status) }}
        onDragStart={draggable ? (event) => onDragStart?.(event, shoot) : undefined}
        onDragEnd={draggable ? onDragEnd : undefined}
        onClick={(event) => {
          event.stopPropagation();
          onOpen(shoot);
        }}
        title={`${shootTitle(shoot)} · ${clientName(shoot)} · ${timeRange(shoot.schedule)} · ${shoot.status}${shoot.assignedTo?.name ? ` · Lead: ${shoot.assignedTo.name}` : ""}${draggable ? " (drag to move)" : ""}`}
      >
        {StatusIcon && <StatusIcon className="sc-chip-status-icon" aria-hidden="true" />}
        <span className="sc-chip-label sc-chip-client">{client?.companyName || shootTitle(shoot)}</span>
        {conflict && <LuTriangleAlert className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--s-warning)" }} />}
        {shoot.assignedTo?.name && <span className="sc-chip-lead-right">{shoot.assignedTo.name}</span>}
      </button>
    );
  }
  return (
    <button
      type="button"
      draggable={draggable}
      className={`sc-chip ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{ "--tone": statusTone(shoot.status) }}
      onDragStart={draggable ? (event) => onDragStart?.(event, shoot) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(shoot);
      }}
      title={`${shootTitle(shoot)} · ${clientName(shoot)} · ${timeRange(shoot.schedule)} · ${shoot.status}${draggable ? " (drag to move)" : ""}`}
    >
      <span className="sc-chip-label sc-chip-label-icon">
        {StatusIcon && <StatusIcon className="sc-chip-status-icon" aria-hidden="true" />}
        {client?.companyName || shootTitle(shoot)}
      </span>
      <span className="sc-chip-meta">
        <ShootTypeIcon shoot={shoot} />
        <span className="sc-chip-time">{fmtTime(shoot.schedule?.startTime).replace(":00", "")}</span>
        <span className="sc-chip-status">{shoot.status}</span>
      </span>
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

  return (
    <div
      role="button"
      tabIndex={0}
      className={`sc-shoot-card ${muted ? "is-muted" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{ "--tone": statusTone(shoot.status) }}
      onClick={() => onOpen(shoot)}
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
