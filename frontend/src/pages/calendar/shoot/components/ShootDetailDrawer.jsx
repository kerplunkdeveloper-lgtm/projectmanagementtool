import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  LuX,
  LuEllipsis,
  LuChevronDown,
  LuCalendarDays,
  LuClock,
  LuMapPin,
  LuExternalLink,
  LuFileText,
  LuPencil,
  LuCalendarClock,
  LuClipboardCheck,
  LuTrash2,
  LuCopy,
  LuBan,
  LuCirclePause,
  LuRepeat,
  LuUsers,
  LuListChecks,
  LuHistory,
  LuLayoutDashboard,
  LuUserCheck,
  LuUserX,
  LuTriangleAlert,
  LuInfo,
  LuFolderOpen,
  LuSend,
  LuLink,
  LuBadgeCheck,
  LuHourglass,
  LuShieldCheck,
  LuCheck,
} from "react-icons/lu";
import {
  ACTIVITY_FALLBACK,
  ACTIVITY_META,
  APPROVAL_TONES,
  AVAILABILITY_META,
  CONFIRMATION_TONES,
  CREW_ROLE_LABELS,
  EXCEPTION_STATUSES,
  PRIMARY_STATUSES,
  RESPONSE_TONES,
  SHOOT_TYPE_ICONS,
  TASK_STATUS_TONES,
  statusTone,
} from "../shootConfig";
import {
  apiError,
  clientName,
  clientOf,
  durationLabel,
  fmtDate,
  fmtDateTime,
  fmtTime,
  hasReport,
  idOf,
  isHttpUrl,
  isoToKey,
  memberIds,
  myResponse,
  personSubtitle,
  relativeDay,
  shootCode,
  shootKey,
  shootTitle,
  statusTargets,
  teamOf,
  timeAgo,
  timeRange,
  todayKey,
} from "../shootUtils";
import postImg from "../../../../assets/post.png";
import reelsImg from "../../../../assets/reels.png";
import storyImg from "../../../../assets/story.png";
import { shootApi } from "../shootApi";
import {
  Avatar,
  Banner,
  ClientMark,
  Drawer,
  EmptyState,
  Menu,
  Pill,
  Progress,
  Skeleton,
  Spinner,
  StatusPill,
  Tabs,
} from "./ui";

const REPORT_STATUSES = ["Confirmed", "Ready to Shoot", "In Progress", "Shoot Completed", "Post Production", "Reshoot Required"];

/* Shared bits ------------------------------------------------------------- */

function InfoCard({ icon: Icon, label, children, action }) {
  return (
    <div className="sc-panel p-3.5 flex flex-col gap-1.5 min-w-0">
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 sc-muted" />
        <span className="sc-info-label flex-1" style={{ margin: 0 }}>
          {label}
        </span>
        {action}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="sc-stat">
      <span className="sc-stat-label">{label}</span>
      <span className="sc-stat-value">{value}</span>
      {sub && <span className="sc-muted text-[0.6875rem]">{sub}</span>}
    </div>
  );
}

function LinkButton({ href, children, icon: Icon = LuExternalLink }) {
  if (!href) return null;
  return (
    <a className="sc-btn sc-btn-sm" href={href} target="_blank" rel="noreferrer">
      <Icon />
      {children}
    </a>
  );
}

/* Overview ---------------------------------------------------------------- */

