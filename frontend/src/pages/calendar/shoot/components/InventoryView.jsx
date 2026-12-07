import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  LuSearch,
  LuSettings2,
  LuCalendarPlus,
  LuTriangleAlert,
  LuCircleCheck,
  LuChevronRight,
  LuChevronUp,
  LuChevronDown,
  LuInfo,
  LuLayers,
  LuLayoutDashboard,
  LuImages,
  LuCalendarDays,
  LuX,
  LuRotateCcw,
  LuCircleHelp,
} from "react-icons/lu";
import { HEALTH_META, USAGE_META, CONFIRMATION_TONES, statusTone } from "../shootConfig";
import { apiError, fmtCoverage, fmtDate, fmtNum, idOf, plural, relativeDay, todayKey } from "../shootUtils";
import { shootApi } from "../shootApi";
import { MediaLibrary } from "./MediaLibrary";
import {
  Avatar,
  Banner,
  ClientMark,
  Combobox,
  Dot,
  Drawer,
  EmptyState,
  Field,
  Modal,
  Pill,
  Segmented,
  Skeleton,
  Spinner,
  Tabs,
} from "./ui";

const HEALTH_RANK = { red: 0, amber: 1, green: 2, none: 3 };
const SEVERITY_TONES = { red: HEALTH_META.red.tone, amber: HEALTH_META.amber.tone, green: HEALTH_META.green.tone };

const SETTING_FIELDS = [
  { key: "leadTimeDays", label: "Shoot lead time", unit: "days", min: 0, max: 120, help: "Days needed to organise a shoot for this client. Coverage below this turns red." },
  { key: "bufferDays", label: "Amber buffer", unit: "days", min: 0, max: 180, help: "Extra days on top of the lead time before the client turns amber." },
  { key: "minReels", label: "Minimum available reels", unit: "reels", min: 0, max: 1000, help: "Red below this floor. Use 0 to switch it off." },
  { key: "minPhotos", label: "Minimum available photos", unit: "photos", min: 0, max: 5000, help: "Red below this floor. Use 0 to switch it off." },
  { key: "travelBufferMinutes", label: "Travel buffer", unit: "minutes", min: 0, max: 480, global: true, help: "Gap kept between two shoots at different locations for the same person." },
  { key: "handoverSlaHours", label: "Media handover SLA", unit: "hours", min: 1, max: 720, global: true, help: "Hours after the shoot day before a missing completion report counts as overdue." },
];

const SORTERS = {
  health: (a, b) =>
    HEALTH_RANK[a.health] - HEALTH_RANK[b.health] ||
    (a.coverage.days ?? Infinity) - (b.coverage.days ?? Infinity) ||
    a.client.companyName.localeCompare(b.client.companyName),
  client: (a, b) => a.client.companyName.localeCompare(b.client.companyName),
  coverage: (a, b) => (a.coverage.days ?? Infinity) - (b.coverage.days ?? Infinity),
  reels: (a, b) => a.reels.Available - b.reels.Available,
  photos: (a, b) => a.photos.Available - b.photos.Available,
  next: (a, b) => String(a.nextShoot?.date || "9999").localeCompare(String(b.nextShoot?.date || "9999")),
};

/* Small pieces ------------------------------------------------------------ */

function HealthLabel({ health, mitigated }) {
  const meta = HEALTH_META[health] || HEALTH_META.none;
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="sc-health" style={{ "--tone": meta.tone }}>
        {meta.label}
      </span>
      {mitigated && <span className="sc-muted text-[0.625rem] font-semibold pl-3.5">Shoot booked in time</span>}
    </span>
  );
}

function UsageStack({ bucket, width }) {
  const total = bucket?.usable || 0;
  return (
    <span
      className="sc-stack-bar"
      style={{ width: width || "100%" }}
      title={`${bucket?.Available || 0} available · ${bucket?.Reserved || 0} reserved · ${bucket?.Used || 0} used`}
    >
      {total > 0 &&
        ["Available", "Reserved", "Used"].map((key) =>
          bucket[key] > 0 ? <span key={key} style={{ width: `${(bucket[key] / total) * 100}%`, "--tone": USAGE_META[key].tone }} /> : null,
        )}
    </span>
  );
}

function MediaCell({ bucket }) {
  return (
    <div
      className="flex flex-col gap-1"
      style={{ minWidth: "7.75rem" }}
      title={`${fmtNum(bucket.Available)} ready to use · ${fmtNum(bucket.Reserved)} booked for planned tasks · ${fmtNum(bucket.Used)} already posted`}
    >
      <div className="flex items-baseline gap-1">
        <span className="sc-strong font-bold text-[0.9375rem] tabular-nums">{fmtNum(bucket.Available)}</span>
        <span className="sc-subtle text-[0.6875rem]">ready</span>
      </div>
      <UsageStack bucket={bucket} width="7.5rem" />
      <span className="sc-muted text-[0.6875rem] whitespace-nowrap tabular-nums">
        {fmtNum(bucket.Reserved)} booked · {fmtNum(bucket.Used)} posted
      </span>
    </div>
  );
}

