import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { LuReceiptIndianRupee } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty } from "../seo/seoUi";
import { invoiceApi, apiError, money, dayStr, addDays, daysBetween, TERMS, useLoad } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";

// One editor for every document that has line items. `kind` decides the fields, the API and where Save goes.
const KINDS = {
  invoice: { noun: "invoice", base: "/invoiceuser/invoices", load: (id) => invoiceApi.invoice(id), save: (id, d) => invoiceApi.saveInvoice(id, d) },
  quote: { noun: "quote", base: "/invoiceuser/quotes", load: (id) => invoiceApi.quote(id), save: (id, d) => invoiceApi.saveQuote(id, d) },
  credit: { noun: "credit note", base: "/invoiceuser/credit-notes", load: (id) => invoiceApi.creditNote(id), save: (id, d) => invoiceApi.saveCreditNote(id, d) },
  recurring: { noun: "recurring profile", base: "/invoiceuser/recurring", load: (id) => invoiceApi.recurring(id), save: (id, d) => invoiceApi.saveRecurring(id, d) },
};
const FREQ = ["Weekly", "Monthly", "Quarterly", "Yearly"];

const blankLine = (taxRate = 18) => ({ key: Math.random().toString(36).slice(2), item: null, name: "", description: "", hsnSac: "", unit: "nos", quantity: 1, rate: "", discountType: "percent", discountValue: 0, taxRate });
const withKeys = (lines) => (lines || []).map((l) => ({ ...l, item: l.item || null, key: Math.random().toString(36).slice(2) }));
const iso = (d) => (d ? String(d).slice(0, 10) : "");

