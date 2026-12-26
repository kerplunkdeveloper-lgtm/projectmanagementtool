import { useChanged, useUnsaved } from "./guard";
import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LuX, LuUpload, LuTrash2, LuDownload, LuMail, LuGlobe } from "react-icons/lu";
import http from "../../services/axiosInstance";
import { api, act, errorText, useLoad } from "./api";

const SALUTATIONS = ["Mr.", "Mrs.", "Ms.", "Miss", "Dr."];
const CODES = ["+91", "+1", "+44", "+61", "+65", "+971"];
const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi", "Gujarati", "Bengali"];
const TERMS = [[0, "Due on Receipt"], [15, "Net 15"], [30, "Net 30"], [45, "Net 45"], [60, "Net 60"]];
const TABS = ["Other Details", "Address", "Contact Persons", "Custom Fields", "Remarks"];
const ADDRESS_FIELDS = [["attention", "Attention"], ["country", "Country / Region"], ["street1", "Street 1"], ["street2", "Street 2"], ["city", "City"], ["state", "State"], ["pincode", "Pin Code"], ["phone", "Phone"]];
const CONTACT = { salutation: "", firstName: "", lastName: "", email: "", workPhone: "", mobile: "" };

const initial = (row) => {
  const base = {
    customerType: "Business", salutation: "", firstName: "", lastName: "", company: "", name: "", email: "",
    workCode: "+91", workPhone: "", mobileCode: "+91", mobile: "", language: "English", pan: "", gstin: "", paymentTerms: 0,
    portal: false, website: "", department: "", designation: "", x: "", skype: "", facebook: "", remarks: "",
    contacts: [], customFields: [], documents: [], ...row,
  };
  return {
    ...base,
    workCode: base.workCode || "+91", mobileCode: base.mobileCode || "+91", language: base.language || "English",
    billing: { country: "India", ...(row?.billing || { street1: row?.address || "", state: row?.state || "" }) },
    shipping: { country: "India", ...row?.shipping },
  };
};

const Line = ({ label, required, hint, children }) => (
  <div className="inv-line">
    <span className={required ? "req" : ""}>{label}{required && "*"}</span>
    <div>{children}{hint && <small>{hint}</small>}</div>
  </div>
);

