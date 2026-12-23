import { Fragment, useMemo, useRef, useState } from "react";
import { LuCalendarDays, LuCheck, LuCalendarDays as LuCal, LuChevronDown, LuChevronLeft, LuChevronRight, LuEllipsis, LuListChecks, LuSearch } from "react-icons/lu";
import { clientName, clientOf, fmtDate, idOf, shootKey, shootTitle, todayKey } from "../shootUtils";
import { Combobox, EmptyState, Popover, Segmented, Skeleton } from "./ui";

const CATEGORIES = [
  { key: "Photos", label: "Photos", plural: "Photos", short: "P" },
  { key: "Carousel", label: "Carousel", plural: "Carousels", short: "C" },
  { key: "Reels", label: "Reels", plural: "Reels", short: "R" },
];
const CONTENT_OPTIONS = CATEGORIES.map((cat) => ({ value: cat.key, label: cat.plural }));
const DELIVERED = ["Delivered", "Closed"];

const monthName = (key) => new Date(`${key}-01T00:00:00`).toLocaleString(undefined, { month: "short", year: "numeric" });
const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

// Items that count in `month`: the shoot's own month, or the month an unfinished item was carried to.
const itemsForMonth = (shoot, month, content) => {
  const shootMonth = shootKey(shoot).slice(0, 7);
  return [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])]
    .filter((item) => CATEGORIES.some((cat) => cat.key === item.category) && (!content || item.category === content))
    .filter((item) => (!item.done && item.carriedTo ? item.carriedTo : shootMonth) === month)
    .map((item) => ({ ...item, carriedIn: !item.done && Boolean(item.carriedTo) && shootMonth !== month }));
};

