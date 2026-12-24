import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiPlus, FiSearch } from "react-icons/fi";
import { LuPiggyBank } from "react-icons/lu";
import { Drawer, Field, Segmented, StatCard, inputCls, PrimaryBtn, GhostBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad, useDebounced, dayStr } from "./invoiceApi";
import { InvoicePage, StatusBadge, Modal, selectCls, Pager } from "./InvoiceUi";

const FILTERS = [["all", "All"], ["Open", "Open"], ["Closed", "Used up"], ["Void", "Void"]];
const blank = () => ({ customer: "", amount: "", date: dayStr(), mode: "UPI", reference: "", notes: "" });

const Retainers = () => {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(search);
  const { data, loading, reload } = useLoad(() => invoiceApi.retainers({ status: status === "all" ? "" : status, search: q, page }), [status, q, page]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const { data: custs } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1 }), []);
  const rows = data?.data || [];
  const customers = custs?.data || [];
  const modes = meta?.data?.modes || ["UPI"];

  // "+ New > New retainer" in the top bar lands here with ?new=1
  useEffect(() => {
    if (params.get("new")) { setForm(blank()); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try { await invoiceApi.saveRetainer(form); toast.success("Advance recorded"); setForm(null); reload(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };

  return (
    <InvoicePage title="Retainers" subtitle="Advance payments kept as a balance, applied to invoices later" icon={LuPiggyBank}
      actions={<PrimaryBtn type="button" onClick={() => setForm(blank())} className="inline-flex items-center gap-2"><FiPlus size={15} /> Record advance</PrimaryBtn>}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard compact label="Advances held" value={money(data?.held || 0, 0)} icon={LuPiggyBank} tone="emerald" hint="Open balance across customers" />
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented label="Status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search number, customer or reference" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No advances yet. Record one when a customer pays before you invoice."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Number</th><th className={th}>Customer</th><th className={th}>Mode</th><th className={`${th} text-right`}>Received</th><th className={`${th} text-right`}>Balance</th><th className={th}>Status</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r._id}>
              <td className={td}>{fmtDate(r.date)}</td>
              <td className={td}><button type="button" onClick={() => setOpenId(r._id)} className="font-semibold text-emerald-700 dark:text-emerald-300">{r.number}</button></td>
              <td className={td}>{r.customerName}</td><td className={td}>{r.mode}</td>
              <td className={`${td} text-right tabular-nums`}>{money(r.amount)}</td>
              <td className={`${td} text-right tabular-nums font-semibold`}>{money(r.balance)}</td>
              <td className={td}><StatusBadge value={r.status === "Closed" ? "Closed" : r.status} /></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />

      <Drawer open={!!form} onClose={() => setForm(null)} title="Record an advance" subtitle="Money received before an invoice exists"
        footer={<><GhostBtn type="button" onClick={() => setForm(null)}>Cancel</GhostBtn><PrimaryBtn type="submit" form="retainer-form" disabled={busy}>{busy ? "Saving..." : "Save advance"}</PrimaryBtn></>}>
        {form && (
          <form id="retainer-form" onSubmit={save} className="space-y-3">
            <Field label="Customer" required><select className={selectCls} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} required><option value="">Select a customer</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.displayName}</option>)}</select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount received (₹)" required><input type="number" min="0.01" step="0.01" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
              <Field label="Date" required><input type="date" className={inputCls} max={dayStr()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
              <Field label="Mode"><select className={selectCls} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>{modes.map((m) => <option key={m}>{m}</option>)}</select></Field>
              <Field label="Reference (UTR / cheque no.)"><input className={inputCls} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
            </div>
            <Field label="Notes"><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <p className="text-xs text-slate-500">An advance is not income yet and carries no GST here. Apply it to an invoice when you bill, and the invoice shows it as credits applied.</p>
          </form>
        )}
      </Drawer>

      {openId && <RetainerDrawer id={openId} modes={modes} onClose={() => setOpenId(null)} onChanged={reload} />}
    </InvoicePage>
  );
};

