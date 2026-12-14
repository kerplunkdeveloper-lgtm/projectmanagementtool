import React, { useState } from "react";
import { FiDownload } from "react-icons/fi";
import { Empty, GhostBtn, cardCls, tableWrap } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, money } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton } from "./Skeleton";

// Text that Excel would run as a formula is kept as plain text
const cell = (v) => {
  const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
};

const download = ({ type, columns, rows }) => {
  const lines = [columns.map((c) => c.label), ...rows.map((r) => r.map((v, i) => (columns[i].money && v !== null ? (v / 100).toFixed(2) : v)))];
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${type}-report.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

const Reports = () => {
  const [filters, setFilters] = useState({ type: "", from: "", to: "" });
  const { data: result, loading } = useCached("report", () => resourceApi.report(filters), filters);
  const data = result?.data;
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  if (!data) return <TableSkeleton />;
  return (
    <div className="space-y-3">
      <div className={`${cardCls} p-2 flex flex-wrap items-center gap-2 text-xs`}>
        <select aria-label="Report" className={`${inputCls} !w-auto`} value={filters.type || data.type} onChange={set("type")}>
          {data.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <label className="flex items-center gap-1">From<input className={`${inputCls} !w-auto`} type="month" value={filters.from} onChange={set("from")} /></label>
        <label className="flex items-center gap-1">To<input className={`${inputCls} !w-auto`} type="month" value={filters.to} onChange={set("to")} /></label>
        <span className="text-slate-400">Blank = last 6 months</span>
        <GhostBtn className={`${btnCls} ml-auto`} type="button" disabled={loading || !data.rows.length} onClick={() => download(data)}><FiDownload className="inline mr-1" />Excel (CSV)</GhostBtn>
      </div>
      {!data.rows.length ? <Empty compact>No records for this report.</Empty> : (
        <div aria-busy={loading} className={`${tableWrap} ${loading ? "opacity-60" : ""}`}>
          <table className="w-full">
            <thead><tr>{data.columns.map((c) => <th key={c.label} className={th}>{c.label}</th>)}</tr></thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={i}>{r.map((v, j) => <td key={j} className={`${td} tabular-nums`}>{data.columns[j].money ? money(v) : v === "" || v === null ? "\u2014" : v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Reports;
