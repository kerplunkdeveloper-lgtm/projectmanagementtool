import { useEffect, useMemo, useState } from "react";
import { LuLayoutDashboard, LuCalendarDays, LuListChecks, LuScissors, LuImage, LuImages, LuFilm } from "react-icons/lu";
import { apiError, fmtDate, isoToKey } from "../shootUtils";
import toast from "react-hot-toast";
import { shootApi } from "../shootApi";
import { Banner, Skeleton, StatusPill } from "./ui";

export const PAGE_TABS = [
  { key: "dashboard", label: "Dashboard", icon: LuLayoutDashboard },
  { key: "calendar", label: "Shoot Calendar", icon: LuCalendarDays },
  { key: "deliverables", label: "All Month Deliverables", icon: LuListChecks },
  { key: "editing", label: "Editing Tasks", icon: LuScissors },
];

export function PageTabBar({ value, onChange }) {
  return (
    <div className="sc-card flex items-center gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Shoot calendar sections">
      {PAGE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            className={`sc-btn sc-btn-sm shrink-0 ${active ? "sc-btn-primary" : "sc-btn-ghost"}`}
            onClick={() => onChange(tab.key)}
          >
            <Icon />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/* Shared stat --------------------------------------------------------------- */

const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

function Stat({ label, value, sub, tone, card }) {
  return (
    <div
      className={`flex flex-col gap-1 px-5 py-4${card ? " rounded-2xl border" : ""}`}
      style={card ? { background: card.bg, borderColor: card.border } : undefined}
    >
      <span className="text-[0.75rem] font-medium sc-subtle">{label}</span>
      <span className="text-[1.625rem] font-semibold leading-none tabular-nums sc-strong" style={tone ? { color: tone } : undefined}>
        {value}
      </span>
      {sub && <span className="text-[0.6875rem] sc-subtle">{sub}</span>}
    </div>
  );
}

/* Editing tracker (all clients) ------------------------------------------ */

const CAT_META = {
  Photos: { icon: LuImage, cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  Carousel: { icon: LuImages, cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  Reels: { icon: LuFilm, cls: "bg-purple-500/10 text-purple-700 dark:text-purple-300" },
};

// Every completed photo / carousel / reel with an empty checkbox. Tick it once editing is finished;
// when all of a shoot's items are ticked, the shoot can be moved to Delivered.
export function EditingTasksTab({ period, refreshToken }) {
  const key = `${period.from}|${period.to}|${refreshToken}`;
  const [state, setState] = useState({ key: "", list: [], error: "" });
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let active = true;
    shootApi
      .editingTasks({ startDate: period.from, endDate: period.to })
      .then((list) => active && setState({ key, list: list || [], error: "" }))
      .catch((error) => active && setState({ key, list: [], error: apiError(error, "Could not load editing tasks") }));
    return () => {
      active = false;
    };
  }, [key, period.from, period.to]);

  const loading = state.key !== key;
  const itemId = (item) => `${item.shoot}-${item.list}-${item.index}`;
  const toggle = async (item) => {
    const done = !item.editDone;
    const id = itemId(item);
    setBusy(id);
    setState((current) => ({ ...current, list: current.list.map((entry) => (itemId(entry) === id ? { ...entry, editDone: done } : entry)) }));
    try {
      await shootApi.setEditingDone(item.shoot, { list: item.list, index: item.index, text: item.text, done });
    } catch (error) {
      setState((current) => ({ ...current, list: current.list.map((entry) => (itemId(entry) === id ? { ...entry, editDone: !done } : entry)) }));
      toast.error(apiError(error, "Could not update"));
    } finally {
      setBusy(null);
    }
  };

  const [fClient, setFClient] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fCat, setFCat] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");
  const [q, setQ] = useState("");

  const options = useMemo(() => {
    const uniq = (list) => [...new Set(list.filter(Boolean))].sort((x, y) => x.localeCompare(y));
    return {
      clients: uniq(state.list.map((item) => item.client?.companyName)),
      statuses: uniq(state.list.map((item) => item.shootStatus)),
    };
  }, [state.list]);

  // One group per shoot (a continuous shoot's days are one group). Progress always counts the
  // whole shoot; the filters only decide which items/groups are listed.
  const groups = useMemo(() => {
    const map = new Map();
    state.list.forEach((item) => {
      const gid = item.series || item.shoot;
      if (!map.has(gid)) map.set(gid, { id: gid, client: item.client?.companyName || "—", title: item.shootTitle, date: item.shootDate, status: item.shootStatus, items: [] });
      map.get(gid).items.push(item);
    });
    const needle = q.trim().toLowerCase();
    return [...map.values()]
      .map((group) => {
        const day = group.date ? isoToKey(group.date) : "";
        const groupOk =
          (!fClient || group.client === fClient) &&
          (!fStatus || group.status === fStatus) &&
          (!fFrom || (day && day >= fFrom)) &&
          (!fTo || (day && day <= fTo));
        const visible = groupOk
          ? group.items.filter(
              (item) =>
                (!fCat || item.category === fCat) &&
                (filter === "open" ? !item.editDone : filter === "done" ? item.editDone : true) &&
                (!needle || `${item.text} ${group.client} ${group.title}`.toLowerCase().includes(needle)),
            )
          : [];
        return { ...group, visible, edited: group.items.filter((item) => item.editDone).length };
      })
      .filter((group) => group.visible.length);
  }, [state.list, filter, fClient, fStatus, fCat, fFrom, fTo, q]);

  const total = state.list.length;
  const edited = state.list.filter((item) => item.editDone).length;
  const shown = groups.reduce((sum, group) => sum + group.visible.length, 0);
  const filtered = !!(fClient || fStatus || fCat || fFrom || fTo || q.trim() || filter !== "all");
  const clear = () => {
    setFClient("");
    setFStatus("");
    setFCat("");
    setFFrom("");
    setFTo("");
    setQ("");
    setFilter("all");
  };
  const sel = "sc-input sc-input-sm";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Completed deliverables" value={total} sub="ready for editing" tone="#4f46e5" />
        <Stat label="Edited" value={`${edited}/${total}`} sub={`${pct(edited, total)}% done`} tone="#059669" />
        <Stat label="Editing pending" value={total - edited} sub="not ticked yet" tone="#ea580c" />
      </div>

      <div className="sc-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
          <p className="sc-section-title">
            Editing tasks <span className="ml-1 font-normal sc-subtle">{filtered ? `${shown} of ${total}` : total} items</span>
          </p>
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
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <input type="search" className={sel} style={{ width: "13rem" }} placeholder="Search item, client…" value={q} onChange={(event) => setQ(event.target.value)} aria-label="Search" />
          <select className={sel} style={{ width: "auto", minWidth: "10rem" }} value={fClient} onChange={(event) => setFClient(event.target.value)} aria-label="Filter by client">
            <option value="">All clients</option>
            {options.clients.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select className={sel} style={{ width: "auto", minWidth: "9rem" }} value={fStatus} onChange={(event) => setFStatus(event.target.value)} aria-label="Filter by shoot status">
            <option value="">All statuses</option>
            {options.statuses.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select className={sel} style={{ width: "auto", minWidth: "8.5rem" }} value={fCat} onChange={(event) => setFCat(event.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {["Photos", "Carousel", "Reels"].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <input type="date" className={sel} style={{ width: "auto" }} value={fFrom} max={fTo || undefined} onChange={(event) => setFFrom(event.target.value)} aria-label="From date" />
          <span className="text-[0.75rem] sc-subtle">to</span>
          <input type="date" className={sel} style={{ width: "auto" }} value={fTo} min={fFrom || undefined} onChange={(event) => setFTo(event.target.value)} aria-label="To date" />
          {filtered && (
            <button type="button" className="text-[0.75rem] font-medium text-indigo-600 hover:underline" onClick={clear}>
              Clear
            </button>
          )}
        </div>
        <p className="px-4 pb-3 text-[0.75rem] sc-subtle">Tick a photo / carousel / reel once its editing is finished. When every item of a shoot is ticked, the shoot can be moved to Delivered.</p>
        {state.error && <Banner tone="#ef4444">{state.error}</Banner>}
        {loading ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <p className="sc-help px-4 pb-4">{total ? "Nothing here for this filter." : "No completed deliverables in this month yet — complete photos / carousels / reels in a shoot first."}</p>
        ) : (
          groups.map((group) => {
            const ready = group.edited === group.items.length;
            return (
              <div key={group.id} className="border-t" style={{ borderColor: "var(--s-border)" }}>
                <div className="flex flex-wrap items-center gap-2 bg-black/[0.02] px-4 py-2">
                  <span className="font-bold sc-strong">{group.client}</span>
                  <span className="text-[0.75rem] sc-subtle">
                    {group.title}
                    {group.date ? ` · ${fmtDate(isoToKey(group.date), { year: false })}` : ""}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <StatusPill status={group.status} />
                    <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums ${ready ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {ready ? "Ready to deliver" : `${group.edited}/${group.items.length} edited`}
                    </span>
                  </span>
                </div>
                <ul>
                  {group.visible.map((item) => {
                    const meta = CAT_META[item.category];
                    const Icon = meta?.icon;
                    return (
                      <li key={itemId(item)} className="flex items-center gap-3 border-t px-4 py-2" style={{ borderColor: "var(--s-border)" }}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                          checked={item.editDone}
                          disabled={busy === itemId(item)}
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
          })
        )}
      </div>
    </div>
  );
}
