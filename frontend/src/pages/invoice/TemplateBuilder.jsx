import React, { useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiUpload, FiDownload, FiTrash2, FiCheck } from "react-icons/fi";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { invoiceApi, apiError } from "./invoiceApi";
import { selectCls } from "./InvoiceUi";
import DocSheet, { fromDoc, tpl, STYLES, FONTS, TEMPLATE_DEFAULTS } from "./DocSheet";

const PRESETS = [
  { name: "Classic green", style: "classic", accent: "#059669", font: "sans" },
  { name: "Modern indigo", style: "modern", accent: "#4f46e5", font: "sans" },
  { name: "Minimal ink", style: "minimal", accent: "#111827", font: "sans" },
  { name: "Bold volt", style: "bold", accent: "#ccf141", font: "sans" },
  { name: "Elegant brown", style: "classic", accent: "#92400e", font: "serif" },
  { name: "Ledger mono", style: "minimal", accent: "#0f766e", font: "mono" },
];
const SAMPLE_FILES = [["classic-green", "Classic green"], ["modern-indigo", "Modern indigo"], ["minimal-ink", "Minimal ink"], ["bold-volt", "Bold volt"], ["elegant-brown", "Elegant brown"], ["ledger-mono", "Ledger mono"]];
const SWATCHES = ["#059669", "#0ea5e9", "#4f46e5", "#7c3aed", "#e11d48", "#ea580c", "#ca8a04", "#ccf141", "#111827"];
const LOGO_MAX = 250 * 1024;
const HEX = /^#[0-9a-f]{6}$/i;
const KEYS = ["style", "accent", "font", "paper", "title", "logo", "showLogo", "headerNote", "footerNote", "showHsn", "showBank", "showSignature", "showWords"];

// A made-up invoice, so the look can be judged before any real invoice exists
const SAMPLE = {
  number: "INV-00042", customerName: "Acme Traders", placeOfSupply: "Tamil Nadu", status: "Sent",
  supplier: { businessName: "Your business", address: "12, Market Road", city: "Chennai", pincode: "600001", state: "Tamil Nadu", gstin: "33ABCDE1234F1Z5", phone: "+91 98765 43210", email: "accounts@yourbusiness.in", bank: { accountName: "Your business", bankName: "Sample Bank", accountNumber: "1234567890", ifsc: "SBIN0001234", branch: "Chennai", upi: "yourbusiness@upi" }, signatureName: "Authorised signatory" },
  customerInfo: { gstin: "33AAAAA0000A1Z5", billing: { line1: "5, Mount Road", city: "Chennai", pincode: "600002", state: "Tamil Nadu" } },
  lines: [
    { name: "Website design", description: "5 pages, responsive", hsnSac: "998314", unit: "nos", quantity: 1, rate: 40000, taxRate: 18, taxable: 40000 },
    { name: "Monthly hosting", description: "Annual plan", hsnSac: "998315", unit: "nos", quantity: 12, rate: 500, taxRate: 18, taxable: 6000 },
  ],
  totals: { subTotal: 46000, discount: 0, lineDiscount: 0, taxable: 46000, tax: 8280, cgst: 4140, sgst: 4140, igst: 0, secondTaxLabel: "SGST", shipping: 0, adjustment: 0, roundOff: 0, total: 54280, payable: 54280, tds: 0 },
  taxSummary: [{ hsnSac: "998314", taxable: 40000, taxRate: 18, cgst: 3600, sgst: 3600, igst: 0 }, { hsnSac: "998315", taxable: 6000, taxRate: 18, cgst: 540, sgst: 540, igst: 0 }],
  notes: "Thank you for your business.", terms: "Payment due within 15 days.",
};

const Toggle = ({ label, value, onChange }) => (
  <label className="flex items-center justify-between gap-3 text-sm py-1.5"><span>{label}</span>
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className={`relative h-6 w-11 rounded-full transition-colors ${value ? "bg-emerald-500" : "bg-slate-300 dark:bg-white/20"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value ? "left-[22px]" : "left-0.5"}`} /></button>
  </label>
);

