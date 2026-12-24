import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiSearch, FiTrash2, FiPrinter } from "react-icons/fi";
import { LuTruck } from "react-icons/lu";
import { Drawer, Field, Segmented, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, useLoad, useDebounced, dayStr } from "./invoiceApi";
import { InvoicePage, StatusBadge, Modal, selectCls, Pager } from "./InvoiceUi";
import { tpl, inkOn, PrintStyle } from "./DocSheet";

const TYPES = ["Delivery of goods", "Supply on approval", "Job work", "Exhibition or fair", "Others"];
const MODES = ["Road", "Rail", "Air", "Ship"];
const UNITS = ["nos", "pcs", "kg", "ltr", "mtr", "box", "set", "hrs", "days", "months"];
const FILTERS = ["all", "Draft", "Open", "Delivered", "Returned", "Invoiced", "Void"].map((f) => [f, f === "all" ? "All" : f]);
const line = () => ({ key: Math.random().toString(36).slice(2), item: null, name: "", description: "", hsnSac: "", unit: "nos", quantity: 1, rate: "", taxRate: 18 });
const blank = () => ({ customer: "", date: dayStr(), challanType: TYPES[0], referenceNumber: "", placeOfSupply: "", notes: "", lines: [line()], transport: { name: "", gstin: "", vehicleNo: "", mode: "Road", distanceKm: "", docNo: "" } });
const addr = (a = {}) => [a.line1, a.line2, [a.city, a.pincode].filter(Boolean).join(" "), a.state].filter(Boolean);

