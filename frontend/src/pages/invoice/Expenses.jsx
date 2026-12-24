import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiSearch } from "react-icons/fi";
import { LuReceipt } from "react-icons/lu";
import { Drawer, Field, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, useDebounced, dayStr, apiError } from "./invoiceApi";
import { InvoicePage, StatusBadge, selectCls, Pager } from "./InvoiceUi";

const blank = () => ({ date: dayStr(), category: "", vendor: "", description: "", amount: "", taxRate: 0, paymentMode: "UPI", reference: "", notes: "", billable: false, customer: "" });

const Expenses = () => {
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [billing, setBilling] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null); // null = closed; { id?, ...fields }
  const [picked, setPicked] = useState({}); // id -> expense, unbilled billable ones chosen for billing
  const [busy, setBusy] = useState(false);
  const q = useDebounced(search);
  const { data, loading, reload } = useLoad(() => invoiceApi.expenses({ search: q, category, billing, from, to, page }), [q, category, billing, from, to, page]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const { data: custs } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1 }), []);
  const rows = data?.data || [];
  const cats = meta?.data?.expenseCategories || [];
  const modes = meta?.data?.modes || [];
  const rates = meta?.data?.gstRates || [0, 5, 12, 18, 28];
  const customers = custs?.data || [];

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const amount = Number(form?.amount) || 0;
  const tax = Math.round(amount * (Number(form?.taxRate) || 0)) / 100;

  const pickedList = Object.values(picked);
  const pickedCustomers = new Set(pickedList.map((e) => e.customer));
  const total = pickedList.reduce((s, e) => s + e.total, 0);

  const toggle = (e) => setPicked((p) => { const n = { ...p }; if (n[e._id]) delete n[e._id]; else n[e._id] = e; return n; });

  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      const { id, ...body } = form;
      await invoiceApi.saveExpense(id, body);
      toast.success(id ? "Expense updated" : "Expense added");
      setForm(null);
      reload();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };

  const remove = async (e) => {
    if (!window.confirm("Delete this expense?")) return;
    try { await invoiceApi.deleteExpense(e._id); toast.success("Expense deleted"); setPicked((p) => { const n = { ...p }; delete n[e._id]; return n; }); reload(); } catch (err) { toast.error(apiError(err)); }
  };

  const bill = async () => {
    if (pickedCustomers.size !== 1) return toast.error("Pick expenses of one customer at a time");
    if (!window.confirm(`Create a draft invoice for ${pickedList.length} expense${pickedList.length > 1 ? "s" : ""} (${money(total)} with GST)?`)) return;
    setBusy(true);
    try {
      const r = await invoiceApi.billExpenses({ customer: pickedList[0].customer, ids: pickedList.map((e) => e._id) });
      toast.success("Draft invoice created. Check it, then issue it.");
      nav(`/invoiceuser/invoices/${r.data._id}`);
    } catch (e) { toast.error(apiError(e)); reload(); } finally { setBusy(false); }
  };

  const edit = (e) => setForm({ id: e._id, date: dayStr(e.date), category: e.category, vendor: e.vendor || "", description: e.description, amount: e.amount, taxRate: e.taxRate, paymentMode: e.paymentMode, reference: e.reference || "", notes: e.notes || "", billable: e.billable, customer: e.customer || "" });
  const locked = form?.id && rows.find((r) => r._id === form.id)?.billingStatus === "Invoiced";

  return (
    <InvoicePage title="Expenses" subtitle={data ? `In this view: ${money(data.summary.total)} (GST ${money(data.summary.tax)})` : "Money spent on the business"} icon={LuReceipt}
      actions={<PrimaryBtn type="button" onClick={() => setForm(blank())}><FiPlus className="inline mr-1 -mt-0.5" />New expense</PrimaryBtn>}>
      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search description, vendor or customer" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <select aria-label="Category" className={`${selectCls} !w-52`} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        <select aria-label="Billing" className={`${selectCls} !w-40`} value={billing} onChange={(e) => { setBilling(e.target.value); setPage(1); }}><option value="">All</option><option>Unbilled</option><option>Invoiced</option><option>Non-billable</option></select>
        <input type="date" aria-label="From date" className={`${inputCls} !w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label="To date" className={`${inputCls} !w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>

      {pickedList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/20 px-4 py-2.5 text-sm">
          <span><b>{pickedList.length}</b> selected · {money(total)} with GST{pickedCustomers.size > 1 && <span className="text-rose-600"> · more than one customer</span>}</span>
          <span className="flex gap-2"><GhostBtn type="button" onClick={() => setPicked({})}>Clear</GhostBtn><PrimaryBtn type="button" disabled={busy || pickedCustomers.size !== 1} onClick={bill}>Bill to customer</PrimaryBtn></span>
        </div>
      )}

      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No expenses yet. Add the first one with New expense."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th} />
          <th className={th}>Date</th><th className={th}>Description</th><th className={th}>Category</th><th className={th}>Customer</th><th className={th}>Billing</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>GST</th><th className={`${th} text-right`}>Total</th></tr></thead><tbody>
          {rows.map((e) => (
            <tr key={e._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.03]">
              <td className={td}>{e.billingStatus === "Unbilled" && <input type="checkbox" aria-label={`Select ${e.description}`} checked={!!picked[e._id]} onChange={() => toggle(e)} />}</td>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(e.date)}</td>
              <td className={td}><button type="button" onClick={() => edit(e)} className="font-semibold text-left text-slate-900 dark:text-white hover:text-emerald-700">{e.description}</button>{e.vendor && <div className="text-xs text-slate-500">{e.vendor}</div>}</td>
              <td className={td}>{e.category}</td><td className={td}>{e.customerName || "—"}</td>
              <td className={td}>{e.billingStatus === "Invoiced" && e.invoice ? <Link to={`/invoiceuser/invoices/${e.invoice}`}><StatusBadge value="Invoiced" /></Link> : <StatusBadge value={e.billingStatus} />}</td>
              <td className={`${td} text-right tabular-nums`}>{money(e.amount)}</td><td className={`${td} text-right tabular-nums`}>{money(e.taxAmount)}</td><td className={`${td} text-right tabular-nums font-semibold`}>{money(e.total)}</td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />

      <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? "Expense" : "New expense"} width="max-w-xl"
        footer={form && (
          <>
            {form.id && !locked && <button type="button" onClick={() => remove({ _id: form.id })} className="mr-auto text-sm font-semibold text-rose-600 underline">Delete</button>}
            <GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn>
            {!locked && <PrimaryBtn type="submit" form="expense-form" disabled={busy}>{busy ? "Saving..." : "Save expense"}</PrimaryBtn>}
          </>
        )}>
        {form && (
          <form id="expense-form" onSubmit={save} className="grid grid-cols-2 gap-3.5">
            {locked && <p role="alert" className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm px-3 py-2">This expense is on an invoice, so it cannot be changed. Delete that draft invoice, or void it, to edit the expense.</p>}
            <fieldset disabled={locked} className="contents">
              <Field label="Date" required><input type="date" className={inputCls} value={form.date} max={dayStr()} onChange={(e) => set("date", e.target.value)} required /></Field>
              <Field label="Category" required><select className={selectCls} value={form.category} onChange={(e) => set("category", e.target.value)} required><option value="">Choose…</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="What was it for?" required full><input className={inputCls} value={form.description} maxLength={200} onChange={(e) => set("description", e.target.value)} required /></Field>
              <Field label="Vendor"><input className={inputCls} value={form.vendor} onChange={(e) => set("vendor", e.target.value)} /></Field>
              <Field label="Paid by"><select className={selectCls} value={form.paymentMode} onChange={(e) => set("paymentMode", e.target.value)}>{modes.map((m) => <option key={m}>{m}</option>)}</select></Field>
              <Field label="Amount before GST (₹)" required><input type="number" min="0.01" step="0.01" className={inputCls} value={form.amount} onChange={(e) => set("amount", e.target.value)} required /></Field>
              <Field label="GST on it" hint={amount > 0 ? `GST ${money(tax)} · total ${money(amount + tax)}` : undefined}><select className={selectCls} value={form.taxRate} onChange={(e) => set("taxRate", Number(e.target.value))}>{rates.map((r) => <option key={r} value={r}>{r}%</option>)}</select></Field>
              <Field label="Reference / bill no."><input className={inputCls} value={form.reference} onChange={(e) => set("reference", e.target.value)} /></Field>
              <Field label="Customer" hint={form.billable ? undefined : "Optional. Tag it to see expenses per customer."}>
                <select className={selectCls} value={form.customer} onChange={(e) => set("customer", e.target.value)} required={form.billable}><option value="">{form.billable ? "Choose…" : "None"}</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.displayName}</option>)}</select>
              </Field>
              <label className="col-span-2 flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2.5 text-sm">
                <input type="checkbox" className="mt-0.5" checked={form.billable} onChange={(e) => set("billable", e.target.checked)} />
                <span><b>Billable to the customer</b><span className="block text-xs text-slate-500">Choose a customer, then add it to an invoice from the list with Bill to customer.</span></span>
              </label>
              <Field label="Notes" full><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
            </fieldset>
          </form>
        )}
      </Drawer>
    </InvoicePage>
  );
};

export default Expenses;
