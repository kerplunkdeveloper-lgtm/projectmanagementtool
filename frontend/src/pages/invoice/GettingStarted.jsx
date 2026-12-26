import React, { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { today } from "./api";
import DocSheet from "./DocSheet";
import { useSettingsDraft, LookForm, PaymentForm, BusinessForm } from "./SetupForms";
import { Loader } from "./ui";

const STEPS = [
  ["How do you want your invoices to look?", "Pick a template and add your branding.", LookForm],
  ["How do you want to receive payments?", "These details are printed on your invoices.", PaymentForm],
  ["Tell us about your business", "Your name, address and GSTIN appear on every document.", BusinessForm],
];
const SAMPLE = {
  number: "INV-000001", date: today(), dueDate: today(), customer: { name: "Sample Customer" },
  lines: [{ name: "Laptop", description: "14-inch", qty: 1, rate: 154000, taxPct: 0, amount: 154000 }],
  subTotal: 154000, discount: 0, tax: 0, total: 154000, paid: 0,
};

const Wizard = ({ settings, states, onSaved }) => {
  const { form, set, save } = useSettingsDraft(settings);
  const done = form.setupDone || [];
  const [step, setStep] = useState(() => [1, 2, 3].find((n) => !done.includes(n)) || 1);
  const proceed = async () => {
    const next = [...new Set([...done, step])];
    const saved = await save({ setupDone: next });
    if (!saved) return;
    set(saved);
    setStep([1, 2, 3].find((n) => !next.includes(n)) || step);
    onSaved();
  };
  return (
    <div className="inv-wizard">
      <div>
        {STEPS.map(([title, hint, Form], i) => {
          const n = i + 1;
          return step === n ? (
            <section key={n} className="inv-card inv-step open">
              <span className="tag">STEP {n}/3</span>
              <h3>{n}. {title}</h3><p>{hint}</p>
              <Form form={form} set={set} states={states} />
              <button type="button" className="inv-btn primary" onClick={proceed}>Save &amp; Proceed</button>
            </section>
          ) : (
            <section key={n} className="inv-card inv-step">
              <h3>{n}. {title}</h3>
              <button type="button" className="inv-link" onClick={() => setStep(n)}>{done.includes(n) ? "Edit ✓" : "Set up"}</button>
            </section>
          );
        })}
      </div>
      <div className="inv-preview"><small>TEMPLATE</small><b>{form.template}</b><DocSheet settings={form} doc={SAMPLE} kind="invoices" /></div>
    </div>
  );
};

const GettingStarted = () => {
  const { settings } = useOutletContext();
  if (!settings.data) return <Loader />;
  const done = settings.data.settings.setupDone.length;
  return (
    <>
      <div className="inv-head">
        <div><h1>Welcome to Invoice</h1><p>{done >= 3 ? "Setup is complete. You can still change any step here." : "Three short steps to set up your invoicing."}</p></div>
        <Link className="inv-btn primary" to="/invoiceuser/invoices/new">+ New Invoice</Link>
      </div>
      <div className="inv-body"><Wizard settings={settings.data.settings} states={settings.data.states} onSaved={settings.reload} /></div>
    </>
  );
};

export default GettingStarted;