const Challans = () => {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(search);
  const { data, loading, reload } = useLoad(() => invoiceApi.challans({ status: status === "all" ? "" : status, search: q, page }), [status, q, page]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const { data: custs } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1 }), []);
  const { data: itemRes } = useLoad(() => invoiceApi.items({ status: "Active" }), []);
  const rows = data?.data || [];
  const customers = custs?.data || [];
  const items = itemRes?.data || [];
  const rates = meta?.data?.gstRates || [0, 5, 12, 18, 28];

  useEffect(() => {
    if (params.get("new")) { setForm(blank()); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const setLine = (key, patch) => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const pickItem = (key, id) => {
    const it = items.find((x) => x._id === id);
    if (it) setLine(key, { item: it._id, name: it.name, description: it.description || "", hsnSac: it.hsnSac || "", unit: it.unit || "nos", rate: it.rate, taxRate: it.taxRate });
  };
  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      const { _id, ...body } = form;
      const r = await invoiceApi.saveChallan(_id, { ...body, lines: body.lines.map((l) => { const { key: _k, ...rest } = l; return rest; }) }); // eslint-disable-line no-unused-vars
      toast.success(_id ? "Challan updated" : "Challan saved as a draft");
      setForm(null); reload(); setOpenId(r.data._id);
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  const edit = (c) => setForm({ ...blank(), ...c, date: dayStr(c.date), referenceNumber: c.referenceNumber || "", lines: c.lines.map((l) => ({ ...line(), ...l })), transport: { ...blank().transport, ...c.transport } });

  return (
    <InvoicePage title="Delivery challans" subtitle="Send goods now, invoice later" icon={LuTruck}
      actions={<PrimaryBtn type="button" onClick={() => setForm(blank())} className="inline-flex items-center gap-2"><FiPlus size={15} /> New challan</PrimaryBtn>}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented label="Status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search number, customer or reference" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No delivery challans yet. Create one when goods leave before the invoice is ready."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Challan #</th><th className={th}>Customer</th><th className={th}>Type</th><th className={`${th} text-right`}>Items</th><th className={th}>Status</th></tr></thead><tbody>
          {rows.map((c) => (
            <tr key={c._id}>
              <td className={td}>{fmtDate(c.date)}</td>
              <td className={td}><button type="button" onClick={() => setOpenId(c._id)} className="font-semibold text-emerald-700 dark:text-emerald-300">{c.number || "Draft"}</button>{c.referenceNumber && <div className="text-xs text-slate-400">Ref {c.referenceNumber}</div>}</td>
              <td className={td}>{c.customerName}</td><td className={td}>{c.challanType}</td>
              <td className={`${td} text-right tabular-nums`}>{c.lines?.length || 0}</td>
              <td className={td}><StatusBadge value={c.status} /></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />

      <Drawer open={!!form} onClose={() => setForm(null)} width="max-w-3xl" title={form?._id ? "Edit delivery challan" : "New delivery challan"}
        footer={<><GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn><PrimaryBtn type="submit" form="challan-form" disabled={busy}>{busy ? "Saving..." : "Save draft"}</PrimaryBtn></>}>
        {form && (
          <form id="challan-form" onSubmit={save} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Customer" required><select className={selectCls} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} required><option value="">Select a customer</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.displayName}</option>)}</select></Field>
              <Field label="Challan date" required><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
              <Field label="Type"><select className={selectCls} value={form.challanType} onChange={(e) => setForm({ ...form, challanType: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
              <Field label="Reference / PO no."><input className={inputCls} value={form.referenceNumber} onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })} /></Field>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Items</h3>
              {form.lines.map((l, i) => (
                <div key={l.key} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-12 sm:col-span-5"><label className="text-[11px] font-semibold text-slate-500">Item</label>
                    <select className={`${selectCls} !py-1.5 mb-1`} value="" onChange={(e) => pickItem(l.key, e.target.value)} aria-label={`Pick saved item for line ${i + 1}`}><option value="">Pick a saved item...</option>{items.map((it) => <option key={it._id} value={it._id}>{it.name}</option>)}</select>
                    <input className={`${inputCls} !py-1.5`} placeholder="Item name" value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} required /></div>
                  <div className="col-span-4 sm:col-span-2"><label className="text-[11px] font-semibold text-slate-500">HSN/SAC</label><input className={`${inputCls} !py-1.5`} value={l.hsnSac} onChange={(e) => setLine(l.key, { hsnSac: e.target.value })} /></div>
                  <div className="col-span-4 sm:col-span-2"><label className="text-[11px] font-semibold text-slate-500">Qty</label><input type="number" min="0.001" step="any" className={`${inputCls} !py-1.5`} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} required /></div>
                  <div className="col-span-4 sm:col-span-2"><label className="text-[11px] font-semibold text-slate-500">Unit</label><select className={`${selectCls} !py-1.5`} value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
                  <div className="col-span-12 sm:col-span-1 text-right">{form.lines.length > 1 && <button type="button" onClick={() => setForm({ ...form, lines: form.lines.filter((x) => x.key !== l.key) })} className="p-2 text-rose-500" aria-label={`Remove line ${i + 1}`}><FiTrash2 size={14} /></button>}</div>
                  <div className="col-span-6 sm:col-span-3"><label className="text-[11px] font-semibold text-slate-500">Rate (used when invoiced)</label><input type="number" min="0" step="0.01" className={`${inputCls} !py-1.5`} value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value })} /></div>
                  <div className="col-span-6 sm:col-span-2"><label className="text-[11px] font-semibold text-slate-500">GST %</label><select className={`${selectCls} !py-1.5`} value={l.taxRate} onChange={(e) => setLine(l.key, { taxRate: Number(e.target.value) })}>{rates.map((r) => <option key={r} value={r}>{r}%</option>)}</select></div>
                </div>
              ))}
              <GhostBtn type="button" onClick={() => setForm({ ...form, lines: [...form.lines, line()] })} className="inline-flex items-center gap-2"><FiPlus size={14} /> Add item</GhostBtn>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Transport (optional)</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Mode"><select className={selectCls} value={form.transport.mode} onChange={(e) => setForm({ ...form, transport: { ...form.transport, mode: e.target.value } })}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
                <Field label="Vehicle no."><input className={inputCls} value={form.transport.vehicleNo} onChange={(e) => setForm({ ...form, transport: { ...form.transport, vehicleNo: e.target.value } })} /></Field>
                <Field label="Distance (km)"><input type="number" min="0" max="4000" className={inputCls} value={form.transport.distanceKm ?? ""} onChange={(e) => setForm({ ...form, transport: { ...form.transport, distanceKm: e.target.value } })} /></Field>
                <Field label="Transporter"><input className={inputCls} value={form.transport.name} onChange={(e) => setForm({ ...form, transport: { ...form.transport, name: e.target.value } })} /></Field>
                <Field label="Transporter GSTIN"><input className={inputCls} value={form.transport.gstin} onChange={(e) => setForm({ ...form, transport: { ...form.transport, gstin: e.target.value } })} /></Field>
                <Field label="LR / doc no."><input className={inputCls} value={form.transport.docNo} onChange={(e) => setForm({ ...form, transport: { ...form.transport, docNo: e.target.value } })} /></Field>
              </div>
            </div>
            <Field label="Notes"><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </form>
        )}
      </Drawer>

      {openId && <ChallanDrawer id={openId} onClose={() => setOpenId(null)} onEdit={(c) => { setOpenId(null); edit(c); }} onChanged={reload} onInvoice={(inv) => nav(`/invoiceuser/invoices/${inv._id}`)} />}
    </InvoicePage>
  );
};

