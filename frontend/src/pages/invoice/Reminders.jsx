import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { LuBellRing } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, Badge, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad } from "./invoiceApi";

const dayList = (s) => String(s).split(/[,\s]+/).filter(Boolean).map(Number);
const STATUS_TONE = { sent: "green", failed: "red", skipped: "amber", pending: "slate" };
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

// Business settings > Reminders: automatic payment reminders for issued invoices that still have a balance
const Reminders = ({ readOnly = false }) => {
  const { data, reload } = useLoad(() => invoiceApi.reminders(), []);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState("");
  const d = data?.data;
  useEffect(() => {
    if (!d) return;
    const s = d.settings;
    setF({ enabled: s.enabled, before: s.beforeDays.join(", "), onDue: s.onDue, after: s.afterDays.join(", "), email: s.channels.includes("email"), whatsapp: s.channels.includes("whatsapp"), attachPdf: s.attachPdf, sendHour: s.sendHour, extraNote: s.extraNote || "" });
  }, [d]);
  if (!d || !f) return <Empty compact>Loading...</Empty>;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const noConn = !d.connections.email && !d.connections.whatsapp;

  const save = async () => {
    setBusy("save");
    try {
      // channels keep the order: email first, then WhatsApp
      const channels = [f.email && "email", f.whatsapp && "whatsapp"].filter(Boolean);
      await invoiceApi.saveReminders({ enabled: f.enabled, beforeDays: dayList(f.before), onDue: f.onDue, afterDays: dayList(f.after), channels, attachPdf: f.attachPdf, sendHour: Number(f.sendHour), extraNote: f.extraNote });
      toast.success("Reminder settings saved");
      reload();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); }
  };
  const runNow = async () => {
    if (!window.confirm("Send today's due reminders to customers now?")) return;
    setBusy("run");
    try { const r = await invoiceApi.runReminders(); toast.success(r.message); reload(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); }
  };

  return (
    <div className="space-y-4">
      <Card title="Automatic payment reminders" subtitle="Customers get a reminder before, on and after the due date until the invoice is paid" icon={LuBellRing}>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" disabled={readOnly} checked={f.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Send reminders automatically</label>
        {f.enabled && noConn && <p role="alert" className="text-sm text-amber-700 mt-2">Email or WhatsApp is not connected yet, so nothing can be sent. Set it up in the <b>Connections</b> tab.</p>}
        {f.enabled && !d.appUrlSet && <p className="text-sm text-amber-700 mt-2">The server has no website address (FRONTEND_URL), so reminders will not include the "view and pay" link.</p>}
        <div className="grid md:grid-cols-3 gap-3 mt-4">
          <Field label="Days before due date" hint="e.g. 3 or 7, 3 (up to 3 values)"><input className={inputCls} disabled={readOnly} value={f.before} onChange={(e) => set("before", e.target.value)} placeholder="3" /></Field>
          <Field label="Days after due date" hint="e.g. 3, 7, 14 (up to 5 values)"><input className={inputCls} disabled={readOnly} value={f.after} onChange={(e) => set("after", e.target.value)} placeholder="3, 7, 14" /></Field>
          <Field label="Send time (India)" hint="Reminders go out after this hour"><select className={inputCls} disabled={readOnly} value={f.sendHour} onChange={(e) => set("sendHour", e.target.value)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select></Field>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm mt-3">
          <label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={f.onDue} onChange={(e) => set("onDue", e.target.checked)} /> Also remind on the due date</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={f.email} onChange={(e) => set("email", e.target.checked)} /> Email {d.connections.email ? "" : "(not connected)"}</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={f.whatsapp} onChange={(e) => set("whatsapp", e.target.checked)} /> WhatsApp {d.connections.whatsapp ? "" : "(not connected)"}</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={f.attachPdf} onChange={(e) => set("attachPdf", e.target.checked)} /> Attach the invoice PDF to emails</label>
        </div>
        <div className="mt-3"><Field label="Extra line in every reminder (optional)" hint="For example your bank details or a contact number. Up to 300 characters."><textarea rows={2} maxLength={300} disabled={readOnly} className={inputCls} value={f.extraNote} onChange={(e) => set("extraNote", e.target.value)} /></Field></div>
        <p className="text-xs text-slate-500 mt-2">Each reminder is sent once per invoice. Email is tried first, then WhatsApp if the customer has no email. Paid, voided and paused invoices are skipped. You can pause one invoice from its page.</p>
        {!readOnly && <div className="flex flex-wrap gap-2 mt-3">
          <PrimaryBtn type="button" disabled={busy === "save"} onClick={save}>{busy === "save" ? "Saving..." : "Save reminder settings"}</PrimaryBtn>
          {d.settings.enabled && <GhostBtn type="button" disabled={busy === "run"} onClick={runNow}>Send today's reminders now</GhostBtn>}
        </div>}
      </Card>

      <Card title="Going out today" subtitle="Invoices that are on a reminder day right now (based on the saved settings)" padded={false}>
        {d.today.length === 0 ? <div className="p-4"><Empty compact>No invoice is on a reminder day today.</Empty></div> : (
          <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Invoice</th><th className={th}>Customer</th><th className={th}>When</th><th className={`${th} text-right`}>Balance</th><th className={th}>Via</th><th className={th}>State</th></tr></thead>
            <tbody>{d.today.map((p) => (
              <tr key={p.invoiceId}>
                <td className={td}><Link className="font-semibold text-emerald-700 hover:underline" to={`/invoiceuser/invoices/${p.invoiceId}`}>{p.number}</Link></td>
                <td className={td}>{p.customer}</td><td className={td}>{p.label}</td>
                <td className={`${td} text-right tabular-nums`}>{money(p.balance)}</td>
                <td className={td}>{p.channel ? `${p.channel === "email" ? "Email" : "WhatsApp"} · ${p.to}` : <span className="text-amber-700">{p.problem}</span>}</td>
                <td className={td}>{p.already ? <Badge value={p.already === "sent" ? "Sent" : p.already} tone={STATUS_TONE[p.already]} /> : <span className="text-slate-400">Waiting</span>}</td>
              </tr>))}</tbody></table></div>
        )}
      </Card>

      <Card title="Recent reminders" padded={false}>
        {d.log.length === 0 ? <div className="p-4"><Empty compact>No automatic reminder has been sent yet.</Empty></div> : (
          <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Time</th><th className={th}>Invoice</th><th className={th}>Customer</th><th className={th}>Via</th><th className={th}>Result</th></tr></thead>
            <tbody>{d.log.map((l) => (
              <tr key={l._id}>
                <td className={td}>{when(l.createdAt)}</td>
                <td className={td}><Link className="font-semibold text-emerald-700 hover:underline" to={`/invoiceuser/invoices/${l.invoice}`}>{l.invoiceNumber}</Link></td>
                <td className={td}>{l.customerName}</td>
                <td className={td}>{l.channel ? `${l.channel === "email" ? "Email" : "WhatsApp"} · ${l.to}` : "-"}</td>
                <td className={td}><Badge value={l.status[0].toUpperCase() + l.status.slice(1)} tone={STATUS_TONE[l.status]} />{l.error && <span className="ml-2 text-xs text-slate-500">{l.error}</span>}</td>
              </tr>))}</tbody></table></div>
        )}
      </Card>
    </div>
  );
};

export default Reminders;
