import { useUnsaved } from "./guard";
import React, { useState } from "react";
import { LuX, LuTrash2 } from "react-icons/lu";
import { api, act } from "./api";
import Templates from "./Templates";

const TABS = ["Preferences", "Payments", "Custom Fields"];
const OPTIONS = [
  ["transaction", "Transaction Preferences", "Which amount fields the form offers.", [["discount", "Discount"], ["adjustment", "Adjustment"], ["tds", "TDS / TCS"]]],
  ["org", "Organization Address Format", "What your business details show in the sender section.", [["orgAddress", "Address"], ["orgState", "State"], ["orgGstin", "GSTIN"], ["orgEmail", "Email"], ["orgPhone", "Phone"]]],
  ["bill", "Customer Billing Address Format", "What is shown for the customer under Bill To.", [["billCompany", "Company name"], ["billAddress", "Address"], ["billState", "State"], ["billGstin", "GSTIN"]]],
  ["ship", "Customer Shipping Address Format", "The delivery address on the document.", [["shipping", "Show Ship To"]]],
];

// The "Customize" panel of the quote / invoice / challan form. Choices are saved at once and apply to all documents.
const Customize = ({ cfg, kind, settings, doc, start, onClose, onSaved }) => {
  const [tab, setTab] = useState(start);
  const [open, setOpen] = useState("");
  const [picking, setPicking] = useState(false);
  const [prefs, setPrefs] = useState(settings.prefs || {});
  const [pay, setPay] = useState({ upiId: settings.upiId || "", bankDetails: settings.bankDetails || "" });
  const [fields, setFields] = useState(settings.customFields || []);
  const [name, setName] = useState("");
  const guard = useUnsaved(pay.upiId !== (settings.upiId || "") || pay.bankDetails !== (settings.bankDetails || "") || !!name.trim());
  const close = () => guard(onClose);

  const save = async (patch, message = "Saved") => {
    const ok = await act(api.put("/settings", patch), message);
    if (ok) onSaved();
    return ok;
  };
  const toggle = async (key, on) => {
    const next = { ...prefs, [key]: on };
    setPrefs(next);
    await save({ prefs: next });
  };
  const changeFields = async (next) => { if (await save({ customFields: next })) setFields(next); };

  if (picking) return <Templates settings={settings} doc={doc} kind={kind} onClose={() => setPicking(false)} onPicked={onSaved} />;
  return (
    <div className="inv-drawer-wrap">
      <div className="inv-drawer-shade" onClick={close} />
      <div className="inv-drawer inv-custom">
        <header><h2>Customize {cfg.one.toLowerCase()}</h2><button type="button" className="inv-icon danger" onClick={close} aria-label="Close"><LuX size={18} /></button></header>
        <div className="inv-drawer-body">
          <div className="inv-tabs" role="tablist">{TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

          {tab === "Preferences" && (
            <>
              <div className="inv-card inv-option"><button type="button" onClick={() => setPicking(true)}><b>PDF Template</b><small>Choose from a range of layouts for the PDFs.</small></button></div>
              {OPTIONS.map(([id, title, hint, checks]) => (
                <div key={id} className="inv-card inv-option">
                  <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? "" : id)}><b>{title}</b><small>{hint}</small></button>
                  {open === id && (
                    <div className="checks">
                      {checks.map(([key, label]) => <label key={key} className="inv-check"><input type="checkbox" checked={prefs[key] !== false} onChange={(e) => toggle(key, e.target.checked)} /> {label}</label>)}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}

          {tab === "Payments" && (
            <form onSubmit={(e) => { e.preventDefault(); save(pay); }}>
              <p>These are printed on invoices so the customer knows how to pay. Online payment gateways are not available yet.</p>
              <label className="inv-field"><span>UPI ID</span><input value={pay.upiId} onChange={(e) => setPay({ ...pay, upiId: e.target.value })} /></label>
              <label className="inv-field"><span>Bank details</span><textarea rows={4} value={pay.bankDetails} onChange={(e) => setPay({ ...pay, bankDetails: e.target.value })} /></label>
              <p><button type="submit" className="inv-btn primary">Save</button></p>
            </form>
          )}

          {tab === "Custom Fields" && (
            <>
              <p>Extra fields offered on quotes, invoices and challans.</p>
              {fields.map((x) => (
                <div key={x} className="inv-file"><span>{x}</span><button type="button" className="inv-icon danger" aria-label={`Remove ${x}`} onClick={() => changeFields(fields.filter((y) => y !== x))}><LuTrash2 size={14} /></button></div>
              ))}
              <form className="inv-pair" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (name.trim()) { changeFields([...fields, name.trim()]); setName(""); } }}>
                <input placeholder="New field name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
                <button type="submit" className="inv-btn primary" disabled={!name.trim() || fields.length >= 10}>Add</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Customize;
