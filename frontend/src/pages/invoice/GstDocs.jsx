import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiDownload, FiCheckCircle, FiAlertTriangle } from "react-icons/fi";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, fmtDate } from "../seo/seoUi";
import { invoiceApi, apiError, dayStr } from "./invoiceApi";
import { selectCls } from "./InvoiceUi";

const download = (name, data) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const Problems = ({ errors = [], warnings = [] }) => (
  <>
    {errors.length > 0 && <ul className="text-sm text-rose-600 space-y-1 list-disc pl-5">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
    {warnings.length > 0 && <ul className="text-xs text-amber-600 space-y-1 list-disc pl-5">{warnings.map((x) => <li key={x}>{x}</li>)}</ul>}
  </>
);

// E-invoice: the app prepares the IRP JSON and checks it. The IRN comes from the government portal, so it is saved here by hand.
export const EinvoiceCard = ({ inv, onChanged }) => {
  const rec = inv.eInvoice?.irn ? inv.eInvoice : null;
  const active = rec && !rec.cancelledAt;
  const [check, setCheck] = useState(null);
  const [form, setForm] = useState({ irn: "", ackNo: "", ackDate: dayStr(), signedQr: "" });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); return r; } catch (e) { toast.error(apiError(e)); return null; } finally { setBusy(false); } };
  const prepare = async () => { const r = await run(() => invoiceApi.einvoice(inv._id)); if (r) setCheck(r.data); };

  return (
    <Card title="E-invoice (IRN)" subtitle="Prepare the JSON, upload it on the IRP portal, then save the IRN here">
      {active ? (
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2 text-emerald-700 font-semibold"><FiCheckCircle /> IRN saved</p>
          <p className="break-all text-xs"><b>IRN:</b> {rec.irn}</p>
          <p className="text-xs"><b>Ack No:</b> {rec.ackNo} · <b>Ack date:</b> {fmtDate(rec.ackDate)}</p>
          <p className="text-xs text-slate-500">The invoice is locked while it has an IRN. To change it, cancel the IRN within 24 hours, or raise a credit note.</p>
          <div className="flex flex-wrap gap-2 items-end pt-2">
            <div className="flex-1 min-w-[200px]"><Field label="Cancel IRN: reason"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div>
            <GhostBtn type="button" disabled={busy || !reason} onClick={async () => { if (await run(() => invoiceApi.cancelEinvoice(inv._id, { reason }), "IRN cancelled")) onChanged(); }}>Cancel IRN</GhostBtn>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {rec?.cancelledAt && <p className="text-xs text-slate-500">The earlier IRN was cancelled on {fmtDate(rec.cancelledAt)} ({rec.cancelReason}).</p>}
          <div className="flex flex-wrap gap-2">
            <GhostBtn type="button" disabled={busy} onClick={prepare}>Check and prepare JSON</GhostBtn>
            {check?.ok && <PrimaryBtn type="button" onClick={() => download(`einvoice-${inv.number}.json`, check.payload)} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download JSON</PrimaryBtn>}
          </div>
          {check && (check.ok ? <p className="text-sm text-emerald-700 flex items-center gap-2"><FiCheckCircle /> Ready for the IRP portal.</p> : <><p className="text-sm font-semibold text-rose-600 flex items-center gap-2"><FiAlertTriangle /> Fix these first</p><Problems errors={check.errors} /></>)}
          <p className="text-xs text-slate-500">This app does not connect to the government portal. Validate the downloaded file on the IRP JSON validator before uploading.</p>
          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            <div className="sm:col-span-2"><Field label="IRN (64 characters)"><input className={`${inputCls} font-mono text-xs`} value={form.irn} onChange={(e) => setForm({ ...form, irn: e.target.value })} maxLength={64} /></Field></div>
            <Field label="Acknowledgement no."><input className={inputCls} inputMode="numeric" value={form.ackNo} onChange={(e) => setForm({ ...form, ackNo: e.target.value })} /></Field>
            <Field label="Acknowledgement date"><input type="date" className={inputCls} max={dayStr()} value={form.ackDate} onChange={(e) => setForm({ ...form, ackDate: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Signed QR code text (optional)"><textarea rows={2} className={`${inputCls} font-mono text-xs`} value={form.signedQr} onChange={(e) => setForm({ ...form, signedQr: e.target.value })} /></Field></div>
          </div>
          <PrimaryBtn type="button" disabled={busy || !form.irn || !form.ackNo} onClick={async () => { if (await run(() => invoiceApi.recordEinvoice(inv._id, form), "IRN saved")) onChanged(); }}>Save IRN</PrimaryBtn>
        </div>
      )}
    </Card>
  );
};

const MODES = ["Road", "Rail", "Air", "Ship"];

// E-way bill: same idea. The number is generated on the e-way bill portal and saved here.
export const EwayCard = ({ inv, onChanged }) => {
  const rec = inv.eWayBill?.number ? inv.eWayBill : null;
  const active = rec && !rec.cancelledAt;
  const [t, setT] = useState({ mode: "Road", distanceKm: "", vehicleNo: "", transporterId: "", transporterName: "", docNo: "" });
  const [check, setCheck] = useState(null);
  const [form, setForm] = useState({ number: "", date: dayStr(), validUpto: "", vehicleNo: "" });
  const [busy, setBusy] = useState(false);
  const run = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); return r; } catch (e) { toast.error(apiError(e)); return null; } finally { setBusy(false); } };
  const prepare = async () => { const r = await run(() => invoiceApi.eway(inv._id, t)); if (r) setCheck(r.data); };

  return (
    <Card title="E-way bill" subtitle="For moving goods worth more than Rs 50,000">
      {active ? (
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2 text-emerald-700 font-semibold"><FiCheckCircle /> E-way bill {rec.number}</p>
          <p className="text-xs">Date {fmtDate(rec.date)} · Valid until {fmtDate(rec.validUpto)}{rec.vehicleNo ? ` · Vehicle ${rec.vehicleNo}` : ""}</p>
          <GhostBtn type="button" disabled={busy} onClick={async () => { if (window.confirm("Remove this e-way bill from the invoice? Cancel it on the e-way bill portal too.") && await run(() => invoiceApi.cancelEway(inv._id, {}), "E-way bill removed")) onChanged(); }}>Mark as cancelled</GhostBtn>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Mode"><select className={selectCls} value={t.mode} onChange={(e) => setT({ ...t, mode: e.target.value })}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="Distance (km)"><input type="number" min="0" max="4000" className={inputCls} value={t.distanceKm} onChange={(e) => setT({ ...t, distanceKm: e.target.value })} /></Field>
            <Field label="Vehicle no."><input className={inputCls} placeholder="TN09AB1234" value={t.vehicleNo} onChange={(e) => setT({ ...t, vehicleNo: e.target.value })} /></Field>
            <Field label="Transporter GSTIN"><input className={inputCls} value={t.transporterId} onChange={(e) => setT({ ...t, transporterId: e.target.value })} /></Field>
            <Field label="Transporter name"><input className={inputCls} value={t.transporterName} onChange={(e) => setT({ ...t, transporterName: e.target.value })} /></Field>
            <Field label="Transport doc no."><input className={inputCls} value={t.docNo} onChange={(e) => setT({ ...t, docNo: e.target.value })} /></Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <GhostBtn type="button" disabled={busy} onClick={prepare}>Check and prepare JSON</GhostBtn>
            {check?.ok && <PrimaryBtn type="button" onClick={() => download(`eway-${inv.number}.json`, check.payload)} className="inline-flex items-center gap-2"><FiDownload size={14} /> Download JSON</PrimaryBtn>}
          </div>
          {check && (check.ok ? <p className="text-sm text-emerald-700 flex items-center gap-2"><FiCheckCircle /> Ready to upload as a bulk file.</p> : <><p className="text-sm font-semibold text-rose-600 flex items-center gap-2"><FiAlertTriangle /> Fix these first</p></>)}
          {check && <Problems errors={check.errors} warnings={check.warnings} />}
          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            <Field label="E-way bill number (12 digits)"><input className={inputCls} inputMode="numeric" maxLength={12} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></Field>
            <Field label="Vehicle no."><input className={inputCls} value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })} /></Field>
            <Field label="Generated on"><input type="date" className={inputCls} max={dayStr()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Valid until"><input type="date" className={inputCls} value={form.validUpto} onChange={(e) => setForm({ ...form, validUpto: e.target.value })} /></Field>
          </div>
          <PrimaryBtn type="button" disabled={busy || !form.number || !form.validUpto} onClick={async () => { if (await run(() => invoiceApi.recordEway(inv._id, form), "E-way bill saved")) onChanged(); }}>Save e-way bill</PrimaryBtn>
        </div>
      )}
    </Card>
  );
};
