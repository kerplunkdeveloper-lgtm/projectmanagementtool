import React, { useState } from "react";
import { Field, fmtDate, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, money } from "./resourceApi";

const EMPTY = { vendorName: "", contact: "", product: "", unitPrice: "", tax: "", deliveryCharges: "", discount: "", deliveryDate: "", warranty: "", paymentTerms: "" };
const DECISIONS = { approve: "Approve purchase", revise: "Ask revised quotation", defer: "Defer", reject: "Reject" };

const FIELDS = [
  ["vendorName", "Vendor name *"], ["contact", "Contact (phone / email)"], ["product", "Product / model"],
  ["unitPrice", "Unit price (₹) *", "number"], ["tax", "Tax (₹)", "number"], ["deliveryCharges", "Delivery charges (₹)", "number"],
  ["discount", "Discount (₹)", "number"], ["deliveryDate", "Delivery date *", "date"], ["warranty", "Warranty"], ["paymentTerms", "Payment terms"],
];

// Quotations side by side, then the step this person can take
const FinancePanel = ({ doc, busy, run }) => {
  const [quote, setQuote] = useState(EMPTY);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [note, setNote] = useState("");
  const quotes = doc.quotations || [];
  const { cost, decide } = doc.can;
  const context = doc.budgetContext;
  if (!cost && !quotes.length && !decide.length) return null;

  const lowest = quotes.length > 1 ? Math.min(...quotes.map((q) => q.total)) : null;
  const picked = String(chosen || doc.selectedQuotation || "");

  return (
    <section className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quotations and financial approval</h3>

      {quotes.length === 0 ? <p className="text-xs text-slate-400">No quotation recorded yet.</p> : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
          <table className="w-full">
            <thead><tr>{[cost ? "Pick" : "", "Vendor", "Unit price", "Total", "Warranty", "Delivery", "Terms"].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q._id}>
                  <td className={td}>
                    {cost ? <input type="radio" name="quote" aria-label={`Recommend ${q.vendorName}`} checked={picked === q._id} onChange={() => setChosen(q._id)} />
                      : String(doc.selectedQuotation) === q._id ? <span className="font-bold text-emerald-600">✓</span> : null}
                  </td>
                  <td className={td}><b>{q.vendorName}</b><div className="text-[11px] text-slate-400">{q.product}{q.contact ? ` · ${q.contact}` : ""}</div></td>
                  <td className={`${td} tabular-nums`}>{money(q.unitPrice)} × {q.quantity}</td>
                  <td className={`${td} tabular-nums font-bold`}>{money(q.total)}{q.total === lowest && <div className="text-[11px] text-emerald-600">Lowest</div>}</td>
                  <td className={td}>{q.warranty || "—"}</td>
                  <td className={td}>{fmtDate(q.deliveryDate)}</td>
                  <td className={td}>{q.paymentTerms || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cost && (adding ? (
        <form
          className="grid grid-cols-2 gap-2"
          onSubmit={(e) => { e.preventDefault(); run(() => resourceApi.addQuotation(doc._id, quote), "Quotation added", () => { setQuote(EMPTY); setAdding(false); }); }}
        >
          {FIELDS.map(([key, label, type = "text"]) => (
            <Field key={key} label={label}>
              <input className={inputCls} type={type} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined}
                required={key === "vendorName" || key === "unitPrice" || key === "deliveryDate"} value={quote[key]} onChange={(e) => setQuote((q) => ({ ...q, [key]: e.target.value }))} />
            </Field>
          ))}
          <div className="col-span-2 flex gap-2">
            <PrimaryBtn className={btnCls} type="submit" disabled={busy}>Save quotation</PrimaryBtn>
            <GhostBtn className={btnCls} type="button" onClick={() => setAdding(false)}>Close</GhostBtn>
          </div>
        </form>
      ) : <GhostBtn className={btnCls} type="button" onClick={() => setAdding(true)}>+ Add quotation</GhostBtn>)}

      {cost && quotes.length > 0 && (
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 dark:border-white/10 pt-3">
          <Field label="Expected payment date *"><input className={inputCls} type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></Field>
          <Field label="Purchase recommendation"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="col-span-2">
            <PrimaryBtn className={btnCls} type="button" disabled={busy || !picked || !paymentDate}
              onClick={() => run(() => resourceApi.submitSpend(doc._id, { quotationId: picked, paymentDate, recommendation: note }), "Sent for financial approval")}>
              Send for financial approval
            </PrimaryBtn>
          </div>
        </div>
      )}

      {doc.expectedPaymentDate && <p className="text-xs text-slate-500">Expected payment: <b>{fmtDate(doc.expectedPaymentDate)}</b>{doc.approvedCost != null && <> · Approved cost: <b>{money(doc.approvedCost)}</b></>}</p>}

      {context && (
        <dl className="grid grid-cols-3 gap-2 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] p-2">
          <div><dt className="text-slate-500">This request</dt><dd className="font-bold">{money(doc.estimatedTotal)}</dd></div>
          <div><dt className="text-slate-500">Already committed that month</dt><dd className="font-bold">{money(context.committed)}</dd></div>
          {context.departmentBudget != null && (
            <div className="col-span-3"><dt className="text-slate-500">{doc.department} budget that month</dt><dd className={`font-bold ${context.departmentCommitted + doc.estimatedTotal > context.departmentBudget ? "text-rose-600" : ""}`}>{money(context.departmentBudget)} · committed {money(context.departmentCommitted)}</dd></div>
          )}
          {context.userBudget != null && (
            <div className="col-span-3"><dt className="text-slate-500">{doc.requesterName}'s personal budget that month</dt><dd className={`font-bold ${context.userCommitted + doc.estimatedTotal > context.userBudget ? "text-rose-600" : ""}`}>{money(context.userBudget)} · committed {money(context.userCommitted)}</dd></div>
          )}
          <div><dt className="text-slate-500">Monthly budget</dt><dd className={`font-bold ${context.budget != null && context.committed + doc.estimatedTotal > context.budget ? "text-rose-600" : ""}`}>{context.budget == null ? "Not set" : money(context.budget)}</dd></div>
        </dl>
      )}

      {decide.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
          <Field label="Comment or reason"><textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            {decide.map((a) => {
              const Btn = a === "approve" ? PrimaryBtn : GhostBtn;
              return <Btn className={btnCls} key={a} type="button" disabled={busy} onClick={() => run(() => resourceApi.decideSpend(doc._id, { action: a, remarks: note }), "Saved", () => setNote(""))}>{DECISIONS[a]}</Btn>;
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default FinancePanel;
