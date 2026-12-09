import { Fragment, useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiChevronDown, FiChevronRight, FiSettings, FiTrendingUp } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Avatar, Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Toolbar, inputCls, tableWrap, td, th } from "./seoUi";
import { Loading, monthOptions, selCls } from "./seoShared";

const scoreTone = (s) => (s == null ? "text-slate-400" : s >= 90 ? "text-emerald-600" : s >= 70 ? "text-blue-600" : s >= 50 ? "text-amber-600" : "text-rose-600");

const DETAIL = {
  commitment: (d) => d && `${d.verified} of ${d.planned} committed units verified`,
  onTime: (d) => d && `${d.onTime} of ${d.counted} tasks delivered by the due date${d.exempt ? ` · ${d.exempt} exempt (approved delay/blocker)` : ""}`,
  quality: (d) => d && `${d.firstPass} of ${d.reviewed} verified tasks passed first time${d.errorLogEntries ? ` · ${d.errorLogEntries} Quality error-log entr${d.errorLogEntries > 1 ? "ies" : "y"} (−${d.penalty} pts)` : ""}`,
  issues: (d) => d && `${d.resolved} of ${d.assigned} assigned technical issues fixed`,
  outcomes: (d) => d && `Average progress across ${d.goals} measured goal${d.goals > 1 ? "s" : ""}`,
  discipline: (d) => d && [d.scheduleDays ? `Daily schedule ${d.schedulePct}% over ${d.scheduleDays} day(s)` : null, d.reportsDue ? `${d.reportsOnTime} of ${d.reportsDue} reports on time` : null].filter(Boolean).join(" · "),
};

