import React, { useState } from "react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Field, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";

const newKey = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const blank = () => ({
  category: "", name: "", quantity: 1, unit: "Nos", requiredBy: "", priority: "Normal",
  requestType: "New Requirement", specifications: "", justification: "", estimatedUnitPrice: "",
  referenceLink: "", remarks: "",
});

// "Raise a Request" (spec §4). Mounted only while open, so it always starts clean.
const fromRequest = (r) => ({
  ...Object.fromEntries(Object.keys(blank()).map((k) => [k, r[k] ?? ""])),
  requiredBy: String(r.requiredBy).slice(0, 10),
  estimatedUnitPrice: r.estimatedUnitPrice == null ? "" : r.estimatedUnitPrice / 100,
});

// With `initial` it edits that request; the attachment stays as it is
const RequestForm = ({ meta, initial, onClose, onCreated }) => {
  const [form, setForm] = useState(() => (initial ? fromRequest(initial) : blank()));
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [clientKey] = useState(newKey);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const total = form.estimatedUnitPrice === "" ? null : Math.round(Number(form.estimatedUnitPrice) * 100) * Number(form.quantity || 0);

  const submit = async (e) => {
    e.preventDefault();
    const data = new FormData();
    Object.entries({ ...form, clientKey }).forEach(([k, v]) => data.append(k, v));
    if (file) data.append("attachment", file);
    setSaving(true);
    try {
      const r = initial ? await resourceApi.update(initial._id, form) : await resourceApi.create(data);
      toast.success(`${r.data.requestId} ${initial ? "updated" : "submitted"}`);
      onCreated();
    } catch (err) {
      toast.error(apiError(err));
      setSaving(false);
    }
  };

  const select = (key, options) => (
    <select className={inputCls} value={form[key]} onChange={set(key)}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  const me = meta.me;
  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-2xl"
      title={initial ? `Edit ${initial.requestId}` : "Raise a Request"}
      subtitle={[me.name, me.designation, me.department, me.location, me.manager && `Manager: ${me.manager}`].filter(Boolean).join(" · ")}
      footer={
        <>
          <GhostBtn className={btnCls} type="button" onClick={onClose}>Cancel</GhostBtn>
          <PrimaryBtn className={btnCls} type="submit" form="resource-request-form" disabled={saving}>{saving ? "Saving…" : initial ? "Save changes" : "Submit request"}</PrimaryBtn>
        </>
      }
    >
      <form id="resource-request-form" onSubmit={submit} className="grid grid-cols-2 gap-2.5">
        <Field label="Resource category" required full>
          <select className={inputCls} value={form.category} onChange={set("category")} required>
            <option value="" disabled>Select a category</option>
            {meta.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Product or resource name" required full>
          <input className={inputCls} value={form.name} onChange={set("name")} required maxLength={200} />
        </Field>
        <Field label="Quantity" required>
          <input className={inputCls} type="number" min="1" max="10000" step="1" value={form.quantity} onChange={set("quantity")} required />
        </Field>
        <Field label="Unit">{select("unit", meta.units)}</Field>
        <Field label="Required by" required>
          <input className={inputCls} type="date" value={form.requiredBy} onChange={set("requiredBy")} required />
        </Field>
        <Field label="Priority">{select("priority", meta.priorities)}</Field>
        <Field label="Request type" full>{select("requestType", meta.requestTypes)}</Field>
        <Field label="Why do you need it?" required full>
          <textarea className={inputCls} rows={3} value={form.justification} onChange={set("justification")} required maxLength={4000} />
        </Field>
        <Field label="Technical specifications" full>
          <textarea className={inputCls} rows={2} value={form.specifications} onChange={set("specifications")} maxLength={4000} />
        </Field>
        <Field label="Estimated unit price (₹)" hint="Optional. Leave blank if you don't know it.">
          <input className={inputCls} type="number" min="0" step="0.01" value={form.estimatedUnitPrice} onChange={set("estimatedUnitPrice")} />
        </Field>
        <Field label="Estimated total">
          <input className={inputCls} value={money(total)} disabled />
        </Field>
        <Field label="Product reference link" full>
          <input className={inputCls} type="url" placeholder="https://" value={form.referenceLink} onChange={set("referenceLink")} />
        </Field>
        {!initial && (
          <Field label="Image or attachment" full>
            <input className={inputCls} type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </Field>
        )}
        <Field label="Additional remarks" full>
          <textarea className={inputCls} rows={2} value={form.remarks} onChange={set("remarks")} maxLength={2000} />
        </Field>
      </form>
    </Drawer>
  );
};

export default RequestForm;
