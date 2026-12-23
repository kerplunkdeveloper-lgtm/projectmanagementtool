import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { QRCodeSVG } from "qrcode.react";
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
  LuCheck,
  LuBeer,
  LuPlus,
  LuZap,
  LuImage,
  LuImages,
  LuFilm,
  LuQrCode,
} from "react-icons/lu";
import {
  ACTIVITY_FALLBACK,
  ACTIVITY_META,
  AVAILABILITY_META,
  CONFIRMATION_TONES,
  CREW_ROLE_LABELS,
  EXCEPTION_STATUSES,
  PRIMARY_STATUSES,
  RESPONSE_TONES,
  SHOOT_TYPE_ICONS,
  statusTone,
  statusLabel,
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
  addDays,
  isoToKey,
  memberIds,
  myResponse,
  personSubtitle,
  relativeDay,
  seriesRange,
  shootCode,
  shootKey,
  shootTitle,
  statusTargets,
  predictStatus,
  teamOf,
  timeAgo,
  timeRange,
  todayKey,
} from "../shootUtils";
import { shootApi } from "../shootApi";
import {
  Avatar,
  Banner,
  ClientMark,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Menu,
  Pill,
  Skeleton,
  Spinner,
  StatusPill,
  Tabs,
} from "./ui";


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
                      transition: "background-color .5s ease, opacity .5s ease",
                    }}
                  />
                )}
                <button
                  type="button"
                  disabled={!canMove}
                  onClick={() => canMove && onStatus(shoot, step)}
                  title={canMove ? `Move status to ${statusLabel(step)}` : statusLabel(step)}
                  className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[0.6875rem] font-bold disabled:cursor-default"
                  style={{
                    background: isDone || isCurrent ? activeTone : "var(--s-card)",
                    color: isDone || isCurrent ? "#ffffff" : "var(--s-muted)",
                    border: `2px solid ${activeTone}`,
                    boxShadow: isCurrent ? `0 0 0 3px color-mix(in srgb, ${stepTone} 22%, transparent)` : "0 0 0 0 transparent",
                    transform: isCurrent ? "scale(1.12)" : "scale(1)",
                    transition: "background-color .4s ease, border-color .4s ease, color .3s ease, box-shadow .4s ease, transform .35s cubic-bezier(.34,1.56,.64,1)",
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
                  {statusLabel(step)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function OverviewTab({ shoot, today, access, onUpdate, onStatus, onEdit, onReport, onOpenShoot, saving }) {
  const can = shoot._can || {};
  const day = shootKey(shoot);
  const rel = relativeDay(day, today);
  const report = hasReport(shoot) ? shoot.completionReport : null;
  const confirmation = shoot.clientConfirmation?.status || "Pending";
  const mapsHref =
    shoot.mapsLink || (shoot.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shoot.location)}` : "");

  return (
    <div className="flex flex-col gap-5">
      <StatusStepper shoot={shoot} access={access} onStatus={onStatus} />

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
                    onClick={() => {
                      onUpdate({ clientConfirmation: value }, `Client confirmation set to ${value.toLowerCase()}`);
                    }}
                  >
                    {value === "Confirmed" ? "Mark confirmed" : value === "Pending" ? "Set pending" : "Declined"}
                  </button>
                ))}
            </div>
          )}
        </InfoCard>
      </div>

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

      {Number(shoot.dayNumber) > 0 && (
        <section className="sc-card p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.8125rem] font-bold sc-strong">
              Multi-day shoot · {shoot.seriesTotal || shoot.series?.length || ""} days{seriesRange(shoot) ? ` · ${seriesRange(shoot).start ? fmtDate(seriesRange(shoot).start, { year: false }) : ""} → ${fmtDate(seriesRange(shoot).end, { year: false })}` : ""}
            </p>
          </div>
          {Array.isArray(shoot.series) && shoot.series.length > 0 && (() => {
            const counts = new Map();
            shoot.series.forEach((day) => counts.set(day.status, (counts.get(day.status) || 0) + 1));
            return (
              <div className="flex flex-wrap items-center gap-2">
                {[...counts.entries()].map(([status, count]) => (
                  <span key={status} className="inline-flex items-center gap-1.5">
                    <StatusPill status={status} />
                    {counts.size > 1 && <span className="text-[0.75rem] font-semibold sc-subtle">{count}/{shoot.series.length} days</span>}
                  </span>
                ))}
                {counts.size === 1 && <span className="text-[0.75rem] font-semibold sc-subtle">All {shoot.series.length} days</span>}
              </div>
            );
          })()}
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

/* Manual task lists: Commitment / Non-commitment ---------------------------- */

const TASK_TABS = [
  { key: "commitmentTasks", label: "Commitment", icon: LuClipboardCheck, placeholder: "Paste or type the commitment points — one per line" },
  { key: "nonCommitmentTasks", label: "Non-commitment", icon: LuListChecks, placeholder: "Paste or type the non-commitment tasks — one per line" },
];

const defaultPostRow = () => ({
  title: "",
  postType: "Photos",
  count: 1,
  carouselPhotos: [{ label: "" }, { label: "" }],
  done: false,
  doneAt: null,
});

const normalizeCommitment = (shoot) => {
  const raw = shoot?.commitmentDeliverables || {};
  const rawPosts = Array.isArray(raw.posts) && raw.posts.length > 0 ? raw.posts : [defaultPostRow()];
  const posts = rawPosts.map((p) => ({
    title: p?.title || "",
    postType: p?.postType === "Carousel" ? "Carousel" : "Photos",
    count: Number.isFinite(Number(p?.count)) ? Math.max(0, Number(p.count)) : 1,
    carouselPhotos:
      Array.isArray(p?.carouselPhotos) && p.carouselPhotos.length > 0
        ? p.carouselPhotos.map((ph) => ({ label: ph?.label || "" }))
        : [{ label: "" }, { label: "" }],
    done: Boolean(p?.done),
    doneAt: p?.doneAt || null,
  }));
  const rawReels = raw.reels || {};
  const reelsCount =
    rawReels.count !== undefined && rawReels.count !== null
      ? Math.max(0, Number(rawReels.count) || 0)
      : Math.max(0, Number(shoot?.plannedReels) || 0);
  return {
    posts,
    reels: {
      title: rawReels.title || "",
      count: reelsCount,
      done: Boolean(rawReels.done),
      doneAt: rawReels.doneAt || null,
    },
  };
};

function CommitmentTable({ shoot, canEdit, onSaved }) {
  const [data, setData] = useState(() => normalizeCommitment(shoot));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setData(normalizeCommitment(shoot));
  }, [shoot?.commitmentDeliverables]);

  const commitmentUrl = typeof window !== "undefined" ? `${window.location.origin}/shoot-commitment/${shoot._id}` : `/shoot-commitment/${shoot._id}`;
  const updatedAt = shoot?.commitmentDeliverables?.updatedAt;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(commitmentUrl);
      toast.success("Commitment form link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const persist = async (next) => {
    const previous = data;
    setData(next);
    setSaving(true);
    try {
      const updated = await shootApi.saveTaskLists(shoot._id, { commitmentDeliverables: next });
      if (updated?.commitmentDeliverables) {
        setData(normalizeCommitment(updated));
      }
      onSaved?.(updated);
    } catch (error) {
      setData(previous);
      toast.error(apiError(error, "Could not save commitment deliverables"));
    } finally {
      setSaving(false);
    }
  };

  const updatePost = (idx, patch, saveNow = false) => {
    const next = {
      ...data,
      posts: data.posts.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    };
    if (saveNow) persist(next);
    else setData(next);
  };

  const addPostRow = () => {
    persist({ ...data, posts: [...data.posts, defaultPostRow()] });
  };

  const removePostRow = (idx) => {
    if (data.posts.length <= 1) return;
    persist({ ...data, posts: data.posts.filter((_, i) => i !== idx) });
  };

  const addCarouselPhoto = (postIdx) => {
    const post = data.posts[postIdx];
    const nextPhotos = [...post.carouselPhotos, { label: "" }];
    updatePost(postIdx, { carouselPhotos: nextPhotos }, true);
  };

  const updateCarouselPhotoLabel = (postIdx, photoIdx, label) => {
    const post = data.posts[postIdx];
    const nextPhotos = post.carouselPhotos.map((ph, i) => (i === photoIdx ? { ...ph, label } : ph));
    updatePost(postIdx, { carouselPhotos: nextPhotos }, false);
  };

  const removeCarouselPhoto = (postIdx, photoIdx) => {
    const post = data.posts[postIdx];
    if (post.carouselPhotos.length <= 1) return;
    const nextPhotos = post.carouselPhotos.filter((_, i) => i !== photoIdx);
    updatePost(postIdx, { carouselPhotos: nextPhotos }, true);
  };

  const togglePostDone = (idx) => {
    const post = data.posts[idx];
    const nextDone = !post.done;
    updatePost(idx, { done: nextDone, doneAt: nextDone ? new Date().toISOString() : null }, true);
  };

  const toggleReelsDone = () => {
    const nextDone = !data.reels.done;
    persist({
      ...data,
      reels: { ...data.reels, done: nextDone, doneAt: nextDone ? new Date().toISOString() : null },
    });
  };

  const totalCount = data.posts.length + 1;
  const doneCount = data.posts.filter((p) => p.done).length + (data.reels.done ? 1 : 0);

  const photoPosts = data.posts.filter((p) => p.postType === "Photos");
  const carouselPosts = data.posts.filter((p) => p.postType === "Carousel");
  const photosTotal = photoPosts.reduce((sum, p) => sum + (Number(p.count) || 0), 0);
  const photosDone = photoPosts.filter((p) => p.done).reduce((sum, p) => sum + (Number(p.count) || 0), 0);
  const carouselTotal = carouselPosts.length;
  const carouselDone = carouselPosts.filter((p) => p.done).length;
  const carouselPhotosTotal = carouselPosts.reduce((sum, p) => sum + (p.carouselPhotos?.length || 0), 0);
  const carouselPhotosDone = carouselPosts.filter((p) => p.done).reduce((sum, p) => sum + (p.carouselPhotos?.length || 0), 0);
  const reelsTotal = Number(data.reels.count) || 0;
  const reelsDone = data.reels.done ? reelsTotal : 0;

  return (
    <div className="flex flex-col gap-2.5">
    <div className="sc-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[0.75rem]">
        <div className="flex items-center gap-2">
          <span className="sc-strong font-semibold">
            {doneCount} of {totalCount} completed
          </span>
          <span className="sc-subtle">({Math.round((doneCount / totalCount) * 100)}%)</span>
          {saving && <span className="sc-muted text-[0.6875rem]">Saving…</span>}
        </div>
        {canEdit && (
          <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={addPostRow} disabled={saving}>
            <LuPlus />
            Add Post
          </button>
        )}
      </div>

      <div className="overflow-x-auto border-t" style={{ borderColor: "var(--s-border)" }}>
        <table className="w-full border-collapse text-left text-[0.8125rem]">
          <thead>
            <tr className="border-b text-[0.6875rem] font-semibold uppercase tracking-wider sc-subtle" style={{ borderColor: "var(--s-border)" }}>
              <th className="px-3.5 py-2">Deliverable</th>
              <th className="px-3.5 py-2">Details / Count</th>
              <th className="px-3.5 py-2">Status</th>
              {canEdit && <th className="w-10 px-2 py-2" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--s-border)" }}>
            {data.posts.map((post, idx) => (
              <tr key={idx} className="align-top" style={{ borderColor: "var(--s-border)" }}>
                <td className="px-3.5 py-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="sc-strong font-semibold text-[0.8125rem]">
                      {data.posts.length > 1 ? `Post ${idx + 1}` : "Post"}
                    </span>
                    <input
                      type="text"
                      className="sc-input sc-input-sm w-full min-w-[120px]"
                      placeholder="Post title…"
                      maxLength={200}
                      value={post.title}
                      disabled={!canEdit}
                      aria-label={`${data.posts.length > 1 ? `Post ${idx + 1}` : "Post"} title`}
                      onChange={(e) => updatePost(idx, { title: e.target.value }, false)}
                      onBlur={() => persist(data)}
                    />
                    <div className="sc-seg sc-seg-xs w-fit" role="group" aria-label="Post type">
                      <button
                        type="button"
                        className={`sc-seg-btn ${post.postType === "Photos" ? "is-active" : ""}`}
                        disabled={!canEdit || saving}
                        onClick={() => post.postType !== "Photos" && updatePost(idx, { postType: "Photos" }, true)}
                      >
                        <LuImage />
                        Photos
                      </button>
                      <button
                        type="button"
                        className={`sc-seg-btn ${post.postType === "Carousel" ? "is-active" : ""}`}
                        disabled={!canEdit || saving}
                        onClick={() => post.postType !== "Carousel" && updatePost(idx, { postType: "Carousel" }, true)}
                      >
                        <LuImages />
                        Carousel
                      </button>
                    </div>
                  </div>
                </td>

                <td className="px-3.5 py-3">
                  {post.postType === "Photos" ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={999}
                        className="sc-input sc-input-sm w-20 text-center"
                        value={post.count}
                        disabled={!canEdit}
                        aria-label="Number of photos"
                        onChange={(e) => updatePost(idx, { count: Math.max(0, Math.min(999, Number(e.target.value) || 0)) }, false)}
                        onBlur={() => persist(data)}
                      />
                      <span className="sc-subtle text-[0.75rem]">photos</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="sc-strong text-[0.75rem] font-semibold">
                          {post.carouselPhotos.length} {post.carouselPhotos.length === 1 ? "photo" : "photos"}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            className="sc-btn sc-btn-soft sc-btn-sm"
                            onClick={() => addCarouselPhoto(idx)}
                            disabled={saving}
                          >
                            <LuPlus />
                            Add photo
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {post.carouselPhotos.map((photo, pIdx) => (
                          <div key={pIdx} className="flex items-center gap-1.5">
                            <span className="w-14 shrink-0 text-[0.6875rem] font-semibold sc-subtle">Photo {pIdx + 1}</span>
                            <input
                              type="text"
                              className="sc-input sc-input-sm min-w-0 flex-1"
                              placeholder={`Photo ${pIdx + 1} note (optional)`}
                              maxLength={200}
                              value={photo.label}
                              disabled={!canEdit}
                              onChange={(e) => updateCarouselPhotoLabel(idx, pIdx, e.target.value)}
                              onBlur={() => persist(data)}
                            />
                            {canEdit && post.carouselPhotos.length > 1 && (
                              <button
                                type="button"
                                className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                                aria-label={`Remove photo ${pIdx + 1}`}
                                onClick={() => removeCarouselPhoto(idx, pIdx)}
                                disabled={saving}
                              >
                                <LuX />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </td>

                <td className="px-3.5 py-3">
                  <label className="inline-flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                      checked={post.done}
                      disabled={!canEdit || saving}
                      onChange={() => togglePostDone(idx)}
                      aria-label={`Mark ${data.posts.length > 1 ? `Post ${idx + 1}` : "Post"} completed`}
                    />
                    {post.done ? (
                      <span className="text-[0.75rem] font-semibold text-emerald-600 leading-tight">
                        Completed
                        {post.doneAt && (
                          <span className="block text-[0.6875rem] font-medium sc-subtle">
                            {new Date(post.doneAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-[0.75rem] sc-subtle">Pending</span>
                    )}
                  </label>
                </td>

                {canEdit && (
                  <td className="px-2 py-3 text-right">
                    {data.posts.length > 1 && (
                      <button
                        type="button"
                        className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                        aria-label={`Remove Post ${idx + 1}`}
                        onClick={() => removePostRow(idx)}
                        disabled={saving}
                      >
                        <LuTrash2 />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}

            {/* Reels row */}
            <tr className="align-top" style={{ borderColor: "var(--s-border)" }}>
              <td className="px-3.5 py-3">
                <div className="flex flex-col gap-1.5">
                  <span className="inline-flex items-center gap-1.5 sc-strong font-semibold text-[0.8125rem]">
                    <LuFilm className="h-4 w-4 sc-subtle" />
                    Reels
                  </span>
                  <input
                    type="text"
                    className="sc-input sc-input-sm w-full min-w-[120px]"
                    placeholder="Reels title…"
                    maxLength={200}
                    value={data.reels.title}
                    disabled={!canEdit}
                    aria-label="Reels title"
                    onChange={(e) =>
                      setData((prev) => ({
                        ...prev,
                        reels: { ...prev.reels, title: e.target.value },
                      }))
                    }
                    onBlur={() => persist(data)}
                  />
                </div>
              </td>
              <td className="px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={999}
                    className="sc-input sc-input-sm w-20 text-center"
                    value={data.reels.count}
                    disabled={!canEdit}
                    aria-label="Number of reels"
                    onChange={(e) =>
                      setData((prev) => ({
                        ...prev,
                        reels: { ...prev.reels, count: Math.max(0, Math.min(999, Number(e.target.value) || 0)) },
                      }))
                    }
                    onBlur={() => persist(data)}
                  />
                  <span className="sc-subtle text-[0.75rem]">reels</span>
                </div>
              </td>
              <td className="px-3.5 py-3">
                <label className="inline-flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                    checked={data.reels.done}
                    disabled={!canEdit || saving}
                    onChange={toggleReelsDone}
                    aria-label="Mark Reels completed"
                  />
                  {data.reels.done ? (
                    <span className="text-[0.75rem] font-semibold text-emerald-600 leading-tight">
                      Completed
                      {data.reels.doneAt && (
                        <span className="block text-[0.6875rem] font-medium sc-subtle">
                          {new Date(data.reels.doneAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[0.75rem] sc-subtle">Pending</span>
                  )}
                </label>
              </td>
              {canEdit && <td className="px-2 py-3" />}
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div className="sc-panel p-3">
      <p className="sc-eyebrow mb-2">Final Result</p>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: "var(--s-border)" }}>
          <div className="flex items-center gap-1.5 text-[0.6875rem] font-semibold sc-subtle">
            <LuImage className="h-3.5 w-3.5" />
            Photos
          </div>
          <div className="mt-1 text-base font-bold sc-strong tabular-nums">
            {photosDone} <span className="text-xs font-medium sc-subtle">/ {photosTotal}</span>
          </div>
          <div className="text-[0.6875rem] sc-subtle">{photosDone === photosTotal && photosTotal > 0 ? "Completed" : `${photosTotal} total`}</div>
        </div>

        <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: "var(--s-border)" }}>
          <div className="flex items-center gap-1.5 text-[0.6875rem] font-semibold sc-subtle">
            <LuImages className="h-3.5 w-3.5" />
            Carousel
          </div>
          <div className="mt-1 text-base font-bold sc-strong tabular-nums">
            {carouselDone} <span className="text-xs font-medium sc-subtle">/ {carouselTotal}</span>
          </div>
          <div className="text-[0.6875rem] sc-subtle">
            {carouselPhotosDone} / {carouselPhotosTotal} {carouselPhotosTotal === 1 ? "photo" : "photos"}
          </div>
        </div>

        <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: "var(--s-border)" }}>
          <div className="flex items-center gap-1.5 text-[0.6875rem] font-semibold sc-subtle">
            <LuFilm className="h-3.5 w-3.5" />
            Reels
          </div>
          <div className="mt-1 text-base font-bold sc-strong tabular-nums">
            {reelsDone} <span className="text-xs font-medium sc-subtle">/ {reelsTotal}</span>
          </div>
          <div className="text-[0.6875rem] sc-subtle">{reelsDone === reelsTotal && reelsTotal > 0 ? "Completed" : `${reelsTotal} total`}</div>
        </div>
      </div>
      {updatedAt && (
        <div className="mt-2.5 flex items-center gap-1.5 text-[0.6875rem] font-medium text-emerald-600 dark:text-emerald-400">
          <LuClock className="h-3.5 w-3.5 shrink-0" />
          <span>Last updated: {fmtDateTime(updatedAt)}</span>
        </div>
      )}
    </div>

    {/* QR Code / Mobile Commitment Form */}
    <div className="sc-panel p-3 flex items-center gap-3.5">
      <a
        href={commitmentUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Click to open Commitment form in a new tab"
        className="shrink-0 rounded-xl bg-white p-2 border border-slate-200 hover:ring-2 hover:ring-indigo-500/40 transition"
      >
        <QRCodeSVG value={commitmentUrl} size={76} level="M" />
      </a>
      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold sc-strong">
            <LuQrCode className="h-3.5 w-3.5 sc-subtle" />
            Quick Commitment Form
          </div>
          {shoot.assignedTo?.name && (
            <span className="text-[0.6875rem] font-semibold sc-subtle shrink-0">
              Lead: {shoot.assignedTo.name}
            </span>
          )}
        </div>
        <p className="text-[0.6875rem] sc-subtle leading-snug">
          Scan the QR code or click it to open the mobile-friendly commitment form in a new page.
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-0.5">
          <a
            href={commitmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sc-btn sc-btn-primary sc-btn-sm"
          >
            <LuExternalLink />
            Open Form
          </a>
          <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={copyLink}>
            <LuCopy />
            Copy Link
          </button>
        </div>
      </div>
    </div>
    </div>
  );
}

const NON_COMMITMENT_CATEGORIES = [
  {
    key: "Photos",
    label: "Photos",
    icon: LuImage,
    card: "bg-emerald-50/80 dark:bg-[#0c1a17] border-emerald-200/90 dark:border-emerald-800/60",
    accent: "text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500",
  },
  {
    key: "Carousel",
    label: "Carousel",
    icon: LuImages,
    card: "bg-sky-50/80 dark:bg-[#0c1524] border-sky-200/90 dark:border-sky-800/60",
    accent: "text-sky-600 dark:text-sky-400",
    bar: "bg-sky-500",
  },
  {
    key: "Reels",
    label: "Reels",
    icon: LuFilm,
    card: "bg-purple-50/80 dark:bg-[#150d24] border-purple-200/90 dark:border-purple-800/60",
    accent: "text-purple-600 dark:text-purple-400",
    bar: "bg-purple-500",
  },
];

const detectHeading = (line) => {
  const clean = String(line || "").replace(/[:\-–—]+$/, "").trim().toLowerCase();
  if (clean === "photo" || clean === "photos") return "Photos";
  if (clean === "carousel" || clean === "carousels" || clean === "carasouel") return "Carousel";
  if (clean === "reel" || clean === "reels") return "Reels";
  return null;
};

// "1. Do this", "2) Do that", "- item", "• item" -> plain text, blank lines dropped; supports Photos/Carousel/Reels headings
const parsePoints = (text, defaultCategory = "Photos") => {
  let activeCategory = defaultCategory;
  const result = [];
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const heading = detectHeading(trimmed);
    if (heading) {
      activeCategory = heading;
      continue;
    }
    const clean = trimmed.replace(/^\s*(?:\d+\s*[.)\-:]|[-*\u2022\u25CF\u25AA>]+)\s*/, "").trim();
    if (clean) result.push({ category: activeCategory, text: clean.slice(0, 500), done: false });
  }
  return result;
};

// Round green tick = "completed"
function RoundTick({ checked, disabled, onChange, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={checked ? "Completed — click to undo" : "Mark as completed"}
      disabled={disabled}
      onClick={onChange}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-transparent text-transparent hover:border-emerald-500 dark:border-slate-600"
      }`}
    >
      <LuCheck className="h-3 w-3" strokeWidth={3.5} />
    </button>
  );
}

