import { useChanged, useUnsaved } from "./guard";
import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LuX } from "react-icons/lu";
import { api, act } from "./api";

const UNITS = ["box", "cm", "dz", "ft", "g", "hrs", "in", "kg", "km", "lb", "m", "month", "nos", "pcs", "project"];

// The new / edit item panel. A row without an _id is a copy being created.
const ItemDrawer = ({ row, onClose, onSaved }) => {
  const [f, setF] = useState(() => ({ name: "", itemType: "Service", unit: "", rate: "", description: "", hsn: "", taxPct: 0, ...row }));
  const [saving, setSaving] = useState(false);
  const guard = useUnsaved(useChanged(f));
  const close = () => guard(onClose);
  const bind = (key) => ({ value: f[key] ?? "", onChange: (e) => setF((x) => ({ ...x, [key]: e.target.value })) });

  useEffect(() => {
    const h = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) { toast.error("Name is required"); return; }
    if (f.rate === "" || !(Number(f.rate) >= 0)) { toast.error("Enter the selling price"); return; }
    setSaving(true);
    const saved = await act(f._id ? api.put(`/items/${f._id}`, f) : api.post("/items", f), "Item saved");
    setSaving(false);
    if (saved) { onSaved(saved); onClose(); }
  };

  return (
    <div className="inv-drawer-wrap">
      <div className="inv-drawer-shade" onClick={close} />
      <form className="inv-drawer" onSubmit={submit} noValidate>
        <header><h2>{f._id ? "Edit Item" : "New Item"}</h2><button type="button" className="inv-icon" onClick={close} aria-label="Close"><LuX size={18} /></button></header>
        <div className="inv-drawer-body">
          <div className="inv-soft">
            <label className="inv-line"><span className="req">Name*</span><div><input autoFocus {...bind("name")} /></div></label>
            <div className="inv-line"><span>Type</span><div className="inv-row">{["Goods", "Service"].map((t) => <label key={t} className="inv-check"><input type="radio" checked={f.itemType === t} onChange={() => setF((x) => ({ ...x, itemType: t }))} /> {t}</label>)}</div></div>
            <label className="inv-line"><span>Unit</span><div><input list="inv-units" placeholder="Select or type to add" {...bind("unit")} /><datalist id="inv-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist></div></label>
          </div>
          <h3>Sales Information</h3>
          <label className="inv-line"><span className="req">Selling Price*</span><div><div className="inv-join"><i>INR</i><input type="number" min="0" step="any" {...bind("rate")} /></div></div></label>
          <label className="inv-line"><span>Description</span><div><textarea rows={3} {...bind("description")} /></div></label>
          <label className="inv-line"><span>GST %</span><div><input type="number" min="0" max="100" step="any" {...bind("taxPct")} /></div></label>
          <label className="inv-line"><span>HSN / SAC</span><div><input {...bind("hsn")} /></div></label>
        </div>
        <footer><button type="submit" className="inv-btn primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button><button type="button" className="inv-btn" onClick={close}>Cancel</button></footer>
      </form>
    </div>
  );
};

export default ItemDrawer;
