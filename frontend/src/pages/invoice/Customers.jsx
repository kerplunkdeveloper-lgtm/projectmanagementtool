import React, { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LuChevronDown, LuPlus, LuEllipsis, LuSlidersHorizontal, LuSearch, LuPencil } from "react-icons/lu";
import { api, act, money, useLoad } from "./api";
import { useSearch, Loader } from "./ui";
import Menu from "./Menu";
import BulkBar from "./BulkBar";
import ViewTitle from "./ViewTitle";
import CustomerDrawer from "./CustomerDrawer";
import CustomerDetail from "./CustomerDetail";

const lower = (v) => String(v || "").trim().toLowerCase();
const VIEWS = {
  all: ["All Customers", () => true],
  active: ["Active Customers", (c) => !c.inactive],
  duplicate: ["Duplicate Customers", (c, all) => all.some((o) => o._id !== c._id && (lower(o.name) === lower(c.name) || (c.email && lower(o.email) === lower(c.email))))],
  inactive: ["Inactive Customers", (c) => c.inactive],
  portalOn: ["Customer Portal Enabled", (c) => c.portal],
  portalOff: ["Customer Portal Disabled", (c) => !c.portal],
  overdue: ["Overdue Customers", (c) => c.overdue > 0],
  unpaid: ["Unpaid Customers", (c) => c.receivables > 0],
};
const COLUMNS = [
  ["company", "Company Name", (c) => c.company],
  ["email", "Email", (c) => c.email],
  ["phone", "Work Phone", (c) => c.phone],
  ["receivables", "Receivables (BCY)", (c) => money(c.receivables), true],
  // There are no credit notes or advances yet, so nothing can be unused
  ["credits", "Unused Credits (BCY)", () => money(0), true],
];
const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

