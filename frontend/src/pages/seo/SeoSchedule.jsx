import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiSettings, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Drawer, Empty, GhostBtn, PrimaryBtn, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";

const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const shiftDay = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const TemplateDrawer = ({ open, onClose, onSaved }) => {
  const [sections, setSections] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) seoApi.scheduleTemplate().then((r) => setSections(r.data)).catch((e) => toast.error(apiError(e)));
  }, [open]);

  const patchSection = (si, fn) => setSections((arr) => arr.map((s, i) => (i === si ? fn(s) : s)));

  const save = async () => {
    setSaving(true);
    try {
      await seoApi.saveScheduleTemplate(sections);
      toast.success("Schedule updated — applies to days generated from now on");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Configure daily schedule"
      subtitle="Past days keep the checklist they were generated with."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={save} disabled={saving}>Save</PrimaryBtn></>}
    >
      <div className="space-y-5">
        {sections.map((s, si) => (
          <div key={s.key} className="space-y-2">
            <div className="flex gap-2">
              <input className={`${inputCls} font-semibold`} value={s.title} onChange={(e) => patchSection(si, (x) => ({ ...x, title: e.target.value }))} />
              <button className="p-2 text-slate-400 hover:text-rose-500" aria-label="Remove section" onClick={() => setSections((arr) => arr.filter((_, i) => i !== si))}><FiTrash2 size={14} /></button>
            </div>
            {s.items.map((it, ii) => (
              <div key={it.key} className="flex gap-2 pl-4">
                <input className={inputCls} value={it.label} onChange={(e) => patchSection(si, (x) => ({ ...x, items: x.items.map((y, j) => (j === ii ? { ...y, label: e.target.value } : y)) }))} />
                <button className="p-2 text-slate-400 hover:text-rose-500" aria-label="Remove item" onClick={() => patchSection(si, (x) => ({ ...x, items: x.items.filter((_, j) => j !== ii) }))}><FiTrash2 size={14} /></button>
              </div>
            ))}
            <button className="pl-4 text-xs text-emerald-600 hover:underline" onClick={() => patchSection(si, (x) => ({ ...x, items: [...x.items, { key: "", label: "" }] }))}><FiPlus className="inline -mt-0.5" /> Add checklist item</button>
          </div>
        ))}
        <GhostBtn onClick={() => setSections((arr) => [...arr, { key: "", title: "New section", items: [{ key: "", label: "" }] }])}><FiPlus className="inline -mt-0.5 mr-1" />Add section</GhostBtn>
      </div>
    </Drawer>
  );
};

const TeamPanel = () => {
  const [data, setData] = useState(null);
  useEffect(() => { seoApi.teamSchedule(7).then((r) => setData(r.data)).catch(() => {}); }, []);
  if (!data) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Team routine discipline <span className="font-normal text-slate-500">· last 7 days ({fmtDate(data.from)} – {fmtDate(data.to)})</span></h2>
      <div className={tableWrap}>
        <table className="w-full">
          <thead><tr>{["Specialist", "Days opened", "Checklist completion"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.user._id}>
                <td className={td}>{u.user.name}</td>
                <td className={td}>{u.daysOpened}</td>
                <td className={td}>{u.percent == null ? <span className="text-slate-400">No checklist opened</span> : `${u.percent}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const SeoSchedule = ({ meta }) => {
  const isLead = meta.permissions.isLead;
  const canHaveOwn = meta.permissions.isSeoDept;
  const [date, setDate] = useState(istToday());
  const [viewUser, setViewUser] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cfgOpen, setCfgOpen] = useState(false);
  const today = istToday();

  const load = useCallback(() => {
    if (!canHaveOwn && !viewUser) { setLoading(false); return Promise.resolve(); }
    setLoading(true);
    return seoApi
      .schedule({ date, ...(viewUser ? { user: viewUser } : {}) })
      .then((r) => setData(r.data))
      .catch((e) => { setData(null); toast.error(apiError(e)); })
      .finally(() => setLoading(false));
  }, [date, viewUser, canHaveOwn]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (item) => {
    const done = !item.done;
    setData((d) => ({
      ...d,
      sections: d.sections.map((s) => ({ ...s, items: s.items.map((i) => (i.key === item.key ? { ...i, done } : i)) })),
    }));
    try {
      const r = await seoApi.toggleScheduleItem(date, item.key, done);
      setData((d) => ({ ...d, summary: r.data.summary }));
    } catch (e) {
      toast.error(apiError(e));
      load();
    }
  };

  const sel = "px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 text-slate-700 dark:text-slate-200";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <GhostBtn onClick={() => setDate(shiftDay(date, -1))}>←</GhostBtn>
        <input type="date" className={sel} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <GhostBtn onClick={() => setDate(shiftDay(date, 1))} disabled={date >= today}>→</GhostBtn>
        {date !== today && <button className="text-sm text-emerald-600 hover:underline" onClick={() => setDate(today)}>Today</button>}
        {isLead && (
          <>
            <select className={sel} value={viewUser} onChange={(e) => setViewUser(e.target.value)}>
              <option value="">{canHaveOwn ? "My schedule" : "Choose a specialist…"}</option>
              {meta.specialists.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
            <GhostBtn className="ml-auto" onClick={() => setCfgOpen(true)}><FiSettings className="inline -mt-0.5 mr-1" />Configure</GhostBtn>
          </>
        )}
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
      ) : !data ? (
        <Empty>{isLead ? "Choose a specialist to see their checklist." : "Daily schedules are for SEO specialists."}</Empty>
      ) : !data.isWorkingDay ? (
        <Empty>{fmtDate(date)} is not a working day (weekly off or holiday) — no checklist.</Empty>
      ) : data.notGenerated ? (
        <Empty>No checklist was opened on {fmtDate(date)}.</Empty>
      ) : (
        <div className="space-y-4 max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${data.summary.percent}%` }} /></div>
            <span className="text-sm font-semibold tabular-nums">{data.summary.done}/{data.summary.total}</span>
          </div>
          {data.owner && String(data.owner._id) !== "" && viewUser && <p className="text-xs text-slate-500">Viewing {data.owner.name}'s checklist (read-only)</p>}
          {data.sections.map((s) => (
            <section key={s.key} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-sm">
              <h3 className="px-4 py-2.5 text-sm font-bold border-b border-slate-100 dark:border-white/5">{s.title}</h3>
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {s.items.map((it) => (
                  <li key={it.key}>
                    <label className={`flex items-center gap-3 px-4 py-2.5 text-sm ${data.editable ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5" : ""}`}>
                      <input type="checkbox" checked={it.done} disabled={!data.editable} onChange={() => toggle(it)} />
                      <span className={it.done ? "line-through text-slate-400" : ""}>{it.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-xs text-slate-400">This routine tracks process discipline only — it does not replace or double-count your SEO tasks.</p>
        </div>
      )}

      {isLead && <TeamPanel key={date === today ? "t" : "p"} />}
      {isLead && <TemplateDrawer open={cfgOpen} onClose={() => setCfgOpen(false)} onSaved={load} />}
    </div>
  );
};

export default SeoSchedule;
