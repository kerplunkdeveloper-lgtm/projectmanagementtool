import { useUnsaved } from "./guard";
import React, { useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { LuX } from "react-icons/lu";

export const Page = ({ title, actions, children }) => (
  <>
    <div className="inv-head"><h1>{title}</h1><div className="inv-row">{actions}</div></div>
    <div className="inv-body">{children}</div>
  </>
);

export const Field = ({ label, wide, children }) => (
  <label className={`inv-field${wide ? " wide" : ""}`}><span>{label}</span>{children}</label>
);

export const Modal = ({ title, onClose, onSubmit, saving, dirty, children }) => {
  const guard = useUnsaved(!!dirty);
  const close = () => guard(onClose);
  useEffect(() => {
    const h = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  return (
    <div className="inv-overlay">
      <form className="inv-modal" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <header><h2>{title}</h2><button type="button" className="inv-icon" onClick={close} aria-label="Close"><LuX size={18} /></button></header>
        <div className="inv-grid">{children}</div>
        <footer><button type="submit" className="inv-btn primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button><button type="button" className="inv-btn" onClick={close}>Cancel</button></footer>
      </form>
    </div>
  );
};

export const Badge = ({ value }) => <span className={`inv-badge s-${String(value).toLowerCase().replace(/\s+/g, "-")}`}>{value}</span>;

// Table with loading and empty states. columns: [{ label, render, num }]
export const Table = ({ columns, rows, onRow, empty = "Nothing here yet." }) => (
  <div className="inv-card inv-scroll">
    <table className="inv-table">
      <thead><tr>{columns.map((c) => <th key={c.label} className={c.num ? "num" : ""}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows?.map((r) => (
          <tr key={r._id || r.name} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? "click" : ""}>
            {columns.map((c) => <td key={c.label} className={c.num ? "num" : ""}>{c.render(r)}</td>)}
          </tr>
        ))}
        {!rows?.length && <tr><td colSpan={columns.length} className="inv-empty">{rows ? empty : <Loader className="small" />}</td></tr>}
      </tbody>
    </table>
  </div>
);

// Filters rows by what is typed in the top search box
export const useSearch = (rows) => {
  const { search } = useOutletContext();
  const q = search.trim().toLowerCase();
  return rows && q ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)) : rows;
};

// Spinning ring in the middle of whatever area is waiting
export const Loader = ({ className = "" }) => (
  <div className={`inv-loader ${className}`} role="status" aria-label="Loading"><i /></div>
);
