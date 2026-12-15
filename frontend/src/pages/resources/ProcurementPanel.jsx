import React, { useState } from "react";
import { Field, fmtDate, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi, money } from "./resourceApi";

const iso = (d) => (d ? String(d).slice(0, 10) : "");
const today = () => new Date().toLocaleDateString("en-CA");
const rupee = (p) => (p == null ? "" : p / 100);

// One small form: values are kept here and handed to onSubmit
const Form = ({ fields, initial = {}, submit, busy, onSubmit, children }) => {
  const [values, setValues] = useState(initial);
  return (
    <form className="grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit(values, () => setValues(initial)); }}>
      {fields.map(([key, label, type = "text", required]) => (
        <Field key={key} label={required ? `${label} *` : label}>
          <input className={inputCls} type={type} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined}
            value={values[key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
        </Field>
      ))}
      {children}
      <div className="col-span-2"><PrimaryBtn className={btnCls} type="submit" disabled={busy}>{submit}</PrimaryBtn></div>
    </form>
  );
};

const Box = ({ title, children }) => (
  <div className="border-t border-slate-100 dark:border-white/10 pt-3 space-y-2">
    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">{title}</h4>
    {children}
  </div>
);

const Schedule = ({ doc, busy, run }) => {
  const [rows, setRows] = useState(() => (doc.instalments || []).map((i) => ({ date: iso(i.date), amount: rupee(i.amount) })));
  const again = doc.status === "Purchase Scheduled";
  const setRow = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <Box title={again ? "Change the schedule" : "Schedule the purchase"}>
      <Form
        busy={busy}
        submit={again ? "Save new schedule" : "Schedule purchase"}
        initial={{ purchaseDate: iso(doc.plannedPurchaseDate), paymentDate: iso(doc.expectedPaymentDate), deliveryDate: iso(doc.expectedDeliveryDate), owner: doc.procurementOwner || "" }}
        fields={[["purchaseDate", "Purchase date", "date", true], ["paymentDate", "Payment date", "date", true], ["deliveryDate", "Delivery date", "date", true], ["owner", "Procurement owner"], ...(again ? [["reason", "Reason for change", "text", true]] : [])]}
        onSubmit={(v) => run(() => resourceApi.step(doc._id, "schedule", { ...v, instalments: rows }), "Schedule saved")}
      >
        <div className="col-span-2 space-y-1.5">
          {rows.map((r, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label="Instalment date" className={inputCls} type="date" value={r.date} onChange={(e) => setRow(i, "date", e.target.value)} />
              <input aria-label="Instalment amount" className={inputCls} type="number" min="0" step="0.01" placeholder="Amount (₹)" value={r.amount} onChange={(e) => setRow(i, "amount", e.target.value)} />
              <GhostBtn className={btnCls} type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</GhostBtn>
            </div>
          ))}
          <GhostBtn className={btnCls} type="button" onClick={() => setRows([...rows, { date: "", amount: "" }])}>+ Pay in instalments</GhostBtn>
        </div>
      </Form>
    </Box>
  );
};

const Acknowledge = ({ doc, busy, run }) => {
  const [v, setV] = useState({ received: false, conditionOk: false, specsOk: false, comments: "" });
  const check = (key, label) => (
    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
      <input type="checkbox" checked={v[key]} onChange={(e) => setV((s) => ({ ...s, [key]: e.target.checked }))} />{label}
    </label>
  );
  return (
    <Box title="Confirm what you received">
      {check("received", "I received the resource and the full quantity")}
      {check("conditionOk", "I checked its condition")}
      {check("specsOk", "It meets the specifications I asked for")}
      <textarea aria-label="Comments" className={inputCls} rows={2} placeholder="Comments (needed if specifications are not met)" value={v.comments} onChange={(e) => setV((s) => ({ ...s, comments: e.target.value }))} />
      <PrimaryBtn className={btnCls} type="button" disabled={busy || !v.received || !v.conditionOk} onClick={() => run(() => resourceApi.step(doc._id, "acknowledge", v), "Thank you")}>Acknowledge receipt</PrimaryBtn>
    </Box>
  );
};

