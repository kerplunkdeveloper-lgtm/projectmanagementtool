import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiSearch, FiEdit2, FiTrash2 } from "react-icons/fi";
import { LuPackage } from "react-icons/lu";
import { Drawer, Field, inputCls, PrimaryBtn, GhostBtn, Empty, Badge, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad, useDebounced } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";

const blank = { name: "", type: "Service", sku: "", hsnSac: "", unit: "nos", rate: "", taxRate: 18, description: "", status: "Active" };

const Items = () => {
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(100); // long lists draw 100 rows at a time
  const q = useDebounced(search);
  const { data, loading, reload } = useLoad(() => invoiceApi.items({ search: q, status: "all" }), [q]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const rows = data?.data || [];

  const save = async () => {
    setSaving(true);
    try {
      await invoiceApi.saveItem(form._id, form);
      toast.success(form._id ? "Item updated" : "Item added");
      setForm(null);
      reload();
    } catch (e) { toast.error(apiError(e)); } finally { setSaving(false); }
  };
  const remove = async (it) => {
    if (!window.confirm(`Delete ${it.name}? Existing invoices keep their own copy.`)) return;
    try { await invoiceApi.deleteItem(it._id); toast.success("Deleted"); reload(); } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <InvoicePage title="Items" subtitle="Products and services with HSN/SAC, unit, rate and tax" icon={LuPackage} actions={<PrimaryBtn type="button" onClick={() => setForm({ ...blank, taxRate: meta?.data?.settings?.defaultTaxRate ?? 18 })} className="inline-flex items-center gap-2"><FiPlus size={15} /> New item</PrimaryBtn>}>
      <div className="relative max-w-md"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search name, SKU or HSN/SAC" value={search} onChange={(e) => { setSearch(e.target.value); setShown(100); }} /></div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No items yet. Add the services or products you sell."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Name</th><th className={th}>Type</th><th className={th}>HSN/SAC</th><th className={th}>Unit</th><th className={`${th} text-right`}>Rate</th><th className={`${th} text-right`}>GST</th><th className={th} /></tr></thead><tbody>
          {rows.slice(0, shown).map((it) => (
            <tr key={it._id}>
              <td className={td}><button type="button" onClick={() => setForm({ ...blank, ...it })} className="font-semibold text-emerald-700 dark:text-emerald-300 text-left">{it.name}</button>{it.status === "Inactive" && <span className="ml-2"><Badge value="Inactive" tone="slate" /></span>}<div className="text-xs text-slate-400">{it.sku}</div></td>
              <td className={td}>{it.type}</td><td className={td}>{it.hsnSac || "—"}</td><td className={td}>{it.unit}</td>
              <td className={`${td} text-right tabular-nums`}>{money(it.rate)}</td><td className={`${td} text-right`}>{it.taxRate}%</td>
              <td className={`${td} text-right whitespace-nowrap`}>
                <button type="button" onClick={() => setForm({ ...blank, ...it })} className="p-1.5 text-slate-500" aria-label="Edit"><FiEdit2 size={14} /></button>
                <button type="button" onClick={() => remove(it)} className="p-1.5 text-rose-500" aria-label="Delete"><FiTrash2 size={14} /></button>
              </td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      {rows.length > shown && <div className="flex justify-center"><GhostBtn type="button" onClick={() => setShown((n) => n + 100)}>Show 100 more ({rows.length - shown} left)</GhostBtn></div>}
      <Drawer open={!!form} onClose={() => setForm(null)} title={form?._id ? "Edit item" : "New item"}
        footer={<><GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={saving} onClick={save}>{saving ? "Saving..." : "Save item"}</PrimaryBtn></>}>
        {form && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" required full><input className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Type"><select className={selectCls} value={form.type} onChange={(e) => set("type", e.target.value)}><option>Service</option><option>Goods</option></select></Field>
            <Field label="SKU"><input className={inputCls} value={form.sku} onChange={(e) => set("sku", e.target.value)} /></Field>
            <Field label={form.type === "Goods" ? "HSN code" : "SAC code"} hint="4 to 8 digits"><input className={inputCls} value={form.hsnSac} onChange={(e) => set("hsnSac", e.target.value)} /></Field>
            <Field label="Unit"><select className={selectCls} value={form.unit} onChange={(e) => set("unit", e.target.value)}>{(meta?.data?.units || ["nos"]).map((u) => <option key={u}>{u}</option>)}</select></Field>
            <Field label="Rate (₹)" required><input type="number" min="0" step="0.01" className={inputCls} value={form.rate} onChange={(e) => set("rate", e.target.value)} /></Field>
            <Field label="GST rate"><select className={selectCls} value={form.taxRate} onChange={(e) => set("taxRate", Number(e.target.value))}>{(meta?.data?.gstRates || [18]).map((r) => <option key={r} value={r}>{r}%</option>)}</select></Field>
            <Field label="Description" full><textarea rows={2} className={inputCls} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
            {form._id && <Field label="Status"><select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value)}><option>Active</option><option>Inactive</option></select></Field>}
          </div>
        )}
      </Drawer>
    </InvoicePage>
  );
};

export default Items;