function ShootDate({ shoot, today, empty = "—", onOpen }) {
  if (!shoot) return <span className="sc-muted">{empty}</span>;
  const rel = relativeDay(shoot.date, today);
  const content = (
    <>
      <span className="sc-strong font-semibold whitespace-nowrap">{fmtDate(shoot.date, { year: false })}</span>
      <span className="sc-subtle text-[0.6875rem] flex items-center gap-1 whitespace-nowrap">
        {shoot.confirmation ? (
          <>
            <Dot tone={CONFIRMATION_TONES[shoot.confirmation]} />
            {shoot.confirmation === "Confirmed" ? "Confirmed" : "Awaiting client"}
          </>
        ) : (
          <>
            <Dot tone={statusTone(shoot.status)} />
            {shoot.status}
          </>
        )}
        {rel ? ` · ${rel}` : ""}
      </span>
    </>
  );
  if (!onOpen) return <span className="flex flex-col">{content}</span>;
  return (
    <button
      type="button"
      className="flex flex-col items-start text-left hover:underline underline-offset-2"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(shoot._id);
      }}
      title={shoot.title || "Open shoot"}
    >
      {content}
    </button>
  );
}

function NextAction({ row, compact }) {
  const top = row.recommendations?.[0];
  const tone = top ? SEVERITY_TONES[top.severity] : row.health === "green" ? SEVERITY_TONES.green : "var(--s-subtle)";
  const extra = (row.recommendations?.length || 0) - 1;
  return (
    <span className={`flex items-start gap-1.5 ${compact ? "text-[0.75rem]" : "text-[0.75rem]"}`} style={{ minWidth: compact ? 0 : "13rem" }}>
      {top ? (
        <LuTriangleAlert className="h-3.5 w-3.5 shrink-0 mt-px" style={{ color: tone }} />
      ) : (
        <LuCircleCheck className="h-3.5 w-3.5 shrink-0 mt-px" style={{ color: tone }} />
      )}
      <span className="sc-body leading-snug">
        {row.nextAction}
        {extra > 0 && <span className="sc-muted font-semibold"> · +{extra} more</span>}
      </span>
    </span>
  );
}

function SortHeader({ label, column, sort, onSort, align }) {
  const active = sort.key === column;
  const Icon = sort.dir === "asc" ? LuChevronUp : LuChevronDown;
  return (
    <button type="button" className="sc-th-sort" onClick={() => onSort(column)} style={align === "right" ? { marginLeft: "auto" } : undefined}>
      {label}
      {active ? <Icon /> : <span className="w-3" />}
    </button>
  );
}

/* Thresholds -------------------------------------------------------------- */

