import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { seoApi } from "./seoApi";
import { FiFolder } from "react-icons/fi";
import { useSeoEmbed } from "./seoEmbed";
import { Empty } from "./seoUi";

export const selCls =
  "px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-800 dark:text-slate-100 shadow-sm transition focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500";

export const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// Month keys the user can pick for reports / metrics: current month back 24 months
export const monthOptions = (count = 24) => {
  const [y0, m0] = istToday().split("-").map(Number);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(Date.UTC(y0, m0 - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    out.push({ key, label: d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) });
  }
  return out;
};

export const fmtNum = (v, decimals = false) =>
  v === null || v === undefined ? "—" : Number(v).toLocaleString("en-IN", decimals ? { maximumFractionDigits: 1 } : { maximumFractionDigits: 0 });

export const SEO_PROJECT_KEY = "seo_selected_project";

// All SEO projects the signed-in user can see + the project currently selected on a page.
// The selection survives page changes (localStorage) and can be forced with ?project=<id>.
export const useSeoProjects = () => {
  const embed = useSeoEmbed();
  const fixedId = embed?.projectId || "";
  const [params, setParams] = useSearchParams();
  const [projects, setProjects] = useState(null);
  const [selected, setSelected] = useState(params.get("project") || localStorage.getItem(SEO_PROJECT_KEY) || "");

  useEffect(() => {
    // A workspace is pinned to one project (even a cancelled one); elsewhere cancelled projects are hidden.
    seoApi.projects().then((r) => setProjects(fixedId ? r.data : r.data.filter((p) => p.status !== "Cancelled"))).catch(() => setProjects([]));
  }, [fixedId]);

  const projectId = useMemo(() => {
    if (!projects || !projects.length) return "";
    if (fixedId) return projects.some((p) => p._id === fixedId) ? fixedId : "";
    return projects.some((p) => p._id === selected) ? selected : projects[0]._id;
  }, [projects, selected, fixedId]);

  const select = useCallback((id) => {
    if (fixedId) return;
    setSelected(id);
    localStorage.setItem(SEO_PROJECT_KEY, id);
    if (params.get("project")) {
      const next = new URLSearchParams(params);
      next.delete("project");
      setParams(next, { replace: true });
    }
  }, [params, setParams, fixedId]);

  return { projects, projectId, project: projects?.find((p) => p._id === projectId) || null, select };
};

export const ProjectSelect = ({ projects, value, onChange }) => {
  const embed = useSeoEmbed();
  if (embed) return null; // the workspace is already pinned to one project
  return (
  <select className={selCls} value={value} onChange={(e) => onChange(e.target.value)} aria-label="SEO project">
    {projects.map((p) => (
      <option key={p._id} value={p._id}>{p.client?.companyName} — {p.name}</option>
    ))}
  </select>
  );
};

export const ProgressBar = ({ value, tone }) => {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const color = tone || (pct >= 100 ? "bg-gradient-to-r from-emerald-400 to-teal-500" : pct >= 50 ? "bg-gradient-to-r from-sky-400 to-blue-500" : "bg-gradient-to-r from-amber-400 to-orange-500");
  return (
    <div className="flex items-center gap-2.5 min-w-[120px]">
      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-bold tabular-nums w-10 text-right text-slate-700 dark:text-slate-200">{value == null ? "—" : `${Math.round(value)}%`}</span>
    </div>
  );
};

// Rank-history line. Position 1 is at the TOP, so a rising line means an improving rank.
export const RankSpark = ({ history, width = 460, height = 120 }) => {
  const pts = history.filter((h) => h.position != null);
  if (pts.length < 2) return <div className="text-xs text-slate-400 py-6 text-center">Record at least two checks to see a trend.</div>;
  const ys = pts.map((p) => p.position);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const span = Math.max(max - min, 1);
  const pad = 14;
  const x = (i) => pad + (i / (pts.length - 1)) * (width - pad * 2);
  const y = (v) => pad + ((v - min) / span) * (height - pad * 2);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.position).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label={`Rank trend from position ${pts[0].position} to ${pts[pts.length - 1].position}`}>
      <path d={path} fill="none" stroke="#10b981" strokeWidth="2" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.position)} r="3" fill="#10b981"><title>{`#${p.position} · ${new Date(p.checkedAt).toLocaleDateString("en-IN")}`}</title></circle>)}
      <text x={pad} y={height - 2} fontSize="10" fill="#94a3b8">best #{min}</text>
      <text x={width - pad} y={height - 2} fontSize="10" fill="#94a3b8" textAnchor="end">worst #{max}</text>
    </svg>
  );
};

export const Change = ({ value, invert = false }) => {
  if (value === null || value === undefined) return <span className="text-slate-400">—</span>;
  if (value === 0) return <span className="text-slate-500">0</span>;
  const good = invert ? value < 0 : value > 0;
  return <span className={`font-semibold ${good ? "text-emerald-600" : "text-rose-600"}`}>{value > 0 ? "▲" : "▼"} {Math.abs(value)}</span>;
};

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const Loading = () => (
  <div className="py-20 flex flex-col items-center gap-3 text-sm text-slate-400" role="status" aria-live="polite">
    <span className="h-9 w-9 rounded-full border-[3px] border-emerald-500/20 border-t-emerald-500 animate-spin" aria-hidden="true" />
    Loading…
  </div>
);

export const NoProjects = () => <Empty icon={FiFolder}>No SEO projects yet — register a client SEO project first.</Empty>;
