import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiEdit2, FiLink2, FiRefreshCw } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, Empty, Field, GhostBtn, PageShell, PrimaryBtn, Toolbar, fmtDate, inputCls, tableWrap, td, th } from "./seoUi";
import { Loading, NoProjects, ProjectSelect, fmtNum, monthOptions, useSeoProjects } from "./seoShared";

const STATUS_TONE = { "Not Connected": "slate", "Property Mapped": "amber", Connected: "green", Error: "red", Disconnected: "red" };

const MapDrawer = ({ item, projectId, onClose, onSaved }) => {
  const [propertyId, setPropertyId] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (item) { setPropertyId(item.propertyId || ""); setNotes(item.notes || ""); } }, [item]);

  const save = async () => {
    setBusy(true);
    try { await seoApi.mapIntegration(projectId, item.provider, { propertyId, notes }); toast.success(propertyId ? "Property recorded" : "Mapping cleared"); onSaved(); onClose(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={!!item} onClose={onClose} title={item?.label || ""} subtitle="Record which client property belongs to this project. No passwords or access tokens are stored here."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn disabled={busy} onClick={save}>Save</PrimaryBtn></>}>
      {item && (
        <div className="space-y-3">
          <Field label={item.propertyLabel}><input className={inputCls} value={propertyId} onChange={(e) => setPropertyId(e.target.value)} placeholder="Leave empty to clear the mapping" /></Field>
          <Field label="Notes"><textarea rows={3} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <p className="text-xs text-slate-500">{item.connector.reason}</p>
          {item.history.length > 0 && (
            <ul className="text-xs text-slate-500 space-y-1">{[...item.history].reverse().map((h, i) => <li key={i}>{fmtDate(h.at)} · {h.status}{h.note ? ` — ${h.note}` : ""}</li>)}</ul>
          )}
        </div>
      )}
    </Drawer>
  );
};