export function ThresholdsModal({ scope, client, onClose, onSaved }) {
  const clientId = scope === "client" ? idOf(client) : "";
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const fields = SETTING_FIELDS.filter((field) => scope === "global" || !field.global);

  useEffect(() => {
    let active = true;
    shootApi
      .settings(clientId || undefined)
      .then((data) => {
        if (!active) return;
        const source = scope === "client" ? data.client || {} : data.global || {};
        const initial = {};
        SETTING_FIELDS.forEach((field) => {
          initial[field.key] = source[field.key] === undefined || source[field.key] === null ? "" : String(source[field.key]);
        });
        setForm(initial);
        setState({ loading: false, data, error: "" });
      })
      .catch((error) => active && setState({ loading: false, data: null, error: apiError(error, "Could not load thresholds") }));
    return () => {
      active = false;
    };
  }, [scope, clientId]);

  const canEdit = scope === "global" ? state.data?.canEditGlobal : state.data?.canEditClient;
  const inherited = state.data?.global || {};

  const save = async () => {
    const nextErrors = {};
    const payload = { scope };
    if (scope === "client") payload.client = clientId;
    fields.forEach((field) => {
      const raw = String(form[field.key] ?? "").trim();
      if (raw === "") {
        if (scope === "global") nextErrors[field.key] = "Required";
        else payload[field.key] = "";
        return;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < field.min || value > field.max) {
        nextErrors[field.key] = `Enter ${field.min}–${field.max}`;
        return;
      }
      payload[field.key] = value;
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    try {
      await shootApi.saveSettings(payload);
      toast.success(scope === "global" ? "Agency defaults saved" : `Thresholds saved for ${client?.companyName || "the client"}`);
      onSaved?.();
      onClose();
    } catch (error) {
      toast.error(apiError(error, "Could not save thresholds"));
    } finally {
      setSaving(false);
    }
  };

  const resetAll = () => setForm((current) => Object.fromEntries(Object.keys(current).map((key) => [key, ""])));

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title={scope === "global" ? "Agency defaults" : "Inventory thresholds"}
      subtitle={
        scope === "global"
          ? "Used for every client without its own thresholds"
          : `${client?.companyName || "Client"} · leave a field empty to use the agency default`
      }
      icon={LuSettings2}
      width="36rem"
      footer={
        <>
          {scope === "client" && canEdit && (
            <button type="button" className="sc-btn sc-btn-ghost mr-auto" onClick={resetAll} disabled={saving}>
              <LuRotateCcw />
              Use agency defaults
            </button>
          )}
          <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
            {canEdit ? "Cancel" : "Close"}
          </button>
          {canEdit && (
            <button type="button" className="sc-btn sc-btn-primary" onClick={save} disabled={saving || state.loading}>
              {saving && <Spinner />}
              Save thresholds
            </button>
          )}
        </>
      }
    >
      {state.loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.key} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      ) : state.error ? (
        <Banner tone="#ef4444" icon={LuTriangleAlert}>
          {state.error}
        </Banner>
      ) : (
        <div className="flex flex-col gap-4">
          {!canEdit && (
            <Banner tone="#64748b" icon={LuInfo}>
              You can view these thresholds. {scope === "global" ? "Operations" : "The SMM or operations"} can change them.
            </Banner>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((field) => {
              const value = form[field.key] ?? "";
              const usingDefault = scope === "client" && value === "";
              return (
                <Field
                  key={field.key}
                  label={field.label}
                  help={field.help}
                  error={errors[field.key]}
                  aside={usingDefault ? <span className="sc-tag">Agency default</span> : null}
                >
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={field.min}
                      max={field.max}
                      className={`sc-input ${errors[field.key] ? "is-invalid" : ""}`}
                      style={{ paddingRight: "4.5rem" }}
                      value={value}
                      placeholder={scope === "client" ? String(inherited[field.key] ?? "") : ""}
                      disabled={!canEdit || saving}
                      onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 sc-muted text-[0.75rem] pointer-events-none">{field.unit}</span>
                  </div>
                </Field>
              );
            })}
          </div>
          <p className="sc-help flex items-start gap-1.5" style={{ marginTop: 0 }}>
            <LuInfo className="h-3.5 w-3.5 shrink-0 mt-px" />
            Health compares available media with the next 30 days of the content calendar and the monthly commitment. Red: content
            runs out within the lead time, a floor is breached or upcoming posts cannot be covered. Amber: within the buffer.
          </p>
        </div>
      )}
    </Modal>
  );
}

/* Client drawer ----------------------------------------------------------- */

function BucketCard({ label, bucket, tone }) {
  return (
    <div className="sc-stat gap-1.5">
      <span className="sc-stat-label flex items-center gap-1.5">
        <Dot tone={tone} />
        {label}
      </span>
      <span className="flex items-baseline gap-1">
        <span className="sc-stat-value">{fmtNum(bucket.Available)}</span>
        <span className="sc-subtle text-[0.6875rem]">ready to use</span>
      </span>
      <UsageStack bucket={bucket} />
      <span className="sc-muted text-[0.6875rem] tabular-nums">
        {fmtNum(bucket.Reserved)} booked · {fmtNum(bucket.Used)} posted
        {bucket.Unusable ? ` · ${fmtNum(bucket.Unusable)} rejected` : ""}
      </span>
    </div>
  );
}

function InfoItem({ label, value, sub }) {
  return (
    <div className="min-w-0">
      <p className="sc-info-label">{label}</p>
      <p className="sc-info-value">{value}</p>
      {sub && <p className="sc-muted text-[0.6875rem] mt-0.5">{sub}</p>}
    </div>
  );
}

