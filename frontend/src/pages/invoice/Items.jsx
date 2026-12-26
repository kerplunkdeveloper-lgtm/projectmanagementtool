import React, { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LuChevronDown, LuPlus, LuEllipsis, LuSlidersHorizontal, LuSearch, LuPencil } from "react-icons/lu";
import { api, act, money, useLoad } from "./api";
import { useSearch, Loader } from "./ui";
import Menu from "./Menu";
import BulkBar from "./BulkBar";
import ViewTitle from "./ViewTitle";
import ItemDrawer from "./ItemDrawer";
import ItemDetail from "./ItemDetail";

const VIEWS = {
  all: ["All Items", () => true],
  active: ["Active Items", (i) => !i.inactive],
  inactive: ["Inactive Items", (i) => i.inactive],
  sales: ["Sales Items", () => true],
  services: ["Services", (i) => (i.itemType || "Service") === "Service"],
};
const COLUMNS = [
  ["description", "Description", (i) => i.description],
  ["rate", "Rate", (i) => money(i.rate), true],
  ["unit", "Usage Unit", (i) => i.unit],
];
const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

const exportCsv = (rows) => {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps
  const cell = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [["Name", "Type", "Description", "Rate", "Unit", "HSN / SAC", "GST %"], ...rows.map((i) => [i.name, i.itemType, i.description, i.rate, i.unit, i.hsn, i.taxPct])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "items.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const Items = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, reload } = useLoad("/items");
  const searched = useSearch(data);
  const [favourite, setFavourite] = useState(() => stored("invItemView", "active"));
  const [viewKey, setViewKey] = useState(favourite);
  const [hidden, setHidden] = useState(() => stored("invItemHidden", []));
  const [picked, setPicked] = useState([]);
  const [edit, setEdit] = useState(null);
  const [version, setVersion] = useState(0);

  const view = VIEWS[viewKey] || VIEWS.active;
  const rows = searched?.filter(view[1]);
  const chosen = (rows || []).filter((i) => picked.includes(i._id));
  const columns = COLUMNS.filter((c) => !hidden.includes(c[0]));
  const creating = params.get("new") === "1";
  const closeDrawer = () => { setEdit(null); if (creating) setParams({}, { replace: true }); };
  const refresh = () => { reload(); setVersion((v) => v + 1); };
  const open = (itemId) => navigate(`/invoiceuser/items/${itemId}`);
  const toggle = (itemId) => setPicked((p) => (p.includes(itemId) ? p.filter((x) => x !== itemId) : [...p, itemId]));
  const star = (key) => { setFavourite(key); localStorage.setItem("invItemView", JSON.stringify(key)); };
  const toggleColumn = (key) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    localStorage.setItem("invItemHidden", JSON.stringify(next));
  };

  const setActive = async (list, inactive) => {
    for (const i of list) await act(api.post(`/items/${i._id}/active`, { inactive }));
    setPicked([]);
    refresh();
  };
  const remove = async (list) => {
    if (!window.confirm(list.length === 1 ? `Delete ${list[0].name}?` : `Delete ${list.length} items?`)) return;
    let gone = false;
    for (const i of list) if (await act(api.del(`/items/${i._id}`), `${i.name} deleted`)) gone = gone || i._id === id;
    setPicked([]);
    if (gone) navigate("/invoiceuser/items");
    refresh();
  };

  const title = <ViewTitle views={VIEWS} current={VIEWS[viewKey] ? viewKey : "active"} favourite={favourite} onPick={(key) => { setViewKey(key); setPicked([]); }} onStar={star} />;
  const actions = (compact) => (
    <div className="inv-row">
      {chosen.length > 0 && !compact && <>
        <button type="button" className="inv-btn" onClick={() => setActive(chosen, false)}>Mark Active</button>
        <button type="button" className="inv-btn" onClick={() => setActive(chosen, true)}>Mark Inactive</button>
        <button type="button" className="inv-btn danger" onClick={() => remove(chosen)}>Delete ({chosen.length})</button>
      </>}
      <button type="button" className="inv-btn primary" onClick={() => setEdit({})} aria-label="New item"><LuPlus size={14} />{!compact && " New"}</button>
      <Menu right label="More actions" button={<LuEllipsis size={15} />}>
        {(close) => <>
          <button type="button" onClick={() => { exportCsv(rows || []); close(); }}>Export CSV</button>
          <button type="button" onClick={() => { refresh(); close(); }}>Refresh List</button>
        </>}
      </Menu>
    </div>
  );
  // A clone carries the details over, but not the identity or the history of the original
  const clone = ({ name, itemType, unit, rate, description, hsn, taxPct }) => setEdit({ name: `${name} (copy)`, itemType, unit, rate, description, hsn, taxPct });
  const drawer = (edit || creating) && (
    <ItemDrawer row={edit} onClose={closeDrawer} onSaved={(saved) => { refresh(); if (id) open(saved._id); }} />
  );

  if (id) {
    return (
      <div className="inv-split-view">
        <aside className="inv-rail">
          {chosen.length > 0
            ? <BulkBar rows={rows} chosen={chosen} setPicked={setPicked} onActive={setActive} onDelete={remove} />
            : <header>{title}{actions(true)}</header>}
          {rows?.map((i) => (
            <div key={i._id} className={`entry${i._id === id ? " on" : ""}`} onClick={() => open(i._id)}>
              <input type="checkbox" checked={picked.includes(i._id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(i._id)} aria-label={`Select ${i.name}`} />
              <div>{i.name}</div>
              <b>{money(i.rate)}</b>
            </div>
          ))}
        </aside>
        <ItemDetail key={id} id={id} version={version} onEdit={setEdit} onClone={clone} onDelete={(i) => remove([i])} onActive={(i, inactive) => setActive([i], inactive)} onClose={() => navigate("/invoiceuser/items")} />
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
              <th className="tight"><input type="checkbox" aria-label="Select all" checked={!!rows?.length && chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((i) => i._id) : [])} /></th>
              <th>Name</th>
              {columns.map(([key, label, , num]) => <th key={key} className={num ? "num" : ""}>{label}</th>)}
              <th className="tight"><button type="button" className="inv-icon" aria-label="Search" onClick={() => document.querySelector(".inv-search input")?.focus()}><LuSearch size={14} /></button></th>
            </tr>
          </thead>
          <tbody>
            {rows?.map((i) => (
              <tr key={i._id} className={`click${picked.includes(i._id) ? " on" : ""}`} onClick={() => open(i._id)}>
                <td />
                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={picked.includes(i._id)} onChange={() => toggle(i._id)} aria-label={`Select ${i.name}`} /></td>
                <td><span className="inv-blue">{i.name}</span></td>
                {columns.map(([key, , render, num]) => <td key={key} className={num ? "num" : ""}>{render(i)}</td>)}
                <td>
                  <Menu right className="inv-roundbtn" label={`Actions for ${i.name}`} button={<LuChevronDown size={13} />}>
                    {(close) => <button type="button" onClick={() => { close(); setEdit(i); }}><span><LuPencil size={13} /> Edit</span></button>}
                  </Menu>
                </td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={columns.length + 4} className="inv-empty">{rows ? "No items in this view." : <Loader className="small" />}</td></tr>}
          </tbody>
        </table>
      </div>
      {drawer}
    </>
  );
};

export default Items;
