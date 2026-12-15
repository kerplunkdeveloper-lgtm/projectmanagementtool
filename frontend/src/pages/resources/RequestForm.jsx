import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiBox, FiCalendar, FiEdit3, FiTag } from "react-icons/fi";
import { Drawer } from "../seo/seoDrawer";
import { PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";
import { useCached } from "./useCached";

const newKey = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const blank = () => ({
  category: "", name: "", quantity: 1, unit: "Nos", requiredBy: "", priority: "Normal",
  requestType: "New Requirement", specifications: "", justification: "", estimatedUnitPrice: "",
  referenceLink: "", remarks: "",
});

const fromRequest = (r) => ({
  ...Object.fromEntries(Object.keys(blank()).map((k) => [k, r[k] ?? ""])),
  requiredBy: String(r.requiredBy).slice(0, 10),
  estimatedUnitPrice: r.estimatedUnitPrice == null ? "" : r.estimatedUnitPrice / 100,
});

const PRIORITY_ON = {
  Low: "border-slate-400 bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  Normal: "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  High: "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Urgent: "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

// One numbered card per topic, so the form reads top to bottom
const Section = ({ step, icon: Icon, title, hint, children }) => (
  <fieldset className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] overflow-hidden">
    <legend className="sr-only">{title}</legend>
    <div aria-hidden="true" className="flex items-center gap-2.5 px-3 py-2 bg-slate-50 dark:bg-white/[0.04] border-b border-slate-200 dark:border-white/10">
      <span className="h-7 w-7 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center"><Icon size={14} /></span>
      <span className="flex-1">
        <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">{step}. {title}</span>
        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{hint}</span>
      </span>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 p-3">{children}</div>
  </fieldset>
);

// `span` is the width in a six-column row
const SPANS = { 2: "sm:col-span-2", 3: "sm:col-span-3", 6: "sm:col-span-6" };
const Item = ({ label, required, optional, span = 6, children }) => (
  <label className={`block min-w-0 ${SPANS[span]}`}>
    <span className="flex items-baseline gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
      {label}
      {required && <span className="text-rose-500">*</span>}
      {optional && <span className="font-normal text-slate-400">(optional)</span>}
    </span>
    {children}
  </label>
);

// "Raise a Request" (spec §4). Mounted only while open, so it always starts clean.
// With `initial` it edits that request.
const RequestForm = ({ meta, initial, onClose, onCreated }) => {
  const [form, setForm] = useState(() => (initial ? fromRequest(initial) : blank()));
  const [saving, setSaving] = useState(false);
  const [clientKey] = useState(newKey);
  const [linkedAsset, setLinkedAsset] = useState("");
  const typedName = String(form.name || "").trim();
  const { data: same } = useCached("similar", () => resourceApi.similar({ name: typedName }), { name: typedName }, { delay: 400 });
  const aboutAsset = !initial && ["Replacement", "Repair", "Upgrade"].includes(form.requestType);
  const { data: mine } = useCached("mine-assets", () => resourceApi.assets({ mine: 1 }), {});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const total = form.estimatedUnitPrice === "" ? null : Math.round(Number(form.estimatedUnitPrice) * 100) * Number(form.quantity || 0);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = initial ? await resourceApi.update(initial._id, form) : await resourceApi.create({ ...form, clientKey, linkedAsset: aboutAsset ? linkedAsset : "" });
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
  const who = [me.department, me.designation, me.location].filter(Boolean).join(" · ");

  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-2xl"
      title={initial ? `Edit ${initial.requestId}` : "Raise a Request"}
      subtitle="Fields marked * are required."
      footer={
        <>
          <div className="mr-auto">
            <span className="block text-[11px] text-slate-500">Estimated total</span>
            <span className="block text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">{total === null ? "Not known yet" : money(total)}</span>
          </div>
          <GhostBtn className={btnCls} type="button" onClick={onClose}>Cancel</GhostBtn>
          <PrimaryBtn className={btnCls} type="submit" form="resource-request-form" disabled={saving}>{saving ? "Saving…" : initial ? "Save changes" : "Submit request"}</PrimaryBtn>
        </>
      }
    >
      <div className="flex items-center gap-2.5 mb-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2">
        <span className="h-8 w-8 shrink-0 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">{(me.name || "?").slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{me.name}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{who || "No department set"}</p>
        </div>
        <p className="text-right text-[11px] text-slate-500 dark:text-slate-400">
          Approver
          <span className="block font-semibold text-slate-700 dark:text-slate-200">{me.manager || "Admin"}</span>
        </p>
      </div>

      <form id="resource-request-form" onSubmit={submit} className="space-y-3">
        <Section step={1} icon={FiBox} title="What do you need?" hint="The item and how many">
          <Item label="Resource category" required span={3}>
            <select className={inputCls} value={form.category} onChange={set("category")} required>
              <option value="" disabled>Select a category</option>
              {meta.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Item>
          <Item label="Request type" span={3}>{select("requestType", meta.requestTypes)}</Item>
          {aboutAsset && mine?.data.length > 0 && (
            <Item label="Which of your assets is this about?" optional>
              <select className={inputCls} value={linkedAsset} onChange={(e) => setLinkedAsset(e.target.value)}>
                <option value="">Not linked</option>
                {mine.data.map((a) => <option key={a._id} value={a._id}>{a.assetId} · {a.name}</option>)}
              </select>
            </Item>
          )}
          {!initial && typedName.length >= 3 && (same?.data.length > 0 || same?.free > 0) && (
            <div className="col-span-full rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 text-[11px] px-3 py-2">
              {same.free > 0 && <p><b>{same.free} free asset(s)</b> with this name are in stock. The admin can give one without buying.</p>}
              {same.data.map((r) => <p key={r._id}>Already requested: {r.requestId} {r.name} by {r.requesterName} ({r.status})</p>)}
            </div>
          )}
          <Item label="Product or resource name" required>
            <input className={inputCls} value={form.name} onChange={set("name")} required maxLength={200} placeholder="e.g. 2 TB external SSD" />
          </Item>
          <Item label="Quantity" required span={3}>
            <input className={inputCls} type="number" min="1" max="10000" step="1" value={form.quantity} onChange={set("quantity")} required />
          </Item>
          <Item label="Unit" span={3}>{select("unit", meta.units)}</Item>
        </Section>

        <Section step={2} icon={FiCalendar} title="When and why?" hint="This helps your approver decide">
          <Item label="Required by" required span={2}>
            <input className={inputCls} type="date" value={form.requiredBy} onChange={set("requiredBy")} required />
          </Item>
          <div className="min-w-0 sm:col-span-4">
            <span id="priority-label" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Priority</span>
            <div role="radiogroup" aria-labelledby="priority-label" className="grid grid-cols-4 gap-1.5">
              {meta.priorities.map((p) => (
                <label key={p} className={`cursor-pointer text-center rounded-lg border px-2 py-1.5 text-xs font-semibold transition focus-within:ring-4 focus-within:ring-emerald-500/20 ${form.priority === p ? PRIORITY_ON[p] : "border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"}`}>
                  <input type="radio" name="priority" value={p} checked={form.priority === p} onChange={set("priority")} className="sr-only" />
                  {p}
                </label>
              ))}
            </div>
          </div>
          <Item label="Why do you need it?" required>
            <textarea className={inputCls} rows={3} value={form.justification} onChange={set("justification")} required maxLength={4000} placeholder="Which work needs it, and what happens without it" />
          </Item>
        </Section>

        <Section step={3} icon={FiTag} title="Price and reference" hint="Skip anything you don't know">
          <Item label="Estimated unit price (₹)" optional span={3}>
            <input className={inputCls} type="number" min="0" step="0.01" value={form.estimatedUnitPrice} onChange={set("estimatedUnitPrice")} placeholder="0.00" />
          </Item>
          <Item label="Product link" optional span={3}>
            <input className={inputCls} type="url" placeholder="https://" value={form.referenceLink} onChange={set("referenceLink")} />
          </Item>
        </Section>

        <Section step={4} icon={FiEdit3} title="Extra details" hint="Model, size, or anything else">
          <Item label="Technical specifications" optional span={3}>
            <textarea className={inputCls} rows={2} value={form.specifications} onChange={set("specifications")} maxLength={4000} />
          </Item>
          <Item label="Additional remarks" optional span={3}>
            <textarea className={inputCls} rows={2} value={form.remarks} onChange={set("remarks")} maxLength={2000} />
          </Item>
        </Section>
      </form>
    </Drawer>
  );
};

export default RequestForm;