const ConfigDrawer = ({ open, onClose, data, components, onSaved }) => {
  const [conf, setConf] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && data) setConf(JSON.parse(JSON.stringify(data))); }, [open, data]);
  if (!conf) return <Drawer open={false} onClose={onClose} />;

  const sum = (k) => components.reduce((a, c) => a + (Number(conf.profiles[k].weights[c.key]) || 0), 0);
  const setVal = (profile, group, key, v) => setConf((c) => ({ ...c, profiles: { ...c.profiles, [profile]: { ...c.profiles[profile], [group]: { ...c.profiles[profile][group], [key]: v } } } }));

  const save = async () => {
    setBusy(true);
    try { await seoApi.saveKpiConfig(conf); toast.success("KPI settings saved"); onSaved(); onClose(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={open} onClose={onClose} width="max-w-2xl" title="KPI weights & targets"
      subtitle="A component scores 100 when the employee reaches its target. Weights for each profile must add up to 100."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn disabled={busy} onClick={save}>Save settings</PrimaryBtn></>}>
      <div className="space-y-6">
        {[["specialist", "SEO Specialist"], ["lead", "SEO Lead"]].map(([k, label]) => (
          <section key={k}>
            <div className="flex items-center justify-between mb-2"><h3 className="text-sm font-bold">{label}</h3><span className={`text-xs font-semibold ${Math.abs(sum(k) - 100) < 0.01 ? "text-emerald-600" : "text-rose-600"}`}>Weights total {sum(k)}</span></div>
            <div className={tableWrap}>
              <table className="w-full">
                <thead><tr><th className={th}>Component</th><th className={th}>Weight %</th><th className={th}>Target %</th></tr></thead>
                <tbody>
                  {components.map((c) => (
                    <tr key={c.key}>
                      <td className={td}>{c.label}</td>
                      <td className={td}><input type="number" min="0" max="100" className={`${inputCls} w-24`} value={conf.profiles[k].weights[c.key]} onChange={(e) => setVal(k, "weights", c.key, e.target.value)} /></td>
                      <td className={td}><input type="number" min="1" max="100" className={`${inputCls} w-24`} value={conf.profiles[k].targets[c.key]} onChange={(e) => setVal(k, "targets", c.key, e.target.value)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        <section className="grid grid-cols-3 gap-3">
          <Field label="Quality points per error-log entry" hint="Quality module entries against the employee"><input type="number" min="0" max="50" className={inputCls} value={conf.errorPenaltyPerEntry} onChange={(e) => setConf((c) => ({ ...c, errorPenaltyPerEntry: e.target.value }))} /></Field>
          <Field label="Maximum quality deduction"><input type="number" min="0" max="100" className={inputCls} value={conf.errorPenaltyCap} onChange={(e) => setConf((c) => ({ ...c, errorPenaltyCap: e.target.value }))} /></Field>
          <Field label="Report due day" hint="Of the following month"><input type="number" min="1" max="28" className={inputCls} value={conf.reportDueDay} onChange={(e) => setConf((c) => ({ ...c, reportDueDay: e.target.value }))} /></Field>
        </section>
      </div>
    </Drawer>
  );
};

const SeoKpi = () => {
  const [month, setMonth] = useState(monthOptions(1)[0].key);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({});
  const [config, setConfig] = useState(false);

  const load = useCallback(() => seoApi.kpi(month).then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))), [month]);
  useEffect(() => { setData(null); load(); }, [load]);

  const profile = (k) => (k === "lead" ? "SEO Lead" : "SEO Specialist");

  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <PageShell title="Team KPI" icon={FiTrendingUp} guide="kpi" compact subtitle={data?.isLead === false ? "Your work performance, calculated from verified records." : "Employee work performance, calculated from verified records."}
      actions={data?.canConfigure && <GhostBtn className="!px-3 !py-2 !text-xs" onClick={() => setConfig(true)}><FiSettings className="inline -mt-0.5 mr-1" />Weights & targets</GhostBtn>}>
      <Toolbar className="!p-2.5 !gap-2">
        <select className={cSel} value={month} onChange={(e) => setMonth(e.target.value)}>{monthOptions(18).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
        {data?.partial && <Badge tone="amber">Month in progress — only work already due is counted</Badge>}
      </Toolbar>

      {!data ? <Loading /> : data.employees.length === 0 ? <Empty compact>No SEO employees to score.</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr><th className={cTh} />{["Employee", "Score", "Data used", ...data.components.map((c) => c.label)].map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead>
            <tbody>
              {data.employees.map((e) => (
                <Fragment key={e.user._id}>
                  <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setOpen((o) => ({ ...o, [e.user._id]: !o[e.user._id] }))}>
                    <td className={cTd}>{open[e.user._id] ? <FiChevronDown /> : <FiChevronRight />}</td>
                    <td className={cTd}><Avatar user={e.user} size={20} /><div className="text-[11px] text-slate-400 ml-7">{profile(e.profileKey)}</div></td>
                    <td className={`${cTd} text-base font-bold ${scoreTone(e.total)}`}>{e.total == null ? <span className="text-xs font-normal text-slate-400">No data</span> : e.total}</td>
                    <td className={cTd}>{e.coverage}% of weight</td>
                    {e.components.map((c) => (
                      <td key={c.key} className={cTd}>
                        {c.applicable ? <><span className={`font-semibold ${scoreTone(c.score)}`}>{c.value}%</span><span className="text-[10px] text-slate-400"> / {c.target}%</span></> : <span className="text-[11px] text-slate-300" title="Nothing to measure this month — weight is shared across the other components">n/a</span>}
                      </td>
                    ))}
                  </tr>
                  {open[e.user._id] && (
                    <tr>
                      <td className={cTd} />
                      <td className={`${cTd} bg-slate-50/60 dark:bg-white/[0.03]`} colSpan={4 + data.components.length}>
                        <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                          {e.components.map((c) => (
                            <li key={c.key}><b>{c.label}</b> (weight {c.weight}%): {c.applicable ? `${c.value}% against a ${c.target}% target → ${c.score} points. ${DETAIL[c.key](c.detail) || ""}` : "no data this month — not scored."}</li>
                          ))}
                          {e.exempt > 0 && <li className="text-slate-400">{e.exempt} task(s) excluded from commitment and on-time because a lead approved a client delay or blocker.</li>}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <ul className="text-[11px] text-slate-500 space-y-0.5 list-disc pl-5">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      )}
      {data?.canConfigure && <ConfigDrawer open={config} onClose={() => setConfig(false)} data={data.config} components={data.components} onSaved={load} />}
    </PageShell>
  );
};

export default SeoKpi;