export const download = async (customer, file, base = `customers/${customer}`) => {
  try {
    const r = await http.get(`/invoice/${base}/documents/${file._id}`, { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(r.data);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (e) {
    toast.error(errorText(e));
  }
};

// The new / edit customer panel that slides in from the right
const CustomerDrawer = ({ row, onClose, onSaved }) => {
  const states = useLoad("/settings").data?.states || [];
  const [f, setF] = useState(() => initial(row));
  const [tab, setTab] = useState(TABS[0]);
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const changed = useChanged({ ...f, documents: null });
  const guard = useUnsaved(changed || files.length > 0);
  const close = () => guard(onClose);
  const bind = (key) => ({ value: f[key] ?? "", onChange: (e) => set({ [key]: e.target.value }) });

  useEffect(() => {
    const h = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const person = [f.salutation, f.firstName, f.lastName].filter(Boolean).join(" ");
  const names = [...new Set([f.company, person, [f.firstName, f.lastName].filter(Boolean).join(" "), [f.lastName, f.firstName].filter(Boolean).join(", ")].filter(Boolean))];

  const setAddress = (which, key, value) => setF((x) => ({ ...x, [which]: { ...x[which], [key]: value } }));
  const setRow = (list, i, patch) => set({ [list]: f[list].map((r, n) => (n === i ? { ...r, ...patch } : r)) });
  const dropRow = (list, i) => set({ [list]: f[list].filter((_, n) => n !== i) });

  // A GSTIN carries the state (first two digits) and the PAN (next ten characters)
  const prefill = () => {
    const g = f.gstin.trim().toUpperCase();
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) { toast.error("Enter a valid 15 character GSTIN first (Other Details tab)"); setTab(TABS[0]); return; }
    set({ gstin: g, pan: g.slice(2, 12) });
    toast.success("PAN filled from the GSTIN. The state is set when you save.");
  };

  const pickFiles = (list) => {
    const next = [...files, ...Array.from(list)];
    if (next.some((x) => x.size > 10 * 1024 * 1024)) { toast.error("Each file must be 10 MB or smaller"); return; }
    if (next.length + f.documents.length > 3) { toast.error("You can upload a maximum of 3 files"); return; }
    setFiles(next);
  };
  const removeSaved = async (file) => {
    if (window.confirm(`Delete ${file.name}?`) && (await act(api.del(`/customers/${f._id}/documents/${file._id}`), "File deleted"))) {
      set({ documents: f.documents.filter((d) => d._id !== file._id) });
      onSaved(row);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) { toast.error("Display name is required"); return; }
    setSaving(true);
    const saved = await act(f._id ? api.put(`/customers/${f._id}`, f) : api.post("/customers", f), "Customer saved");
    if (saved) {
      // The customer exists now, so a failed file upload is reported but does not reopen the form (that would create it twice)
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        await act(api.post(`/customers/${saved._id}/documents`, body));
      }
      onSaved(saved);
      onClose();
    }
    setSaving(false);
  };

  const phone = (codeKey, key, placeholder) => (
    <div className="inv-join">
      <select {...bind(codeKey)} aria-label={`${placeholder} country code`}>{CODES.map((c) => <option key={c}>{c}</option>)}</select>
      <input inputMode="tel" placeholder={placeholder} {...bind(key)} />
    </div>
  );

  return (
    <div className="inv-drawer-wrap">
      <div className="inv-drawer-shade" onClick={close} />
      <form className="inv-drawer" onSubmit={submit} noValidate>
        <header><h2>{f._id ? "Edit Customer" : "New Customer"}</h2><button type="button" className="inv-icon" onClick={close} aria-label="Close"><LuX size={18} /></button></header>
        <div className="inv-drawer-body">
          <div className="inv-info">Fill PAN and state from the Customer's GSTIN. <button type="button" className="inv-link" onClick={prefill}>Prefill ›</button></div>

          <Line label="Customer Type">
            <div className="inv-row">{["Business", "Individual"].map((t) => <label key={t} className="inv-check"><input type="radio" checked={f.customerType === t} onChange={() => set({ customerType: t })} /> {t}</label>)}</div>
          </Line>
          <Line label="Primary Contact">
            <div className="inv-three">
              <select {...bind("salutation")} aria-label="Salutation"><option value="">Salutation</option>{SALUTATIONS.map((s) => <option key={s}>{s}</option>)}</select>
              <input placeholder="First Name" {...bind("firstName")} />
              <input placeholder="Last Name" {...bind("lastName")} />
            </div>
          </Line>
          <Line label="Company Name"><input {...bind("company")} /></Line>
          <Line label="Display Name" required>
            <input list="inv-display-names" placeholder="Select or type to add" {...bind("name")} />
            <datalist id="inv-display-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
          </Line>
          <Line label="Currency" hint="Only Indian Rupee is supported."><select disabled><option>INR - Indian Rupee</option></select></Line>
          <Line label="Email Address"><div className="inv-join"><i><LuMail size={14} /></i><input type="email" {...bind("email")} /></div></Line>
          <Line label="Phone"><div className="inv-two">{phone("workCode", "workPhone", "Work Phone")}{phone("mobileCode", "mobile", "Mobile")}</div></Line>
          <Line label="Customer Language"><select {...bind("language")}>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select></Line>

          <div className="inv-tabs" role="tablist">{TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

          {tab === "Other Details" && (
            <>
              <Line label="GSTIN"><input maxLength={15} placeholder="33ABCDE1234F1Z5" {...bind("gstin")} /></Line>
              <Line label="PAN"><input maxLength={10} {...bind("pan")} /></Line>
              <Line label="Payment Terms" hint="Sets the due date of new invoices.">
                <select value={f.paymentTerms} onChange={(e) => set({ paymentTerms: Number(e.target.value) })}>{TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Line>
              <Line label="Enable Portal?" hint="Saved for later: the customer portal is not available yet.">
                <label className="inv-check"><input type="checkbox" checked={f.portal} onChange={(e) => set({ portal: e.target.checked })} /> Allow portal access for this customer</label>
              </Line>
              <Line label="Documents" hint="You can upload a maximum of 3 files, 10MB each.">
                <label className="inv-upload small"><LuUpload size={14} /> Upload File<input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} /></label>
                {f.documents.map((d) => (
                  <div key={d._id} className="inv-file"><span>{d.name}</span>
                    <button type="button" className="inv-icon" onClick={() => download(f._id, d)} aria-label={`Download ${d.name}`}><LuDownload size={14} /></button>
                    <button type="button" className="inv-icon danger" onClick={() => removeSaved(d)} aria-label={`Delete ${d.name}`}><LuTrash2 size={14} /></button>
                  </div>
                ))}
                {files.map((x, i) => (
                  <div key={`${x.name}-${i}`} className="inv-file"><span>{x.name} <em>(uploads on save)</em></span>
                    <button type="button" className="inv-icon danger" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={`Remove ${x.name}`}><LuX size={14} /></button>
                  </div>
                ))}
              </Line>
              <Line label="Website URL"><div className="inv-join"><i><LuGlobe size={14} /></i><input placeholder="ex: www.zylker.com" {...bind("website")} /></div></Line>
              <Line label="Department"><input {...bind("department")} /></Line>
              <Line label="Designation"><input {...bind("designation")} /></Line>
              <Line label="X" hint="https://x.com/"><div className="inv-join"><i>𝕏</i><input {...bind("x")} /></div></Line>
              <Line label="Skype Name/Number"><div className="inv-join"><i>S</i><input {...bind("skype")} /></div></Line>
              <Line label="Facebook" hint="http://www.facebook.com/"><div className="inv-join"><i>f</i><input {...bind("facebook")} /></div></Line>
            </>
          )}

          {tab === "Address" && (
            <>
              <button type="button" className="inv-link" onClick={() => set({ shipping: { ...f.billing } })}>Copy billing address to shipping</button>
              <div className="inv-two top">
                {[["billing", "Billing Address"], ["shipping", "Shipping Address"]].map(([which, title]) => (
                  <div key={which}>
                    <h4>{title}</h4>
                    {ADDRESS_FIELDS.map(([key, label]) => (
                      <label key={key} className="inv-field"><span>{label}</span>
                        {key === "state"
                          ? <select value={f[which].state || ""} onChange={(e) => setAddress(which, key, e.target.value)}><option value="">Select</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
                          : <input value={f[which][key] || ""} onChange={(e) => setAddress(which, key, e.target.value)} />}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "Contact Persons" && (
            <>
              {f.contacts.map((c, i) => (
                <div key={i} className="inv-card inv-contact">
                  <div className="inv-three">
                    <select value={c.salutation} onChange={(e) => setRow("contacts", i, { salutation: e.target.value })} aria-label="Salutation"><option value="">Salutation</option>{SALUTATIONS.map((s) => <option key={s}>{s}</option>)}</select>
                    {[["firstName", "First Name"], ["lastName", "Last Name"], ["email", "Email Address"], ["workPhone", "Work Phone"], ["mobile", "Mobile"]].map(([key, label]) => (
                      <input key={key} placeholder={label} aria-label={label} value={c[key]} onChange={(e) => setRow("contacts", i, { [key]: e.target.value })} />
                    ))}
                  </div>
                  <button type="button" className="inv-icon danger" onClick={() => dropRow("contacts", i)} aria-label="Remove contact person"><LuTrash2 size={14} /></button>
                </div>
              ))}
              <button type="button" className="inv-link" onClick={() => set({ contacts: [...f.contacts, { ...CONTACT }] })}>+ Add Contact Person</button>
            </>
          )}

          {tab === "Custom Fields" && (
            <>
              {f.customFields.map((c, i) => (
                <div key={i} className="inv-pair">
                  <input placeholder="Field name" aria-label="Field name" value={c.label} onChange={(e) => setRow("customFields", i, { label: e.target.value })} />
                  <input placeholder="Value" aria-label="Value" value={c.value} onChange={(e) => setRow("customFields", i, { value: e.target.value })} />
                  <button type="button" className="inv-icon danger" onClick={() => dropRow("customFields", i)} aria-label="Remove field"><LuTrash2 size={14} /></button>
                </div>
              ))}
              <button type="button" className="inv-link" onClick={() => set({ customFields: [...f.customFields, { label: "", value: "" }] })}>+ Add Field</button>
            </>
          )}

          {tab === "Remarks" && <label className="inv-field"><span>Remarks (for internal use)</span><textarea rows={5} maxLength={2000} {...bind("remarks")} /></label>}
        </div>
        <footer><button type="submit" className="inv-btn primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button><button type="button" className="inv-btn" onClick={close}>Cancel</button></footer>
      </form>
    </div>
  );
};

export default CustomerDrawer;
