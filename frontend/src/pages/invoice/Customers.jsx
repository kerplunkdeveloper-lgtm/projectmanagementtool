import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiSearch, FiEdit2, FiTrash2, FiLink } from "react-icons/fi";
import { LuUsers } from "react-icons/lu";
import ShareSend from "./ShareSend";
import { Drawer, Field, inputCls, PrimaryBtn, GhostBtn, Empty, Badge, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad, useDebounced } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";

const blankAddr = { line1: "", line2: "", city: "", state: "", pincode: "", country: "India" };
const blank = { type: "Business", displayName: "", companyName: "", contactName: "", email: "", phone: "", whatsapp: "", gstTreatment: "Unregistered Business", gstin: "", pan: "", placeOfSupply: "", billing: blankAddr, shipping: blankAddr, paymentTermsDays: 15, notes: "", status: "Active" };

const Customers = () => {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [status, setStatus] = useState("Active");
  const [shown, setShown] = useState(100); // long lists draw 100 rows at a time
  const { data, loading, reload } = useLoad(() => invoiceApi.customers({ search: q, status }), [q, status]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(null);
  const [params, setParams] = useSearchParams();
  const states = meta?.data?.states || [];
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setAddr = (w, k, v) => setForm((f) => ({ ...f, [w]: { ...f[w], [k]: v } }));

  const open = (c) => setForm(c ? { ...blank, ...c, billing: { ...blankAddr, ...c.billing }, shipping: { ...blankAddr, ...c.shipping } } : { ...blank });
  const save = async () => {
    setSaving(true);
    try {
      await invoiceApi.saveCustomer(form._id, form);
      toast.success(form._id ? "Customer updated" : "Customer added");
      setForm(null);
      reload();
    } catch (e) { toast.error(apiError(e)); } finally { setSaving(false); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete ${c.displayName}?`)) return;
    try { await invoiceApi.deleteCustomer(c._id); toast.success("Deleted"); reload(); } catch (e) { toast.error(apiError(e)); }
  };
  // "+ New > Customers" in the top bar arrives with ?new=1
  useEffect(() => {
    if (params.get("new")) { setForm({ ...blank }); setParams({}, { replace: true }); }
  }, [params, setParams]);
  const needsGstin = ["Registered Business", "SEZ"].includes(form?.gstTreatment);
  const rows = data?.data || [];

  const addrFields = (which) => (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Address line 1" full><input className={inputCls} value={form[which].line1} onChange={(e) => setAddr(which, "line1", e.target.value)} /></Field>
      <Field label="Address line 2" full><input className={inputCls} value={form[which].line2} onChange={(e) => setAddr(which, "line2", e.target.value)} /></Field>
      <Field label="City"><input className={inputCls} value={form[which].city} onChange={(e) => setAddr(which, "city", e.target.value)} /></Field>
      <Field label="State"><select className={selectCls} value={form[which].state} onChange={(e) => setAddr(which, "state", e.target.value)}><option value="">Select</option>{states.map((s) => <option key={s.code}>{s.name}</option>)}</select></Field>
      <Field label="Pincode"><input className={inputCls} value={form[which].pincode} onChange={(e) => setAddr(which, "pincode", e.target.value)} /></Field>
    </div>
  );

  return (
    <InvoicePage title="Customers" subtitle="People and businesses you bill" icon={LuUsers} actions={<PrimaryBtn type="button" onClick={() => open(null)} className="inline-flex items-center gap-2"><FiPlus size={15} /> New customer</PrimaryBtn>}>
      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[220px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search name, email, phone or GSTIN" value={search} onChange={(e) => { setSearch(e.target.value); setShown(100); }} /></div>
        <select className={`${selectCls} !w-40`} value={status} onChange={(e) => { setStatus(e.target.value); setShown(100); }}><option value="Active">Active</option><option value="Inactive">Inactive</option><option value="all">All</option></select>
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No customers found. Add your first customer to start invoicing."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Name</th><th className={th}>Contact</th><th className={th}>GST</th><th className={`${th} text-right`}>Outstanding</th><th className={th} /></tr></thead><tbody>
          {rows.slice(0, shown).map((c) => (
            <tr key={c._id}>
              <td className={td}><button type="button" onClick={() => open(c)} className="font-semibold text-emerald-700 dark:text-emerald-300 text-left">{c.displayName}</button>{c.status === "Inactive" && <span className="ml-2"><Badge value="Inactive" tone="slate" /></span>}<div className="text-xs text-slate-400">{c.companyName}</div></td>
              <td className={td}>{c.email || "—"}<div className="text-xs text-slate-400">{c.phone}</div></td>
              <td className={td}>{c.gstTreatment}<div className="text-xs text-slate-400">{c.gstin}</div></td>
              <td className={`${td} text-right tabular-nums font-semibold`}>{money(c.outstanding)}</td>
              <td className={`${td} text-right whitespace-nowrap`}>
                <Link to={`/invoiceuser/invoices/new?customer=${c._id}`} className="text-xs font-semibold text-emerald-600 mr-3">Invoice</Link>
                <button type="button" onClick={() => setSharing(c)} className="p-1.5 text-slate-500" aria-label="Customer portal link" title="Portal link: customer sees all their invoices"><FiLink size={14} /></button>
                <button type="button" onClick={() => open(c)} className="p-1.5 text-slate-500" aria-label="Edit"><FiEdit2 size={14} /></button>
                <button type="button" onClick={() => remove(c)} className="p-1.5 text-rose-500" aria-label="Delete"><FiTrash2 size={14} /></button>
              </td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      {rows.length > shown && <div className="flex justify-center"><GhostBtn type="button" onClick={() => setShown((n) => n + 100)}>Show 100 more ({rows.length - shown} left)</GhostBtn></div>}

      {sharing && <ShareSend open kind="customer" doc={sharing} onClose={() => setSharing(null)} />}
      <Drawer open={!!form} onClose={() => setForm(null)} title={form?._id ? "Edit customer" : "New customer"} width="max-w-2xl"
        footer={<><GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={saving} onClick={save}>{saving ? "Saving..." : "Save customer"}</PrimaryBtn></>}>
        {form && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Customer type"><select className={selectCls} value={form.type} onChange={(e) => set("type", e.target.value)}><option>Business</option><option>Individual</option></select></Field>
              <Field label="Display name" required><input className={inputCls} value={form.displayName} onChange={(e) => set("displayName", e.target.value)} /></Field>
              <Field label="Company name"><input className={inputCls} value={form.companyName} onChange={(e) => set("companyName", e.target.value)} /></Field>
              <Field label="Contact person"><input className={inputCls} value={form.contactName} onChange={(e) => set("contactName", e.target.value)} /></Field>
              <Field label="Email"><input type="email" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
              <Field label="WhatsApp number" hint="Used for WhatsApp sharing. Leave empty to use the phone."><input className={inputCls} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} /></Field>
              <Field label="Payment terms (days)"><input type="number" min="0" className={inputCls} value={form.paymentTermsDays} onChange={(e) => set("paymentTermsDays", e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="GST treatment"><select className={selectCls} value={form.gstTreatment} onChange={(e) => set("gstTreatment", e.target.value)}>{(meta?.data?.gstTreatments || [form.gstTreatment]).map((t) => <option key={t}>{t}</option>)}</select></Field>
              <Field label={`GSTIN${needsGstin ? "" : " (optional)"}`} required={needsGstin}><input className={inputCls} maxLength={15} value={form.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} placeholder="33ABCDE1234F1Z5" /></Field>
              <Field label="Place of supply" required hint="Decides CGST + SGST or IGST."><select className={selectCls} value={form.gstTreatment === "Overseas" ? "Other Territory" : form.placeOfSupply} disabled={form.gstTreatment === "Overseas"} onChange={(e) => set("placeOfSupply", e.target.value)}><option value="">Select state</option>{states.map((s) => <option key={s.code}>{s.name}</option>)}</select></Field>
              <Field label="PAN"><input className={inputCls} maxLength={10} value={form.pan} onChange={(e) => set("pan", e.target.value.toUpperCase())} /></Field>
            </div>
            <div><h3 className="text-sm font-bold mb-2">Billing address</h3>{addrFields("billing")}</div>
            <div><h3 className="text-sm font-bold mb-2">Shipping address</h3>{addrFields("shipping")}</div>
            <Field label="Notes"><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
            {form._id && <Field label="Status"><select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value)}><option>Active</option><option>Inactive</option></select></Field>}
          </div>
        )}
      </Drawer>
    </InvoicePage>
  );
};

export default Customers;