function ClientInventoryDrawer({ row, meta, access, refreshToken, onClose, onOpenShoot, onSchedule, onThresholds, onChanged }) {
  const [tab, setTab] = useState("overview");
  const today = meta?.today || todayKey();
  const healthMeta = HEALTH_META[row.health] || HEALTH_META.none;
  const { commitment, upcoming, coverage, shortfall } = row;
  const uncovered = upcoming.uncoveredReel + upcoming.uncoveredPhoto;

  return (
    <Drawer open onClose={onClose} width="52rem" label={`${row.client.companyName} media inventory`}>
      <div className="sc-drawer-head flex-col" style={{ paddingBottom: 0, borderBottom: 0 }}>
        <div className="flex w-full items-center gap-2.5">
          <ClientMark client={row.client} size={2.25} />
          <div className="min-w-0 flex-1">
            <h2 className="sc-overlay-title sc-truncate">{row.client.companyName}</h2>
            <p className="sc-overlay-sub sc-truncate" style={{ marginTop: 0 }}>
              Media inventory{row.client.branch ? ` · ${row.client.branch}` : ""}
            </p>
          </div>
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={onClose} aria-label="Close">
            <LuX />
          </button>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2">
          <Pill tone={healthMeta.tone} dot large>
            {healthMeta.label}
          </Pill>
          {row.mitigatedByShoot && <span className="sc-tag">Shoot booked in time</span>}
          <span className="sc-tag">
            <LuCalendarDays />
            Stock lasts {fmtCoverage(coverage.days)}
          </span>
          {row.smm && (
            <span className="sc-tag" style={{ paddingLeft: "0.1875rem" }}>
              <Avatar user={row.smm} size={1} />
              {row.smm.name}
            </span>
          )}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2">
          {access?.create && (
            <button type="button" className="sc-btn sc-btn-sm sc-btn-primary" onClick={() => onSchedule(row.client._id)}>
              <LuCalendarPlus />
              Schedule shoot
            </button>
          )}
          <button type="button" className="sc-btn sc-btn-sm" onClick={() => onThresholds(row.client)}>
            <LuSettings2 />
            Thresholds
          </button>
        </div>
        <div className="-mx-4 px-4 sm:-mx-6 sm:px-6" style={{ alignSelf: "stretch" }}>
          <Tabs
            tabs={[
              { key: "overview", label: "Overview", icon: LuLayoutDashboard },
              { key: "media", label: "Media library", icon: LuImages, count: row.reels.captured + row.photos.captured + row.stories.captured + row.raw.captured || null },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
      </div>
      <div className="sc-drawer-body">
        {tab === "overview" ? (
          <div className="flex flex-col gap-5">
            <section className="flex flex-col gap-2.5">
              <p className="sc-section-title">
                <LuTriangleAlert />
                Recommendations
              </p>
              {row.recommendations.length === 0 ? (
                <Banner tone={row.health === "none" ? "#64748b" : "#10b981"} icon={LuCircleCheck}>
                  {row.health === "none"
                    ? "No monthly commitment or upcoming content to cover. Add commitments in Client Master to track coverage."
                    : "Inventory is healthy. Nothing needs attention right now."}
                </Banner>
              ) : (
                <div className="sc-card sc-list overflow-hidden">
                  {row.recommendations.map((item) => (
                    <div key={item.type} className="sc-list-row">
                      <span className="sc-health" style={{ "--tone": SEVERITY_TONES[item.severity] || "#94a3b8" }} />
                      <span className="sc-body text-[0.8125rem] flex-1">{item.message}</span>
                      {item.type === "schedule_shoot" && access?.create && (
                        <button type="button" className="sc-btn sc-btn-sm" onClick={() => onSchedule(row.client._id)}>
                          Schedule
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="sc-section-title">
                  <LuLayers />
                  Media stock
                </p>
                <span className="sc-muted text-[0.6875rem]">Ready = free to use · Booked = assigned to a task · Posted = used</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <BucketCard label="Reel concepts" bucket={row.reels} tone="#a855f7" />
                <BucketCard label="Photographs" bucket={row.photos} tone="#0ea5e9" />
                <BucketCard label="Story clips" bucket={row.stories} tone="#f59e0b" />
                <BucketCard label="Raw & B-roll" bucket={row.raw} tone="#64748b" />
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <p className="sc-section-title">
                <LuCalendarDays />
                Plan vs. stock
              </p>
              <div className="sc-panel p-3.5">
                <div className="sc-info-grid">
                  <InfoItem
                    label="Monthly plan"
                    value={`${commitment.reels} reels · ${commitment.posts} posts`}
                    sub={commitment.stories ? `${commitment.stories} stories` : null}
                  />
                  <InfoItem
                    label={`Planned next ${meta?.horizonDays || 30} days`}
                    value={`${upcoming.reel} reels · ${upcoming.photo} photos`}
                    sub={upcoming.story ? `${upcoming.story} stories scheduled` : `${plural(upcoming.total, "content task")}`}
                  />
                  <InfoItem
                    label="Tasks needing media"
                    value={uncovered ? plural(uncovered, "task") : "All covered"}
                    sub={
                      shortfall.reels || shortfall.photos
                        ? `Short ${[shortfall.reels && plural(shortfall.reels, "reel"), shortfall.photos && plural(shortfall.photos, "photo")].filter(Boolean).join(" · ")}`
                        : null
                    }
                  />
                  <InfoItem
                    label="Stock lasts"
                    value={coverage.days === null ? "—" : `${fmtCoverage(coverage.days)}${coverage.until ? ` · until ${fmtDate(coverage.until, { year: false })}` : ""}`}
                    sub={
                      coverage.reelsDays !== null || coverage.photosDays !== null
                        ? `Reels ${fmtCoverage(coverage.reelsDays)} · photos ${fmtCoverage(coverage.photosDays)}`
                        : null
                    }
                  />
                  <InfoItem
                    label="Schedule next shoot by"
                    value={row.recommendedShootBy ? (row.recommendedShootBy <= today ? "Now" : fmtDate(row.recommendedShootBy)) : "—"}
                    sub={`Lead time ${row.settings.leadTimeDays}d · buffer ${row.settings.bufferDays}d`}
                  />
                  <InfoItem
                    label="Shoot reports"
                    value={row.overdueHandover ? `${plural(row.overdueHandover, "report")} overdue` : "On track"}
                  />
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <p className="sc-section-title">
                <LuCalendarPlus />
                Shoots
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  { label: "Last shoot", shoot: row.lastShoot, empty: "No previous shoot" },
                  { label: "Next shoot", shoot: row.nextShoot, empty: "Nothing scheduled" },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="sc-panel p-3 flex items-center gap-3 text-left disabled:cursor-default"
                    disabled={!item.shoot}
                    onClick={() => item.shoot && onOpenShoot(item.shoot._id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="sc-info-label">{item.label}</p>
                      {item.shoot ? (
                        <>
                          <p className="sc-info-value sc-truncate">{item.shoot.title || fmtDate(item.shoot.date)}</p>
                          <ShootDate shoot={item.shoot} today={today} />
                        </>
                      ) : (
                        <p className="sc-subtle text-[0.8125rem]">{item.empty}</p>
                      )}
                    </div>
                    {item.shoot && <LuChevronRight className="h-4 w-4 sc-muted shrink-0" />}
                  </button>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <p className="sc-section-title flex-1">
                  <LuSettings2 />
                  Thresholds
                  <span className="sc-tag">{row.settings.custom ? "Custom" : "Agency default"}</span>
                </p>
                <button type="button" className="sc-btn sc-btn-sm sc-btn-ghost" onClick={() => onThresholds(row.client)}>
                  {meta?.canEditSettings ? "Edit" : "View"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="sc-stat">
                  <span className="sc-stat-label">Lead time</span>
                  <span className="sc-stat-value">{row.settings.leadTimeDays}d</span>
                </div>
                <div className="sc-stat">
                  <span className="sc-stat-label">Amber buffer</span>
                  <span className="sc-stat-value">{row.settings.bufferDays}d</span>
                </div>
                <div className="sc-stat">
                  <span className="sc-stat-label">Min. reels</span>
                  <span className="sc-stat-value">{row.settings.minReels || "Off"}</span>
                </div>
                <div className="sc-stat">
                  <span className="sc-stat-label">Min. photos</span>
                  <span className="sc-stat-value">{row.settings.minPhotos || "Off"}</span>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <MediaLibrary clientId={row.client._id} refreshToken={refreshToken} onChanged={onChanged} />
        )}
      </div>
    </Drawer>
  );
}

/* Main view --------------------------------------------------------------- */

export function InventoryView({ refreshToken, access, compact, onOpenShoot, onSchedule }) {
  const [state, setState] = useState({ key: "", rows: [], meta: null, error: "" });
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [health, setHealth] = useState("all");
  const [smm, setSmm] = useState("");
  const [sort, setSort] = useState({ key: "health", dir: "asc" });
  const [selectedId, setSelectedId] = useState(null);
  const [thresholds, setThresholds] = useState(null);
  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem("sc.invGuide") !== "0";
    } catch {
      return true;
    }
  });
  const toggleGuide = () =>
    setShowGuide((current) => {
      const next = !current;
      try {
        localStorage.setItem("sc.invGuide", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  const key = `${refreshToken}|${reload}`;

  useEffect(() => {
    let active = true;
    shootApi
      .inventory()
      .then((response) => active && setState({ key, rows: response.data || [], meta: response.meta || null, error: "" }))
      .catch((error) => active && setState((current) => ({ ...current, key, error: apiError(error, "Could not load the inventory") })));
    return () => {
      active = false;
    };
  }, [key]);

  const rows = state.rows;
  const meta = state.meta;
  const totals = meta?.totals || {};
  const loading = state.key !== key && !rows.length;
  const refreshing = state.key !== key && rows.length > 0;
  const today = meta?.today || todayKey();

  const smmOptions = useMemo(() => {
    const map = new Map();
    rows.forEach((row) => {
      if (row.smm?._id && !map.has(row.smm._id)) map.set(row.smm._id, { value: row.smm._id, label: row.smm.name || "Unnamed", user: row.smm });
    });
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (health !== "all" && row.health !== health) return false;
      if (smm && row.smm?._id !== smm) return false;
      if (text && !`${row.client.companyName} ${row.client.branch || ""} ${row.smm?.name || ""}`.toLowerCase().includes(text)) return false;
      return true;
    });
    list.sort(SORTERS[sort.key] || SORTERS.health);
    if (sort.dir === "desc") list.reverse();
    return list;
  }, [rows, query, health, smm, sort]);

  const selectedRow = selectedId ? rows.find((row) => row.client._id === selectedId) : null;
  const onSort = (column) =>
    setSort((current) => (current.key === column ? { key: column, dir: current.dir === "asc" ? "desc" : "asc" } : { key: column, dir: "asc" }));
  const filtersActive = query || health !== "all" || smm;
  const clearFilters = () => {
    setQuery("");
    setHealth("all");
    setSmm("");
  };

  const cards = [
    { key: "red", label: "Needs shoot", value: totals.red, foot: "clients low on content", tone: HEALTH_META.red.tone, filter: true },
    { key: "amber", label: "Running low", value: totals.amber, foot: "plan next shoot soon", tone: HEALTH_META.amber.tone, filter: true },
    { key: "green", label: "Healthy", value: totals.green, foot: "enough content ready", tone: HEALTH_META.green.tone, filter: true },
    { key: "reels", label: "Reels ready", value: totals.availableReels, foot: `${fmtNum(totals.reservedReels || 0)} booked for posts`, tone: "#a855f7" },
    { key: "photos", label: "Photos ready", value: totals.availablePhotos, foot: `${fmtNum(totals.reservedPhotos || 0)} booked for posts`, tone: "#0ea5e9" },
    { key: "alerts", label: "Action alerts", value: totals.alerts, foot: "clients needing attention", tone: "#e11d48" },
  ];

  const healthOptions = [
    { value: "all", label: `All${rows.length ? ` · ${rows.length}` : ""}` },
    { value: "red", label: "Needs shoot" },
    { value: "amber", label: "Running low" },
    { value: "green", label: "Healthy" },
    { value: "none", label: "No plan set" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Inventory summary" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <p className="sc-eyebrow">
            Content stock <span className="sc-muted normal-case tracking-normal font-medium">· next {meta?.horizonDays || 30} days</span>
          </p>
          <div className="flex items-center gap-2">
            {refreshing && <span className="sc-refresh-dot" title="Refreshing" />}
            <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={toggleGuide} aria-expanded={showGuide}>
              <LuCircleHelp />
              {showGuide ? "Hide guide" : "How it works"}
            </button>
          </div>
        </div>
        {showGuide && (
          <div className="sc-panel p-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex flex-col gap-1">
              <p className="sc-strong text-[0.75rem] font-bold">1. What is Client Inventory?</p>
              <p className="sc-subtle text-[0.75rem] leading-relaxed">
                Tracks how many <strong>Reels &amp; Photos</strong> each client has ready to post, so you know when to schedule the next shoot before content runs out.
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="sc-strong text-[0.75rem] font-bold">2. Ready vs. Booked vs. Posted</p>
              <p className="sc-subtle text-[0.75rem] leading-relaxed">
                <strong>Ready</strong> = free to use for new posts. <strong>Booked</strong> = assigned to an upcoming task. <strong>Posted</strong> = already published.
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="sc-strong text-[0.75rem] font-bold">3. Status colors</p>
              <p className="sc-subtle text-[0.75rem] leading-relaxed">
                <span style={{ color: HEALTH_META.red.tone, fontWeight: 700 }}>Needs shoot</span> = running out soon ·{" "}
                <span style={{ color: HEALTH_META.amber.tone, fontWeight: 700 }}>Running low</span> = plan shoot soon ·{" "}
                <span style={{ color: HEALTH_META.green.tone, fontWeight: 700 }}>Healthy</span> = enough stock. Click any client for details.
              </p>
            </div>
          </div>
        )}
        <div className="sc-kpis">
          {cards.map((card) =>
            card.filter ? (
              <button
                key={card.key}
                type="button"
                className={`sc-kpi ${health === card.key ? "is-active" : ""}`}
                style={{ "--tone": card.tone }}
                onClick={() => setHealth((current) => (current === card.key ? "all" : card.key))}
                aria-pressed={health === card.key}
                title={`Show ${card.label.toLowerCase()} clients`}
              >
                <span className="sc-kpi-label">
                  <Dot tone={card.tone} />
                  <span className="sc-truncate">{card.label}</span>
                </span>
                {loading ? <Skeleton className="h-7 w-12" /> : <span className="sc-kpi-value">{fmtNum(card.value || 0)}</span>}
                <span className="sc-kpi-foot">{card.foot}</span>
              </button>
            ) : (
              <div key={card.key} className="sc-kpi" style={{ "--tone": card.tone, cursor: "default" }}>
                <span className="sc-kpi-label">
                  <Dot tone={card.tone} />
                  <span className="sc-truncate">{card.label}</span>
                </span>
                {loading ? <Skeleton className="h-7 w-12" /> : <span className="sc-kpi-value">{fmtNum(card.value || 0)}</span>}
                <span className="sc-kpi-foot">{card.foot}</span>
              </div>
            ),
          )}
        </div>
      </section>

      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <label className="sc-input-wrap w-full lg:w-72">
          <LuSearch />
          <input
            className="sc-input"
            type="search"
            placeholder="Search clients or SMMs…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search clients"
          />
        </label>
        <div className="flex items-center gap-2 min-w-0">
          <Segmented options={healthOptions} value={health} onChange={setHealth} ariaLabel="Health filter" className="min-w-0" />
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          {smmOptions.length > 1 && (
            <div className="flex-1 lg:w-52 lg:flex-none">
              <Combobox value={smm} onChange={setSmm} options={smmOptions} placeholder="Any SMM" clearable clearLabel="Any SMM" ariaLabel="SMM filter" />
            </div>
          )}
          {filtersActive && (
            <button type="button" className="sc-btn sc-btn-ghost" onClick={clearFilters}>
              <LuX />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
          {meta?.canEditGlobal && (
            <button type="button" className="sc-btn" onClick={() => setThresholds({ scope: "global" })}>
              <LuSettings2 />
              <span className="hidden sm:inline">Agency defaults</span>
            </button>
          )}
        </div>
      </div>

      {state.error && !rows.length ? (
        <div className="sc-card">
          <EmptyState
            icon={LuTriangleAlert}
            title="Inventory unavailable"
            text={state.error}
            action={
              <button type="button" className="sc-btn" onClick={() => setReload((value) => value + 1)}>
                Try again
              </button>
            }
          />
        </div>
      ) : loading ? (
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: compact ? 4 : 6 }, (_, index) => (
            <Skeleton key={index} className="w-full" style={{ height: compact ? "8.5rem" : "4.25rem" }} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="sc-card">
          <EmptyState
            icon={LuLayers}
            title={rows.length ? "No clients match" : "No clients yet"}
            text={
              rows.length
                ? "Try another health status, SMM or search term."
                : "Active clients you manage will appear here with their media coverage."
            }
            action={
              filtersActive ? (
                <button type="button" className="sc-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null
            }
          />
        </div>
      ) : compact ? (
        <div className="flex flex-col gap-2.5">
          {visible.map((row) => {
            const healthMeta = HEALTH_META[row.health] || HEALTH_META.none;
            return (
              <button
                key={row.client._id}
                type="button"
                className="sc-client-row"
                style={{ "--tone": healthMeta.tone }}
                onClick={() => setSelectedId(row.client._id)}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClientMark client={row.client} size={2} />
                  <div className="min-w-0 flex-1">
                    <p className="sc-strong font-semibold text-[0.875rem] sc-truncate">{row.client.companyName}</p>
                    <p className="sc-subtle text-[0.6875rem] sc-truncate">{row.smm?.name || "No SMM assigned"}</p>
                  </div>
                  <HealthLabel health={row.health} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="sc-stat" style={{ padding: "0.5rem 0.625rem" }}>
                    <span className="sc-stat-label">Reels ready</span>
                    <span className="sc-stat-value" style={{ fontSize: "1rem" }}>
                      {fmtNum(row.reels.Available)}
                    </span>
                    <span className="sc-muted text-[0.625rem]">{fmtNum(row.reels.Reserved)} booked</span>
                  </div>
                  <div className="sc-stat" style={{ padding: "0.5rem 0.625rem" }}>
                    <span className="sc-stat-label">Photos ready</span>
                    <span className="sc-stat-value" style={{ fontSize: "1rem" }}>
                      {fmtNum(row.photos.Available)}
                    </span>
                    <span className="sc-muted text-[0.625rem]">{fmtNum(row.photos.Reserved)} booked</span>
                  </div>
                  <div className="sc-stat" style={{ padding: "0.5rem 0.625rem" }}>
                    <span className="sc-stat-label">Stock lasts</span>
                    <span className="sc-stat-value" style={{ fontSize: "1rem" }}>
                      {fmtCoverage(row.coverage.days)}
                    </span>
                    <span className="sc-muted text-[0.625rem] sc-truncate">
                      {row.nextShoot ? `Next ${fmtDate(row.nextShoot.date, { year: false })}` : "No shoot booked"}
                    </span>
                  </div>
                </div>
                <NextAction row={row} compact />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="sc-card overflow-hidden">
          <div className="sc-table-wrap">
            <table className="sc-table">
              <thead>
                <tr>
                  <th style={{ minWidth: "13rem" }}>
                    <SortHeader label="Client" column="client" sort={sort} onSort={onSort} />
                  </th>
                  <th>
                    <SortHeader label="Status" column="health" sort={sort} onSort={onSort} />
                  </th>
                  <th>
                    <SortHeader label="Reels ready" column="reels" sort={sort} onSort={onSort} />
                  </th>
                  <th>
                    <SortHeader label="Photos ready" column="photos" sort={sort} onSort={onSort} />
                  </th>
                  <th>Monthly plan</th>
                  <th>Next {meta?.horizonDays || 30} days</th>
                  <th>
                    <SortHeader label="Stock lasts" column="coverage" sort={sort} onSort={onSort} />
                  </th>
                  <th>Last shoot</th>
                  <th>
                    <SortHeader label="Next shoot" column="next" sort={sort} onSort={onSort} />
                  </th>
                  <th>What to do</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const uncovered = row.upcoming.uncoveredReel + row.upcoming.uncoveredPhoto;
                  const short = row.shortfall.reels + row.shortfall.photos;
                  return (
                    <tr key={row.client._id} onClick={() => setSelectedId(row.client._id)}>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClientMark client={row.client} size={1.75} />
                          <div className="min-w-0">
                            <p className="sc-strong font-semibold sc-truncate" style={{ maxWidth: "14rem" }}>
                              {row.client.companyName}
                            </p>
                            <p className="sc-subtle text-[0.6875rem] flex items-center gap-1.5 sc-truncate" style={{ maxWidth: "14rem" }}>
                              {row.smm ? (
                                <>
                                  <Avatar user={row.smm} size={1} />
                                  {row.smm.name}
                                </>
                              ) : (
                                "No SMM assigned"
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <HealthLabel health={row.health} mitigated={row.mitigatedByShoot} />
                      </td>
                      <td>
                        <MediaCell bucket={row.reels} />
                      </td>
                      <td>
                        <MediaCell bucket={row.photos} />
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="sc-strong font-semibold">
                          {row.commitment.reels} <span className="sc-subtle font-normal text-[0.75rem]">reels</span> · {row.commitment.posts}{" "}
                          <span className="sc-subtle font-normal text-[0.75rem]">posts</span>
                        </p>
                        {row.commitment.stories > 0 && <p className="sc-muted text-[0.6875rem]">{row.commitment.stories} stories</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="sc-strong font-semibold">
                          {row.upcoming.reel} <span className="sc-subtle font-normal text-[0.75rem]">reels</span> · {row.upcoming.photo}{" "}
                          <span className="sc-subtle font-normal text-[0.75rem]">photos</span>
                        </p>
                        {short > 0 ? (
                          <p className="text-[0.6875rem] font-semibold" style={{ color: "var(--s-danger)" }}>
                            Short {[row.shortfall.reels && `${row.shortfall.reels} reels`, row.shortfall.photos && `${row.shortfall.photos} photos`].filter(Boolean).join(" · ")}
                          </p>
                        ) : (
                          <p className="sc-muted text-[0.6875rem]">{uncovered ? `${uncovered} need media` : row.upcoming.total ? "All covered" : "No tasks planned"}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="sc-strong font-semibold">{fmtCoverage(row.coverage.days)}</p>
                        <p className="sc-muted text-[0.6875rem]">
                          {row.coverage.until ? `runs out ${fmtDate(row.coverage.until, { year: false })}` : "no tasks planned"}
                        </p>
                      </td>
                      <td>
                        <ShootDate shoot={row.lastShoot} today={today} onOpen={onOpenShoot} />
                      </td>
                      <td>
                        <ShootDate shoot={row.nextShoot} today={today} empty="Not scheduled" onOpen={onOpenShoot} />
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            <NextAction row={row} />
                          </div>
                          {access?.create && (row.health === "red" || row.health === "amber") && !row.nextShoot && (
                            <button
                              type="button"
                              className="sc-btn sc-btn-soft sc-btn-sm shrink-0"
                              onClick={(event) => {
                                event.stopPropagation();
                                onSchedule(row.client._id);
                              }}
                            >
                              <LuCalendarPlus />
                              Book
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && rows.length > 0 && (
        <p className="sc-help flex items-start gap-1.5" style={{ marginTop: 0 }}>
          <LuInfo className="h-3.5 w-3.5 shrink-0 mt-px" />
          Health uses each client's own lead time and buffer. Usable = available + reserved + used. Raw clips and B-roll are not counted
          as reels.
        </p>
      )}

      {selectedRow && (
        <ClientInventoryDrawer
          row={selectedRow}
          meta={meta}
          access={access}
          refreshToken={refreshToken}
          onClose={() => setSelectedId(null)}
          onOpenShoot={onOpenShoot}
          onSchedule={onSchedule}
          onThresholds={(client) => setThresholds({ scope: "client", client })}
          onChanged={() => setReload((value) => value + 1)}
        />
      )}
      {thresholds && (
        <ThresholdsModal
          scope={thresholds.scope}
          client={thresholds.client}
          onClose={() => setThresholds(null)}
          onSaved={() => setReload((value) => value + 1)}
        />
      )}
    </div>
  );
}