const totalsOf = (entries) => {
  const out = { planned: {}, done: {}, edited: 0, doneAll: 0, plannedAll: 0, delivered: 0 };
  CATEGORIES.forEach((cat) => {
    out.planned[cat.key] = 0;
    out.done[cat.key] = 0;
  });
  entries.forEach(({ shoot, items }) => {
    items.forEach((item) => {
      out.planned[item.category] += 1;
      out.plannedAll += 1;
      if (item.done) {
        out.done[item.category] += 1;
        out.doneAll += 1;
        if (item.editDone) out.edited += 1;
        if (DELIVERED.includes(shoot.status)) out.delivered += 1;
      }
    });
  });
  return out;
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Month picker: year arrows + 12-month grid, with a quick "This month" shortcut.
export function MonthPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(value.slice(0, 4)));
  const anchorRef = useRef(null);
  const current = todayKey().slice(0, 7);
  const selectedYear = Number(value.slice(0, 4));
  const selectedMonth = Number(value.slice(5, 7));
  const label = new Date(`${value}-01T00:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" });
  const pick = (monthIndex) => {
    onChange(`${year}-${String(monthIndex + 1).padStart(2, "0")}`);
    setOpen(false);
  };
  return (
    <div className="sc-md-field">
      <span>Commitment month</span>
      <button
        ref={anchorRef}
        type="button"
        className="sc-md-monthbtn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setYear(selectedYear);
          setOpen((v) => !v);
        }}
      >
        {label}
        <LuCal />
      </button>
      <Popover anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} width="15rem">
        <div className="sc-mp">
          <div className="sc-mp-head">
            <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
              <LuChevronLeft />
            </button>
            <strong>{year}</strong>
            <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
              <LuChevronRight />
            </button>
          </div>
          <div className="sc-mp-grid">
            {MONTH_NAMES.map((name, index) => {
              const on = year === selectedYear && index + 1 === selectedMonth;
              const now = `${year}-${String(index + 1).padStart(2, "0")}` === current;
              return (
                <button key={name} type="button" className={`sc-mp-month ${on ? "is-on" : ""} ${now ? "is-now" : ""}`} onClick={() => pick(index)}>
                  {name}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="sc-btn sc-btn-sm sc-btn-block"
            onClick={() => {
              onChange(current);
              setOpen(false);
            }}
          >
            This month
          </button>
        </div>
      </Popover>
    </div>
  );
}

function ProgressCell({ done, total, parts }) {
  if (!total) return <span className="sc-md-none">No items recorded</span>;
  return (
    <div className="sc-md-progress">
      <p>
        <strong>
          {done}/{total}
        </strong>
        {parts && <span className="sc-muted"> ({parts})</span>}
      </p>
      <div className="sc-md-bar">
        <span style={{ width: `${pct(done, total)}%` }} />
      </div>
      <em>{pct(done, total)}%</em>
    </div>
  );
}

// Editing / Delivery: "Verified" once every captured item is through, otherwise a Verify link that opens the shoot.
function VerifyCell({ done, total, onVerify, nothing }) {
  if (nothing) return <span className="sc-muted">—</span>;
  if (total && done === total) return <span className="sc-md-verified">Verified</span>;
  return (
    <button
      type="button"
      className="sc-md-link"
      onClick={(event) => {
        event.stopPropagation();
        onVerify();
      }}
    >
      Verify
    </button>
  );
}

function RowMenu({ expanded, onToggle, onOpen }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className="sc-md-dots"
        aria-label="Row actions"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <LuEllipsis />
      </button>
      <Popover anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} align="end" width="11rem">
        <button type="button" className="sc-menu-item" onClick={() => { setOpen(false); onToggle(); }}>
          {expanded ? "Collapse details" : "Expand details"}
        </button>
        <button type="button" className="sc-menu-item" onClick={() => { setOpen(false); onOpen(); }}>
          Open shoot
        </button>
      </Popover>
    </>
  );
}

function ShootBlock({ shoot, items, month, onOpen }) {
  const [open, setOpen] = useState(() => ({ Photos: true, Carousel: true, Reels: true }));
  const delivered = DELIVERED.includes(shoot.status);
  const carriedIn = items.filter((item) => item.carriedIn).length;
  return (
    <div className="sc-md-shoot">
      <div className="sc-md-shoot-head">
        <LuCalendarDays />
        <button type="button" className="sc-md-shoot-title" onClick={() => onOpen?.(shoot)} title="Open shoot">
          {shootTitle(shoot)} · {fmtDate(shootKey(shoot), { year: false })}
          {shoot.assignedTo?.name ? ` · ${shoot.assignedTo.name}` : ""}
        </button>
        <span className="sc-md-sep" />
        <span className="sc-md-tag">Commitment month: {monthName(month)}</span>
        {carriedIn > 0 && <span className="sc-md-tag is-carry">Carry-forward · {carriedIn}</span>}
      </div>
      {CATEGORIES.map((cat) => {
        const list = items.filter((item) => item.category === cat.key);
        if (!list.length) return null;
        const done = list.filter((item) => item.done).length;
        const expanded = open[cat.key];
        return (
          <div key={cat.key} className="sc-md-group">
            <button type="button" className="sc-md-group-head" onClick={() => setOpen((current) => ({ ...current, [cat.key]: !expanded }))} aria-expanded={expanded}>
              {expanded ? <LuChevronDown /> : <LuChevronRight />}
              {cat.label} · {done}/{list.length} captured
            </button>
            {expanded && (
              <table className="sc-md-items">
                <thead>
                  <tr>
                    <th>Deliverable</th>
                    <th>Type</th>
                    <th>Capture status</th>
                    <th>Editing task</th>
                    <th>Delivery status</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item, index) => (
                    <tr key={`${item.text}-${index}`}>
                      <td>
                        {item.text}
                        {item.extra && <span className="sc-md-tag is-extra">Extra</span>}
                        {item.carriedIn && <span className="sc-md-tag is-carry">Carry-forward</span>}
                      </td>
                      <td>{cat.label === "Carousel" ? "Carousel" : cat.label === "Reels" ? "Reel" : "Photo"}</td>
                      <td>
                        {item.done ? (
                          <span className="sc-md-capture is-done">
                            <LuCheck /> Captured
                          </span>
                        ) : (
                          <span className="sc-md-capture">
                            <i /> Capture pending
                          </span>
                        )}
                      </td>
                      <td>
                        {!item.done ? (
                          "—"
                        ) : (
                          <button type="button" className="sc-md-link" onClick={() => onOpen?.(shoot)}>
                            View linked task
                          </button>
                        )}
                      </td>
                      <td>{!item.done ? "—" : delivered ? "Delivered" : "Not verified"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function MonthlyDeliverables({ shoots, loading, onOpen }) {
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [client, setClient] = useState("");
  const [branch, setBranch] = useState("");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [by, setBy] = useState("client");
  const [expanded, setExpanded] = useState(() => new Set());

  const clientOptions = useMemo(() => {
    const map = new Map();
    shoots.forEach((shoot) => {
      const id = idOf(shoot.client);
      if (id) map.set(id, clientName(shoot));
    });
    return [...map.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [shoots]);

  const branchOptions = useMemo(
    () =>
      [...new Set(shoots.map((shoot) => clientOf(shoot)?.branch).filter(Boolean))].sort().map((value) => ({ value, label: value })),
    [shoots],
  );

  const groups = useMemo(() => {
    const text = query.trim().toLowerCase();
    const map = new Map();
    shoots.forEach((shoot) => {
      if (client && idOf(shoot.client) !== client) return;
      if (branch && clientOf(shoot)?.branch !== branch) return;
      if (text && !`${clientName(shoot)} ${shootTitle(shoot)}`.toLowerCase().includes(text)) return;
      const items = itemsForMonth(shoot, month, content);
      const key = by === "client" ? idOf(shoot.client) || "none" : String(shoot._id);
      if (!items.length) {
        // Shot this month, but everything was carried to another month: keep the client visible.
        const carried = [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])].find((item) => !item.done && item.carriedTo);
        if (!carried || shootKey(shoot).slice(0, 7) !== month || map.has(key)) return;
        map.set(key, { key, shoot, entries: [], carryNote: `${monthName(carried.carriedTo)} commitment · ${fmtDate(shootKey(shoot), { year: false })} shoot date` });
        return;
      }
      if (!map.has(key) || map.get(key).carryNote) map.set(key, { key, shoot, entries: [] });
      map.get(key).entries.push({ shoot, items });
    });
    return [...map.values()]
      .map((group) => {
        group.entries.sort((a, b) => shootKey(a.shoot).localeCompare(shootKey(b.shoot)));
        return { ...group, totals: totalsOf(group.entries) };
      })
      .sort((a, b) => (by === "client" ? clientName(a.shoot).localeCompare(clientName(b.shoot)) : shootKey(a.shoot).localeCompare(shootKey(b.shoot))));
  }, [shoots, month, client, branch, content, query, by]);

  const grand = useMemo(() => totalsOf(groups.flatMap((group) => group.entries)), [groups]);
  const toggle = (key) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="sc-md">
      <div>
        <h2 className="sc-md-title">Monthly deliverables</h2>
        <p className="sc-subtle">Track planned content from capture to delivery.</p>
      </div>

      <div className="sc-md-filters">
        <MonthPicker value={month} onChange={setMonth} />
        <div className="sc-md-select">
          <Combobox value={client} onChange={setClient} options={clientOptions} placeholder="All clients" clearable clearLabel="All clients" ariaLabel="Client filter" />
        </div>
        <div className="sc-md-select">
          <Combobox value={branch} onChange={setBranch} options={branchOptions} placeholder="All branches" clearable clearLabel="All branches" ariaLabel="Branch filter" />
        </div>
        <div className="sc-md-select">
          <Combobox value={content} onChange={setContent} options={CONTENT_OPTIONS} placeholder="Content type" clearable clearLabel="All content" ariaLabel="Content type filter" />
        </div>
        <label className="sc-input-wrap sc-md-search">
          <LuSearch />
          <input className="sc-input" type="search" placeholder="Search clients…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search clients" />
        </label>
        <span className="sc-md-vr" />
        <Segmented
          className="sc-md-seg"
          ariaLabel="Group by"
          value={by}
          onChange={setBy}
          options={[
            { value: "client", label: "By client" },
            { value: "shoot", label: "By shoot" },
          ]}
        />
      </div>

      <p className="sc-md-summary">
        <strong>{grand.plannedAll} planned</strong> · <strong>{grand.doneAll} captured</strong> · <strong>{grand.plannedAll - grand.doneAll} capture pending</strong>
      </p>

      {loading && !shoots.length ? (
        <div className="sc-card p-4 flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="sc-card">
          <EmptyState icon={LuListChecks} title="No deliverables for this month" text="Planned photos, carousels and reels counted in this commitment month will appear here." />
        </div>
      ) : (
        <div className="sc-card overflow-hidden">
          <div className="sc-table-wrap sc-md-wrap">
            <table className="sc-md-table">
              <thead>
                <tr>
                  <th rowSpan={2} className="is-left">{by === "client" ? "Client" : "Shoot"}</th>
                  <th colSpan={3} className="is-group">Planned content</th>
                  <th rowSpan={2}>Captured</th>
                  <th rowSpan={2}>Editing</th>
                  <th rowSpan={2}>Delivery</th>
                  <th rowSpan={2}>Action</th>
                </tr>
                <tr>
                  {CATEGORIES.map((cat) => (
                    <th key={cat.key} className="is-sub">{cat.plural}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  const open = expanded.has(group.key) && group.entries.length > 0;
                  const t = group.totals;
                  const parts = CATEGORIES.map((cat) => `${t.done[cat.key]}/${t.planned[cat.key]}`).join(", ");
                  const carry = group.entries.some((entry) => entry.items.some((item) => item.carriedIn));
                  return (
                    <Fragment key={group.key}>
                      <tr className={`sc-md-row ${open ? "is-open" : ""}`} onClick={() => group.entries.length && toggle(group.key)}>
                        <td className="is-left">
                          <span className="sc-md-name">
                            {open ? <LuChevronDown /> : <LuChevronRight />}
                            <span>
                              <strong>{by === "client" ? clientName(group.shoot) : `${clientName(group.shoot)}`}</strong>
                              {by === "shoot" && (
                                <small>
                                  {shootTitle(group.shoot)} · {fmtDate(shootKey(group.shoot), { year: false })}
                                </small>
                              )}
                              {group.carryNote && (
                                <small>
                                  <span className="sc-md-tag is-carry">Carry-forward</span>
                                  {group.carryNote}
                                </small>
                              )}
                              {by === "client" && !group.carryNote && (clientOf(group.shoot)?.branch || carry) && (
                                <small>
                                  {carry && <span className="sc-md-tag is-carry">Carry-forward</span>}
                                  {clientOf(group.shoot)?.branch}
                                </small>
                              )}
                            </span>
                          </span>
                        </td>
                        {CATEGORIES.map((cat) => (
                          <td key={cat.key}>{group.carryNote ? "—" : t.planned[cat.key]}</td>
                        ))}
                        <td className="is-progress">
                          <ProgressCell done={t.doneAll} total={t.plannedAll} parts={parts} />
                        </td>
                        <td>
                          <VerifyCell nothing={!t.doneAll} done={t.edited} total={t.doneAll} onVerify={() => onOpen?.(group.entries[0].shoot)} />
                        </td>
                        <td>
                          <VerifyCell nothing={!t.doneAll} done={t.delivered} total={t.doneAll} onVerify={() => onOpen?.(group.entries[0].shoot)} />
                        </td>
                        <td>
                          <RowMenu expanded={open} onToggle={() => toggle(group.key)} onOpen={() => onOpen?.((group.entries[0] || group).shoot)} />
                        </td>
                      </tr>
                      {open && (
                        <tr className="sc-md-detail">
                          <td colSpan={8}>
                            {group.entries.map(({ shoot, items }) => (
                              <ShootBlock key={shoot._id} shoot={shoot} items={items} month={month} onOpen={onOpen} />
                            ))}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
