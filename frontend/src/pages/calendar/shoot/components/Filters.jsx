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
  statusLabel,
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

const GRAY_STAGES = ["Delivered", "Closed"];

function MonthlyPerformance({ kpis, loading, onSelect, selected = [] }) {
  const isOn = (list) => !!list && list.length > 0 && list.every((status) => selected.includes(status));
  const k = kpis || {};
  const sp = k.split || {};
  const completed = (k.completed || 0) + (k.post || 0) + (k.delivered || 0) + (k.closed || 0);
  const pending = (k.awaiting || 0) + (k.confirmed || 0) + (k.ready || 0) + (k.inProgress || 0) + (k.reshoot || 0);
  const cancelled = k.cancelled || 0;
  const editing = (k.completed || 0) + (k.post || 0);
  const total = k.total || 0;
  const cards = [
    { key: "total", label: "Total shoots", note: "All statuses", value: total, bg: "#e8f0fe", fg: "#0f172a", sub: `${sp.total?.dslr || 0} DSLR · ${sp.total?.phone || 0} Phone` },
    { key: "completed", label: "Shoots completed", note: "Completed + Editing + Delivered + Closed", value: completed, bg: "#e6f6ea", fg: "#0f2e1a", statuses: ["Shoot Completed", "Post Production", "Delivered", "Closed"] },
    { key: "pending", label: "Shoots pending", note: "Planning + Confirmed + Ready + In progress + Reshoot", value: pending, bg: "#fff4dc", fg: "#7a1d12", statuses: ["Planning", "Confirmed", "Ready to Shoot", "In Progress", "Reshoot Required"] },
    { key: "editing", label: "Editing pending", note: "Completed + Editing pending", value: editing, bg: "#ece8fb", fg: "#1e1650", sub: `${k.completed || 0} completed · ${k.post || 0} editing`, statuses: ["Shoot Completed", "Post Production"] },
    { key: "delivered", label: "Delivered", note: "Delivered + Closed", value: (k.delivered || 0) + (k.closed || 0), bg: "#eceef1", fg: "#334155", statuses: ["Delivered", "Closed"] },
    { key: "cancelled", label: "Cancelled", note: "Cancelled only", value: cancelled, bg: "#fde8e8", fg: "#7a1d12", statuses: ["Cancelled"] },
  ];
  const stages = [
    { key: "awaiting", status: "Planning", label: "Planning", value: k.awaiting || 0 },
    { key: "confirmed", status: "Confirmed", label: "Confirmed", value: k.confirmed || 0 },
    { key: "ready", status: "Ready to Shoot", label: "Ready to shoot", value: k.ready || 0 },
    { key: "inProgress", status: "In Progress", label: "In progress", value: k.inProgress || 0 },
    { key: "completed", status: "Shoot Completed", label: "Completed", value: k.completed || 0 },
    { key: "post", status: "Post Production", label: "Editing Pending", value: k.post || 0 },
    { key: "delivered", status: "Delivered", label: "Delivered", value: k.delivered || 0 },
    { key: "closed", status: "Closed", label: "Closed", value: k.closed || 0 },
    { key: "reshoot", status: "Reshoot Required", label: "Reshoot", value: k.reshoot || 0 },
    { key: "cancelled", status: "Cancelled", label: "Cancelled", value: k.cancelled || 0 },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(9.5rem, 1fr))" }}>
        {cards.map((c) => (
          <button
            key={c.key}
            type="button"
            className="text-left rounded-xl px-4 py-3 border-0 cursor-pointer"
            aria-pressed={isOn(c.statuses)}
            style={{ background: c.bg, color: c.fg, border: `2px solid ${isOn(c.statuses) ? c.fg : "transparent"}` }}
            onClick={() => onSelect({ key: c.key, label: c.label, statuses: c.statuses || null })}
          >
            <div className="text-sm font-semibold">{c.label}</div>
            {loading ? <Skeleton className="h-8 w-14" /> : <div className="text-3xl font-bold leading-tight">{fmtNum(c.value)}</div>}
            {c.sub && <div className="text-xs opacity-70">{c.sub}</div>}
            {c.note && <div className="mt-1 border-t border-black/10 pt-1 text-[11px] leading-snug opacity-60">{c.note}</div>}
          </button>
        ))}
      </div>
      <div className="border-t border-slate-200 pt-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 className="text-base font-bold m-0">Live workflow</h3>
          <span className="text-xs sc-muted">{total} shoots across all stages</span>
        </div>
        <p className="text-xs sc-muted m-0">Current stage counts</p>
        <div className="flex flex-wrap gap-2">
          {stages.map((st) => (
            <button
              key={st.key}
              type="button"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold cursor-pointer"
              style={{ color: GRAY_STAGES.includes(st.status) ? "#475569" : statusTone(st.status), background: GRAY_STAGES.includes(st.status) ? "#eceef1" : `${statusTone(st.status)}14`, border: `${isOn([st.status]) ? 2 : 1}px solid ${isOn([st.status]) ? statusTone(st.status) : `${statusTone(st.status)}40`}`, boxShadow: isOn([st.status]) ? `0 0 0 2px ${statusTone(st.status)}22` : "none" }}
              aria-pressed={isOn([st.status])}
              onClick={() => onSelect({ key: st.key, label: st.label, statuses: [st.status] })}
            >
              {st.label}
              <span className="font-bold">{loading ? "–" : fmtNum(st.value)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function KpiStrip({ kpis, statuses, onSelect, expanded, onToggle, loading, periodLabel, shootType, onShootType, typeCounts, pubShoot, onPubShoot, categoryCounts }) {
  const defs = expanded ? KPI_DEFS : KPI_DEFS.slice(0, KPI_PRIMARY_COUNT);
  const isActive = (def) => (def.statuses ? def.statuses.every((status) => statuses.includes(status)) : !statuses.length);

  return (
    <section aria-label="Shoot summary" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <p className="sc-eyebrow mr-auto">
          Monthly performance <span className="sc-muted normal-case tracking-normal font-medium">· {periodLabel}</span>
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
      {<MonthlyPerformance kpis={kpis} loading={loading} onSelect={onSelect} selected={statuses} />}
      {false && <div className="sc-kpis is-expanded">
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
              <span className="sc-kpi-label">
                <Dot tone={tone} />
                <span className="sc-truncate">{def.label}</span>
              </span>
              {loading ? (
                <Skeleton className="h-8 w-14" />
              ) : (
                <span className="sc-kpi-value">
                  {fmtNum(value)}
                </span>
              )}
              </button>
          );
        })}
      </div>}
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
          <span className="flex-1">{statusLabel(status)}</span>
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