function StatusStepper({ shoot, access, onStatus }) {
  const current = shoot.status;
  const currentIdx = PRIMARY_STATUSES.indexOf(current);
  const isException = EXCEPTION_STATUSES.includes(current);
  const targets = new Set(statusTargets(shoot, access));
  const tone = statusTone(current);

  return (
    <section className="sc-panel p-3.5 flex flex-col gap-3" aria-label="Shoot workflow progress">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="sc-section-title" style={{ margin: 0 }}>
          Workflow status
        </span>
        <div className="flex items-center gap-2">
          <StatusPill status={current} />
          {!isException && currentIdx >= 0 && (
            <span className="sc-muted text-[0.6875rem] font-semibold tabular-nums">
              Step {currentIdx + 1} of {PRIMARY_STATUSES.length}
            </span>
          )}
        </div>
      </div>

      {isException && (
        <div
          className="rounded-lg px-3 py-2 text-[0.75rem] flex items-center gap-2"
          style={{
            background: `color-mix(in srgb, ${tone} 10%, transparent)`,
            border: `1px solid color-mix(in srgb, ${tone} 28%, transparent)`,
            color: "var(--s-body)",
          }}
        >
          <span className="sc-dot" style={{ "--tone": tone }} />
          <span>
            This shoot is currently <strong>{current}</strong>
            {shoot.statusReason ? ` — ${shoot.statusReason}` : "."}
          </span>
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-8 gap-1 min-w-[38rem]">
          {PRIMARY_STATUSES.map((step, index) => {
            const isCurrent = step === current;
            const isDone = !isException && currentIdx > index;
            const canMove = targets.has(step) && !isCurrent;
            const stepTone = statusTone(step);
            const activeTone = isCurrent || isDone ? stepTone : "var(--s-border-strong)";

            return (
              <div key={step} className="relative flex flex-col items-center text-center gap-1.5 px-1">
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-3 right-1/2 w-full h-0.5 -translate-y-1/2"
                    style={{
                      background: isDone || isCurrent ? stepTone : "var(--s-border)",
                      opacity: isDone || isCurrent ? 0.65 : 1,
                    }}
                  />
                )}
                <button
                  type="button"
                  disabled={!canMove}
                  onClick={() => canMove && onStatus(shoot, step)}
                  title={canMove ? `Move status to ${step}` : step}
                  className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[0.6875rem] font-bold transition-transform disabled:cursor-default"
                  style={{
                    background: isDone || isCurrent ? activeTone : "var(--s-card)",
                    color: isDone || isCurrent ? "#ffffff" : "var(--s-muted)",
                    border: `2px solid ${activeTone}`,
                    boxShadow: isCurrent ? `0 0 0 3px color-mix(in srgb, ${stepTone} 22%, transparent)` : undefined,
                    cursor: canMove ? "pointer" : "default",
                  }}
                >
                  {isDone ? <LuCheck className="h-3.5 w-3.5" /> : index + 1}
                </button>
                <span
                  className={`text-[0.6875rem] leading-tight ${
                    isCurrent ? "sc-strong font-bold" : isDone ? "sc-body font-medium" : "sc-muted"
                  }`}
                >
                  {step}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function OverviewTab({ shoot, today, access, onUpdate, onStatus, onEdit, onReport, saving }) {
  const can = shoot._can || {};
  const day = shootKey(shoot);
  const rel = relativeDay(day, today);
  const report = hasReport(shoot) ? shoot.completionReport : null;
  const confirmation = shoot.clientConfirmation?.status || "Pending";
  const mapsHref =
    shoot.mapsLink || (shoot.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shoot.location)}` : "");
  const reportDue = !report && REPORT_STATUSES.slice(0, 3).includes(shoot.status) && day <= today;

  return (
    <div className="flex flex-col gap-5">
      <StatusStepper shoot={shoot} access={access} onStatus={onStatus} />
      {reportDue && (
        <Banner
          tone="#e11d48"
          icon={LuClipboardCheck}
          action={
            can.production ? (
              <button type="button" className="sc-btn sc-btn-sm sc-btn-primary" onClick={() => onReport(shoot)}>
                Submit
              </button>
            ) : null
          }
        >
          <strong>Completion report pending.</strong> The shoot can only be marked completed once the cinematographer submits it.
        </Banner>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <InfoCard icon={LuCalendarDays} label="When">
          <p className="sc-strong font-semibold text-[0.875rem]">{fmtDate(day, { weekday: true })}</p>
          <p className="sc-subtle text-[0.75rem]">
            {timeRange(shoot.schedule) || "Time not set"}
            {durationLabel(shoot.schedule) ? ` · ${durationLabel(shoot.schedule)}` : ""}
          </p>
          {shoot.schedule?.callTime && <p className="sc-subtle text-[0.75rem]">Crew call {fmtTime(shoot.schedule.callTime)}</p>}
          {rel && <span className="sc-agenda-rel">{rel}</span>}
        </InfoCard>
        <InfoCard icon={LuMapPin} label="Where">
          <p className="sc-strong font-semibold text-[0.875rem] break-words">{shoot.location || "Location not set"}</p>
          {mapsHref && (
            <a className="sc-link text-[0.75rem] inline-flex items-center gap-1" href={mapsHref} target="_blank" rel="noreferrer">
              {shoot.mapsLink ? "Open in Google Maps" : "Search on Google Maps"} <LuExternalLink className="h-3 w-3" />
            </a>
          )}
        </InfoCard>
        <InfoCard icon={LuBadgeCheck} label="Client confirmation">
          <div>
            <Pill tone={CONFIRMATION_TONES[confirmation]} dot large>
              {confirmation}
            </Pill>
          </div>
          {shoot.clientConfirmation?.updatedAt && (
            <p className="sc-muted text-[0.6875rem]">Updated {timeAgo(shoot.clientConfirmation.updatedAt)}</p>
          )}
          {can.edit && !["Cancelled", "Closed"].includes(shoot.status) && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {["Confirmed", "Pending", "Declined"]
                .filter((value) => value !== confirmation)
                .map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="sc-btn sc-btn-sm"
                    disabled={saving}
                    onClick={() => onUpdate({ clientConfirmation: value }, `Client confirmation set to ${value.toLowerCase()}`)}
                  >
                    {value === "Confirmed" ? "Mark confirmed" : value === "Pending" ? "Set pending" : "Declined"}
                  </button>
                ))}
            </div>
          )}
        </InfoCard>
      </div>

      <section className="flex flex-col gap-2.5">
        <p className="sc-section-title">Planned content</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label="Planned reels" value={shoot.plannedReels || 0} />
          <Stat label="Planned photos" value={shoot.plannedPhotos || 0} />
          <Stat
            label="Usable reels"
            value={report ? report.usableReelConcepts : "—"}
            sub={report ? `${report.capturedReelConcepts} captured` : "After the shoot"}
          />
          <Stat label="Usable photos" value={report ? report.usablePhotos : "—"} sub={report ? `${report.totalPhotos} captured` : "After the shoot"} />
        </div>
        {report && (shoot.plannedReels > 0 || shoot.plannedPhotos > 0) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
            {shoot.plannedReels > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="sc-subtle text-[0.6875rem] font-semibold">
                  Reels vs plan · {Math.round((report.usableReelConcepts / shoot.plannedReels) * 100)}%
                </span>
                <Progress value={(report.usableReelConcepts / shoot.plannedReels) * 100} />
              </div>
            )}
            {shoot.plannedPhotos > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="sc-subtle text-[0.6875rem] font-semibold">
                  Photos vs plan · {Math.round((report.usablePhotos / shoot.plannedPhotos) * 100)}%
                </span>
                <Progress value={(report.usablePhotos / shoot.plannedPhotos) * 100} />
              </div>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <p className="sc-section-title">Shoot brief</p>
        {shoot.briefLink ? (
          <div className="sc-panel p-3 flex items-center gap-3">
            <span className="sc-timeline-icon" style={{ "--tone": "#6366f1" }}>
              <LuFileText />
            </span>
            <span className="sc-truncate flex-1 text-[0.8125rem] sc-body">{shoot.briefLink}</span>
            <LinkButton href={shoot.briefLink}>Open</LinkButton>
          </div>
        ) : (
          <div className="sc-panel p-3 flex items-center gap-3">
            <span className="sc-subtle text-[0.8125rem] flex-1">No brief linked yet. Briefs are prepared outside Sorted.</span>
            {can.edit && (
              <button type="button" className="sc-btn sc-btn-sm" onClick={() => onEdit(shoot)}>
                <LuLink />
                Add link
              </button>
            )}
          </div>
        )}
      </section>

      {shoot.notes && (
        <section className="flex flex-col gap-2">
          <p className="sc-section-title">Notes</p>
          <p className="sc-body text-[0.8125rem] leading-relaxed whitespace-pre-line">{shoot.notes}</p>
        </section>
      )}

      {report && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <p className="sc-section-title flex-1">
              <LuClipboardCheck />
              Completion report
            </p>
            {can.production && !["Closed", "Cancelled"].includes(shoot.status) && (
              <button type="button" className="sc-btn sc-btn-sm" onClick={() => onReport(shoot)}>
                <LuPencil />
                Update
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Stat label="Actual time" value={`${fmtTime(report.actualStart)} – ${fmtTime(report.actualEnd)}`} />
            <Stat label="Reel concepts" value={`${report.usableReelConcepts}/${report.capturedReelConcepts}`} sub={`usable / captured · plan ${report.plannedReelConcepts}`} />
            <Stat label="Photos" value={`${report.usablePhotos}/${report.totalPhotos}`} sub="usable / captured" />
            <Stat label="Raw / B-roll clips" value={report.rawClips || 0} sub="not counted as reels" />
            <Stat label="Backup" value={report.backupConfirmed ? "Confirmed" : "Missing"} />
            <Stat label="Submitted" value={report.submittedBy?.name || "—"} sub={fmtDateTime(report.submittedAt)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={report.rawFootageLink} icon={LuFolderOpen}>
              Raw footage
            </LinkButton>
            <LinkButton href={report.photoFolderLink} icon={LuFolderOpen}>
              Photos folder
            </LinkButton>
          </div>
          {(report.missingShots || report.reshootRequired) && (
            <Banner tone={report.reshootRequired ? "#e11d48" : "#f59e0b"} icon={LuTriangleAlert}>
              {report.reshootRequired && (
                <p>
                  <strong>Reshoot required.</strong> {report.reshootReason}
                </p>
              )}
              {report.missingShots && (
                <p>
                  <strong>Missing shots:</strong> {report.missingShots}
                </p>
              )}
            </Banner>
          )}
          {report.notes && <p className="sc-body text-[0.8125rem] whitespace-pre-line">{report.notes}</p>}
        </section>
      )}

      {shoot.reshootOf && (
        <Banner tone="#e11d48" icon={LuRepeat}>
          Reshoot of <strong className="sc-mono">{shootCode(shoot.reshootOf)}</strong>
          {shoot.reshootOf.title ? ` — ${shoot.reshootOf.title}` : ""}
          {shoot.reshootOf.schedule?.shootDate ? ` (${fmtDate(isoToKey(shoot.reshootOf.schedule.shootDate))})` : ""}
        </Banner>
      )}

      <p className="sc-muted text-[0.6875rem]">
        Created by {shoot.createdBy?.name || "—"} {shoot.createdAt ? `· ${fmtDateTime(shoot.createdAt)}` : ""}
        {shoot.updatedBy?.name ? ` · last updated by ${shoot.updatedBy.name} ${timeAgo(shoot.updatedAt)}` : ""}
      </p>
    </div>
  );
}

/* Team -------------------------------------------------------------------- */

function TeamTab({ shoot, access, currentUserId, onRespond, onEdit, saving }) {
  const [availability, setAvailability] = useState(null);
  const [note, setNote] = useState("");
  const can = shoot._can || {};
  const members = teamOf(shoot);
  const ids = memberIds(shoot);
  const canCheck = Boolean(access?.readAll || access?.create || access?.updateAll);
  const key = canCheck && ids.length ? `${shoot._id}|${shootKey(shoot)}|${timeRange(shoot.schedule)}|${shoot.location || ""}|${ids.join(",")}` : "";

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    shootApi
      .availability({
        date: shootKey(shoot),
        callTime: shoot.schedule?.callTime,
        startTime: shoot.schedule?.startTime,
        endTime: shoot.schedule?.endTime,
        location: shoot.location || "",
        exclude: shoot._id,
        users: ids.join(","),
      })
      .then((data) => active && setAvailability({ key, data }))
      .catch(() => active && setAvailability({ key, data: null }));
    return () => {
      active = false;
    };
    // `key` captures every input of the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const data = availability?.key === key ? availability.data : null;
  const checking = Boolean(key) && availability?.key !== key;
  const mine = myResponse(shoot, currentUserId);

  return (
    <div className="flex flex-col gap-5">
      {can.respond && (
        <div className="sc-panel p-3.5 flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="sc-timeline-icon" style={{ "--tone": RESPONSE_TONES[mine] || "#94a3b8" }}>
              <LuUserCheck />
            </span>
            <div className="min-w-0 flex-1">
              <p className="sc-strong text-[0.8125rem] font-semibold">Your availability</p>
              <p className="sc-subtle text-[0.75rem]">
                {mine === "Pending" ? "Let the SMM and operations know if you can make it." : `You marked yourself ${String(mine).toLowerCase()}.`}
              </p>
            </div>
            <Pill tone={RESPONSE_TONES[mine]} dot>
              {mine}
            </Pill>
          </div>
          <input className="sc-input sc-input-sm" placeholder="Add a note (optional)" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="sc-btn sc-btn-sm sc-btn-primary" disabled={saving || mine === "Available"} onClick={() => onRespond("Available", note)}>
              <LuUserCheck />
              I'm available
            </button>
            <button type="button" className="sc-btn sc-btn-sm sc-btn-danger" disabled={saving || mine === "Unavailable"} onClick={() => onRespond("Unavailable", note)}>
              <LuUserX />
              Not available
            </button>
          </div>
        </div>
      )}

      <section className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <p className="sc-section-title flex-1">
            <LuUsers />
            Assigned team
          </p>
          {checking && <Spinner className="h-4 w-4 sc-muted" />}
          {can.edit && (
            <button type="button" className="sc-btn sc-btn-sm" onClick={() => onEdit(shoot)}>
              <LuPencil />
              Manage team
            </button>
          )}
        </div>
        {members.length === 0 ? (
          <div className="sc-card">
            <EmptyState compact icon={LuUsers} title="No team assigned" text="Assign the SMM, lead cinematographer and crew from Edit." />
          </div>
        ) : (
          <div className="sc-card sc-list overflow-hidden">
            {members.map((member) => {
              const entry = data?.users?.[idOf(member.user)];
              const meta = entry ? AVAILABILITY_META[entry.status] : null;
              const clashes = (entry?.conflicts || []).filter((item) => item.kind !== "same_day");
              return (
                <div key={member.key} className="sc-list-row items-start">
                  <Avatar user={member.user} size={2.125} statusTone={member.response ? RESPONSE_TONES[member.response] : undefined} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="sc-person-name">{member.user?.name || "Team member"}</span>
                      {idOf(member.user) === currentUserId && <span className="sc-tag">You</span>}
                    </div>
                    <p className="sc-person-sub">
                      {CREW_ROLE_LABELS[member.role] || member.role}
                      {personSubtitle(member.user) ? ` · ${personSubtitle(member.user)}` : ""}
                    </p>
                    {clashes.length > 0 && (
                      <ul className="mt-1.5 flex flex-col gap-0.5">
                        {clashes.map((item) => (
                          <li key={`${item.shootId}-${item.role}`} className="sc-warning">
                            <LuTriangleAlert />
                            {item.kind === "overlap" ? "Overlaps" : "Too close to"} {item.client || "another shoot"}
                            {item.startTime ? ` · ${[item.startTime, item.endTime].filter(Boolean).join(" – ")}` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {member.response && (
                      <Pill tone={RESPONSE_TONES[member.response]} dot>
                        {member.response === "Pending" ? "Not confirmed" : member.response}
                      </Pill>
                    )}
                    {meta && entry.status !== "free" && (
                      <Pill tone={meta.tone} title={meta.label}>
                        {meta.label}
                      </Pill>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {data?.travelBufferMinutes ? (
          <p className="sc-muted text-[0.6875rem] flex items-center gap-1">
            <LuInfo className="h-3 w-3" />
            Conflicts include a {data.travelBufferMinutes}-minute travel buffer between different locations.
          </p>
        ) : null}
      </section>
    </div>
  );
}

/* Client commitment cards (same mascots as the Content Calendar) ----------- */

const COMMITMENT_CARDS = [
  { key: "posts", label: "Posts", img: postImg, card: "bg-emerald-50/70 dark:bg-[#0c1a17] border-emerald-200/80 dark:border-emerald-800/60", count: "text-emerald-600 dark:text-emerald-400" },
  { key: "reels", label: "Reels", img: reelsImg, card: "bg-purple-50/70 dark:bg-[#150d24] border-purple-200/80 dark:border-purple-800/60", count: "text-purple-600 dark:text-purple-400" },
  { key: "story", label: "Stories", img: storyImg, card: "bg-amber-50/70 dark:bg-[#1a140b] border-amber-200/80 dark:border-amber-800/60", count: "text-amber-600 dark:text-amber-400" },
];

function CommitmentCards({ client }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="sc-section-title">Client commitment</p>
      <div className="grid grid-cols-3 gap-2.5">
        {COMMITMENT_CARDS.map((item) => (
          <div key={item.key} className={`group relative flex items-end justify-between gap-1 overflow-hidden rounded-3xl border p-3 min-h-[104px] ${item.card}`}>
            <div className="min-w-0 pb-1">
              <span className={`block text-2xl font-black leading-none ${item.count}`}>{Number(client?.[item.key]) || 0}</span>
              <span className="mt-1 block text-xs font-semibold sc-strong">{item.label}</span>
              <span className="block text-[0.6875rem] sc-subtle">committed</span>
            </div>
            <img src={item.img} alt={`${item.label} mascot`} className="h-[58px] w-auto -mr-1 -mb-1.5 shrink-0 object-contain select-none pointer-events-none drop-shadow-sm transition-transform duration-300 group-hover:scale-105" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* Deliverables ------------------------------------------------------------ */

function DeliverablesTab({ shoot, refreshToken }) {
  const [state, setState] = useState({ key: "", list: [], error: "" });
  const key = `${shoot._id}|${refreshToken}`;

  useEffect(() => {
    let active = true;
    shootApi
      .deliverables(shoot._id)
      .then((list) => active && setState({ key, list: list || [], error: "" }))
      .catch((error) => active && setState({ key, list: [], error: apiError(error, "Could not load deliverables") }));
    return () => {
      active = false;
    };
  }, [shoot._id, key]);

  const loading = state.key !== key && !state.list.length;
  const list = state.list;
  const done = list.filter((task) => task.status === "Completed").length;
  const overall = list.length ? Math.round(list.reduce((sum, task) => sum + (task.progress || 0), 0) / list.length) : 0;
  const today = todayKey();

  return (
    <div className="flex flex-col gap-4">
      <CommitmentCards client={shoot.client} />

      <div className="min-w-0">
        <p className="sc-section-title">
          <LuListChecks />
          Production deliverables
        </p>
        <p className="sc-help">Editing, QC and delivery tasks live in Sorted Tasks and update here automatically.</p>
      </div>

      {list.length > 0 && (
        <div className="sc-panel p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[0.75rem]">
            <span className="sc-strong font-semibold">
              {done} of {list.length} completed
            </span>
            <span className="sc-subtle">{overall}% overall</span>
          </div>
          <Progress value={overall} />
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : state.error ? (
        <Banner tone="#ef4444" icon={LuTriangleAlert}>
          {state.error}
        </Banner>
      ) : list.length === 0 ? (
        <div className="sc-card">
          <EmptyState compact icon={LuListChecks} title="No deliverables yet" text="Editing, QC and delivery tasks linked to this shoot will appear here." />
        </div>
      ) : (
        <div className="sc-card sc-list overflow-hidden">
          {list.map((task) => {
            const due = isoToKey(task.dueDate);
            const overdue = due && due < today && task.status !== "Completed";
            return (
              <div key={task._id} className="sc-list-row items-start flex-wrap sm:flex-nowrap">
                <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="sc-person-name">{task.title}</span>
                    <Pill tone={TASK_STATUS_TONES[task.status] || "#94a3b8"} dot>
                      {task.status}
                    </Pill>
                    <Pill tone={APPROVAL_TONES[task.approval] || "#94a3b8"} icon={task.approval === "Approved" ? LuShieldCheck : LuHourglass}>
                      {task.approval}
                    </Pill>
                  </div>
                  <div className="sc-meta-row">
                    <span className="sc-meta">
                      {task.assignedTo ? <Avatar user={task.assignedTo} size={1.25} /> : null}
                      {task.assignedTo?.name || "Unassigned"}
                    </span>
                    <span className="sc-meta" style={overdue ? { color: "var(--s-danger)", fontWeight: 600 } : undefined}>
                      <LuCalendarDays />
                      {due ? `${overdue ? "Overdue · " : "Due "}${fmtDate(due)}` : "No due date"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <Progress value={task.progress} tone={task.status === "Completed" ? "#10b981" : undefined} />
                    </div>
                    <span className="sc-subtle text-[0.6875rem] font-semibold w-9 text-right">{task.progress}%</span>
                  </div>
                </div>
                {task.assetLink && (
                  <a className="sc-btn sc-btn-sm" href={task.assetLink} target="_blank" rel="noreferrer">
                    <LuExternalLink />
                    Asset
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* Updates ----------------------------------------------------------------- */

function ChangeLine({ change }) {
  const from = change.from === null || change.from === undefined || change.from === "" ? null : String(change.from);
  const to = change.to === null || change.to === undefined || change.to === "" ? "—" : String(change.to);
  return (
    <span className="sc-change">
      <span className="sc-subtle font-semibold">{change.label || change.field}:</span>
      {from && <span className="sc-change-from">{from.length > 80 ? `${from.slice(0, 80)}…` : from}</span>}
      {from && <span className="sc-muted">→</span>}
      <span className="sc-change-to">{to.length > 80 ? `${to.slice(0, 80)}…` : to}</span>
    </span>
  );
}

function UpdatesTab({ shoot, refreshToken }) {
  const [state, setState] = useState({ key: "", list: [], error: "" });
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState({ url: "", label: "" });
  const [posting, setPosting] = useState(false);
  const key = `${shoot._id}|${refreshToken}|${reload}|${shoot.updatedAt || ""}`;

  useEffect(() => {
    let active = true;
    shootApi
      .activity(shoot._id)
      .then((list) => active && setState({ key, list: list || [], error: "" }))
      .catch((error) => active && setState({ key, list: [], error: apiError(error, "Could not load updates") }));
    return () => {
      active = false;
    };
  }, [shoot._id, key]);

  const loading = state.key !== key && !state.list.length;
  const history = shoot.rescheduleHistory || [];

  const post = async () => {
    const text = message.trim();
    const url = link.url.trim();
    if (!text && !url) return toast.error("Write an update or add a link");
    if (url && !isHttpUrl(url)) return toast.error("Links must start with https://");
    setPosting(true);
    try {
      await shootApi.addActivity(shoot._id, { message: text, link: url ? { url, label: link.label.trim() } : undefined });
      setMessage("");
      setLink({ url: "", label: "" });
      setLinkOpen(false);
      setReload((value) => value + 1);
    } catch (error) {
      toast.error(apiError(error, "Could not post the update"));
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="sc-card p-3 flex flex-col gap-2.5">
        <textarea
          className="sc-textarea"
          rows={2}
          value={message}
          maxLength={2000}
          placeholder="Share an update, decision or note with the team…"
          onChange={(event) => setMessage(event.target.value)}
          style={{ minHeight: "4rem" }}
        />
        {linkOpen && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input className="sc-input sc-input-sm sm:col-span-2" placeholder="https://…" inputMode="url" value={link.url} onChange={(event) => setLink((current) => ({ ...current, url: event.target.value }))} />
            <input className="sc-input sc-input-sm" placeholder="Label (optional)" value={link.label} maxLength={120} onChange={(event) => setLink((current) => ({ ...current, label: event.target.value }))} />
          </div>
        )}
        <div className="flex items-center gap-2">
          <button type="button" className={`sc-btn sc-btn-sm ${linkOpen ? "sc-btn-soft" : "sc-btn-ghost"}`} onClick={() => setLinkOpen((value) => !value)}>
            <LuLink />
            {linkOpen ? "Remove link" : "Attach link"}
          </button>
          <button type="button" className="sc-btn sc-btn-sm sc-btn-primary ml-auto" onClick={post} disabled={posting}>
            {posting ? <Spinner /> : <LuSend />}
            Post update
          </button>
        </div>
      </div>

      {history.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <p className="sc-section-title">
            <LuCalendarClock />
            Rescheduling history
            <span className="sc-tab-count">{history.length}</span>
          </p>
          <div className="sc-card sc-list overflow-hidden">
            {[...history].reverse().map((entry, index) => (
              <div key={entry._id || index} className="sc-list-row items-start flex-col gap-1.5" style={{ alignItems: "stretch" }}>
                <div className="flex flex-wrap items-center gap-2 text-[0.75rem]">
                  <span className="sc-change-from">
                    {fmtDate(isoToKey(entry.previous?.shootDate), { weekday: true })} {fmtTime(entry.previous?.startTime)}
                  </span>
                  <span className="sc-muted">→</span>
                  <span className="sc-change-to">
                    {fmtDate(isoToKey(entry.revised?.shootDate), { weekday: true })} {fmtTime(entry.revised?.startTime)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone="#f97316">{entry.reasonCategory}</Pill>
                  <Pill tone={entry.requestedBy === "Client" ? "#0ea5e9" : "#64748b"}>Requested by {entry.requestedBy?.toLowerCase()}</Pill>
                  <Pill tone={CONFIRMATION_TONES[entry.clientReconfirmation] || "#94a3b8"} dot>
                    Client {entry.clientReconfirmation?.toLowerCase()}
                  </Pill>
                </div>
                {entry.reason && <p className="sc-body text-[0.75rem]">{entry.reason}</p>}
                <p className="sc-muted text-[0.6875rem]">
                  {entry.updatedBy?.name || "—"} · {fmtDateTime(entry.at)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <p className="sc-section-title">
          <LuHistory />
          Activity
        </p>
        {loading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 flex flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : state.error ? (
          <Banner tone="#ef4444" icon={LuTriangleAlert}>
            {state.error}
          </Banner>
        ) : (
          <div className="sc-timeline">
            {state.list.map((entry) => {
              const meta = ACTIVITY_META[entry.type] || ACTIVITY_FALLBACK;
              const Icon = meta.icon;
              return (
                <div key={entry._id} className="sc-timeline-item">
                  <span className="sc-timeline-icon" style={{ "--tone": meta.tone }}>
                    <Icon />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[0.8125rem] sc-body leading-snug">
                      <span className="sc-strong font-semibold">{entry.actor?.name || "System"}</span>{" "}
                      <span className="sc-subtle">· {meta.label}</span>
                    </p>
                    {entry.message && <p className="text-[0.8125rem] sc-body mt-0.5 whitespace-pre-line break-words">{entry.message}</p>}
                    {(entry.changes || []).filter((change) => change.field !== "clientConfirmation" || change.from).map((change, index) => (
                      <div key={index}>
                        <ChangeLine change={change} />
                      </div>
                    ))}
                    {entry.link?.url && (
                      <a className="sc-link text-[0.75rem] inline-flex items-center gap-1 mt-1" href={entry.link.url} target="_blank" rel="noreferrer">
                        <LuExternalLink className="h-3 w-3" />
                        {entry.link.label || entry.link.url}
                      </a>
                    )}
                    <p className="sc-muted text-[0.6875rem] mt-1" title={fmtDateTime(entry.createdAt)}>
                      {timeAgo(entry.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* Drawer ------------------------------------------------------------------ */

export function ShootDetailDrawer({
  shoot: initialShoot,
  access,
  currentUserId,
  refreshToken,
  initialTab = "overview",
  onClose,
  onEdit,
  onReschedule,
  onReport,
  onStatus,
  onDelete,
  onReshoot,
  onUpdated,
}) {
  const [shoot, setShoot] = useState(initialShoot);
  const [tab, setTab] = useState(initialTab);
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const menuRef = useRef(null);
  const statusRef = useRef(null);
  const id = initialShoot._id;

  // Keep in sync with the list (socket refreshes) and re-fetch the full record.
  const [syncedFrom, setSyncedFrom] = useState(initialShoot);
  if (syncedFrom !== initialShoot) {
    setSyncedFrom(initialShoot);
    setShoot(initialShoot);
  }

  useEffect(() => {
    let active = true;
    shootApi
      .get(id)
      .then((fresh) => {
        if (!active || !fresh) return;
        setShoot(fresh);
        setLoadError("");
      })
      .catch((error) => active && setLoadError(apiError(error, "Could not refresh this shoot")));
    return () => {
      active = false;
    };
  }, [id, refreshToken]);

  const today = todayKey();
  const can = shoot._can || {};
  const targets = statusTargets(shoot, access);
  const report = hasReport(shoot);
  const client = clientOf(shoot);
  const mine = myResponse(shoot, currentUserId);

  const applyUpdate = async (payload, message) => {
    setSaving(true);
    try {
      const updated = await shootApi.update(shoot._id, payload);
      setShoot(updated);
      onUpdated?.(updated);
      if (message) toast.success(message);
    } catch (error) {
      toast.error(apiError(error, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const respond = async (response, note) => {
    setSaving(true);
    try {
      const updated = await shootApi.respond(shoot._id, response, note);
      setShoot(updated);
      onUpdated?.(updated);
      toast.success(response === "Available" ? "Marked available" : "Marked unavailable — the SMM has been notified");
    } catch (error) {
      toast.error(apiError(error, "Could not save your response"));
    } finally {
      setSaving(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(shootCode(shoot));
      toast.success(`${shootCode(shoot)} copied`);
    } catch {
      toast.error("Could not copy");
    }
  };

  const copyCallSheet = async () => {
    const day = shootKey(shoot);
    const when = [day ? fmtDate(day, { weekday: true }) : "", timeRange(shoot.schedule?.startTime, shoot.schedule?.endTime)].filter(Boolean).join(" · ");
    const team = teamOf(shoot)
      .map((member) => `• ${member.user?.name || "Unnamed"} (${CREW_ROLE_LABELS[member.role] || member.role})`)
      .join("\n");
    const lines = [
      `${shootCode(shoot)} — ${clientName(shoot)}`,
      shootTitle(shoot),
      `Status: ${shoot.status}${shoot.shootType ? ` · ${shoot.pubShoot ? "Pub shoot " : ""}${shoot.shootType}` : ""}`,
      when && `When: ${when}`,
      shoot.location && `Location: ${shoot.location}`,
      shoot.locationMapUrl && `Map: ${shoot.locationMapUrl}`,
      team && `\nCrew:\n${team}`,
      shoot.briefLink && `\nBrief: ${shoot.briefLink}`,
      shoot.notes && `\nNotes: ${shoot.notes}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Call sheet copied");
    } catch {
      toast.error("Could not copy call sheet");
    }
  };

  const canReschedule = can.edit && !["Shoot Completed", "Post Production", "Delivered", "Closed", "Cancelled"].includes(shoot.status);
  const reportAvailable = can.production && REPORT_STATUSES.includes(shoot.status) && !["Closed", "Cancelled"].includes(shoot.status);
  const menuItems = [
    can.edit && { label: "Edit details", icon: LuPencil, onClick: () => onEdit(shoot) },
    canReschedule && { label: "Reschedule", icon: LuCalendarClock, onClick: () => onReschedule(shoot) },
    reportAvailable && { label: report ? "Update completion report" : "Submit completion report", icon: LuClipboardCheck, onClick: () => onReport(shoot) },
    access?.create && ["Reshoot Required", "Shoot Completed", "Post Production"].includes(shoot.status) && {
      label: "Schedule reshoot",
      icon: LuRepeat,
      onClick: () => onReshoot(shoot),
    },
    { label: "Copy call sheet", icon: LuFileText, onClick: copyCallSheet },
    { label: "Copy shoot ID", icon: LuCopy, onClick: copyCode },
    (targets.includes("Postponed") || targets.includes("Cancelled")) && { type: "divider" },
    targets.includes("Postponed") && { label: "Postpone shoot", icon: LuCirclePause, onClick: () => onStatus(shoot, "Postponed") },
    targets.includes("Cancelled") && { label: "Cancel shoot", icon: LuBan, danger: true, onClick: () => onStatus(shoot, "Cancelled") },
    can.delete && { type: "divider" },
    can.delete && { label: "Delete shoot", icon: LuTrash2, danger: true, onClick: () => onDelete(shoot) },
  ].filter(Boolean);

  // Primary call to action depends on where the shoot is in the workflow.
  let primary = null;
  if (can.respond && mine === "Pending") {
    primary = (
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => setTab("team")}>
        <LuUserCheck />
        Confirm availability
      </button>
    );
  } else if (reportAvailable && !report && ["Ready to Shoot", "In Progress"].includes(shoot.status)) {
    primary = (
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => onReport(shoot)}>
        <LuClipboardCheck />
        Completion report
      </button>
    );
  } else if (can.edit && shoot.status === "Planning" && shoot.clientConfirmation?.status !== "Confirmed") {
    primary = (
      <button
        type="button"
        className="sc-btn sc-btn-primary sc-btn-sm"
        disabled={saving}
        onClick={() => applyUpdate({ clientConfirmation: "Confirmed" }, "Client confirmation recorded")}
      >
        <LuBadgeCheck />
        Client confirmed
      </button>
    );
  } else if (targets.includes("Ready to Shoot") && shoot.status === "Confirmed") {
    primary = (
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => onStatus(shoot, "Ready to Shoot")}>
        Mark ready to shoot
      </button>
    );
  } else if (targets.includes("In Progress") && shoot.status === "Ready to Shoot") {
    primary = (
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => onStatus(shoot, "In Progress")}>
        Start shoot
      </button>
    );
  }

  const tabs = [
    { key: "overview", label: "Overview", icon: LuLayoutDashboard },
    { key: "team", label: "Team", icon: LuUsers, count: teamOf(shoot).length || null },
    { key: "deliverables", label: "Deliverables", icon: LuListChecks },
    { key: "updates", label: "Updates", icon: LuHistory },
  ];

  return (
    <Drawer open onClose={onClose} width="46rem" label={`Shoot ${shootCode(shoot)}`}>
      <div className="sc-drawer-head flex-col gap-3" style={{ paddingBottom: 0, borderBottom: 0 }}>
        <div className="flex w-full items-center gap-2.5">
          <ClientMark client={client} size={2} />
          <div className="min-w-0 flex-1">
            <p className="sc-strong text-[0.8125rem] font-semibold sc-truncate">{clientName(shoot)}</p>
            <p className="sc-muted sc-mono">{shootCode(shoot)}</p>
          </div>
          <button ref={menuRef} type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={() => setMenuOpen((value) => !value)} aria-label="More actions">
            <LuEllipsis />
          </button>
          <Menu anchorRef={menuRef} open={menuOpen} onClose={() => setMenuOpen(false)} items={menuItems} />
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={onClose} aria-label="Close">
            <LuX />
          </button>
        </div>
        <h2 className="sc-overlay-title w-full" style={{ fontSize: "1.25rem" }}>
          {shootTitle(shoot)}
        </h2>
        <div className="flex w-full flex-wrap items-center gap-2">
          {targets.length > 0 ? (
            <>
              <button
                ref={statusRef}
                type="button"
                className="sc-pill sc-pill-lg"
                style={{ "--tone": statusTone(shoot.status), cursor: "pointer" }}
                onClick={() => setStatusOpen((value) => !value)}
                aria-label="Change status"
              >
                <span className="sc-dot" style={{ "--tone": statusTone(shoot.status) }} />
                {shoot.status}
                <LuChevronDown />
              </button>
              <Menu
                anchorRef={statusRef}
                open={statusOpen}
                onClose={() => setStatusOpen(false)}
                align="start"
                items={[
                  { type: "label", label: "Move to" },
                  ...targets.map((target) => ({
                    key: target,
                    label: target,
                    tone: statusTone(target),
                    hint: target === "Shoot Completed" && !report ? "Report" : undefined,
                    onClick: () => onStatus(shoot, target),
                  })),
                ]}
              />
            </>
          ) : (
            <StatusPill status={shoot.status} large />
          )}
          <span className="sc-tag">
            <LuCalendarDays />
            {fmtDate(shootKey(shoot), { weekday: true, year: false })}
          </span>
          {timeRange(shoot.schedule) && (
            <span className="sc-tag">
              <LuClock />
              {timeRange(shoot.schedule)}
            </span>
          )}
          {shoot.shootType && (
            <span className="sc-tag">
              {SHOOT_TYPE_ICONS[shoot.shootType] ? (() => { const Icon = SHOOT_TYPE_ICONS[shoot.shootType]; return <Icon />; })() : null}
              {shoot.pubShoot ? `Pub shoot · ${shoot.shootType === "Phone Shoot" ? "Mobile" : shoot.shootType}` : shoot.shootType}
            </span>
          )}
          {shoot.rescheduleCount > 0 && (
            <Pill tone="#f97316" icon={LuCalendarClock}>
              Rescheduled ×{shoot.rescheduleCount}
            </Pill>
          )}
        </div>
        {(primary || canReschedule || can.edit) && (
          <div className="flex w-full flex-wrap items-center gap-2">
            {primary}
            {can.edit && (
              <button type="button" className="sc-btn sc-btn-sm" onClick={() => onEdit(shoot)}>
                <LuPencil />
                Edit
              </button>
            )}
            {canReschedule && (
              <button type="button" className="sc-btn sc-btn-sm" onClick={() => onReschedule(shoot)}>
                <LuCalendarClock />
                Reschedule
              </button>
            )}
            {saving && <Spinner className="h-4 w-4 sc-muted" />}
          </div>
        )}
        <div className="w-full -mx-4 px-4 sm:-mx-6 sm:px-6" style={{ width: "auto", alignSelf: "stretch" }}>
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
        </div>
      </div>
      <div className="sc-drawer-body">
        {loadError && (
          <div className="mb-4">
            <Banner tone="#f59e0b" icon={LuTriangleAlert}>
              {loadError}
            </Banner>
          </div>
        )}
        {tab === "overview" && (
          <OverviewTab shoot={shoot} today={today} access={access} onUpdate={applyUpdate} onStatus={onStatus} onEdit={onEdit} onReport={onReport} saving={saving} />
        )}
        {tab === "team" && (
          <TeamTab shoot={shoot} access={access} currentUserId={currentUserId} onRespond={respond} onEdit={onEdit} saving={saving} />
        )}
        {tab === "deliverables" && <DeliverablesTab shoot={shoot} refreshToken={refreshToken} />}
        {tab === "updates" && <UpdatesTab shoot={shoot} refreshToken={refreshToken} />}
      </div>
    </Drawer>
  );
}