// Square indigo tick = "selected for delete"
function SquareTick({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
        checked ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-transparent text-transparent hover:border-indigo-500 dark:border-slate-600"
      }`}
    >
      <LuCheck className="h-3 w-3" strokeWidth={3.5} />
    </button>
  );
}

function TaskLists({ shoot, canEdit, onSaved }) {
  const [tab, setTab] = useState(TASK_TABS[0].key);
  const [lists, setLists] = useState(() => ({
    commitmentTasks: shoot.commitmentTasks || [],
    nonCommitmentTasks: shoot.nonCommitmentTasks || [],
  }));
  const [drafts, setDrafts] = useState({ Photos: "", Carousel: "", Reels: "" });
  const [saving, setSaving] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moving, setMoving] = useState(false);

  // Rows that became "done" from outside (e.g. the QR form) flash briefly.
  const [flashKeys, setFlashKeys] = useState(() => new Set());
  const listsRef = useRef(lists);
  useEffect(() => {
    listsRef.current = lists;
  });
  useEffect(() => {
    const incoming = {
      commitmentTasks: shoot.commitmentTasks || [],
      nonCommitmentTasks: shoot.nonCommitmentTasks || [],
    };
    const fresh = new Set();
    Object.keys(incoming).forEach((key) => {
      incoming[key].forEach((item, i) => {
        const local = listsRef.current[key]?.[i];
        if (item.done && local && local.text === item.text && !local.done) fresh.add(`${key}:${i}`);
      });
    });
    setLists(incoming);
    if (fresh.size) {
      setFlashKeys(fresh);
      const timer = setTimeout(() => setFlashKeys(new Set()), 3600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [shoot.commitmentTasks, shoot.nonCommitmentTasks]);

  const isCommitment = tab === "commitmentTasks";
  const formPath = isCommitment ? `/shoot-commitment/${shoot._id}` : `/shoot-non-commitment/${shoot._id}`;
  const formUrl = typeof window !== "undefined" ? `${window.location.origin}${formPath}` : formPath;
  const formTitle = isCommitment ? "Quick Commitment Form" : "Quick Non-Commitment Form";
  const updatedAt = isCommitment ? shoot.commitmentUpdatedAt : shoot.nonCommitmentUpdatedAt;

  const copyFormLink = async () => {
    try {
      await navigator.clipboard.writeText(formUrl);
      toast.success(`${isCommitment ? "Commitment" : "Non-commitment"} form link copied`);
    } catch {
      toast.error("Could not copy link");
    }
  };
  const current = TASK_TABS.find((item) => item.key === tab);
  const items = lists[tab];
  const doneCount = items.filter((item) => item.done).length;

  const persist = async (next) => {
    const previous = lists;
    setLists(next);
    setSaving(true);
    // Show the new workflow step straight away; the server's answer below confirms it.
    const optimistic = { ...shoot, commitmentTasks: next.commitmentTasks, nonCommitmentTasks: next.nonCommitmentTasks };
    onSaved?.({ ...optimistic, status: predictStatus(optimistic) });
    try {
      const updated = await shootApi.saveTaskLists(shoot._id, { [tab]: next[tab] });
      if (Array.isArray(updated?.[tab])) setLists((now) => ({ ...now, [tab]: updated[tab] }));
      onSaved?.(updated);
    } catch (error) {
      setLists(previous);
      onSaved?.(shoot);
      toast.error(apiError(error, "Could not save the list"));
    } finally {
      setSaving(false);
    }
  };

  const addPoints = (cat) => {
    const added = parsePoints(drafts[cat], cat);
    if (!added.length) return;
    persist({ ...lists, [tab]: [...items, ...added] });
    setDrafts((current) => ({ ...current, [cat]: "" }));
  };
  const toggle = (index) =>
    persist({
      ...lists,
      [tab]: items.map((item, i) => (i === index ? { ...item, done: !item.done, doneAt: item.done ? null : new Date().toISOString() } : item)),
    });
  const remove = (index) => persist({ ...lists, [tab]: items.filter((_, i) => i !== index) });
  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
  };
  const toggleSelected = (index) =>
    setSelected((now) => {
      const next = new Set(now);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const allSelected = items.length > 0 && selected.size === items.length;
  const selectedPending = [...selected].filter((index) => items[index] && !items[index].done);
  // Carry pending items to next month's deliverables (nothing is added to the calendar).
  const carryNextMonth = async (indexes, clear = false) => {
    setMoving(true);
    try {
      const updated = await shootApi.carryForward(shoot._id, { items: indexes.map((index) => ({ list: tab, index })), clear });
      if (updated) {
        setLists({ commitmentTasks: updated.commitmentTasks || [], nonCommitmentTasks: updated.nonCommitmentTasks || [] });
        onSaved?.(updated);
      }
      toast.success(clear ? "Moved back to this month" : `${indexes.length} deliverable${indexes.length === 1 ? "" : "s"} carried to next month`);
      exitSelect();
    } catch (error) {
      toast.error(apiError(error, "Could not move the deliverables"));
    } finally {
      setMoving(false);
    }
  };
  const removeSelected = async () => {
    setConfirmDelete(false);
    await persist({ ...lists, [tab]: items.filter((_, i) => !selected.has(i)) });
    exitSelect();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="sc-seg sc-seg-sm grid grid-cols-2 w-full" role="tablist" aria-label="Task lists">
        {TASK_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={`sc-seg-btn has-tone justify-center ${active ? "is-active" : ""}`}
              style={{ "--seg-tone": "var(--s-accent)" }}
              onClick={() => {
                setTab(item.key);
                setSelectMode(false);
                setSelected(new Set());
              }}
            >
              <Icon />
              {item.label} · {lists[item.key].length}
            </button>
          );
        })}
      </div>

      {(() => {
        const clientObj = clientOf(shoot);
        const clientTargets = {
          Photos: Number(clientObj?.posts) || 0,
          Carousel: Number(clientObj?.posts) || 0,
          Reels: Number(clientObj?.reels) || 0,
        };

        return (
          <div className="grid grid-cols-3 gap-2">
            {NON_COMMITMENT_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const group = items.filter((item) => (item.category || "") === cat.key);
              const extras = isCommitment ? group.filter((item) => item.extra) : [];
              const regular = group.filter((item) => !extras.includes(item));
              const total = regular.length;
              const done = regular.filter((item) => item.done).length;
              const pct = total ? Math.round((done / total) * 100) : 0;
              const extraDone = extras.filter((item) => item.done).length;
              return (
                <div key={cat.key} className={`rounded-2xl border p-3 flex flex-col gap-1.5 ${cat.card}`}>
                  <div className="flex items-center justify-between gap-1">
                    <div className={`flex items-center gap-1 text-[0.6875rem] font-bold uppercase tracking-wider min-w-0 ${cat.accent}`}>
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{cat.label}</span>
                    </div>
                    {isCommitment && clientTargets[cat.key] > 0 && (
                      <span className={`shrink-0 rounded-full bg-black/5 dark:bg-white/10 px-1.5 py-0.5 text-[0.625rem] font-bold tabular-nums ${cat.accent}`}>
                        Client: {clientTargets[cat.key]}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 tabular-nums">
                    <span className={`text-xl font-black leading-none ${cat.accent}`}>{done}</span>
                    <span className="text-xs font-semibold sc-subtle">/ {total}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                    <div className={`h-full rounded-full transition-all duration-300 ${cat.bar}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-[0.6875rem] sc-subtle leading-tight">
                    {total} entered · {done} done
                  </div>
                  {extras.length > 0 && (
                    <div className="mt-0.5 flex items-center justify-between gap-1 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 px-2 py-1 text-[0.6875rem] font-semibold leading-tight text-amber-800 dark:text-amber-300">
                      <span>+ Extra</span>
                      <span className="tabular-nums">{extraDone}/{extras.length} done</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}

      {canEdit && (
        <div className="flex flex-col gap-2">
          <span className="text-[0.6875rem] font-semibold uppercase tracking-wider sc-subtle">Add step points</span>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {NON_COMMITMENT_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.key} className={`rounded-2xl border p-3 flex flex-col gap-2 ${cat.card}`}>
                  <div className={`flex items-center gap-1.5 text-[0.75rem] font-bold ${cat.accent}`}>
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {cat.label}
                  </div>
                  <textarea
                    className="sc-textarea"
                    rows={5}
                    value={drafts[cat.key]}
                    placeholder={`${cat.label} step points — one per line`}
                    onChange={(event) => setDrafts((current) => ({ ...current, [cat.key]: event.target.value }))}
                  />
                  <button
                    type="button"
                    className="sc-btn sc-btn-primary sc-btn-sm self-end"
                    onClick={() => addPoints(cat.key)}
                    disabled={!drafts[cat.key].trim() || saving}
                  >
                    Add {cat.label} points
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {items.length > 0 ? (
        <div className="sc-panel">
          <div className="flex items-center justify-between px-3.5 pt-3 pb-2 text-[0.75rem]">
            <span className="sc-strong font-semibold">
              {doneCount} of {items.length} completed
            </span>
            {canEdit && !selectMode && (
              <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={() => setSelectMode(true)} disabled={saving}>
                Select
              </button>
            )}
            {!selectMode && <span className="sc-subtle">{Math.round((doneCount / items.length) * 100)}%</span>}
          </div>
          {selectMode && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 pb-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[0.75rem] font-semibold sc-strong">
                <SquareTick
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((_, i) => i)))}
                  label="Select all"
                />
                Select all
              </label>
              <span className="text-[0.75rem] sc-subtle">{selected.size} selected</span>
              <div className="ml-auto flex items-center gap-2">
                <button type="button" className="sc-btn sc-btn-sm" onClick={exitSelect} disabled={saving}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="sc-btn sc-btn-soft sc-btn-sm"
                  onClick={() => carryNextMonth(selectedPending)}
                  disabled={!selectedPending.length || saving || moving}
                >
                  <LuCalendarClock /> Next month{selectedPending.length ? ` (${selectedPending.length})` : ""}
                </button>
                <button
                  type="button"
                  className="sc-btn sc-btn-danger-solid sc-btn-sm"
                  onClick={() => setConfirmDelete(true)}
                  disabled={!selected.size || saving}
                >
                  <LuTrash2 /> Delete{selected.size ? ` (${selected.size})` : ""}
                </button>
              </div>
            </div>
          )}
          {[...NON_COMMITMENT_CATEGORIES, { key: "", label: "General", icon: LuListChecks }].map((cat) => {
            const group = items
              .map((item, index) => ({ item, index }))
              .filter(({ item }) => (item.category || "") === cat.key);
            if (!group.length) return null;
            const Icon = cat.icon;
            const groupDone = group.filter(({ item }) => item.done).length;
            return (
              <div key={cat.key || "general"} className="border-t" style={{ borderColor: "var(--s-border)" }}>
                <div className="flex items-center justify-between px-3.5 py-2 text-[0.75rem] bg-slate-50/70 dark:bg-white/[0.02]">
                  <span className="inline-flex items-center gap-1.5 font-semibold sc-strong">
                    <Icon className="h-3.5 w-3.5 sc-subtle" />
                    {cat.label}
                  </span>
                  <span className="text-[0.6875rem] font-semibold sc-subtle">
                    {groupDone}/{group.length}
                  </span>
                </div>
                <ol className="sc-list border-t" style={{ borderColor: "var(--s-border)" }}>
                  {group.map(({ item, index }, stepIdx) => (
                    <li key={`${index}-${item.text}`} className={`sc-list-row ${flashKeys.has(`${tab}:${index}`) ? "sc-flash" : ""}`}>
                      <span className="w-6 shrink-0 text-right text-[0.75rem] font-semibold sc-subtle">{stepIdx + 1}.</span>
                      {selectMode ? (
                        <SquareTick
                          checked={selected.has(index)}
                          onChange={() => toggleSelected(index)}
                          label={`Select ${cat.label} step ${stepIdx + 1} to delete`}
                        />
                      ) : (
                        <RoundTick
                          checked={item.done}
                          disabled={!canEdit || saving}
                          onChange={() => toggle(index)}
                          label={`Mark ${cat.label} step ${stepIdx + 1} completed`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <span className={`block text-[0.8125rem] break-words ${item.done ? "sc-subtle line-through" : "sc-body"}`}>{item.text}</span>
                        {item.extra && (
                          <span className="mt-0.5 inline-block rounded-full bg-amber-100/90 dark:bg-amber-950/60 px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                            Extra
                          </span>
                        )}
                        {!item.done && item.carriedTo && (
                          <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-sky-100/90 dark:bg-sky-950/60 px-2 py-0.5 text-[0.6875rem] font-semibold text-sky-700 dark:text-sky-300">
                            Carried to {new Date(`${item.carriedTo}-01T00:00:00`).toLocaleString(undefined, { month: "short", year: "numeric" })}
                            {canEdit && (
                              <button type="button" className="underline" onClick={() => carryNextMonth([index], true)} disabled={saving || moving}>
                                Undo
                              </button>
                            )}
                          </span>
                        )}
                        {!item.done && item.pendingReason && (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100/90 dark:bg-amber-950/60 px-2 py-0.5 text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-300">
                            Pending: {item.pendingReason}
                          </span>
                        )}
                      </div>
                      {item.done && (
                        <span className="shrink-0 text-right text-[0.6875rem] font-semibold text-emerald-600">
                          Completed{item.doneBy ? ` by ${item.doneBy}` : ""}
                          {item.doneAt ? (
                            <span className="block font-medium sc-subtle">
                              {new Date(item.doneAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                            </span>
                          ) : null}
                        </span>
                      )}
                      {canEdit && !selectMode && !item.done && !item.carriedTo && (
                        <button
                          type="button"
                          className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                          title="Carry to next month"
                          aria-label={`Carry ${cat.label} step ${stepIdx + 1} to next month`}
                          onClick={() => carryNextMonth([index])}
                          disabled={saving || moving}
                        >
                          <LuCalendarClock />
                        </button>
                      )}
                      {canEdit && !selectMode && (
                        <button
                          type="button"
                          className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                          aria-label={`Remove ${cat.label} step ${stepIdx + 1}`}
                          onClick={() => remove(index)}
                          disabled={saving}
                        >
                          <LuTrash2 />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="sc-help">{canEdit ? "No points yet — paste a list above and click Add points." : "No points added yet."}</p>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={removeSelected}
        title={`Delete ${selected.size} deliverable${selected.size === 1 ? "" : "s"}?`}
        message="The selected items will be removed from this list. This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={saving}
      />

      {updatedAt && (
        <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-emerald-600 dark:text-emerald-400">
          <LuClock className="h-3.5 w-3.5 shrink-0" />
          <span>Last updated: {fmtDateTime(updatedAt)}</span>
        </div>
      )}

      {/* QR Code / Mobile Form */}
      <div className="sc-panel p-3 flex items-center gap-3.5">
        <a
          href={formUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Click to open ${formTitle} in a new tab`}
          className="shrink-0 rounded-xl bg-white p-2 border border-slate-200 hover:ring-2 hover:ring-indigo-500/40 transition"
        >
          <QRCodeSVG value={formUrl} size={76} level="M" />
        </a>
        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold sc-strong">
              <LuQrCode className="h-3.5 w-3.5 sc-subtle" />
              {formTitle}
            </div>
            {shoot.assignedTo?.name && (
              <span className="text-[0.6875rem] font-semibold sc-subtle shrink-0">
                Lead: {shoot.assignedTo.name}
              </span>
            )}
          </div>
          <p className="text-[0.6875rem] sc-subtle leading-snug">
            Scan the QR code or click it to add &amp; complete tasks step-by-step on mobile.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            <a
              href={formUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sc-btn sc-btn-primary sc-btn-sm"
            >
              <LuExternalLink />
              Open Form
            </a>
            <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={copyFormLink}>
              <LuCopy />
              Copy Link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Deliverables ------------------------------------------------------------ */

function DeliverablesTab({ shoot, onSaved }) {
  return <TaskLists key={shoot._id} shoot={shoot} canEdit={Boolean(shoot._can?.production)} onSaved={onSaved} />;
}

/* Editing tasks (this shoot only) ------------------------------------------ */

const EDIT_CAT = {
  Photos: { icon: LuImage, cls: "bg-emerald-500/10 text-emerald-700" },
  Carousel: { icon: LuImages, cls: "bg-sky-500/10 text-sky-700" },
  Reels: { icon: LuFilm, cls: "bg-purple-500/10 text-purple-700" },
};

function EditingTab({ shoot, refreshToken }) {
  const range = seriesRange(shoot);
  const from = range?.start || shootKey(shoot);
  const to = range?.end || shootKey(shoot);
  const key = `${shoot._id}|${from}|${to}|${refreshToken}`;
  const [state, setState] = useState({ key: "", list: [], error: "" });
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(null);
  const canTick = true; // server enforces view access

  useEffect(() => {
    let active = true;
    shootApi
      .editingTasks({ startDate: from, endDate: to })
      .then((list) => {
        if (!active) return;
        const mine = (list || []).filter((item) => (shoot.seriesId ? String(item.series) === String(shoot.seriesId) : String(item.shoot) === String(shoot._id)));
        setState({ key, list: mine, error: "" });
      })
      .catch((error) => active && setState({ key, list: [], error: apiError(error, "Could not load editing tasks") }));
    return () => {
      active = false;
    };
  }, [key, from, to, shoot._id, shoot.seriesId]);

  const loading = state.key !== key;
  const itemId = (item) => `${item.shoot}-${item.list}-${item.index}`;
  const toggle = async (item) => {
    const done = !item.editDone;
    const id = itemId(item);
    setBusy(id);
    const patch = (value) => setState((current) => ({ ...current, list: current.list.map((entry) => (itemId(entry) === id ? { ...entry, editDone: value } : entry)) }));
    patch(done);
    try {
      await shootApi.setEditingDone(item.shoot, { list: item.list, index: item.index, text: item.text, done });
    } catch (error) {
      patch(!done);
      toast.error(apiError(error, "Could not update"));
    } finally {
      setBusy(null);
    }
  };

  const total = state.list.length;
  const edited = state.list.filter((item) => item.editDone).length;
  const visible = state.list.filter((item) => (filter === "open" ? !item.editDone : filter === "done" ? item.editDone : true));

  if (loading) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </div>
    );
  }
  if (state.error) return <Banner tone="#ef4444">{state.error}</Banner>;
  if (!total) {
    return <EmptyState icon={LuListChecks} title="Nothing to edit yet" text="Complete photos / carousels / reels in the Deliverables tab — they will appear here for editing." />;
  }

  const ready = edited === total;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.8125rem] font-semibold sc-strong">
          {edited} of {total} edited
          <span className={`ml-2 rounded-full px-2 py-0.5 text-[0.6875rem] font-bold ${ready ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>{ready ? "Ready to deliver" : `${total - edited} pending`}</span>
        </span>
        <div className="sc-seg sc-seg-xs" role="group" aria-label="Editing filter">
          {[
            ["all", `All (${total})`],
            ["open", `Pending (${total - edited})`],
            ["done", `Edited (${edited})`],
          ].map(([value, label]) => (
            <button key={value} type="button" className={`sc-seg-btn ${filter === value ? "is-active" : ""}`} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-black/5">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.round((edited / total) * 100)}%` }} />
      </div>
      <ul className="sc-card overflow-hidden">
        {visible.length === 0 && <li className="px-4 py-5 text-center text-[0.8125rem] sc-muted">Nothing here for this filter.</li>}
        {visible.map((item, index) => {
          const meta = EDIT_CAT[item.category];
          const Icon = meta?.icon;
          return (
            <li key={itemId(item)} className={`flex items-center gap-3 px-4 py-2.5 ${index ? "border-t" : ""}`} style={{ borderColor: "var(--s-border)" }}>
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                checked={item.editDone}
                disabled={!canTick || busy === itemId(item)}
                onChange={() => toggle(item)}
                aria-label={`Mark ${item.text} as edited`}
              />
              {Icon && (
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-bold ${meta.cls}`}>
                  <Icon className="h-3 w-3" />
                  {item.category}
                </span>
              )}
              <span className={`min-w-0 flex-1 text-[0.8125rem] ${item.editDone ? "sc-subtle line-through" : "sc-body"}`}>{item.text}</span>
              {item.editDone && item.editDoneBy && <span className="shrink-0 text-[0.6875rem] sc-subtle">by {item.editDoneBy}</span>}
            </li>
          );
        })}
      </ul>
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
  onQuickContinue,
  onOpenShoot,
  onUpdated,
}) {
  const [shoot, setShoot] = useState(initialShoot);
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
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
      `Status: ${statusLabel(shoot.status)}${shoot.shootType ? ` · ${shoot.pubShoot ? "Pub shoot " : ""}${shoot.shootType}` : ""}`,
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
  const menuItems = [
    can.edit && { label: "Edit details", icon: LuPencil, onClick: () => onEdit(shoot) },
    canReschedule && { label: "Reschedule", icon: LuCalendarClock, onClick: () => onReschedule(shoot) },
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

  const [quickPickOpen, setQuickPickOpen] = useState(false);
  const [quickDate, setQuickDate] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const defaultNextDay = addDays(
    [shootKey(shoot), ...(shoot.series || []).map((day) => isoToKey(day.schedule?.shootDate))].filter(Boolean).sort().pop() || todayKey(),
    1,
  );
  const runQuick = async (date) => {
    setQuickBusy(true);
    try {
      await onQuickContinue(shoot, date);
    } finally {
      setQuickBusy(false);
      setQuickPickOpen(false);
    }
  };
  const canContinue = Boolean(access?.create && onQuickContinue && !shoot.reshootOf && shoot.status !== "Cancelled");
  const nextDayLabel = shoot.dayNumber > 0 ? `Add Day ${(shoot.seriesTotal || shoot.dayNumber) + 1}` : "Add Day 2";

  // Primary call to action depends on where the shoot is in the workflow.
  let primary = null;
  if (can.respond && mine === "Pending") {
    primary = (
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => setTab("team")}>
        <LuUserCheck />
        Confirm availability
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
    { key: "editing", label: "Editing Tasks", icon: LuPencil },
    { key: "updates", label: "Updates", icon: LuHistory },
  ];

  return (
    <Drawer open onClose={onClose} width="60rem" label={`Shoot ${shootCode(shoot)}`}>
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
                {statusLabel(shoot.status)}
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
                    label: statusLabel(target),
                    tone: statusTone(target),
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
            {seriesRange(shoot)
              ? `${fmtDate(seriesRange(shoot).start, { year: false })} → ${fmtDate(seriesRange(shoot).end, { year: false })}`
              : fmtDate(shootKey(shoot), { weekday: true, year: false })}
          </span>
          {timeRange(shoot.schedule) && (
            <span className="sc-tag">
              <LuClock />
              {timeRange(shoot.schedule)}
            </span>
          )}
          {shoot.shootType && (
            <span className="sc-tag">
              {shoot.pubShoot ? <LuBeer /> : SHOOT_TYPE_ICONS[shoot.shootType] ? (() => { const Icon = SHOOT_TYPE_ICONS[shoot.shootType]; return <Icon />; })() : null}
              {shoot.pubShoot ? `Pub shoot · ${shoot.shootType}` : shoot.shootType}
            </span>
          )}
          {shoot.rescheduleCount > 0 && (
            <Pill tone="#f97316" icon={LuCalendarClock}>
              Rescheduled ×{shoot.rescheduleCount}
            </Pill>
          )}
        </div>
        {(primary || canReschedule || can.edit || canContinue) && (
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
            {canContinue && (
              <button
                type="button"
                className="sc-btn sc-btn-soft sc-btn-sm"
                aria-expanded={quickPickOpen}
                onClick={() => {
                  setQuickDate((current) => current || defaultNextDay);
                  setQuickPickOpen((open) => !open);
                }}
              >
                <LuCalendarDays />
                {nextDayLabel}
              </button>
            )}
            {quickPickOpen && (
              <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2" style={{ borderColor: "var(--s-border)" }}>
                <span className="text-[0.75rem] font-semibold sc-strong">{nextDayLabel} on</span>
                <input
                  type="date"
                  className="sc-input sc-input-sm"
                  style={{ width: "auto" }}
                  value={quickDate}
                  onChange={(event) => setQuickDate(event.target.value)}
                />
                <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" disabled={!quickDate || quickBusy} onClick={() => runQuick(quickDate)}>
                  {quickBusy ? <Spinner /> : <LuPlus />}
                  Add day
                </button>
                <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={() => setQuickPickOpen(false)}>
                  Cancel
                </button>
              </div>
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
          <OverviewTab shoot={shoot} today={today} access={access} onUpdate={applyUpdate} onStatus={onStatus} onEdit={onEdit} onReport={onReport} onOpenShoot={onOpenShoot} saving={saving} />
        )}
        {tab === "team" && (
          <TeamTab shoot={shoot} access={access} currentUserId={currentUserId} onRespond={respond} onEdit={onEdit} saving={saving} />
        )}
        {tab === "deliverables" && <DeliverablesTab shoot={shoot} onSaved={(updated) => { setShoot(updated); onUpdated?.(updated); }} />}
        {tab === "editing" && <EditingTab shoot={shoot} refreshToken={refreshToken} />}
        {tab === "updates" && <UpdatesTab shoot={shoot} refreshToken={refreshToken} />}
      </div>
    </Drawer>
  );
}
