import { useUnsaved } from "./guard";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { LuUpload, LuCheck } from "react-icons/lu";
import { api, act } from "./api";
import { Field } from "./ui";
import { TEMPLATES } from "./DocSheet";

// The three setup forms. Used one by one on Home and together on Configure Features.
export const useSettingsDraft = (settings) => {
  const [form, setForm] = useState(settings);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const [base, setBase] = useState(settings);
  useUnsaved(JSON.stringify(form) !== JSON.stringify(base));
  const save = async (patch) => {
    const saved = await act(api.put("/settings", { ...form, ...patch }), "Saved");
    if (saved) { setForm(saved); setBase(saved); }
    return saved;
  };
  return { form, set, save };
};

const text = (form, set, key, label, extra = {}) => (
  <Field label={label} wide={extra.wide}>
    {extra.area
      ? <textarea rows={3} value={form[key] || ""} onChange={(e) => set({ [key]: e.target.value })} />
      : <input value={form[key] || ""} onChange={(e) => set({ [key]: e.target.value })} />}
  </Field>
);

export const LookForm = ({ form, set }) => {
  const upload = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 250 * 1024) { toast.error("Logo must be a PNG, JPG or WebP under 250 KB"); return; }
    const r = new FileReader();
    r.onload = () => set({ logo: r.result });
    r.readAsDataURL(file);
  };
  return (
    <>
      <h4>Invoice Template</h4>
      <div className="inv-templates">
        {TEMPLATES.map(([id, name]) => (
          <button type="button" key={id} className={`${form.template === id ? "on " : ""}p-${id}`} onClick={() => set({ template: id })}>
            <i>{form.template === id && <LuCheck size={11} />}<span /></i>{name}
          </button>
        ))}
      </div>
      <h4>Organization Logo</h4>
      <label className="inv-upload"><LuUpload size={15} /> {form.logo ? "Change logo" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files[0])} hidden /></label>
      {form.logo && <button type="button" className="inv-link" onClick={() => set({ logo: "" })}>Remove logo</button>}
      <h4>Invoice Colors</h4>
      {[["background", "Background"], ["label", "Label"], ["font", "Font"]].map(([k, name]) => (
        <label key={k} className="inv-color"><span>{name}</span><input type="color" value={form.colors[k]} onChange={(e) => set({ colors: { ...form.colors, [k]: e.target.value } })} /></label>
      ))}
    </>
  );
};

export const PaymentForm = ({ form, set }) => (
  <div className="inv-grid">
    {text(form, set, "upiId", "UPI ID", { wide: true })}
    {text(form, set, "bankDetails", "Bank details (name, account number, IFSC)", { wide: true, area: true })}
  </div>
);

export const BusinessForm = ({ form, set, states }) => (
  <div className="inv-grid">
    {text(form, set, "businessName", "Business name", { wide: true })}
    {text(form, set, "address", "Address", { wide: true, area: true })}
    <Field label="State">
      <select value={form.state || ""} onChange={(e) => set({ state: e.target.value })}><option value="">Select</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
    </Field>
    {text(form, set, "gstin", "GSTIN")}
    {text(form, set, "email", "Email")}
    {text(form, set, "phone", "Phone")}
    {text(form, set, "notes", "Default notes", { wide: true, area: true })}
    {text(form, set, "terms", "Default terms", { wide: true, area: true })}
  </div>
);
