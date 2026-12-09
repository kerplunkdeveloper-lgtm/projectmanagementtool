import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FiArchive, FiKey, FiPlus, FiRotateCcw, FiSearch, FiUpload } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Segmented, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Change, Loading, NoProjects, ProjectSelect, RankSpark, downloadBlob, fmtNum, istToday, selCls, useSeoProjects } from "./seoShared";

const MOVE_TONE = { Up: "green", Down: "red", Lost: "red", New: "blue", Same: "slate", "Not checked": "slate", "Not ranking": "slate" };
const PRIORITY_TONE = { High: "red", Medium: "amber", Low: "slate" };
const TEMPLATE_CSV = "keyword,group,intent,target url,location,device,search engine,position,search volume,priority,date\r\nbest seo agency,Core services,Commercial,/seo-services,Chennai,Desktop,Google,12,880,High,\r\n";

const emptyForm = { keyword: "", group: "", intent: "", targetUrl: "", location: "", device: "Desktop", searchEngine: "Google", priority: "Medium", searchVolume: "", position: "", baselinePosition: "", checkedAt: "" };

const KeywordDrawer = ({ open, onClose, meta, project, editing, groups, onSaved }) => {
  const [f, setF] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setF(editing ? { ...emptyForm, ...editing, searchVolume: editing.searchVolume ?? "", baselinePosition: editing.baselinePosition ?? "", position: "" } : emptyForm);
  }, [open, editing]);

  const submit = async () => {
    if (!f.keyword.trim()) return toast.error("Keyword is required");
    setSaving(true);
    try {
      const body = { keyword: f.keyword, group: f.group, intent: f.intent, targetUrl: f.targetUrl, location: f.location, device: f.device, searchEngine: f.searchEngine, priority: f.priority, searchVolume: f.searchVolume === "" ? null : f.searchVolume };
      if (editing) {
        body.baselinePosition = f.baselinePosition === "" ? null : f.baselinePosition;
        await seoApi.updateKeyword(editing._id, body);
      } else {
        if (f.baselinePosition !== "") body.baselinePosition = f.baselinePosition;
        if (f.position !== "") { body.position = f.position; body.checkedAt = f.checkedAt || undefined; }
        await seoApi.createKeyword(project._id, body);
      }
      toast.success(editing ? "Keyword updated" : "Keyword added");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title={editing ? "Edit keyword" : "Add keyword"}
      subtitle="The same keyword can be tracked for different locations, devices and search engines."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save"}</PrimaryBtn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Keyword" required full><input className={inputCls} value={f.keyword} onChange={(e) => set("keyword", e.target.value)} /></Field>
        <Field label="Keyword group">
          <input className={inputCls} list="seo-kw-groups" value={f.group} onChange={(e) => set("group", e.target.value)} placeholder="e.g. Core services" />
          <datalist id="seo-kw-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </Field>
        <Field label="Search intent">
          <select className={inputCls} value={f.intent} onChange={(e) => set("intent", e.target.value)}>
            <option value="">Not set</option>
            {meta.keyword.intents.map((i) => <option key={i}>{i}</option>)}
          </select>
        </Field>
        <Field label="Target URL" full><input className={inputCls} value={f.targetUrl} onChange={(e) => set("targetUrl", e.target.value)} placeholder="Page that should rank for this keyword" /></Field>
        <Field label="Target location"><input className={inputCls} value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="City / region / country" /></Field>
        <Field label="Priority">
          <select className={inputCls} value={f.priority} onChange={(e) => set("priority", e.target.value)}>{meta.keyword.priorities.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
        <Field label="Device">
          <select className={inputCls} value={f.device} onChange={(e) => set("device", e.target.value)}>{meta.keyword.devices.map((d) => <option key={d}>{d}</option>)}</select>
        </Field>
        <Field label="Search engine">
          <select className={inputCls} value={f.searchEngine} onChange={(e) => set("searchEngine", e.target.value)}>{meta.keyword.engines.map((d) => <option key={d}>{d}</option>)}</select>
        </Field>
        <Field label="Search volume (monthly)" hint="Leave empty if unknown"><input type="number" min="0" className={inputCls} value={f.searchVolume} onChange={(e) => set("searchVolume", e.target.value)} /></Field>
        <Field label="Baseline position" hint={editing ? "Only leads can change a recorded baseline" : "Position when work started, if known"}>
          <input type="number" min="1" max="1000" className={inputCls} value={f.baselinePosition} onChange={(e) => set("baselinePosition", e.target.value)} />
        </Field>
        {!editing && (
          <>
            <Field label="Current position" hint="From your rank check"><input type="number" min="1" max="1000" className={inputCls} value={f.position} onChange={(e) => set("position", e.target.value)} /></Field>
            <Field label="Checked on"><input type="date" max={istToday()} className={inputCls} value={f.checkedAt} onChange={(e) => set("checkedAt", e.target.value)} /></Field>
          </>
        )}
      </div>
    </Drawer>
  );
};

const KeywordDetail = ({ id, onClose, onChanged, onEdit }) => {
  const [data, setData] = useState(null);
  const [check, setCheck] = useState({ position: "", searchVolume: "", checkedAt: "", note: "", notRanking: false });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => seoApi.keywordHistory(id).then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))), [id]);
  useEffect(() => { setData(null); setCheck({ position: "", searchVolume: "", checkedAt: "", note: "", notRanking: false }); if (id) load(); }, [id, load]);

  const record = async () => {
    if (!check.notRanking && check.position === "") return toast.error("Enter the position, or tick “not ranking”");
    setBusy(true);
    try {
      await seoApi.recordCheck(id, { position: check.notRanking ? null : check.position, searchVolume: check.searchVolume === "" ? null : check.searchVolume, checkedAt: check.checkedAt || undefined, note: check.note });
      toast.success("Rank check recorded");
      setCheck({ position: "", searchVolume: "", checkedAt: "", note: "", notRanking: false });
      await load();
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const archive = async () => {
    if (!window.confirm("Archive this keyword? Its history is kept.")) return;
    try { await seoApi.archiveKeyword(id); toast.success("Keyword archived"); onChanged(); onClose(); } catch (e) { toast.error(apiError(e)); }
  };

  const k = data?.keyword;
  return (
    <Drawer open={!!id} onClose={onClose} width="max-w-2xl" title={k?.keyword || "Keyword"}
      subtitle={k ? [k.location, k.device, k.searchEngine].filter(Boolean).join(" · ") : ""}
      footer={k && <><GhostBtn onClick={() => onEdit(k)}>Edit details</GhostBtn><GhostBtn onClick={archive}><FiArchive className="inline -mt-0.5 mr-1" />Archive</GhostBtn></>}>
      {!k ? <Loading /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-4 gap-3 text-center">
            {[["Baseline", k.baselinePosition], ["Current", k.currentPosition], ["Previous", k.previousPosition], ["Volume", k.searchVolume]].map(([l, v]) => (
              <div key={l} className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
                <div className="text-xs text-slate-500">{l}</div>
                <div className="text-lg font-bold">{v == null ? (l === "Current" && k.lastChecked ? "NR" : "—") : fmtNum(v)}</div>
              </div>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            Movement: <Badge tone={MOVE_TONE[k.movement]}>{k.movement}</Badge> <Change value={k.change} />
            {k.lastChecked && <> · last checked {fmtDate(k.lastChecked)}</>}
            {k.targetUrl && <> · target <span className="font-mono">{k.targetUrl}</span></>}
          </div>
          <section>
            <h3 className="text-sm font-bold mb-2">Rank trend</h3>
            <RankSpark history={data.history} />
          </section>
          <section className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-3">
            <h3 className="text-sm font-bold">Record a rank check</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Position"><input type="number" min="1" max="1000" disabled={check.notRanking} className={inputCls} value={check.position} onChange={(e) => setCheck((c) => ({ ...c, position: e.target.value }))} /></Field>
              <Field label="Checked on"><input type="date" max={istToday()} className={inputCls} value={check.checkedAt} onChange={(e) => setCheck((c) => ({ ...c, checkedAt: e.target.value }))} /></Field>
              <Field label="Search volume"><input type="number" min="0" className={inputCls} value={check.searchVolume} onChange={(e) => setCheck((c) => ({ ...c, searchVolume: e.target.value }))} /></Field>
              <Field label="Note"><input className={inputCls} value={check.note} onChange={(e) => setCheck((c) => ({ ...c, note: e.target.value }))} /></Field>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={check.notRanking} onChange={(e) => setCheck((c) => ({ ...c, notRanking: e.target.checked }))} /> Checked — not ranking in the results checked
            </label>
            <div className="flex justify-end"><PrimaryBtn onClick={record} disabled={busy}>Record check</PrimaryBtn></div>
          </section>
          <section>
            <h3 className="text-sm font-bold mb-2">History ({data.history.length})</h3>
            <div className={tableWrap}>
              <table className="w-full">
                <thead><tr>{["Checked", "Position", "Volume", "Source", "By", "Note"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {[...data.history].reverse().slice(0, 60).map((h) => (
                    <tr key={h._id}>
                      <td className={td}>{fmtDate(h.checkedAt)}</td>
                      <td className={td}>{h.position ?? "Not ranking"}</td>
                      <td className={td}>{fmtNum(h.searchVolume)}</td>
                      <td className={td}>{h.source}</td>
                      <td className={td}>{h.by?.name || "—"}</td>
                      <td className={td}>{h.note || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
};

const ImportDrawer = ({ open, onClose, project, onDone }) => {
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setCsv(""); setPreview(null); } }, [open]);

  const readFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { setCsv(String(reader.result || "")); setPreview(null); };
    reader.readAsText(file);
  };
  const run = async (apply) => {
    setBusy(true);
    try {
      const r = await seoApi.importKeywords(project._id, csv, apply);
      setPreview(r.data);
      if (apply) { toast.success(`${r.data.created} added, ${r.data.updated} updated`); onDone(); }
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} width="max-w-2xl" title="Import keywords from CSV"
      subtitle="Existing keywords (same keyword, location, device and engine) are updated; a position in the file is recorded as a new rank check."
      footer={<><GhostBtn onClick={onClose}>Close</GhostBtn><GhostBtn disabled={busy || !csv.trim()} onClick={() => run(false)}>Preview</GhostBtn><PrimaryBtn disabled={busy || !preview || preview.applied || !(preview.toCreate + preview.toUpdate)} onClick={() => run(true)}>Import {preview && !preview.applied ? `${preview.toCreate + preview.toUpdate} keywords` : ""}</PrimaryBtn></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} />
          <button type="button" className="underline text-emerald-600" onClick={() => downloadBlob(new Blob([TEMPLATE_CSV], { type: "text/csv" }), "keyword-import-template.csv")}>Download template</button>
        </div>
        <textarea rows={9} className={`${inputCls} font-mono text-xs`} value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); }} placeholder="Paste CSV here. A “keyword” column is required; group, intent, target url, location, device, search engine, position, search volume, priority and date (YYYY-MM-DD) are optional." />
        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              {[["To add", preview.toCreate], ["To update", preview.toUpdate], ["Rejected rows", preview.errors.length]].map(([l, v]) => (
                <div key={l} className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-bold">{v}</div></div>
              ))}
            </div>
            {preview.applied && <div className="text-sm text-emerald-600 font-semibold">Import complete.</div>}
            {preview.errors.length > 0 && (
              <ul className="text-xs text-rose-600 space-y-1 max-h-40 overflow-auto">{preview.errors.slice(0, 50).map((e, i) => <li key={i}>Line {e.line}: {e.message}</li>)}</ul>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
};

const SeoKeywords = ({ meta }) => {
  const { projects, projectId, project, select } = useSeoProjects();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("register"); // register | opportunities | archived
  const [filters, setFilters] = useState({ q: "", group: "", priority: "", movement: "" });
  const [drawer, setDrawer] = useState(null); // { editing } | null
  const [importing, setImporting] = useState(false);
  const [detailId, setDetailId] = useState(null);

  const load = useCallback(() => {
    if (!projectId) return Promise.resolve();
    setLoading(true);
    return seoApi.keywords(projectId, view === "archived").then((r) => setData(r.data)).catch((e) => toast.error(apiError(e))).finally(() => setLoading(false));
  }, [projectId, view]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = filters.q.trim().toLowerCase();
    return data.keywords.filter((k) =>
      (!q || k.keyword.toLowerCase().includes(q) || (k.targetUrl || "").toLowerCase().includes(q)) &&
      (!filters.group || k.group === filters.group) && (!filters.priority || k.priority === filters.priority) && (!filters.movement || k.movement === filters.movement));
  }, [data, filters]);

  if (!projects) return <PageShell title="Keyword Tracking"><Loading /></PageShell>;
  if (!projects.length) return <PageShell title="Keyword Tracking"><NoProjects /></PageShell>;

  const s = data?.summary;
  const restore = async (k) => { try { await seoApi.restoreKeyword(k._id); toast.success("Keyword restored"); load(); } catch (e) { toast.error(apiError(e)); } };
  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;
  const cSel = "px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-700 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <PageShell
      title="Keyword Tracking"
      icon={FiKey}
      guide="keywords"
      compact
      subtitle="Exact, location-specific rank checks. Search Console average position is a different measure and is recorded under Integrations → Performance figures."
      actions={view !== "archived" && (
        <div className="flex gap-2">
          <GhostBtn className="!px-3 !py-2 !text-xs" onClick={() => setImporting(true)}><FiUpload className="inline -mt-0.5 mr-1" />Import CSV</GhostBtn>
          <PrimaryBtn className="!px-3 !py-2 !text-xs" onClick={() => setDrawer({ editing: null })}><FiPlus className="inline -mt-0.5 mr-1" />Add keyword</PrimaryBtn>
        </div>
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ProjectSelect projects={projects} value={projectId} onChange={select} />
        <Segmented
          label="Keyword view"
          options={[["register", "Register"], ["opportunities", `Opportunities${data?.opportunities?.length ? ` (${data.opportunities.length})` : ""}`], ["archived", "Archived"]]}
          value={view}
          onChange={setView}
        />
      </div>

      {s && view !== "archived" && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {[["Tracked", s.total], ["Ranking", s.ranking], ["Top 3", s.top3], ["Top 10", s.top10], ["Avg position", s.avgPosition ?? "—"], ["Improved", s.improved], ["Declined", s.declined]].map(([l, v]) => (
            <div key={l} className="px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-sm">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{l}</div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      )}

      {view === "opportunities" ? (
        !data?.opportunities?.length ? <Empty compact>No opportunities right now — they are worked out from recorded rank checks (positions 4–20, declines, lost rankings, missing target URLs, stale checks).</Empty> : (
          <div className={tableWrap}>
            <table className="w-full">
              <thead><tr>{["Opportunity", "Keyword", "Priority", "Detail"].map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead>
              <tbody>
                {data.opportunities.map((o, i) => (
                  <tr key={i} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setDetailId(o.keywordId)}>
                    <td className={cTd}><Badge tone={{ "Striking distance": "blue", Declined: "red", "Lost ranking": "red", "No target URL": "amber", "Not checked recently": "slate" }[o.type]}>{o.type}</Badge></td>
                    <td className={`${cTd} font-medium`}>{o.keyword}</td>
                    <td className={cTd}><Badge tone={PRIORITY_TONE[o.priority]}>{o.priority}</Badge></td>
                    <td className={cTd}>{o.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <Toolbar className="!p-2.5 !gap-2">
            <div className="relative">
              <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input className={`${cSel} pl-8 w-48`} placeholder="Search keyword or URL" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
            </div>
            <select className={cSel} value={filters.group} onChange={(e) => setFilters((f) => ({ ...f, group: e.target.value }))}><option value="">All groups</option>{(data?.groups || []).map((g) => <option key={g}>{g}</option>)}</select>
            <select className={cSel} value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}><option value="">All priorities</option>{meta.keyword.priorities.map((p) => <option key={p}>{p}</option>)}</select>
            <select className={cSel} value={filters.movement} onChange={(e) => setFilters((f) => ({ ...f, movement: e.target.value }))}><option value="">Any movement</option>{["Up", "Down", "Same", "New", "Lost", "Not checked"].map((m) => <option key={m}>{m}</option>)}</select>
          </Toolbar>
          {loading && !data ? <Loading /> : rows.length === 0 ? (
            <Empty compact>{data?.keywords.length ? "No keywords match these filters." : view === "archived" ? "No archived keywords." : "No keywords tracked yet — add one or import a CSV."}</Empty>
          ) : (
            <div className={tableWrap}>
              <table className="w-full">
                <thead><tr>{["Keyword", "Group", "Intent", "Target URL", "Location · device · engine", "Baseline", "Current", "Previous", "Change", "Volume", "Priority", "Source", "Last checked", ""].map((h) => <th key={h} className={cTh}>{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map((k) => (
                    <tr key={k._id}>
                      <td className={cTd}><button type="button" className="font-semibold text-left text-slate-900 dark:text-white hover:text-emerald-600" onClick={() => setDetailId(k._id)}>{k.keyword}</button></td>
                      <td className={cTd}>{k.group || "—"}</td>
                      <td className={cTd}>{k.intent || "—"}</td>
                      <td className={`${cTd} max-w-[160px] truncate font-mono`} title={k.targetUrl}>{k.targetUrl || "—"}</td>
                      <td className={cTd}>{[k.location || "Any location", k.device, k.searchEngine].join(" · ")}</td>
                      <td className={cTd}>{k.baselinePosition ?? "—"}</td>
                      <td className={`${cTd} font-semibold`}>{k.currentPosition ?? (k.lastChecked ? "NR" : "—")}</td>
                      <td className={cTd}>{k.previousPosition ?? "—"}</td>
                      <td className={cTd}><Change value={k.change} /></td>
                      <td className={cTd}>{fmtNum(k.searchVolume)}</td>
                      <td className={cTd}><Badge tone={PRIORITY_TONE[k.priority]}>{k.priority}</Badge></td>
                      <td className={cTd}>{k.lastChecked ? k.dataSource : "—"}</td>
                      <td className={cTd}>{fmtDate(k.lastChecked)}</td>
                      <td className={cTd}>{view === "archived" && <button type="button" className="text-emerald-600 text-xs font-semibold" onClick={() => restore(k)}><FiRotateCcw className="inline -mt-0.5" /> Restore</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <KeywordDrawer open={!!drawer} onClose={() => setDrawer(null)} meta={meta} project={project} editing={drawer?.editing} groups={data?.groups || []} onSaved={() => { load(); setDetailId(null); }} />
      <ImportDrawer open={importing} onClose={() => setImporting(false)} project={project} onDone={load} />
      <KeywordDetail id={detailId} onClose={() => setDetailId(null)} onChanged={load} onEdit={(k) => { setDrawer({ editing: k }); }} />
    </PageShell>
  );
};

export default SeoKeywords;
