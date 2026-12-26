import React from "react";
import { useOutletContext } from "react-router-dom";
import { Page, Loader } from "./ui";
import { useSettingsDraft, LookForm, PaymentForm, BusinessForm } from "./SetupForms";

const FEATURES = [["quotes", "Quotes"], ["challans", "Delivery Challans"], ["expenses", "Expenses"], ["time", "Time Tracking"]];

const Form = ({ settings, states, onSaved }) => {
  const { form, set, save } = useSettingsDraft(settings);
  const submit = async () => { const s = await save(); if (s) { set(s); onSaved(); } };
  return (
    <Page title="Configure Features" actions={<button type="button" className="inv-btn primary" onClick={submit}>Save</button>}>
      <section className="inv-card inv-pad">
        <h3>Modules shown in the menu</h3>
        {FEATURES.map(([k, name]) => (
          <label key={k} className="inv-check"><input type="checkbox" checked={form.features[k] !== false} onChange={(e) => set({ features: { ...form.features, [k]: e.target.checked } })} /> {name}</label>
        ))}
      </section>
      <section className="inv-card inv-pad"><h3>Business profile</h3><BusinessForm form={form} set={set} states={states} /></section>
      <section className="inv-card inv-pad"><h3>Payment details</h3><PaymentForm form={form} set={set} /></section>
      <section className="inv-card inv-pad"><h3>Template</h3><LookForm form={form} set={set} /></section>
    </Page>
  );
};

const Settings = () => {
  const { settings } = useOutletContext();
  if (!settings.data) return <Loader />;
  return <Form settings={settings.data.settings} states={settings.data.states} onSaved={settings.reload} />;
};

export default Settings;