// Order, delivery and payment progress, with the steps this person can take
const ProcurementPanel = ({ doc, busy, run }) => {
  const can = doc.can.procure;
  if (doc.approvedCost == null) return null;

  const payments = doc.payments || [];
  const deliveries = doc.deliveries || [];
  const paid = payments.reduce((a, p) => a + p.amount, 0);
  const owed = doc.invoiceAmount ?? doc.orderAmount ?? doc.approvedCost;
  const received = deliveries.reduce((a, d) => a + d.quantity, 0);
  const quantity = doc.approvedQuantity || doc.quantity;
  const vendor = doc.vendorName || (doc.quotations || []).find((q) => q._id === String(doc.selectedQuotation))?.vendorName || "";
  const post = (name, body, done, after) => run(() => resourceApi.step(doc._id, name, body), done, after);

  return (
    <section className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Purchase, delivery and payment</h3>
      <dl className="grid grid-cols-3 gap-2 text-xs">
        {[["Approved", money(doc.approvedCost)], ["Paid", money(paid)], ["Outstanding", money(owed - paid)], ["Received", `${received} of ${quantity}`], ["Payment", doc.paymentStatus], ["Delivery due", fmtDate(doc.expectedDeliveryDate)]].map(([k, v]) => (
          <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-bold text-slate-800 dark:text-slate-100">{v}</dd></div>
        ))}
      </dl>
      {can.deliveryDate && (
        <form className="flex flex-wrap items-end gap-2 rounded-lg bg-sky-50 dark:bg-sky-500/10 p-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("deliveryDate"); if (v) post("deliveryDate", { deliveryDate: v }, "Delivery date updated"); }}>
          <Field label="Promised delivery date"><input name="deliveryDate" type="date" required className={inputCls} defaultValue={iso(doc.expectedDeliveryDate)} key={iso(doc.expectedDeliveryDate)} /></Field>
          <PrimaryBtn className={btnCls} type="submit" disabled={busy}>Update date</PrimaryBtn>
        </form>
      )}
      {doc.expectedDeliveryDate && new Date(doc.expectedDeliveryDate) > new Date(doc.requiredBy) && !["Acknowledged", "Closed"].includes(doc.status) && (
        <p className="text-xs font-semibold text-rose-600">Delivery is later than the required-by date ({fmtDate(doc.requiredBy)}).</p>
      )}
      {doc.orderDate && <p className="text-xs text-slate-500">Ordered {fmtDate(doc.orderDate)} from {doc.vendorName}{doc.orderRef ? ` · Ref ${doc.orderRef}` : ""}{doc.trackingRef ? ` · Tracking ${doc.trackingRef}` : ""}</p>}
      {doc.invoiceNumber && <p className="text-xs text-slate-500">Invoice {doc.invoiceNumber}: {money(doc.invoiceAmount)}</p>}
      {(doc.instalments || []).length > 0 && <p className="text-xs text-slate-500">Instalments: {doc.instalments.map((i) => `${money(i.amount)} on ${fmtDate(i.date)}`).join(", ")}</p>}
      {deliveries.map((d, i) => (
        <p key={i} className="text-xs text-slate-600 dark:text-slate-300">📦 {d.quantity} received {fmtDate(d.date)} by {d.receivedBy} · {d.condition}{d.serialNumbers ? ` · S/N ${d.serialNumbers}` : ""}{d.warranty ? ` · Warranty ${d.warranty}` : ""}</p>
      ))}
      {payments.map((p, i) => (
        <p key={i} className="text-xs text-slate-600 dark:text-slate-300">₹ {money(p.amount)} paid {fmtDate(p.date)}{p.mode ? ` · ${p.mode}` : ""}{p.reference ? ` · ${p.reference}` : ""} · {p.byName}</p>
      ))}

      {can.schedule && <Schedule key={doc.status} doc={doc} busy={busy} run={run} />}
      {can.order && (
        <Box title="Place the order">
          <Form busy={busy} submit="Mark as ordered"
            initial={{ orderDate: today(), vendorName: vendor, amount: rupee(doc.approvedCost), deliveryDate: iso(doc.expectedDeliveryDate) }}
            fields={[["orderDate", "Order date", "date", true], ["vendorName", "Vendor", "text", true], ["amount", "Confirmed amount (₹)", "number", true], ["deliveryDate", "Expected delivery", "date", true], ["orderRef", "Order reference"], ["trackingRef", "Tracking reference"]]}
            onSubmit={(v) => post("order", v, "Order saved")} />
        </Box>
      )}
      {can.deliver && (
        <Box title="Record a delivery">
          <Form key={received} busy={busy} submit="Save delivery"
            initial={{ date: today(), quantity: quantity - received, condition: "Good" }}
            fields={[["date", "Delivery date", "date", true], ["quantity", "Quantity received", "number", true], ["condition", "Condition", "text", true], ["serialNumbers", "Serial number(s)"], ["warranty", "Warranty"], ["receivedBy", "Received by"], ["remarks", "Remarks"]]}
            onSubmit={(v) => post("deliver", { ...v, quantity: Number(v.quantity) }, "Delivery saved")} />
        </Box>
      )}
      {can.pay && (
        <Box title="Invoice">
          <Form key={doc.invoiceAmount ?? "new"} busy={busy} submit="Save invoice"
            initial={{ number: doc.invoiceNumber || "", amount: rupee(owed) }}
            fields={[["number", "Invoice number", "text", true], ["amount", "Invoice amount (₹)", "number", true], ["reason", "Reason, if above approved"]]}
            onSubmit={(v) => post("invoice", v, "Invoice saved")} />
        </Box>
      )}
      {can.pay && owed > paid && (
        <Box title="Record a payment">
          <Form key={payments.length} busy={busy} submit="Save payment"
            initial={{ date: today(), amount: rupee(owed - paid) }}
            fields={[["amount", "Amount (₹)", "number", true], ["date", "Payment date", "date", true], ["mode", "Mode (bank, UPI, cheque, cash)"], ["reference", "Reference (UTR / cheque no.)"]]}
            onSubmit={(v) => post("pay", { ...v, paymentCount: payments.length }, "Payment saved")} />
        </Box>
      )}
      {can.pay && (
        <Box title="Invoice file and check">
          <input
            type="file" aria-label="Attach invoice file" className="text-[11px]" disabled={busy}
            onChange={(e) => { const file = e.target.files[0]; if (file) run(() => resourceApi.uploadInvoice(doc._id, file), "Invoice attached"); e.target.value = ""; }}
          />
          {doc.invoiceVerified?.at
            ? <p className="text-xs font-semibold text-emerald-600">Invoice verified by {doc.invoiceVerified.byName} on {fmtDate(doc.invoiceVerified.at)}</p>
            : doc.invoiceAmount != null && <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => post("verify-invoice", {}, "Invoice verified")}>Mark invoice verified</GhostBtn>}
        </Box>
      )}
      {can.acknowledge && <Acknowledge doc={doc} busy={busy} run={run} />}
      {can.close && <Box title="Finish"><PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={() => post("close", {}, "Request closed")}>Close request</PrimaryBtn></Box>}
    </section>
  );
};

export default ProcurementPanel;
