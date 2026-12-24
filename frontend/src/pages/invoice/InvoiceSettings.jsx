import React, { Suspense, lazy, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LuSettings2 } from "react-icons/lu";
import { Card, Field, Tabs, inputCls, PrimaryBtn, Empty } from "../seo/seoUi";
import { invoiceApi, apiError, useLoad, useAccess } from "./invoiceApi";
import { InvoicePage, selectCls } from "./InvoiceUi";
// Each tab is its own file, loaded only when it is opened
const TemplateBuilder = lazy(() => import("./TemplateBuilder"));
const Connections = lazy(() => import("./Connections"));
const Reminders = lazy(() => import("./Reminders"));
const Team = lazy(() => import("./Team"));
const TabLoading = <Empty compact>Loading...</Empty>;

const InvoiceSettings = () => {
  const { data, reload } = useLoad(() => invoiceApi.settings(), []);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("business");
  const { can, isOwner } = useAccess();
  const canEdit = can("admin", "rw");
  useEffect(() => { if (data?.data) setF({ ...data.data, bank: { accountName: "", bankName: "", accountNumber: "", ifsc: "", branch: "", upi: "", ...data.data.bank } }); }, [data]);
  if (!f) return <InvoicePage title="Business settings" icon={LuSettings2}><Empty compact>Loading...</Empty></InvoicePage>;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setBank = (k, v) => setF((x) => ({ ...x, bank: { ...x.bank, [k]: v } }));

  const save = async () => {
    setSaving(true);
    try {
      // the template and the connections have their own save buttons
      const { template, integrations, ...rest } = f; // eslint-disable-line no-unused-vars
      await invoiceApi.saveSettings(rest);
      toast.success("Settings saved");
      reload();
    } catch (e) { toast.error(apiError(e)); } finally { setSaving(false); }
  };
  const text = (k, label, props = {}) => <Field label={label}><input className={inputCls} value={f[k] || ""} onChange={(e) => set(k, e.target.value)} {...props} /></Field>;

  return (
    <InvoicePage title="Business settings" subtitle="These details appear on every invoice you issue" icon={LuSettings2} actions={tab === "business" ? <PrimaryBtn type="button" disabled={saving} onClick={save}>{saving ? "Saving..." : "Save settings"}</PrimaryBtn> : null}>
      <Tabs tabs={[["business", "Business & numbering"], ["template", "Invoice template"], ...(can("admin", "r") ? [["connections", "Connections"], ["reminders", "Reminders"]] : []), ...(isOwner ? [["team", "Team"]] : [])]} value={tab} onChange={setTab} />
      {tab === "business" && <>
      <Card title="Business" subtitle="Add the business name before issuing your first invoice">
        <div className="grid md:grid-cols-2 gap-3">
          {text("businessName", "Business name *")}
          <Field label="State *" hint="Decides CGST + SGST or IGST."><select className={selectCls} value={f.state} onChange={(e) => set("state", e.target.value)}><option value="">Select state</option>{(meta?.data?.states || []).map((s) => <option key={s.code}>{s.name}</option>)}</select></Field>
          <Field label="GSTIN" hint="Leave empty if you are not GST registered; no tax will be charged."><input className={inputCls} maxLength={15} value={f.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} placeholder="33ABCDE1234F1Z5" /></Field>
          <Field label="PAN"><input className={inputCls} maxLength={10} value={f.pan} onChange={(e) => set("pan", e.target.value.toUpperCase())} /></Field>
          {text("address", "Address")}{text("city", "City")}{text("pincode", "Pincode")}{text("phone", "Phone")}{text("email", "Email")}{text("website", "Website")}
          {text("lutNumber", "LUT number (exports)")}{text("signatureName", "Authorised signatory name")}
        </div>
      </Card>
      <Card title="Bank & payment details" subtitle="Printed on invoices so customers know where to pay">
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Account name"><input className={inputCls} value={f.bank.accountName} onChange={(e) => setBank("accountName", e.target.value)} /></Field>
          <Field label="Bank name"><input className={inputCls} value={f.bank.bankName} onChange={(e) => setBank("bankName", e.target.value)} /></Field>
          <Field label="Account number"><input className={inputCls} value={f.bank.accountNumber} onChange={(e) => setBank("accountNumber", e.target.value)} /></Field>
          <Field label="IFSC"><input className={inputCls} value={f.bank.ifsc} onChange={(e) => setBank("ifsc", e.target.value.toUpperCase())} /></Field>
          <Field label="Branch"><input className={inputCls} value={f.bank.branch} onChange={(e) => setBank("branch", e.target.value)} /></Field>
          <Field label="UPI ID"><input className={inputCls} value={f.bank.upi} onChange={(e) => setBank("upi", e.target.value)} /></Field>
        </div>
      </Card>
      <Card title="Numbering & defaults">
        <div className="grid md:grid-cols-3 gap-3">
          <Field label="Invoice prefix"><input className={inputCls} value={f.invoicePrefix} onChange={(e) => set("invoicePrefix", e.target.value)} /></Field>
          <Field label="Next invoice number" hint={f.numberLocked ? "Locked: invoices have been issued." : "Can be changed until the first invoice is issued."}><input type="number" min="1" disabled={f.numberLocked} className={inputCls} value={f.nextInvoiceNumber} onChange={(e) => set("nextInvoiceNumber", e.target.value)} /></Field>
          <Field label="Receipt prefix"><input className={inputCls} value={f.receiptPrefix} onChange={(e) => set("receiptPrefix", e.target.value)} /></Field>
          <Field label="Quote prefix"><input className={inputCls} value={f.quotePrefix || ""} onChange={(e) => set("quotePrefix", e.target.value)} /></Field>
          <Field label="Credit note prefix"><input className={inputCls} value={f.creditNotePrefix || ""} onChange={(e) => set("creditNotePrefix", e.target.value)} /></Field>
          <Field label="Advance receipt prefix"><input className={inputCls} value={f.retainerPrefix || ""} onChange={(e) => set("retainerPrefix", e.target.value)} /></Field>
          <Field label="Delivery challan prefix"><input className={inputCls} value={f.challanPrefix || ""} onChange={(e) => set("challanPrefix", e.target.value)} /></Field>
          <Field label="Quote valid for (days)"><input type="number" min="0" className={inputCls} value={f.quoteValidDays ?? 15} onChange={(e) => set("quoteValidDays", e.target.value)} /></Field>
          <Field label="Default payment terms (days)"><input type="number" min="0" className={inputCls} value={f.defaultPaymentDays} onChange={(e) => set("defaultPaymentDays", e.target.value)} /></Field>
          <Field label="Default GST rate"><select className={selectCls} value={f.defaultTaxRate} onChange={(e) => set("defaultTaxRate", Number(e.target.value))}>{(meta?.data?.gstRates || [18]).map((r) => <option key={r} value={r}>{r}%</option>)}</select></Field>
          <Field label="Round off total to nearest rupee"><select className={selectCls} value={f.roundOff ? "yes" : "no"} onChange={(e) => set("roundOff", e.target.value === "yes")}><option value="yes">Yes</option><option value="no">No</option></select></Field>
          <Field label="Default notes" full><textarea rows={2} className={inputCls} value={f.defaultNotes} onChange={(e) => set("defaultNotes", e.target.value)} /></Field>
          <Field label="Default terms & conditions" full><textarea rows={3} className={inputCls} value={f.defaultTerms} onChange={(e) => set("defaultTerms", e.target.value)} /></Field>
        </div>
      </Card>
      </>}
      {tab === "template" && <Suspense fallback={TabLoading}><TemplateBuilder key={JSON.stringify(f.template || {}).length} initial={f.template} onSaved={reload} /></Suspense>}
      {tab === "connections" && <Suspense fallback={TabLoading}><Connections /></Suspense>}
      {tab === "reminders" && <Suspense fallback={TabLoading}><Reminders readOnly={!canEdit} /></Suspense>}
      {tab === "team" && isOwner && <Suspense fallback={TabLoading}><Team /></Suspense>}
    </InvoicePage>
  );
};

export default InvoiceSettings;