// Pick one of the ready-made looks, then adjust colour, font, logo, notes and what is shown. The preview is the real invoice layout.
const TemplateBuilder = ({ initial, onSaved }) => {
  const [t, setT] = useState(() => tpl(initial));
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const importRef = useRef(null);
  const set = (patch) => setT((x) => ({ ...x, ...patch }));
  const dirty = useMemo(() => JSON.stringify(tpl(initial)) !== JSON.stringify(t), [initial, t]);
  const hexOk = HEX.test(t.accent);

  const readFile = (file, cb) => { const r = new FileReader(); r.onload = () => cb(String(r.result)); r.readAsDataURL(file); };
  const onLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return toast.error("Use a PNG, JPG or WebP image");
    if (file.size > LOGO_MAX) return toast.error("Logo must be under 250 KB");
    readFile(file, (url) => set({ logo: url, showLogo: true }));
  };
  const exportJson = () => {
    const out = {}; KEYS.forEach((k) => { out[k] = t[k]; });
    const url = URL.createObjectURL(new Blob([JSON.stringify({ invoiceTemplate: 1, ...out }, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "invoice-template.json"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importJson = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 600 * 1024) return toast.error("That file is too large to be a template");
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        if (!j || j.invoiceTemplate !== 1) throw new Error("This is not an exported invoice template");
        const next = { ...t };
        if (STYLES.some((s) => s.id === j.style)) next.style = j.style;
        if (HEX.test(j.accent || "")) next.accent = j.accent.toLowerCase();
        if (FONTS.some(([k]) => k === j.font)) next.font = j.font;
        if (["A4", "Letter"].includes(j.paper)) next.paper = j.paper;
        if (typeof j.title === "string") next.title = j.title.slice(0, 30);
        if (typeof j.headerNote === "string") next.headerNote = j.headerNote.slice(0, 300);
        if (typeof j.footerNote === "string") next.footerNote = j.footerNote.slice(0, 300);
        ["showLogo", "showHsn", "showBank", "showSignature", "showWords"].forEach((k) => { if (typeof j[k] === "boolean") next[k] = j[k]; });
        if (typeof j.logo === "string" && (j.logo === "" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(j.logo)) && j.logo.length <= 400000) next.logo = j.logo;
        setT(next);
        toast.success("Template loaded. Review it, then save.");
      } catch (err) { toast.error(err.message || "Could not read that file"); }
    };
    r.readAsText(file);
  };
  const save = async () => {
    if (!hexOk) return toast.error("Colour must look like #059669");
    setSaving(true);
    try { await invoiceApi.saveSettings({ template: t }); toast.success("Template saved"); onSaved?.(); } catch (e) { toast.error(apiError(e)); } finally { setSaving(false); }
  };

  const preview = useMemo(() => fromDoc(SAMPLE, { title: "TAX INVOICE", tplTitle: true, template: t, meta: [["Invoice date", "24 Dec 2026"], ["Due date", "08 Jan 2027"]], footerRows: [["Balance due", "₹54,280.00"]], words: 54280 }), [t]);

  return (
    <div className="grid xl:grid-cols-[380px_1fr] gap-4 items-start">
      <div className="space-y-4">
        <Card title="Template file" subtitle="Upload a template file, or download a sample to edit">
          <div className="flex flex-wrap gap-2">
            <PrimaryBtn type="button" onClick={() => importRef.current?.click()} className="inline-flex items-center gap-2"><FiUpload size={14} /> Upload template file</PrimaryBtn>
            <GhostBtn type="button" onClick={exportJson} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download current</GhostBtn>
          </div>
          <p className="text-xs text-slate-500 mt-3 mb-1.5 font-semibold">Sample files (.json)</p>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_FILES.map(([file, name]) => <a key={file} href={`/invoice-templates/${file}.json`} download className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10">{name}</a>)}
            <a href="/invoice-templates/README.txt" target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg text-xs font-semibold underline text-slate-500">How to edit</a>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">After upload, check the preview on the right, then press Save template. The logo is not part of a sample file: upload it below.</p>
        </Card>

        <Card title="Ready-made looks" subtitle="Start from one, then adjust">
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => {
              const on = t.style === p.style && t.accent.toLowerCase() === p.accent && t.font === p.font;
              return (
                <button key={p.name} type="button" onClick={() => set({ style: p.style, accent: p.accent, font: p.font })} className={`text-left rounded-xl border p-2.5 transition ${on ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200 dark:border-white/10 hover:border-slate-300"}`}>
                  <span className="flex items-center gap-2"><span className="h-5 w-5 rounded-md border border-black/10" style={{ background: p.accent }} /><span className="text-[13px] font-semibold">{p.name}</span>{on && <FiCheck size={13} className="ml-auto text-emerald-600" />}</span>
                  <span className="block text-[11px] text-slate-500 mt-1 capitalize">{p.style} · {p.font}</span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card title="Style and colour">
          <div className="space-y-3">
            <Field label="Layout"><div className="grid grid-cols-2 gap-2">{STYLES.map((s) => <button key={s.id} type="button" onClick={() => set({ style: s.id })} aria-pressed={t.style === s.id} className={`text-left rounded-lg border px-3 py-2 ${t.style === s.id ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" : "border-slate-200 dark:border-white/10"}`}><span className="block text-sm font-semibold">{s.name}</span><span className="block text-[11px] text-slate-500">{s.hint}</span></button>)}</div></Field>
            <Field label="Colour" hint="Used for the title, lines and table header">
              <div className="flex flex-wrap items-center gap-2">
                {SWATCHES.map((c) => <button key={c} type="button" onClick={() => set({ accent: c })} aria-label={`Use ${c}`} className={`h-7 w-7 rounded-full border ${t.accent.toLowerCase() === c ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white" : "border-black/10"}`} style={{ background: c }} />)}
                <input type="color" value={hexOk ? t.accent : "#059669"} onChange={(e) => set({ accent: e.target.value })} className="h-8 w-10 rounded cursor-pointer bg-transparent" aria-label="Pick any colour" />
                <input className={`${inputCls} !w-28 font-mono text-xs`} value={t.accent} onChange={(e) => set({ accent: e.target.value })} maxLength={7} aria-label="Colour code" />
              </div>
              {!hexOk && <p className="text-xs text-rose-600 mt-1">Use a colour code like #059669</p>}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Font"><select className={selectCls} value={t.font} onChange={(e) => set({ font: e.target.value })}>{FONTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
              <Field label="Paper"><select className={selectCls} value={t.paper} onChange={(e) => set({ paper: e.target.value })}><option>A4</option><option>Letter</option></select></Field>
            </div>
          </div>
        </Card>

        <Card title="Logo and wording">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-14 w-24 rounded-lg border border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center overflow-hidden bg-white">{t.logo ? <img src={t.logo} alt="Logo preview" className="max-h-12 max-w-[88px] object-contain" /> : <span className="text-[11px] text-slate-400">No logo</span>}</div>
              <div className="flex flex-wrap gap-2">
                <GhostBtn type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 !px-3 !py-2"><FiUpload size={14} /> Upload logo</GhostBtn>
                {t.logo && <GhostBtn type="button" onClick={() => set({ logo: "" })} className="inline-flex items-center gap-2 !px-3 !py-2"><FiTrash2 size={14} /> Remove</GhostBtn>}
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onLogo} />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">PNG, JPG or WebP under 250 KB. SVG is not accepted.</p>
            <Field label="Document title" hint="Shown on invoices. Leave as is for TAX INVOICE."><input className={inputCls} maxLength={30} value={t.title} onChange={(e) => set({ title: e.target.value })} placeholder={TEMPLATE_DEFAULTS.title || "TAX INVOICE"} /></Field>
            <Field label="Header note"><textarea rows={2} maxLength={300} className={inputCls} value={t.headerNote} onChange={(e) => set({ headerNote: e.target.value })} /></Field>
            <Field label="Footer note"><textarea rows={2} maxLength={300} className={inputCls} value={t.footerNote} onChange={(e) => set({ footerNote: e.target.value })} placeholder="e.g. Thank you for your business" /></Field>
          </div>
        </Card>

        <Card title="Show on the document">
          <Toggle label="Logo" value={t.showLogo} onChange={(v) => set({ showLogo: v })} />
          <Toggle label="HSN / SAC column" value={t.showHsn} onChange={(v) => set({ showHsn: v })} />
          <Toggle label="Bank details" value={t.showBank} onChange={(v) => set({ showBank: v })} />
          <Toggle label="Signature block" value={t.showSignature} onChange={(v) => set({ showSignature: v })} />
          <Toggle label="Amount in words" value={t.showWords} onChange={(v) => set({ showWords: v })} />
        </Card>

        <div className="flex flex-wrap gap-2">
          <PrimaryBtn type="button" disabled={saving || !hexOk || !dirty} onClick={save}>{saving ? "Saving..." : "Save template"}</PrimaryBtn>
          <GhostBtn type="button" onClick={() => setT(tpl(initial))} disabled={!dirty}>Reset</GhostBtn>
          <GhostBtn type="button" onClick={exportJson} className="inline-flex items-center gap-2"><FiDownload size={14} /> Export</GhostBtn>
          <GhostBtn type="button" onClick={() => importRef.current?.click()} className="inline-flex items-center gap-2"><FiUpload size={14} /> Import</GhostBtn>
          <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={importJson} />
        </div>
      </div>

      <div className="xl:sticky xl:top-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Live preview (sample data)</p>
        <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3 sm:p-4 overflow-auto max-h-[80vh]"><DocSheet d={preview} /></div>
        <p className="text-xs text-slate-500 mt-2">Quotes, credit notes, challans and the customer portal use this same look.</p>
      </div>
    </div>
  );
};

export default TemplateBuilder;