const RetainerDrawer = ({ id, modes, onClose, onChanged }) => {
  const { data, reload } = useLoad(() => invoiceApi.retainer(id), [id]);
  const r = data?.data;
  const { data: invs } = useLoad(() => (r ? invoiceApi.invoices({ customer: r.customer, status: "Unpaid", limit: 100 }) : Promise.resolve({ data: [] })), [r?.customer]);
  const [dlg, setDlg] = useState(null);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const open = (k) => { setDlg(k); setF(k === "apply" ? { invoice: "", amount: "" } : k === "refund" ? { amount: r?.balance || "", date: dayStr(), mode: "Bank Transfer", reference: "" } : { reason: "" }); };
  const run = async (fn, ok) => { setBusy(true); try { await fn(); toast.success(ok); setDlg(null); reload(); onChanged(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } };
  const unpaid = (invs?.data || []).filter((i) => i.status === "Sent" && (i.pay?.balance || 0) > 0.004);
  const chosen = unpaid.find((i) => i._id === f.invoice);

  return (
    <Drawer open onClose={onClose} title={r ? r.number : "Advance"} subtitle={r ? `${r.customerName} · ${fmtDate(r.date)}` : ""} width="max-w-lg">
      {!r ? <Empty compact>Loading...</Empty> : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Received", r.amount], ["Applied", r.applied], ["Balance", r.balance]].map(([k, v]) => <div key={k} className="rounded-xl border border-slate-200 dark:border-white/10 p-3"><p className="text-[11px] uppercase font-bold text-slate-500">{k}</p><p className="text-base font-extrabold tabular-nums">{money(v)}</p></div>)}
          </div>
          {r.refunded > 0 && <p className="text-sm text-slate-500">Refunded {money(r.refunded)}</p>}
          <div className="flex items-center gap-2"><StatusBadge value={r.status} />{r.status === "Void" && <span className="text-xs text-slate-500">{r.voidReason}</span>}</div>
          {r.status === "Open" && (
            <div className="flex flex-wrap gap-2">
              <PrimaryBtn type="button" onClick={() => open("apply")}>Apply to invoice</PrimaryBtn>
              <GhostBtn type="button" onClick={() => open("refund")}>Refund</GhostBtn>
              {!r.applied && !r.refunded && <GhostBtn type="button" onClick={() => open("void")}>Void</GhostBtn>}
            </div>
          )}
          {r.allocations?.length > 0 && <div><h3 className="text-sm font-bold mb-1">Applied to</h3><ul className="text-sm space-y-1">{r.allocations.map((a, i) => <li key={i} className="flex justify-between"><span>{a.invoiceNumber} · {fmtDate(a.at)}</span><b className="tabular-nums">{money(a.amount)}</b></li>)}</ul></div>}
          {r.refunds?.length > 0 && <div><h3 className="text-sm font-bold mb-1">Refunds</h3><ul className="text-sm space-y-1">{r.refunds.map((a, i) => <li key={i} className="flex justify-between"><span>{fmtDate(a.date)} · {a.mode}{a.reference ? ` · ${a.reference}` : ""}</span><b className="tabular-nums">{money(a.amount)}</b></li>)}</ul></div>}
          <div><h3 className="text-sm font-bold mb-1">Activity</h3><ul className="text-xs space-y-1 text-slate-600 dark:text-slate-300">{[...(r.activity || [])].reverse().map((a, i) => <li key={i}><b>{a.action}</b>{a.note && ` · ${a.note}`} <span className="text-slate-400">— {a.byName}, {new Date(a.at).toLocaleString("en-IN")}</span></li>)}</ul></div>
        </div>
      )}

      <Modal open={dlg === "apply"} onClose={() => setDlg(null)} title="Apply advance to an invoice"
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy || !f.invoice || !f.amount} onClick={() => run(() => invoiceApi.retainerAction(id, "apply", f), "Advance applied")}>Apply</PrimaryBtn></>}>
        <p className="text-sm text-slate-500">Advance left: {money(r?.balance)}</p>
        <Field label="Invoice"><select className={selectCls} value={f.invoice || ""} onChange={(e) => { const inv = unpaid.find((i) => i._id === e.target.value); setF({ ...f, invoice: e.target.value, amount: inv ? Math.min(inv.pay.balance, r.balance) : "" }); }}><option value="">{unpaid.length ? "Select an unpaid invoice" : "No unpaid invoices for this customer"}</option>{unpaid.map((i) => <option key={i._id} value={i._id}>{i.number} · due {money(i.pay.balance)}</option>)}</select></Field>
        <Field label="Amount to apply (₹)"><input type="number" min="0.01" step="0.01" className={inputCls} value={f.amount ?? ""} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        {chosen && <p className="text-xs text-slate-500">Invoice balance {money(chosen.pay.balance)}</p>}
      </Modal>
      <Modal open={dlg === "refund"} onClose={() => setDlg(null)} title="Refund to customer"
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.retainerAction(id, "refund", f), "Refund recorded")}>Save refund</PrimaryBtn></>}>
        <Field label="Amount (₹)"><input type="number" min="0.01" step="0.01" className={inputCls} value={f.amount ?? ""} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Date"><input type="date" className={inputCls} max={dayStr()} value={f.date || ""} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Mode"><select className={selectCls} value={f.mode || "Bank Transfer"} onChange={(e) => setF({ ...f, mode: e.target.value })}>{modes.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Reference"><input className={inputCls} value={f.reference || ""} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </Modal>
      <Modal open={dlg === "void"} onClose={() => setDlg(null)} title="Void advance"
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy || !f.reason} onClick={() => run(() => invoiceApi.retainerAction(id, "void", f), "Advance voided")}>Void</PrimaryBtn></>}>
        <Field label="Reason" required><input className={inputCls} value={f.reason || ""} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </Modal>
    </Drawer>
  );
};

export default Retainers;
