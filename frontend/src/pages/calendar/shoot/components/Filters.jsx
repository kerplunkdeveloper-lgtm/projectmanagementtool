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
} from "react-icons/lu";
import {
  KPI_DEFS,
  KPI_PRIMARY_COUNT,
  PRIMARY_STATUSES,
  EXCEPTION_STATUSES,
  SHOOT_TYPES,
  SHOOT_TYPE_ICONS,
  statusTone,
} from "../shootConfig";
import { fmtNum, RANGE_PRESETS, presetRange, rangeLabel, isKey } from "../shootUtils";
import { ChoiceGroup, Combobox, Dot, Field, Modal, Popover, Segmented, Skeleton } from "./ui";

/* KPI strip --------------------------------------------------------------- */

const KPI_ICONS = {
  total: LuLayers,
  completed: LuCircleCheck,
  awaiting: LuClipboardList,
  confirmed: LuCalendarCheck,
  ready: LuVideo,
  inProgress: LuClock,
  post: LuFilm,
  reshoot: LuRefreshCw,
  delivered: LuPackageCheck,
  cancelled: LuCircleX,
};

export function KpiStrip({ kpis, statuses, onSelect, expanded, onToggle, loading, periodLabel, shootType, onShootType, typeCounts, pubShoot, onPubShoot, categoryCounts }) {
  const defs = expanded ? KPI_DEFS : KPI_DEFS.slice(0, KPI_PRIMARY_COUNT);
  const isActive = (def) => (def.statuses ? def.statuses.every((status) => statuses.includes(status)) : !statuses.length);

  return (
    <section aria-label="Shoot summary" className="flex flex-col gap-2.5">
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
        <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" onClick={onToggle} aria-expanded={expanded}>
          {expanded ? <LuChevronUp /> : <LuChevronDown />}
          {expanded ? "Fewer metrics" : `All ${KPI_DEFS.length} metrics`}
        </button>
      </div>
      <div className={`sc-kpis ${expanded ? "is-expanded" : ""}`}>
        {defs.map((def) => {
          const tone = def.statuses ? statusTone(def.statuses[0]) : "#0e7ca8";
          const value = kpis[def.key] || 0;
          return (
              <button
                key={def.key}
                type="button"
                className={`sc-kpi ${isActive(def) ? "is-active" : ""}`}
                style={{ "--tone": tone }}
                onClick={() => onSelect(def)}
                aria-pressed={isActive(def)}
                title={def.statuses ? `Click to ${isActive(def) ? "remove" : "add"} ${def.label.toLowerCase()} in the filter (select several to combine)` : "Show all statuses"}
              >
              {KPI_ICONS[def.key] && (
                <span className="sc-kpi-icon" aria-hidden="true">
                  {(() => {
                    const Icon = KPI_ICONS[def.key];
                    return <Icon />;
                  })()}
                </span>
              )}
              <span className="sc-kpi-label">
                <Dot tone={tone} />
                <span className="sc-truncate">{def.label}</span>
              </span>
              {loading ? (
                <Skeleton className="h-8 w-14" />
              ) : (
                <span className="sc-kpi-value">
                  {fmtNum(value)}
                  {def.key !== "total" && <span className="sc-kpi-of">/ {fmtNum(kpis.total || 0)}</span>}
                </span>
              )}
              {loading ? (
                <>
                  <Skeleton className="h-3 w-20" />
                  <span className="sc-kpi-split">
                    <Skeleton className="h-5 w-16 sc-skel-round" />
                    <Skeleton className="h-5 w-16 sc-skel-round" />
                  </span>
                </>
              ) : (
                <span className="sc-kpi-split" title="DSLR shoots · Phone shoots">
                  <span className="sc-kpi-split-item is-dslr">
                    <LuCamera />
                    {fmtNum(kpis.split?.[def.key]?.dslr || 0)} DSLR
                  </span>
                  <span className="sc-kpi-split-item is-phone">
                    <LuSmartphone />
                    {fmtNum(kpis.split?.[def.key]?.phone || 0)} Phone
                  </span>
                </span>
              )}
              </button>
          );
        })}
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
      <SearchBox value={filters.q} onChange={(value) => set("q", value)} className="w-full sm:w-64 lg:w-72" />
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
