import { useRef, useState } from "react";
import {
  LuSearch,
  LuSlidersHorizontal,
  LuX,
  LuChevronDown,
  LuChevronUp,
  LuCircleDot,
  LuBuilding2,
  LuMapPin,
  LuUser,
  LuCamera,
  LuBeer,
  LuLayers,
  LuCircleCheck,
  LuClipboardList,
  LuCalendarCheck,
  LuVideo,
  LuClock,
  LuFilm,
  LuRefreshCw,
  LuPackageCheck,
  LuCircleX,
  LuClapperboard,
  LuLayoutGrid,
  LuSmartphone,
  LuArrowRight,
  LuLock,
  LuCalendarClock,
} from "react-icons/lu";
import {
  MONTHLY_DEFS,
  LIVE_FLOW,
  LIVE_EXCEPTIONS,
  STATUS_META,
  paletteVars,
  PRIMARY_STATUSES,
  EXCEPTION_STATUSES,
  SHOOT_TYPES,
  SHOOT_TYPE_ICONS,
  statusTone,
} from "../shootConfig";
import { fmtNum, RANGE_PRESETS, presetRange, rangeLabel, isKey } from "../shootUtils";
import { ChoiceGroup, Combobox, Dot, Field, Modal, Popover, Segmented, Skeleton } from "./ui";

/* KPI strip --------------------------------------------------------------- */

const MONTHLY_ICONS = {
  total: LuLayers,
  completed: LuCircleCheck,
  pending: LuClock,
  delivered: LuPackageCheck,
  cancelled: LuCircleX,
};

const LIVE_ICONS = {
  Planning: LuClipboardList,
  Confirmed: LuCalendarCheck,
  "Ready to Shoot": LuVideo,
  "In Progress": LuClock,
  "Shoot Completed": LuCircleCheck,
  "Post Production": LuFilm,
  Delivered: LuPackageCheck,
  Closed: LuLock,
  "Reshoot Required": LuRefreshCw,
  Postponed: LuCalendarClock,
  Cancelled: LuCircleX,
};

