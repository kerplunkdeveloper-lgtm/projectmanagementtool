import React, { useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import { LuCheck, LuChevronDown, LuCircleDollarSign, LuSettings, LuTriangleAlert, LuUpload, LuX } from "react-icons/lu";
import { api, act, money, showDate, today, useLoad } from "./api";
import { PAYMENT_MODES } from "./kinds";
import Menu from "./Menu";
import NumberPrefs from "./NumberPrefs";
import { useUnsaved } from "./guard";
import { emailPayment } from "./share";

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

const CustomerPicker = ({ customers, value, onPick }) => {
  const [q, setQ] = useState("");
  const chosen = customers.find((c) => c._id === value);
  const hits = customers.filter((c) => (!c.inactive || c._id === value) && `${c.name} ${c.company} ${c.email}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30);
  return (
    <Menu className="inv-picker" button={<><span>{chosen?.name || "Select a customer"}</span><LuChevronDown size={15} /></>}>
      {(close) => <>
        <input autoFocus placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        {hits.map((c) => (
          <button type="button" key={c._id} className={`inv-pick${c._id === value ? " on" : ""}`} onClick={() => { onPick(c._id); setQ(""); close(); }}>
            <i>{c.name.slice(0, 1).toUpperCase()}</i>
            <span><b>{c.name}</b><small>{[c.email, c.company].filter(Boolean).join(" | ")}</small></span>
            {c._id === value && <LuCheck size={14} />}
          </button>
        ))}
        {!hits.length && <p>No customer matches.</p>}
      </>}
    </Menu>
  );
};

// The "Record Payment" page, for a new payment or a saved draft
const PaymentForm = ({ payment, preset = {} }) => {
  const navigate = useNavigate();
  const { settings } = useOutletContext();
  const format = settings.data.settings.numbering?.payments;
  const [f, setF] = useState(() => (payment
    ? { customer: payment.customer?._id || "", number: payment.number, amount: payment.amount, bankCharges: payment.bankCharges || "", date: payment.date, mode: payment.mode, reference: payment.reference || "", tds: !!payment.tds, notes: payment.notes || "",
      applied: Object.fromEntries(payment.allocations.map((a) => [a.invoice?._id, { amount: a.amount || "", tds: a.tds || "", date: a.date }])) }
    : { customer: preset.customer || "", number: null, amount: preset.amount || "", bankCharges: "", date: today(), mode: "Cash", reference: "", tds: false, notes: "",
      applied: preset.invoice ? { [preset.invoice]: { amount: preset.amount } } : {} }));
  const [touched, setTouched] = useState(false);
  const [files, setFiles] = useState([]);
  const [thank, setThank] = useState(false);
  const [range, setRange] = useState({ from: "", to: "" });
  const [numbering, setNumbering] = useState(false);
  const [saving, setSaving] = useState(false);
  const leave = useUnsaved(touched || files.length > 0);
  const set = (patch) => { setTouched(true); setF((x) => ({ ...x, ...patch })); };
  const bind = (key) => ({ value: f[key] ?? "", onChange: (e) => set({ [key]: e.target.value }) });

  const customers = useLoad("/customers");
  const overview = useLoad(f.customer ? `/customers/${f.customer}/overview` : "");
  const upcoming = useLoad("/next-number/payments");
  const chosen = customers.data?.find((c) => c._id === f.customer);

  // Sent invoices with money still due, oldest first (plus the one this payment was started from)
  const unpaid = (overview.data?.docs || [])
    .filter((d) => d.kind === "invoices" && d.balance > 0 && (d.status === "Sent" || d._id === preset.invoice || f.applied[d._id]))
    .sort((a, b) => a.date.localeCompare(b.date));
  const shown = unpaid.filter((d) => (!range.from || d.date >= range.from) && (!range.to || d.date <= range.to));
  const row = (id) => f.applied[id] || {};
  const used = round(unpaid.reduce((s, d) => s + (Number(row(d._id).amount) || 0), 0));
  const excess = round((Number(f.amount) || 0) - used);
  const setRow = (id, patch) => set({ applied: { ...f.applied, [id]: { ...row(id), ...patch } } });
  // The amount received is shared out over the invoices, oldest first; each row can still be changed by hand
  const setAmount = (amount) => {
    let left = Number(amount) || 0;
    const applied = {};
    unpaid.forEach((d) => {
      const tds = f.tds ? Number(row(d._id).tds) || 0 : 0;
      const take = round(Math.min(left, Math.max(0, d.balance - tds)));
      left = round(left - take);
      applied[d._id] = { ...row(d._id), amount: take || "" };
    });
    set({ amount, applied });
  };
  const payInFull = (d) => {
    const value = round(d.balance - (f.tds ? Number(row(d._id).tds) || 0 : 0));
    const total = round(used - (Number(row(d._id).amount) || 0) + value);
    set({ applied: { ...f.applied, [d._id]: { ...row(d._id), amount: value } }, amount: total > (Number(f.amount) || 0) ? total : f.amount });
  };

  const pickFiles = (list) => {
    const next = [...files, ...Array.from(list)];
    if (next.some((x) => x.size > 10 * 1024 * 1024)) { toast.error("Each file must be 10 MB or smaller"); return; }
    if (next.length > 3 - (payment?.attachments?.length || 0)) { toast.error("You can upload a maximum of 3 files"); return; }
    setFiles(next);
  };

  const save = async (status) => {
    if (!f.customer) { toast.error("Choose a customer"); return; }
    if (!(Number(f.amount) > 0)) { toast.error("Enter the amount received"); return; }
    if (!overview.data) { toast.error("The invoices are still loading"); return; }
    if (excess < 0) { toast.error("The amount applied to invoices is more than the amount received"); return; }
    setSaving(true);
    const body = {
      customer: f.customer, number: f.number || "", amount: f.amount, bankCharges: f.bankCharges, date: f.date, mode: f.mode, reference: f.reference, tds: f.tds, notes: f.notes, status,
      allocations: unpaid.map((d) => ({ invoice: d._id, amount: row(d._id).amount || 0, tds: row(d._id).tds || 0, date: row(d._id).date || f.date })),
    };
    const saved = await act(payment ? api.put(`/payments/${payment._id}`, body) : api.post("/payments", body), status === "Draft" ? "Saved as draft" : "Payment recorded");
    if (saved) {
      for (const file of files) {
        const data = new FormData();
        data.append("file", file);
        await act(api.post(`/payments/${saved._id}/documents`, data));
      }
      if (thank && status === "Paid") emailPayment({ customer: chosen, number: f.number || upcoming.data, amount: f.amount, date: f.date }, settings.data.settings.businessName);
      navigate(`/invoiceuser/payments/${saved._id}`);
    }
    setSaving(false);
  };

  return (
    <>
      <form className="inv-docform inv-payform" onSubmit={(e) => e.preventDefault()}>
        <div className="inv-formhead">
          <LuCircleDollarSign size={22} />
          <h1>{payment ? `Edit Payment ${payment.number}` : "Record Payment"}</h1>
          <button type="button" className="inv-icon right" aria-label="Close" onClick={() => leave(() => navigate("/invoiceuser/payments"))}><LuX size={20} /></button>
        </div>
        <div className="body">
          <div className="zone soft">
            <div className="inv-line">
              <span className="req">Customer Name*</span>
              <div>
                <CustomerPicker customers={customers.data || []} value={f.customer} onPick={(customer) => set({ customer, applied: {} })} />
                {chosen && <Link className="inv-link" to={`/invoiceuser/customers/${chosen._id}`}>{chosen.name}&apos;s details ›</Link>}
              </div>
            </div>
          </div>
          <div className="zone">
            <div className="inv-line"><span className="req">Amount Received (₹)*</span><div><input type="number" min="0.01" step="0.01" value={f.amount} onChange={(e) => setAmount(e.target.value)} /></div></div>
            <div className="inv-line"><span>Bank Charges (if any)</span><div><input type="number" min="0" step="0.01" {...bind("bankCharges")} /></div></div>
            <div className="inv-line"><span className="req">Payment Date*</span><div><input type="date" required {...bind("date")} /></div></div>
            <div className="inv-line">
              <span className="req">Payment #*</span>
              <div className="inv-field-join number">
                <input maxLength={40} value={f.number ?? (format?.manual ? "" : upcoming.data ?? "")} onChange={(e) => set({ number: e.target.value })} />
                <button type="button" onClick={() => setNumbering(true)} aria-label="Number preferences"><LuSettings size={15} /></button>
              </div>
            </div>
            <div className="inv-line"><span>Payment Mode</span><div><select {...bind("mode")}>{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</select></div></div>
            <div className="inv-line"><span>Reference#</span><div><input maxLength={100} {...bind("reference")} /></div></div>
            <div className="inv-line">
              <span>TDS Deducted?</span>
              <div className="inv-row">
                <label className="inv-check"><input type="radio" checked={!f.tds} onChange={() => set({ tds: false })} /> No</label>
                <label className="inv-check"><input type="radio" checked={f.tds} onChange={() => set({ tds: true })} /> Yes, Income TDS</label>
              </div>
            </div>
          </div>

          <div className="zone">
            <div className="inv-row inv-unpaidhead">
              <h3 className="inv-sub">Unpaid Invoices</h3>
              <Menu button={<>Filter by Date Range <LuChevronDown size={14} /></>}>
                {() => <div className="inv-range">
                  <label>From <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
                  <label>To <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
                  <button type="button" onClick={() => setRange({ from: "", to: "" })}>Clear filter</button>
                </div>}
              </Menu>
              <button type="button" className="inv-link right" onClick={() => set({ applied: {} })}>Clear Applied Amount</button>
            </div>
            <div className="inv-card inv-scroll">
              <table className="inv-table">
                <thead><tr><th>Date</th><th>Invoice Number</th><th className="num">Invoice Amount</th><th className="num">Amount Due</th><th>Payment Received On</th>{f.tds && <th className="num">TDS Amount</th>}<th className="num">Payment</th></tr></thead>
                <tbody>
                  {shown.map((d) => (
                    <tr key={d._id}>
                      <td>{showDate(d.date)}<small>Due: {showDate(d.dueDate)}</small></td>
                      <td>{d.number}</td>
                      <td className="num">{money(d.total)}</td>
                      <td className="num">{money(d.balance)}</td>
                      <td><input type="date" aria-label={`Received on, ${d.number}`} value={row(d._id).date || f.date} onChange={(e) => setRow(d._id, { date: e.target.value })} /></td>
                      {f.tds && <td className="num"><input type="number" min="0" step="0.01" aria-label={`TDS, ${d.number}`} value={row(d._id).tds ?? ""} onChange={(e) => setRow(d._id, { tds: e.target.value })} /></td>}
                      <td className="num">
                        <input type="number" min="0" step="0.01" aria-label={`Payment, ${d.number}`} value={row(d._id).amount ?? ""} onChange={(e) => setRow(d._id, { amount: e.target.value })} />
                        <button type="button" className="inv-link" onClick={() => payInFull(d)}>Pay in full</button>
                      </td>
                    </tr>
                  ))}
                  {!shown.length && <tr><td colSpan={f.tds ? 7 : 6} className="inv-empty">{!f.customer ? "Choose a customer to see the unpaid invoices." : !overview.data ? "Loading…" : "There are no unpaid invoices associated with this customer."}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="inv-row inv-unpaidfoot"><small>**List contains only SENT invoices</small><span className="right">Total <b>{money(used)}</b></span></div>
            <div className="inv-paysum">
              <div><span>Amount Received :</span><b>{money(f.amount)}</b></div>
              <div><span>Amount used for Payments :</span><b>{money(used)}</b></div>
              <div><span>Amount Refunded :</span><b>{money(0)}</b></div>
              <div className={excess < 0 ? "bad" : ""}><span><LuTriangleAlert size={14} /> Amount in Excess :</span><b>{money(excess)}</b></div>
            </div>
          </div>

          <div className="zone">
            <label className="inv-field"><span>Notes (Internal use. Not visible to customer)</span><textarea rows={2} maxLength={2000} {...bind("notes")} /></label>
            <span>Attachments</span>
            <p><label className="inv-upload small"><LuUpload size={14} /> Upload File<input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} /></label></p>
            {files.map((x, i) => <div key={`${x.name}-${i}`} className="inv-file"><span>{x.name}</span><button type="button" className="inv-icon danger" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={`Remove ${x.name}`}><LuX size={14} /></button></div>)}
            <small>You can upload a maximum of 3 files, 10MB each</small>
          </div>
          <div className="zone">
            <label className="inv-check"><input type="checkbox" checked={thank} onChange={(e) => setThank(e.target.checked)} /> Send a &quot;Thank you&quot; note for this payment</label>
            {thank && <p><small>{chosen?.email ? `Your mail app opens with a note to ${chosen.name} <${chosen.email}> after "Save as Paid".` : "This customer has no email address; add the address in your mail app."}</small></p>}
          </div>
        </div>
        <footer>
          <button type="button" className="inv-btn" disabled={saving} onClick={() => save("Draft")}>Save as Draft</button>
          <button type="button" className="inv-btn primary" disabled={saving} onClick={() => save("Paid")}>{saving ? "Saving…" : "Save as Paid"}</button>
          <button type="button" className="inv-btn" onClick={() => leave(() => navigate("/invoiceuser/payments"))}>Cancel</button>
        </footer>
      </form>
      {numbering && <NumberPrefs kind="payments" label="payment" current={format || { prefix: "" }} preview={upcoming.data || ""} onClose={() => setNumbering(false)} onSaved={() => { setF((x) => ({ ...x, number: null })); settings.reload(); upcoming.reload(); }} />}
    </>
  );
};

export default PaymentForm;