const InvoiceEditor = ({ kind = "invoice" }) => {
  const K = KINDS[kind];
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { data: metaRes } = useLoad(() => invoiceApi.meta(), []);
  const { data: custRes } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1 }), []);
  const { data: itemRes } = useLoad(() => invoiceApi.items({ status: "Active" }), []);
  const { data: docRes } = useLoad(() => (id ? K.load(id) : Promise.resolve(null)), [id, kind]);
  const seedId = kind === "credit" && !id ? sp.get("invoice") : null;
  const { data: seedRes } = useLoad(() => (seedId ? invoiceApi.invoice(seedId) : Promise.resolve(null)), [seedId]);
  const meta = metaRes?.data;
  const customers = custRes?.data || [];
  const items = itemRes?.data || [];

  const [f, setF] = useState(null);
  const [calc, setCalc] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const seq = useRef(0);
  const { data: custInvRes } = useLoad(() => (kind === "credit" && f?.customer ? invoiceApi.invoices({ customer: f.customer, limit: 200 }) : Promise.resolve(null)), [kind, f?.customer]);
  const linkable = (custInvRes?.data || []).filter((i) => i.status === "Sent");

  // Start from a blank form, from the document being edited, or (credit note) from the invoice it corrects
  useEffect(() => {
    if (!meta || f) return;
    const today = dayStr();
    const days = meta.settings.defaultPaymentDays;
    const common = { customer: "", placeOfSupply: "", gstTreatment: "", salesperson: "", orderNumber: "", discountType: "percent", discountValue: 0, shipping: 0, adjustment: 0, tdsPercent: 0, roundOff: meta.settings.roundOff, notes: meta.settings.defaultNotes, terms: meta.settings.defaultTerms, lines: [blankLine(meta.settings.defaultTaxRate)], status: "Draft" };
    const blank = {
      invoice: { ...common, date: today, dueDate: addDays(today, days), paymentTermsDays: days },
      quote: { ...common, date: today, expiryDate: addDays(today, meta.settings.quoteValidDays ?? 15), referenceNumber: "" },
      credit: { ...common, date: today, reason: "", invoice: "", terms: "" },
      recurring: { ...common, name: "", frequency: "Monthly", interval: 1, startDate: today, endDate: "", autoIssue: true, paymentTermsDays: days, runCount: 0 },
    }[kind];

    if (id) {
      const d = docRes?.data;
      if (!d) return;
      const base = { ...common, customer: String(d.customer), placeOfSupply: d.placeOfSupply, gstTreatment: d.gstTreatment, status: d.status, number: d.number };
      const body = kind === "recurring" ? { ...d.template, name: d.name, frequency: d.frequency, interval: d.interval, startDate: d.startDate, endDate: d.endDate, autoIssue: d.autoIssue, paymentTermsDays: d.paymentTermsDays, runCount: d.runCount }
        : { orderNumber: d.orderNumber, salesperson: d.salesperson, discountType: d.discountType, discountValue: d.discountValue, shipping: d.shipping, adjustment: d.adjustment, tdsPercent: d.tdsPercent, roundOff: d.roundOff, notes: d.notes, terms: d.terms, date: iso(d.date) };
      const extra = kind === "invoice" ? { dueDate: iso(d.dueDate), paymentTermsDays: d.paymentTermsDays }
        : kind === "quote" ? { expiryDate: iso(d.expiryDate), referenceNumber: d.referenceNumber }
        : kind === "credit" ? { reason: d.reason, invoice: d.invoice ? String(d.invoice) : "" } : {};
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setF({ ...base, ...body, ...extra, lines: withKeys(kind === "recurring" ? d.template.lines : d.lines) });
    } else if (seedId) {
      const s = seedRes?.data;
      if (!s) return;
      setF({ ...blank, customer: String(s.customer), invoice: String(s._id), placeOfSupply: s.placeOfSupply, gstTreatment: s.gstTreatment, lines: withKeys(s.lines) });
    } else {
      setF(blank);
    }
  }, [meta, docRes, seedRes, id, seedId, kind, f]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setLine = (key, patch) => setF((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const pickCustomer = (cid) => {
    const c = customers.find((x) => x._id === cid);
    setF((x) => {
      const days = c ? c.paymentTermsDays : x.paymentTermsDays;
      const next = { ...x, customer: cid, gstTreatment: c?.gstTreatment || "", placeOfSupply: c?.placeOfSupply || "", invoice: kind === "credit" ? "" : x.invoice };
      if (kind === "invoice") { next.paymentTermsDays = days; next.dueDate = addDays(x.date, days); }
      if (kind === "recurring") next.paymentTermsDays = days;
      return next;
    });
  };
  // Pre-select the customer when coming from the Customers page
  useEffect(() => {
    const cid = sp.get("customer");
    if (f && !id && cid && !f.customer && customers.length) pickCustomer(cid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f === null, customers.length]);

  const pickItem = (key, itemId) => {
    const it = items.find((x) => x._id === itemId);
    if (!it) return setLine(key, { item: null });
    setLine(key, { item: it._id, name: it.name, description: it.description, hsnSac: it.hsnSac, unit: it.unit, rate: it.rate, taxRate: it.taxRate });
  };
  const setDate = (date) => setF((x) => {
    const next = { ...x, date };
    if (kind === "invoice") next.dueDate = addDays(date, x.paymentTermsDays);
    if (kind === "quote") next.expiryDate = addDays(date, meta?.settings?.quoteValidDays ?? 15);
    return next;
  });
  const setTerms = (days) => setF((x) => ({ ...x, paymentTermsDays: days, dueDate: addDays(x.date, days) }));
  const setDue = (dueDate) => setF((x) => ({ ...x, dueDate, paymentTermsDays: Math.max(0, daysBetween(x.date, dueDate)) }));

  const payload = useMemo(() => (f ? { ...f, lines: f.lines.map((l) => { const c = { ...l }; delete c.key; return c; }) } : null), [f]);

  // Every figure comes from the server, so the screen, the saved document and the PDF always agree
  useEffect(() => {
    if (!payload) return undefined;
    const n = ++seq.current;
    const t = setTimeout(() => {
      invoiceApi.calculate({ ...payload, date: kind === "recurring" ? payload.startDate : payload.date }).then((r) => { if (n === seq.current) setCalc(r.data); }).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [payload, kind]);

  const save = async (final) => {
    setErr("");
    setSaving(true);
    try {
      const flag = kind === "quote" ? { send: !!final && !id } : kind === "credit" || kind === "invoice" ? { issue: !!final && !id } : {};
      const r = await K.save(id, { ...payload, ...flag });
      let doc = r.data;
      if (final && id && f.status === "Draft") {
        if (kind === "invoice") doc = (await invoiceApi.issue(id)).data;
        if (kind === "quote") doc = (await invoiceApi.quoteAction(id, "send")).data;
        if (kind === "credit") doc = (await invoiceApi.creditAction(id, "issue")).data;
      }
      toast.success(kind === "recurring" ? "Profile saved" : final ? `${doc.number || "Document"} ${kind === "quote" ? "sent" : "issued"}` : "Saved");
      nav(kind === "recurring" ? K.base : `${K.base}/${doc._id}`);
    } catch (e) {
      setErr(apiError(e));
      toast.error(apiError(e));
    } finally { setSaving(false); }
  };

  const title = id ? `Edit ${f?.number || `draft ${K.noun}`}` : `New ${K.noun}`;
  if (!f) return <InvoicePage title={title} icon={LuReceiptIndianRupee}><Empty compact>Loading...</Empty></InvoicePage>;
  const t = calc?.totals;
  const customer = customers.find((c) => c._id === f.customer);
  const supply = calc?.supply;
  const supplyText = !f.customer ? "Choose a customer" : supply?.kind === "intra" ? `Same state: CGST + ${t?.secondTaxLabel || "SGST"}` : supply?.kind === "inter" ? "Other state: IGST" : supply?.reason || "No tax";
  const issued = f.status === "Sent";
  const lockedSchedule = kind === "recurring" && f.runCount > 0;
  const hasTds = kind === "invoice" || kind === "recurring";

  return (
    <InvoicePage title={title} icon={LuReceiptIndianRupee} actions={<Link to={K.base}><GhostBtn type="button">Cancel</GhostBtn></Link>}>
      {err && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm px-4 py-3">{err}</div>}
      <div className="grid xl:grid-cols-[1fr_340px] gap-4 items-start">
        <div className="space-y-4">
          <Card title={kind === "recurring" ? "Customer & schedule" : "Customer & document"}>
            <div className="grid md:grid-cols-3 gap-3">
              {kind === "recurring" && <Field label="Profile name" required full><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Monthly SEO retainer" /></Field>}
              <Field label="Customer" required><select className={selectCls} value={f.customer} onChange={(e) => pickCustomer(e.target.value)}><option value="">Select customer</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.displayName}</option>)}</select></Field>
              <Field label="Place of supply" hint={supplyText}><select className={selectCls} value={f.gstTreatment === "Overseas" ? "Other Territory" : f.placeOfSupply} disabled={f.gstTreatment === "Overseas"} onChange={(e) => set("placeOfSupply", e.target.value)}><option value="">Select state</option>{(meta?.states || []).map((s) => <option key={s.code}>{s.name}</option>)}</select></Field>
              <Field label="GST treatment"><select className={selectCls} value={f.gstTreatment} onChange={(e) => set("gstTreatment", e.target.value)}><option value="">Select</option>{(meta?.gstTreatments || []).map((g) => <option key={g}>{g}</option>)}</select></Field>

              {kind === "recurring" ? (
                <>
                  <Field label="Repeats" required><select className={selectCls} disabled={lockedSchedule} value={f.frequency} onChange={(e) => set("frequency", e.target.value)}>{FREQ.map((x) => <option key={x}>{x}</option>)}</select></Field>
                  <Field label="Repeat every" hint={`${f.frequency === "Weekly" ? "week(s)" : f.frequency === "Monthly" ? "month(s)" : f.frequency === "Quarterly" ? "quarter(s)" : "year(s)"}`}><input type="number" min="1" max="52" disabled={lockedSchedule} className={inputCls} value={f.interval} onChange={(e) => set("interval", e.target.value)} /></Field>
                  <Field label="Start date" required hint={lockedSchedule ? "Locked after the first invoice" : "First invoice is created on this day"}><input type="date" disabled={lockedSchedule} className={inputCls} min={id ? undefined : dayStr()} value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
                  <Field label="End date (optional)"><input type="date" className={inputCls} min={f.startDate} value={f.endDate} onChange={(e) => set("endDate", e.target.value)} /></Field>
                  <Field label="Payment terms (days)"><input type="number" min="0" className={inputCls} value={f.paymentTermsDays} onChange={(e) => set("paymentTermsDays", e.target.value)} /></Field>
                  <Field label="Each invoice is" hint="Drafts wait for you to issue them"><select className={selectCls} value={f.autoIssue ? "issue" : "draft"} onChange={(e) => set("autoIssue", e.target.value === "issue")}><option value="issue">Issued automatically</option><option value="draft">Created as a draft</option></select></Field>
                </>
              ) : (
                <>
                  <Field label={`${kind === "invoice" ? "Invoice" : kind === "quote" ? "Quote" : "Credit note"} date`} required><input type="date" className={inputCls} value={f.date} onChange={(e) => setDate(e.target.value)} /></Field>
                  {kind === "invoice" && <>
                    <Field label="Payment terms"><select className={selectCls} value={TERMS.some(([d]) => d === Number(f.paymentTermsDays)) ? f.paymentTermsDays : "custom"} onChange={(e) => e.target.value !== "custom" && setTerms(Number(e.target.value))}>{TERMS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}<option value="custom">Custom ({f.paymentTermsDays} days)</option></select></Field>
                    <Field label="Due date" required><input type="date" className={inputCls} value={f.dueDate} min={f.date} onChange={(e) => setDue(e.target.value)} /></Field>
                  </>}
                  {kind === "quote" && <Field label="Expiry date" required><input type="date" className={inputCls} value={f.expiryDate} min={f.date} onChange={(e) => set("expiryDate", e.target.value)} /></Field>}
                  {kind === "credit" && <>
                    <Field label="Against invoice (optional)" hint="Links the credit note to the invoice it corrects"><select className={selectCls} value={f.invoice} disabled={!f.customer} onChange={(e) => set("invoice", e.target.value)}><option value="">Not linked</option>{linkable.map((i) => <option key={i._id} value={i._id}>{i.number} · {money(i.totals.total, 0)}</option>)}</select></Field>
                    <Field label="Reason" required full><input className={inputCls} value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Service reduced, returned goods, billing error" /></Field>
                  </>}
                </>
              )}
              {kind !== "credit" && <Field label={kind === "quote" ? "Reference number" : "PO / order number"}><input className={inputCls} value={kind === "quote" ? f.referenceNumber : f.orderNumber} onChange={(e) => set(kind === "quote" ? "referenceNumber" : "orderNumber", e.target.value)} /></Field>}
              {kind !== "credit" && <Field label="Salesperson"><input className={inputCls} value={f.salesperson} onChange={(e) => set("salesperson", e.target.value)} /></Field>}
            </div>
            {customer && !customer.billing?.line1 && <p className="text-xs text-amber-600">This customer has no billing address yet. Add one on the Customers page so it prints on the document.</p>}
          </Card>

          <Card title="Line items" padded={false}>
            <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm">
              <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="px-3 py-2">Item / service</th><th className="px-2 py-2 w-24">HSN/SAC</th><th className="px-2 py-2 w-20">Qty</th><th className="px-2 py-2 w-28">Rate</th><th className="px-2 py-2 w-28">Discount</th><th className="px-2 py-2 w-24">GST</th><th className="px-3 py-2 w-28 text-right">Amount</th><th className="w-8" /></tr></thead>
              <tbody>
                {f.lines.map((l, i) => {
                  const cl = calc?.lines?.[i];
                  return (
                    <tr key={l.key} className="border-t border-slate-100 dark:border-white/5 align-top">
                      <td className="px-3 py-2 space-y-1.5">
                        <select className={`${selectCls} !py-1.5`} value={l.item || ""} onChange={(e) => pickItem(l.key, e.target.value)}><option value="">Pick a saved item (optional)</option>{items.map((it) => <option key={it._id} value={it._id}>{it.name}</option>)}</select>
                        <input className={`${inputCls} !py-1.5`} placeholder="Item or service name" value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} />
                        <input className={`${inputCls} !py-1.5`} placeholder="Description (optional)" value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                      </td>
                      <td className="px-2 py-2"><input className={`${inputCls} !py-1.5`} value={l.hsnSac} onChange={(e) => setLine(l.key, { hsnSac: e.target.value })} /></td>
                      <td className="px-2 py-2"><input type="number" min="0" step="any" className={`${inputCls} !py-1.5`} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} /></td>
                      <td className="px-2 py-2"><input type="number" min="0" step="0.01" className={`${inputCls} !py-1.5`} value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value })} /></td>
                      <td className="px-2 py-2"><div className="flex gap-1"><input type="number" min="0" className={`${inputCls} !py-1.5`} value={l.discountValue} onChange={(e) => setLine(l.key, { discountValue: e.target.value })} /><select className={`${selectCls} !py-1.5 !w-16`} value={l.discountType} onChange={(e) => setLine(l.key, { discountType: e.target.value })}><option value="percent">%</option><option value="amount">₹</option></select></div></td>
                      <td className="px-2 py-2"><select className={`${selectCls} !py-1.5`} value={l.taxRate} onChange={(e) => setLine(l.key, { taxRate: Number(e.target.value) })}>{(meta?.gstRates || [18]).map((r) => <option key={r} value={r}>{r}%</option>)}</select></td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{cl ? money(cl.taxable) : "—"}</td>
                      <td className="py-2 pr-2"><button type="button" aria-label="Remove line" disabled={f.lines.length === 1} onClick={() => setF((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))} className="p-1.5 text-rose-500 disabled:opacity-30"><FiTrash2 size={14} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <div className="px-4 py-3 border-t border-slate-100 dark:border-white/5"><GhostBtn type="button" onClick={() => setF((x) => ({ ...x, lines: [...x.lines, blankLine(meta?.settings?.defaultTaxRate)] }))} className="inline-flex items-center gap-2 !py-1.5"><FiPlus size={14} /> Add line</GhostBtn></div>
          </Card>

          <Card title={kind === "credit" ? "Notes" : "Notes & terms"}>
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Notes (shown to customer)"><textarea rows={3} className={inputCls} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
              {kind !== "credit" && <Field label="Terms & conditions"><textarea rows={3} className={inputCls} value={f.terms} onChange={(e) => set("terms", e.target.value)} /></Field>}
            </div>
          </Card>
        </div>

        <div className="xl:sticky xl:top-4 space-y-4">
          <Card title="Summary">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Discount"><div className="flex gap-1"><input type="number" min="0" className={inputCls} value={f.discountValue} onChange={(e) => set("discountValue", e.target.value)} /><select className={`${selectCls} !w-16`} value={f.discountType} onChange={(e) => set("discountType", e.target.value)}><option value="percent">%</option><option value="amount">₹</option></select></div></Field>
              <Field label="Shipping (₹)"><input type="number" min="0" className={inputCls} value={f.shipping} onChange={(e) => set("shipping", e.target.value)} /></Field>
              <Field label="Adjustment (₹)"><input type="number" className={inputCls} value={f.adjustment} onChange={(e) => set("adjustment", e.target.value)} /></Field>
              {hasTds && <Field label="TDS %" hint="Held back by customer"><input type="number" min="0" max="100" className={inputCls} value={f.tdsPercent} onChange={(e) => set("tdsPercent", e.target.value)} /></Field>}
            </div>
            <dl className="text-sm space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/10">
              {[["Subtotal", t?.subTotal], ["Discount", t?.discount ? -t.discount : 0], ["Taxable value", t?.taxable]].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="tabular-nums">{money(v)}</dd></div>)}
              {t?.cgst > 0 && <><div className="flex justify-between"><dt className="text-slate-500">CGST</dt><dd className="tabular-nums">{money(t.cgst)}</dd></div><div className="flex justify-between"><dt className="text-slate-500">{t.secondTaxLabel}</dt><dd className="tabular-nums">{money(t.sgst)}</dd></div></>}
              {t?.igst > 0 && <div className="flex justify-between"><dt className="text-slate-500">IGST</dt><dd className="tabular-nums">{money(t.igst)}</dd></div>}
              {t?.shipping > 0 && <div className="flex justify-between"><dt className="text-slate-500">Shipping</dt><dd className="tabular-nums">{money(t.shipping)}</dd></div>}
              {t && t.adjustment !== 0 && <div className="flex justify-between"><dt className="text-slate-500">Adjustment</dt><dd className="tabular-nums">{money(t.adjustment)}</dd></div>}
              {t && t.roundOff !== 0 && <div className="flex justify-between"><dt className="text-slate-500">Round off</dt><dd className="tabular-nums">{money(t.roundOff)}</dd></div>}
              <div className="flex justify-between text-base font-extrabold pt-2 border-t border-slate-200 dark:border-white/10"><dt>Total</dt><dd className="tabular-nums">{money(t?.total)}</dd></div>
              {hasTds && t?.tds > 0 && <><div className="flex justify-between text-rose-600"><dt>TDS ({t.tdsPercent}%)</dt><dd className="tabular-nums">- {money(t.tds)}</dd></div><div className="flex justify-between font-bold"><dt>Payable by customer</dt><dd className="tabular-nums">{money(t.payable)}</dd></div></>}
            </dl>
            <p className="text-xs text-slate-400">{supplyText}. Amounts are calculated on the server, so the saved document matches this screen.</p>
          </Card>
          <div className="flex flex-col gap-2">
            {kind === "recurring" ? (
              <PrimaryBtn type="button" disabled={saving} onClick={() => save(false)}>{saving ? "Saving..." : id ? "Save profile" : "Create profile"}</PrimaryBtn>
            ) : (
              <>
                {f.status === "Draft" && <PrimaryBtn type="button" disabled={saving} onClick={() => save(true)}>{saving ? "Saving..." : kind === "quote" ? "Save and send" : "Save and issue"}</PrimaryBtn>}
                <GhostBtn type="button" disabled={saving} onClick={() => save(false)}>{issued || f.status === "Sent" ? "Save changes" : "Save as draft"}</GhostBtn>
                {f.status === "Draft" && <p className="text-xs text-slate-400">The number is given when you {kind === "quote" ? "send" : "issue"} it. Drafts do not use a number.</p>}
              </>
            )}
            {kind === "recurring" && <p className="text-xs text-slate-400">Every invoice is worked out with the same GST rules as a normal invoice, using the date it is created.</p>}
          </div>
        </div>
      </div>
    </InvoicePage>
  );
};

export default InvoiceEditor;