function DashCard({ icon: Icon, label, hint, value, tone, active, loading, onClick, className = "" }) {
  return (
    <button
      type="button"
      className={`sc-kpi sc-dash-card ${active ? "is-active" : ""} ${className}`}
      style={paletteVars(tone)}
      onClick={onClick}
      aria-pressed={active}
      title={`${hint} — click to ${active ? "clear" : "filter"}`}
    >
      {Icon && (
        <span className="sc-kpi-icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className="sc-kpi-label">
        <span className="sc-truncate">{label}</span>
      </span>
      {loading ? <Skeleton className="h-8 w-14" /> : <span className="sc-kpi-value">{fmtNum(value)}</span>}
    </button>
  );
}

export function KpiStrip({ kpis, statuses, milestone, onSelectMonthly, onSelectLive, loading, periodLabel, shootType, onShootType, typeCounts, pubShoot, onPubShoot, categoryCounts }) {
  const liveActive = (status) => statuses.includes(status);
  return (
    <section aria-label="Shoot summary" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <p className="sc-eyebrow mr-auto">
          Summary <span className="sc-muted normal-case tracking-normal font-medium">· {periodLabel}</span>
        </p>
        <Segmented
          size="sm"
          className="sc-seg-xs"
          ariaLabel="Filter by shoot category"
          value={pubShoot || ""}
          onChange={onPubShoot}
          options={[
            { value: "", tone: "#4f46e5", icon: LuLayoutGrid, label: `All shoots · ${categoryCounts?.all || 0}` },
            { value: "normal", tone: "#0ea5e9", icon: LuClapperboard, label: `Normal shoot · ${categoryCounts?.normal || 0}` },
            { value: "pub", tone: "#d97706", icon: LuBeer, label: `Pub shoot · ${categoryCounts?.pub || 0}` },
          ]}
        />
        <Segmented
          size="sm"
          className="sc-seg-xs"
          ariaLabel="Filter by shoot type"
          value={shootType || ""}
          onChange={onShootType}
          options={[
            { value: "", tone: "#4f46e5", label: `All devices · ${typeCounts?.all || 0}` },
            { value: "DSLR", tone: "#2563eb", icon: LuCamera, label: `DSLR · ${typeCounts?.dslr || 0}` },
            { value: "Phone Shoot", tone: "#7c3aed", icon: LuSmartphone, label: `Phone · ${typeCounts?.phone || 0}` },
          ]}
        />
      </div>

      <div className="sc-dash-block">
        <p className="sc-dash-title">Monthly Performance <span className="sc-muted">What has been achieved</span></p>
        <div className="sc-dash-monthly">
          {MONTHLY_DEFS.map((def) => (
            <DashCard
              key={def.key}
              icon={MONTHLY_ICONS[def.key]}
              label={def.label}
              hint={def.hint}
              value={kpis.monthly?.[def.key] || 0}
              tone={def.tone}
              active={def.key === "total" ? !milestone && !statuses.length : milestone === def.key}
              loading={loading}
              onClick={() => onSelectMonthly(def.key)}
            />
          ))}
        </div>
      </div>

      <div className="sc-dash-block">
        <p className="sc-dash-title">Live Workflow <span className="sc-muted">Where each shoot stands now</span></p>
        <div className="sc-dash-flow">
          {LIVE_FLOW.map((def, index) => (
            <div key={def.status} className="sc-dash-step">
              <DashCard
                icon={LIVE_ICONS[def.status]}
                label={def.label}
                hint={STATUS_META[def.status]?.hint || ""}
                value={kpis.live?.[def.status] || 0}
                tone={def.status}
                active={liveActive(def.status)}
                loading={loading}
                onClick={() => onSelectLive(def.status)}
              />
              {index < LIVE_FLOW.length - 1 && <LuArrowRight className="sc-dash-arrow" aria-hidden="true" />}
            </div>
          ))}
        </div>
        <div className="sc-dash-exceptions">
          <span className="sc-dash-exc-label">Exceptions</span>
          {LIVE_EXCEPTIONS.map((def) => (
            <DashCard
              key={def.status}
              icon={LIVE_ICONS[def.status]}
              label={def.label}
              hint={STATUS_META[def.status]?.hint || ""}
              value={kpis.live?.[def.status] || 0}
              tone={def.status}
              active={liveActive(def.status)}
              loading={loading}
              onClick={() => onSelectLive(def.status)}
              className="is-exception"
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/* Filter controls --------------------------------------------------------- */

function SearchBox({ value, onChange, className = "" }) {
  return (
    <label className={`sc-input-wrap ${className}`}>
      <LuSearch />
      <input
        className="sc-input"
        type="search"
        placeholder="Search shoots, clients, people…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Search shoots"
      />
    </label>
  );
}

function StatusChecklist({ statuses, onChange }) {
  const toggle = (status) =>
    onChange(statuses.includes(status) ? statuses.filter((item) => item !== status) : [...statuses, status]);
  const renderGroup = (label, list) => (
    <div>
      <div className="sc-menu-label">{label}</div>
      {list.map((status) => (
        <label key={status} className="sc-menu-item cursor-pointer">
          <input type="checkbox" className="sc-check" checked={statuses.includes(status)} onChange={() => toggle(status)} />
          <Dot tone={statusTone(status)} />
          <span className="flex-1">{status}</span>
        </label>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col">
      {renderGroup("Workflow", PRIMARY_STATUSES)}
      {renderGroup("Exceptions", EXCEPTION_STATUSES)}
    </div>
  );
}

function StatusFilterButton({ statuses, onChange }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  return (
    <>
      <button ref={anchorRef} type="button" className="sc-btn" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <LuCircleDot />
        Status
        {statuses.length > 0 && <span className="sc-count-badge">{statuses.length}</span>}
        <LuChevronDown className="sc-muted" />
      </button>
      <Popover anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} width="15rem">
        <StatusChecklist statuses={statuses} onChange={onChange} />
        {statuses.length > 0 && (
          <div className="px-1 pt-1">
            <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm sc-btn-block" onClick={() => onChange([])}>
              Clear status filter
            </button>
          </div>
        )}
      </Popover>
    </>
  );
}

function RangeFields({ range, setRange }) {
  const activePreset = RANGE_PRESETS.find((preset) => {
    const value = presetRange(preset.key);
    return value.from === range.from && value.to === range.to;
  })?.key;
  return (
    <Field label="Date range" help={rangeLabel(range.from, range.to)}>
      <ChoiceGroup
        options={RANGE_PRESETS.map((preset) => ({ value: preset.key, label: preset.label }))}
        value={activePreset}
        onChange={(key) => setRange(presetRange(key))}
      />
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <input
          type="date"
          className="sc-input"
          value={range.from}
          max={range.to}
          aria-label="From date"
          onChange={(event) => isKey(event.target.value) && setRange({ ...range, from: event.target.value })}
        />
        <input
          type="date"
          className="sc-input"
          value={range.to}
          min={range.from}
          aria-label="To date"
          onChange={(event) => isKey(event.target.value) && setRange({ ...range, to: event.target.value })}
        />
      </div>
    </Field>
  );
}

function FilterFields({ filters, set, options, includePrimary, showRange, range, setRange }) {
  return (
    <div className="flex flex-col gap-4">
      {showRange && <RangeFields range={range} setRange={setRange} />}
      {includePrimary && (
        <Field label="Client">
          <Combobox
            value={filters.client}
            onChange={(value) => set("client", value)}
            options={options.clients}
            placeholder="All clients"
            clearable
            clearLabel="All clients"
            icon={LuBuilding2}
          />
        </Field>
      )}
      <Field label="Social Media Manager">
        <Combobox
          value={filters.smm}
          onChange={(value) => set("smm", value)}
          options={options.smms}
          placeholder="Any SMM"
          clearable
          clearLabel="Any SMM"
        />
      </Field>
      <Field label="Cinematographer">
        <Combobox
          value={filters.cinematographer}
          onChange={(value) => set("cinematographer", value)}
          options={options.cinematographers}
          placeholder="Any lead cinematographer"
          clearable
          clearLabel="Any cinematographer"
        />
      </Field>
      <Field label="Assigned team member">
        <Combobox
          value={filters.member}
          onChange={(value) => set("member", value)}
          options={options.members}
          placeholder="Anyone on the team"
          clearable
          clearLabel="Anyone"
        />
      </Field>
      <Field label="Shoot type">
        <ChoiceGroup
          options={[{ value: "", label: "All" }, ...SHOOT_TYPES.map((type) => ({ value: type, label: type, icon: SHOOT_TYPE_ICONS[type] }))]}
          value={filters.shootType}
          onChange={(value) => set("shootType", value)}
        />
      </Field>
      <Field label="Shoot category">
        <ChoiceGroup
          options={[
            { value: "", label: "All" },
            { value: "normal", label: "Normal shoot" },
            { value: "pub", label: "Pub shoot" },
          ]}
          value={filters.pubShoot || ""}
          onChange={(value) => set("pubShoot", value)}
        />
      </Field>
      <Field label="Location">
        <label className="sc-input-wrap">
          <LuMapPin />
          <input
            className="sc-input"
            placeholder="Area, venue or city"
            value={filters.location}
            onChange={(event) => set("location", event.target.value)}
          />
        </label>
      </Field>
      {includePrimary && (
        <Field label="Status">
          <div className="sc-panel p-1">
            <StatusChecklist statuses={filters.statuses} onChange={(value) => set("statuses", value)} />
          </div>
        </Field>
      )}
    </div>
  );
}

export function FilterBar({ filters, setFilters, options, compact, showRange, range, setRange, activeCount, onClear, resultCount, currentUserId }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  const set = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const secondaryCount = ["smm", "cinematographer", "member", "shootType", "pubShoot", "location"].filter((key) => filters[key]).length;
  const mineOnly = Boolean(currentUserId && filters.member === currentUserId);
  const toggleMine = () => set("member", mineOnly ? "" : currentUserId);

  if (compact) {
    return (
      <>
        <div className="flex items-center gap-2">
          <SearchBox value={filters.q} onChange={(value) => set("q", value)} className="flex-1" />
          {currentUserId && (
            <button
              type="button"
              className={`sc-btn ${mineOnly ? "sc-btn-soft" : ""}`}
              onClick={toggleMine}
              aria-pressed={mineOnly}
              title="Show only shoots I am on"
            >
              <LuUser />
              Mine
            </button>
          )}
          <button type="button" className="sc-btn" onClick={() => setSheetOpen(true)} aria-label="Filters">
            <LuSlidersHorizontal />
            {activeCount - (filters.q ? 1 : 0) > 0 && <span className="sc-count-badge">{activeCount - (filters.q ? 1 : 0)}</span>}
          </button>
        </div>
        <Modal
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title="Filters"
          subtitle="Narrow the shoots shown in every view"
          footer={
            <>
              <button type="button" className="sc-btn sc-btn-ghost mr-auto" onClick={onClear} disabled={!activeCount}>
                Clear all
              </button>
              <button type="button" className="sc-btn sc-btn-primary" onClick={() => setSheetOpen(false)}>
                Show {resultCount} shoot{resultCount === 1 ? "" : "s"}
              </button>
            </>
          }
        >
          <FilterFields
            filters={filters}
            set={set}
            options={options}
            includePrimary
            showRange={showRange}
            range={range}
            setRange={setRange}
          />
        </Modal>
      </>
    );
  }

  return (
    <div className="sc-filterbar">
      <SearchBox value={filters.q} onChange={(value) => set("q", value)} className="w-full sm:w-52 lg:w-60" />
      <div className="w-52">
        <Combobox
          value={filters.client}
          onChange={(value) => set("client", value)}
          options={options.clients}
          placeholder="All clients"
          clearable
          clearLabel="All clients"
          icon={LuBuilding2}
          ariaLabel="Client filter"
        />
      </div>
      <StatusFilterButton statuses={filters.statuses} onChange={(value) => set("statuses", value)} />
      {currentUserId && (
        <button
          type="button"
          className={`sc-btn ${mineOnly ? "sc-btn-soft" : ""}`}
          onClick={toggleMine}
          aria-pressed={mineOnly}
          title="Show only shoots I am assigned to"
        >
          <LuUser />
          My shoots
        </button>
      )}
      <button ref={moreRef} type="button" className="sc-btn" onClick={() => setMoreOpen((value) => !value)} aria-expanded={moreOpen}>
        <LuSlidersHorizontal />
        More filters
        {secondaryCount > 0 && <span className="sc-count-badge">{secondaryCount}</span>}
      </button>
      <Popover anchorRef={moreRef} open={moreOpen} onClose={() => setMoreOpen(false)} width="22rem">
        <div className="p-2.5">
          <FilterFields filters={filters} set={set} options={options} showRange={showRange} range={range} setRange={setRange} />
        </div>
      </Popover>
      {activeCount > 0 && (
        <button type="button" className="sc-btn sc-btn-ghost" onClick={onClear}>
          <LuX />
          Clear filters
        </button>
      )}
    </div>
  );
}

export function ActiveFilterChips({ filters, setFilters, options }) {
  const chips = [];
  const label = (list, value) => list.find((option) => option.value === value)?.label || "Selected";
  const remove = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  if (filters.client) chips.push({ key: "client", text: `Client: ${label(options.clients, filters.client)}`, clear: () => remove("client", "") });
  if (filters.statuses.length) {
    chips.push({
      key: "statuses",
      text: `Status: ${filters.statuses.length > 2 ? `${filters.statuses.length} selected` : filters.statuses.join(", ")}`,
      clear: () => remove("statuses", []),
    });
  }
  if (filters.milestone) {
    const def = MONTHLY_DEFS.find((item) => item.key === filters.milestone);
    chips.push({ key: "milestone", text: `Performance: ${def?.label || filters.milestone}`, clear: () => remove("milestone", "") });
  }
  if (filters.smm) chips.push({ key: "smm", text: `SMM: ${label(options.smms, filters.smm)}`, clear: () => remove("smm", "") });
  if (filters.cinematographer) {
    chips.push({
      key: "cinematographer",
      text: `Lead: ${label(options.cinematographers, filters.cinematographer)}`,
      clear: () => remove("cinematographer", ""),
    });
  }
  if (filters.member) chips.push({ key: "member", text: `Team: ${label(options.members, filters.member)}`, clear: () => remove("member", "") });
  if (filters.shootType) chips.push({ key: "shootType", text: filters.shootType, clear: () => remove("shootType", "") });
  if (filters.pubShoot) chips.push({ key: "pubShoot", text: filters.pubShoot === "pub" ? "Pub shoot" : "Normal shoot", clear: () => remove("pubShoot", "") });
  if (filters.location) chips.push({ key: "location", text: `Location: ${filters.location}`, clear: () => remove("location", "") });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <span key={chip.key} className="sc-filter-chip">
          <span className="sc-truncate">{chip.text}</span>
          <button type="button" onClick={chip.clear} aria-label={`Remove ${chip.text}`}>
            <LuX className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