const MetricsDrawer = ({ open, onClose, projectId, fields, existing, onSaved }) => {
  const months = monthOptions(24);
  const [period, setPeriod] = useState(months[1]?.key || months[0].key);
  const [vals, setVals] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const found = existing.find((p) => p.periodKey === period);
    const v = {};
    fields.forEach((f) => { v[f.key] = found?.merged[f.key]?.value ?? ""; });
    setVals(v);
    setNote(found?.note || "");
  }, [open, period, existing, fields]);

  const save = async () => {
    setBusy(true);
    try {
      await seoApi.saveMetrics(projectId, period, { metrics: Object.fromEntries(fields.map((f) => [f.key, vals[f.key] === "" ? null : vals[f.key]])), note });
      toast.success("Figures saved");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const groups = [...new Set(fields.map((f) => f.group))];

  return (
    <Drawer open={open} onClose={onClose} width="max-w-2xl" title="Enter performance figures" subtitle="Copy the figures from the client’s own Search Console, Analytics or Business Profile. Leave a box empty when there is no data — it is never shown as zero."
      footer={<><GhostBtn onClick={onClose}>Cancel</GhostBtn><PrimaryBtn disabled={busy} onClick={save}>Save figures</PrimaryBtn></>}>
      <div className="space-y-4">
        <Field label="Month"><select className={inputCls} value={period} onChange={(e) => setPeriod(e.target.value)}>{months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></Field>
        {groups.map((g) => (
          <section key={g}>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">{g}</h3>
            <div className="grid grid-cols-2 gap-3">
              {fields.filter((f) => f.group === g).map((f) => (
                <Field key={f.key} label={f.label}><input type="number" min="0" step={f.decimals ? "any" : "1"} className={inputCls} value={vals[f.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} /></Field>
              ))}
            </div>
          </section>
        ))}
        <Field label="Note"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Search Console, 1–30 Nov, all countries" /></Field>
      </div>
    </Drawer>
  );
};

const SeoIntegrations = () => {
  const { projects, projectId, select } = useSeoProjects();
  const [intg, setIntg] = useState(null);
  const [met, setMet] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [entering, setEntering] = useState(false);
  const [syncing, setSyncing] = useState("");

  const load = useCallback(() => {
    if (!projectId) return;
    seoApi.integrations(projectId).then((r) => setIntg(r.data)).catch((e) => toast.error(apiError(e)));
    seoApi.metrics(projectId).then((r) => setMet(r.data)).catch((e) => toast.error(apiError(e)));
  }, [projectId]);
  useEffect(() => { setIntg(null); setMet(null); load(); }, [load]);

  const sync = async (i) => {
    setSyncing(i.provider);
    try {
      const r = await seoApi.syncPageSpeed(projectId);
      const sc = r.data.scores;
      toast.success(`PageSpeed synced — mobile ${sc.mobile ?? "n/a"}, desktop ${sc.desktop ?? "n/a"}`);
      if (r.data.partial) toast(r.data.errors.join(" · "), { icon: "⚠️" });
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSyncing("");
      load();
    }
  };

  if (!projects) return <PageShell title="Integrations" icon={FiLink2} compact><Loading /></PageShell>;
  if (!projects.length) return <PageShell title="Integrations" icon={FiLink2} compact><NoProjects /></PageShell>;

  const cTh = `${th} !px-3 !py-2 !text-[11px]`;
  const cTd = `${td} !px-3 !py-2 !text-xs`;

  return (
    <PageShell title="Integrations" icon={FiLink2} guide="integrations" compact subtitle="Each client project maps to its own properties. Nothing is shown as connected unless data really syncs.">
      <Toolbar className="!p-2.5 !gap-2">
        <ProjectSelect projects={projects} value={projectId} onChange={select} />
      </Toolbar>

      <div className="px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
        PageSpeed Insights syncs automatically (real Google test). Search Console, Analytics and the other providers are not connected on this server yet — you can record each client’s property here and enter the reported monthly figures below — manually entered figures are labelled “Manual entry” everywhere they appear, including reports.
      </div>

      {!intg ? <Loading /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {intg.integrations.map((i) => (
            <div key={i.provider} className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] shadow-sm space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-xs flex items-center gap-1.5 text-slate-900 dark:text-white"><FiLink2 size={13} className="text-slate-400" />{i.label}</div>
                <Badge tone={STATUS_TONE[i.status]}>{i.status}</Badge>
              </div>
              <dl className="text-[11px] space-y-1 text-slate-600 dark:text-slate-300">
                <div className="flex justify-between gap-3"><dt className="text-slate-400">Property</dt><dd className="font-mono truncate max-w-[60%]" title={i.propertyId}>{i.propertyId || "Not set"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-400">Last successful sync</dt><dd>{i.lastSyncAt ? fmtDate(i.lastSyncAt) : "Never"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-400">Data available</dt><dd>{i.dataAvailability ? (i.dataAvailability.months ? `${i.dataAvailability.months} month(s) manual · latest ${i.dataAvailability.latest}` : "No data") : "—"}</dd></div>
                {i.lastError && <div className="text-rose-600">Sync error: {i.lastError}</div>}
              </dl>
              <div className="flex gap-1.5 pt-1">
                {intg.canManage && <GhostBtn className="!px-2.5 !py-1.5 !text-xs" onClick={() => setMapping(i)}><FiEdit2 className="inline -mt-0.5 mr-1" />{i.propertyId ? "Edit property" : "Map property"}</GhostBtn>}
                {i.connector.available
                  ? intg.canManage && <GhostBtn className="!px-2.5 !py-1.5 !text-xs" disabled={!i.propertyId || syncing === i.provider} title={i.propertyId ? i.connector.reason : "Map the tested URL first"} onClick={() => sync(i)}><FiRefreshCw className={`inline -mt-0.5 mr-1 ${syncing === i.provider ? "animate-spin" : ""}`} />{syncing === i.provider ? "Testing…" : i.status === "Error" ? "Retry sync" : "Sync now"}</GhostBtn>
                  : <GhostBtn className="!px-2.5 !py-1.5 !text-xs" disabled title={i.connector.reason}><FiRefreshCw className="inline -mt-0.5 mr-1" />Reconnect</GhostBtn>}
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Performance figures</h2>
          <PrimaryBtn className="!px-3 !py-1.5 !text-xs" onClick={() => setEntering(true)} disabled={!met}>Enter figures</PrimaryBtn>
        </div>
        {!met ? <Loading /> : met.periods.length === 0 ? <Empty compact>Not connected — no performance data recorded for this project yet.</Empty> : (
          <div className={tableWrap}>
            <table className="w-full">
              <thead><tr><th className={cTh}>Month</th>{met.fields.map((f) => <th key={f.key} className={cTh} title={f.group}>{f.label}</th>)}<th className={cTh}>Source</th></tr></thead>
              <tbody>
                {met.periods.map((p) => (
                  <tr key={p.periodKey}>
                    <td className={`${cTd} font-semibold whitespace-nowrap text-slate-900 dark:text-white`}>{p.label}</td>
                    {met.fields.map((f) => <td key={f.key} className={cTd}>{p.merged[f.key] ? fmtNum(p.merged[f.key].value, f.decimals) : <span className="text-slate-300">—</span>}</td>)}
                    <td className={cTd}>{[...new Set(Object.values(p.merged).map((m) => m.source))].join(", ") || "—"}{p.enteredBy?.name ? ` · ${p.enteredBy.name}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <MapDrawer item={mapping} projectId={projectId} onClose={() => setMapping(null)} onSaved={load} />
      {met && <MetricsDrawer open={entering} onClose={() => setEntering(false)} projectId={projectId} fields={met.fields} existing={met.periods} onSaved={load} />}
    </PageShell>
  );
};

export default SeoIntegrations;