const ChallanDrawer = ({ id, onClose, onEdit, onChanged, onInvoice }) => {
  const { data, reload } = useLoad(() => invoiceApi.challan(id), [id]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const [dlg, setDlg] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const c = data?.data;
  const T = tpl(meta?.data?.settings?.template);
  const run = async (fn, ok, after) => { setBusy(true); try { const r = await fn(); toast.success(ok); setDlg(null); reload(); onChanged(); if (after) after(r); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } };
  const sup = c?.supplier || {};
  const ci = c?.customerInfo || {};

  return (
    <Drawer open onClose={onClose} width="max-w-3xl" title={c ? (c.number || "Draft challan") : "Delivery challan"} subtitle={c ? `${c.customerName} · ${fmtDate(c.date)}` : ""}>
      {!c ? <Empty compact>Loading...</Empty> : (
        <div className="space-y-4">
          <PrintStyle />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={c.status} />
            {c.status === "Draft" && <><GhostBtn type="button" onClick={() => onEdit(c)}>Edit</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.challanAction(c._id, "issue"), "Challan issued")}>Issue challan</PrimaryBtn><GhostBtn type="button" disabled={busy} onClick={async () => { if (window.confirm("Delete this draft?")) run(() => invoiceApi.deleteChallan(c._id), "Draft deleted", onClose); }}>Delete</GhostBtn></>}
            {c.status === "Open" && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.challanAction(c._id, "deliver"), "Marked delivered")}>Mark delivered</PrimaryBtn>}
            {["Open", "Delivered"].includes(c.status) && <PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.challanAction(c._id, "convert"), "Draft invoice created", (r) => onInvoice(r.data.invoice))}>Convert to invoice</PrimaryBtn>}
            {["Open", "Delivered"].includes(c.status) && <GhostBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.challanAction(c._id, "return"), "Marked returned")}>Goods returned</GhostBtn>}
            {["Open", "Delivered", "Returned"].includes(c.status) && <GhostBtn type="button" onClick={() => { setReason(""); setDlg("void"); }}>Void</GhostBtn>}
            {c.status !== "Draft" && <GhostBtn type="button" onClick={() => window.print()} className="inline-flex items-center gap-2"><FiPrinter size={14} /> Print</GhostBtn>}
          </div>
          {c.status === "Void" && <p className="text-sm text-rose-600">Voided: {c.voidReason}</p>}

          <div id="invoice-print" className="bg-white text-slate-900 rounded-xl border border-slate-200 p-6 text-sm" style={{ fontFamily: T.font === "serif" ? "Georgia, serif" : T.font === "mono" ? "ui-monospace, monospace" : undefined }}>
            <div className="flex justify-between gap-4">
              <div><h2 className="text-lg font-bold">{sup.businessName || "Your business"}</h2><div className="text-[11px] text-slate-600">{[sup.address, [sup.city, sup.pincode].filter(Boolean).join(" "), sup.state].filter(Boolean).map((l) => <div key={l}>{l}</div>)}{sup.gstin && <div>GSTIN: {sup.gstin}</div>}</div></div>
              <div className="text-right"><h1 className="text-xl font-extrabold uppercase" style={{ color: inkOn(T.accent), letterSpacing: "0.08em" }}>Delivery challan</h1><b>{c.number || "DRAFT"}</b></div>
            </div>
            <div className="grid grid-cols-2 gap-4 mt-4 text-[11px]">
              <div><p className="font-bold uppercase text-slate-500 text-[10px]">Deliver to</p><p className="font-bold text-sm">{c.customerName}</p>{addr(ci.shipping?.line1 ? ci.shipping : ci.billing).map((l) => <div key={l}>{l}</div>)}{ci.gstin && <div>GSTIN: {ci.gstin}</div>}</div>
              <div className="text-right space-y-0.5"><div>Date: <b>{fmtDate(c.date)}</b></div><div>Type: <b>{c.challanType}</b></div>{c.referenceNumber && <div>Reference: <b>{c.referenceNumber}</b></div>}<div>Place of supply: <b>{c.placeOfSupply || "—"}</b></div>
                {c.transport?.vehicleNo && <div>Vehicle: <b>{c.transport.vehicleNo}</b></div>}{c.transport?.name && <div>Transporter: <b>{c.transport.name}</b></div>}{c.transport?.docNo && <div>LR no.: <b>{c.transport.docNo}</b></div>}</div>
            </div>
            <table className="w-full mt-4 text-[11px]"><thead><tr style={{ borderBottom: `2px solid ${T.accent}` }} className="text-left"><th className="p-2">#</th><th className="p-2">Item</th><th className="p-2">HSN/SAC</th><th className="p-2 text-right">Quantity</th></tr></thead>
              <tbody>{c.lines.map((l, i) => <tr key={i} className="border-b border-slate-100 align-top"><td className="p-2">{i + 1}</td><td className="p-2"><b>{l.name}</b>{l.description && <div className="text-slate-500">{l.description}</div>}</td><td className="p-2">{l.hsnSac}</td><td className="p-2 text-right">{l.quantity} {l.unit}</td></tr>)}</tbody></table>
            {c.notes && <p className="mt-3 text-[11px] text-slate-600 whitespace-pre-line"><b>Notes:</b> {c.notes}</p>}
            <p className="mt-3 text-[10.5px] text-slate-500">Goods are sent for the purpose stated above. This is not a tax invoice.</p>
            <div className="grid grid-cols-2 gap-6 mt-8 text-[11px]"><div className="border-t border-slate-300 pt-1">Received by</div><div className="border-t border-slate-300 pt-1 text-right">For {sup.businessName} · {sup.signatureName || "Authorised signatory"}</div></div>
          </div>

          {c.invoice && <p className="text-sm">Invoiced as a draft invoice. Open <b>Invoices</b> to review and issue it.</p>}
          <div><h3 className="text-sm font-bold mb-1">Activity</h3><ul className="text-xs space-y-1 text-slate-600 dark:text-slate-300">{[...(c.activity || [])].reverse().map((a, i) => <li key={i}><b>{a.action}</b>{a.note && ` · ${a.note}`} <span className="text-slate-400">— {a.byName}, {new Date(a.at).toLocaleString("en-IN")}</span></li>)}</ul></div>
        </div>
      )}
      <Modal open={dlg === "void"} onClose={() => setDlg(null)} title="Void challan" footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy || !reason} onClick={() => run(() => invoiceApi.challanAction(id, "void", { reason }), "Challan voided")}>Void</PrimaryBtn></>}>
        <Field label="Reason" required><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
    </Drawer>
  );
};

export default Challans;