const exportCsv = (rows) => {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps
  const cell = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [["Name", "Company", "Email", "Work Phone", "GSTIN", "Receivables"], ...rows.map((c) => [c.name, c.company, c.email, c.phone, c.gstin, c.receivables])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "customers.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const Customers = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, reload } = useLoad("/customers");
  const searched = useSearch(data);
  // The starred view is the one that opens first
  const [favourite, setFavourite] = useState(() => stored("invCustomerView", "active"));
  const [viewKey, setViewKey] = useState(favourite);
  const [hidden, setHidden] = useState(() => stored("invCustomerHidden", []));
  const [picked, setPicked] = useState([]);
  const [edit, setEdit] = useState(null);
  const [version, setVersion] = useState(0);

  const view = VIEWS[viewKey] || VIEWS.active;
  const rows = searched?.filter((c) => view[1](c, data));
  const chosen = (rows || []).filter((c) => picked.includes(c._id));
  const columns = COLUMNS.filter((c) => !hidden.includes(c[0]));
  const creating = params.get("new") === "1";
  const closeDrawer = () => { setEdit(null); if (creating) setParams({}, { replace: true }); };
  const refresh = () => { reload(); setVersion((v) => v + 1); };
  const toggle = (cid) => setPicked((p) => (p.includes(cid) ? p.filter((x) => x !== cid) : [...p, cid]));
  const star = (key) => { setFavourite(key); localStorage.setItem("invCustomerView", JSON.stringify(key)); };
  const toggleColumn = (key) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    localStorage.setItem("invCustomerHidden", JSON.stringify(next));
  };

  const setActive = async (list, inactive) => {
    for (const c of list) await act(api.post(`/customers/${c._id}/active`, { inactive }));
    setPicked([]);
    refresh();
  };
  const remove = async (list) => {
    if (!window.confirm(list.length === 1 ? `Delete ${list[0].name}?` : `Delete ${list.length} customers?`)) return;
    let gone = false;
    for (const c of list) if (await act(api.del(`/customers/${c._id}`), `${c.name} deleted`)) gone = gone || c._id === id;
    setPicked([]);
    if (gone) navigate("/invoiceuser/customers");
    refresh();
  };

  const title = <ViewTitle views={VIEWS} current={viewKey} favourite={favourite} onPick={(key) => { setViewKey(key); setPicked([]); }} onStar={star} />;
  const actions = (compact) => (
    <div className="inv-row">
      {chosen.length > 0 && !compact && <>
        <button type="button" className="inv-btn" onClick={() => setActive(chosen, false)}>Mark Active</button>
        <button type="button" className="inv-btn" onClick={() => setActive(chosen, true)}>Mark Inactive</button>
        <button type="button" className="inv-btn danger" onClick={() => remove(chosen)}>Delete ({chosen.length})</button>
      </>}
      <button type="button" className="inv-btn primary" onClick={() => setEdit({})} aria-label="New customer"><LuPlus size={14} />{!compact && " New"}</button>
      <Menu right label="More actions" button={<LuEllipsis size={15} />}>
        {(close) => <>
          <button type="button" onClick={() => { exportCsv(rows || []); close(); }}>Export CSV</button>
          <button type="button" onClick={() => { refresh(); close(); }}>Refresh List</button>
        </>}
      </Menu>
    </div>
  );

  const drawer = (edit || creating) && (
    <CustomerDrawer row={edit?._id ? edit : null} onClose={closeDrawer} onSaved={refresh} />
  );

  if (id) {
    return (
      <div className="inv-split-view">
        <aside className="inv-rail">
          {chosen.length > 0
            ? <BulkBar rows={rows} chosen={chosen} setPicked={setPicked} onActive={setActive} onDelete={remove} />
            : <header>{title}{actions(true)}</header>}
          {rows?.map((c) => (
            <div key={c._id} className={`entry${c._id === id ? " on" : ""}`} onClick={() => navigate(`/invoiceuser/customers/${c._id}`)}>
              <input type="checkbox" checked={picked.includes(c._id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(c._id)} aria-label={`Select ${c.name}`} />
              <div>{c.name}<small>{money(c.receivables)}</small></div>
            </div>
          ))}
        </aside>
        <CustomerDetail key={id} id={id} version={version} onEdit={setEdit} onDelete={(c) => remove([c])} onActive={(c, inactive) => setActive([c], inactive)} onClose={() => navigate("/invoiceuser/customers")} onChanged={reload} />
        {drawer}
      </div>
    );
  }

  return (
    <>
      <div className="inv-head">{title}{actions(false)}</div>
      <div className="inv-scroll">
        <table className="inv-table inv-list">
          <thead>
            <tr>
              <th className="tight">
                <Menu className="inv-icon" label="Choose columns" button={<LuSlidersHorizontal size={14} />}>
                  {() => COLUMNS.map(([key, label]) => <label key={key} className="item"><span>{label}</span><input type="checkbox" checked={!hidden.includes(key)} onChange={() => toggleColumn(key)} /></label>)}
                </Menu>
              </th>
              <th className="tight"><input type="checkbox" aria-label="Select all" checked={!!rows?.length && chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((c) => c._id) : [])} /></th>
              <th>Name</th>
              {columns.map(([key, label, , num]) => <th key={key} className={num ? "num" : ""}>{label}</th>)}
              <th className="tight"><button type="button" className="inv-icon" aria-label="Search" onClick={() => document.querySelector(".inv-search input")?.focus()}><LuSearch size={14} /></button></th>
            </tr>
          </thead>
          <tbody>
            {rows?.map((c) => (
              <tr key={c._id} className={`click${picked.includes(c._id) ? " on" : ""}`} onClick={() => navigate(`/invoiceuser/customers/${c._id}`)}>
                <td />
                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={picked.includes(c._id)} onChange={() => toggle(c._id)} aria-label={`Select ${c.name}`} /></td>
                <td><span className="inv-blue">{c.name}</span></td>
                {columns.map(([key, , render, num]) => <td key={key} className={num ? "num" : ""}>{render(c)}</td>)}
                <td>
                  <Menu right className="inv-roundbtn" label={`Actions for ${c.name}`} button={<LuChevronDown size={13} />}>
                    {(close) => <button type="button" onClick={() => { close(); setEdit(c); }}><span><LuPencil size={13} /> Edit</span></button>}
                  </Menu>
                </td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={columns.length + 4} className="inv-empty">{rows ? "No customers in this view." : <Loader className="small" />}</td></tr>}
          </tbody>
        </table>
      </div>
      {drawer}
    </>
  );
};

export default Customers;
