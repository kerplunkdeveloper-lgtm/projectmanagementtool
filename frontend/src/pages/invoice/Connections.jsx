import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiCopy, FiMail, FiMessageCircle, FiCreditCard, FiCheckCircle } from "react-icons/fi";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, Badge, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, money, useLoad } from "./invoiceApi";

const Status = ({ on }) => <span className={`inline-flex items-center gap-1 text-xs font-semibold ${on ? "text-emerald-700" : "text-slate-400"}`}>{on ? <><FiCheckCircle size={12} /> Connected</> : "Not connected"}</span>;
const Secret = ({ label, has, value, onChange, hint }) => (
  <Field label={label} hint={hint}><input type="password" autoComplete="new-password" className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} placeholder={has ? "Saved. Leave empty to keep it." : ""} /></Field>
);

// Email, WhatsApp and Razorpay use the account's OWN credentials. Secrets are stored encrypted and are never shown again.
const Connections = () => {
  const { data, reload } = useLoad(() => invoiceApi.integrations(), []);
  const { data: ev, reload: reloadEv } = useLoad(() => invoiceApi.gatewayEvents(), []);
  const [em, setEm] = useState(null);
  const [wa, setWa] = useState(null);
  const [rz, setRz] = useState(null);
  const [busy, setBusy] = useState("");
  const [testTo, setTestTo] = useState("");
  const d = data?.data;

  useEffect(() => {
    if (!d) return;
    setEm({ host: d.email.host, port: d.email.port || 587, secure: d.email.secure, user: d.email.user, password: "", fromName: d.email.fromName, fromEmail: d.email.fromEmail, enabled: d.email.enabled });
    setWa({ phoneNumberId: d.whatsapp.phoneNumberId, token: "", templateName: d.whatsapp.templateName, language: d.whatsapp.language || "en", enabled: d.whatsapp.enabled });
    setRz({ keyId: d.razorpay.keyId, keySecret: "", webhookSecret: "", enabled: d.razorpay.enabled });
  }, [d]);
  if (!d || !em) return <Empty compact>Loading...</Empty>;

  const save = async (key, body, ok) => {
    setBusy(key);
    try { await invoiceApi.saveIntegrations({ [key]: body }); toast.success(ok); reload(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); }
  };
  const reset = (key, name) => { if (window.confirm(`Disconnect ${name}? The saved password or token is removed.`)) save(key, { reset: true }, `${name} disconnected`); };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast.success("Copied"); } catch { toast.error("Copy failed"); } };

  return (
    <div className="space-y-4">
      <Card title="Email" subtitle="Invoices and reminders go from your own mail account (SMTP)" icon={FiMail} action={<Status on={d.email.enabled && !!d.email.host} />}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Mail server"><input className={inputCls} placeholder="smtp.gmail.com" value={em.host} onChange={(e) => setEm({ ...em, host: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Port"><input type="number" className={inputCls} value={em.port} onChange={(e) => setEm({ ...em, port: e.target.value })} /></Field>
            <Field label="Encryption"><select className={inputCls} value={em.secure ? "ssl" : "tls"} onChange={(e) => setEm({ ...em, secure: e.target.value === "ssl" })}><option value="tls">STARTTLS (587)</option><option value="ssl">SSL (465)</option></select></Field>
          </div>
          <Field label="Username"><input className={inputCls} autoComplete="off" value={em.user} onChange={(e) => setEm({ ...em, user: e.target.value })} /></Field>
          <Secret label="Password / app password" has={d.email.hasPassword} value={em.password} onChange={(v) => setEm({ ...em, password: v })} />
          <Field label="Sender name"><input className={inputCls} value={em.fromName} onChange={(e) => setEm({ ...em, fromName: e.target.value })} /></Field>
          <Field label="Sender email" required><input type="email" className={inputCls} value={em.fromEmail} onChange={(e) => setEm({ ...em, fromEmail: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={em.enabled} onChange={(e) => setEm({ ...em, enabled: e.target.checked })} /> Allow sending by email</label>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <PrimaryBtn type="button" disabled={busy === "email"} onClick={() => save("email", em, "Email settings saved")}>Save email</PrimaryBtn>
          {d.email.host && <GhostBtn type="button" onClick={() => reset("email", "Email")}>Disconnect</GhostBtn>}
          {d.email.host && <><input className={`${inputCls} !w-56`} type="email" placeholder="Send a test to (optional)" value={testTo} onChange={(e) => setTestTo(e.target.value)} aria-label="Test email address" /><GhostBtn type="button" disabled={busy === "test"} onClick={async () => { setBusy("test"); try { const r = await invoiceApi.testEmail(testTo); toast.success(r.message); } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); } }}>Send test</GhostBtn></>}
        </div>
        <p className="text-xs text-slate-500 mt-2">For Gmail use an app password, not your normal password. Private network addresses are blocked.</p>
      </Card>

      <Card title="WhatsApp" subtitle="Sends an approved template message through the WhatsApp Cloud API" icon={FiMessageCircle} action={<Status on={d.whatsapp.enabled && !!d.whatsapp.phoneNumberId} />}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Phone number ID" hint="From Meta, WhatsApp Manager"><input className={inputCls} inputMode="numeric" value={wa.phoneNumberId} onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })} /></Field>
          <Secret label="Access token" has={d.whatsapp.hasToken} value={wa.token} onChange={(v) => setWa({ ...wa, token: v })} />
          <Field label="Template name" hint="Small letters, digits and _"><input className={inputCls} value={wa.templateName} onChange={(e) => setWa({ ...wa, templateName: e.target.value })} /></Field>
          <Field label="Language code"><input className={inputCls} value={wa.language} onChange={(e) => setWa({ ...wa, language: e.target.value })} placeholder="en" /></Field>
        </div>
        <p className="text-xs text-slate-500 mt-2">The template body must have 4 variables: {"{{1}}"} customer name, {"{{2}}"} document number, {"{{3}}"} amount, {"{{4}}"} link.</p>
        <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={wa.enabled} onChange={(e) => setWa({ ...wa, enabled: e.target.checked })} /> Allow sending by WhatsApp</label>
        <div className="flex gap-2 mt-3"><PrimaryBtn type="button" disabled={busy === "whatsapp"} onClick={() => save("whatsapp", wa, "WhatsApp settings saved")}>Save WhatsApp</PrimaryBtn>{d.whatsapp.phoneNumberId && <GhostBtn type="button" onClick={() => reset("whatsapp", "WhatsApp")}>Disconnect</GhostBtn>}</div>
      </Card>

      <Card title="Online payments (Razorpay)" subtitle="Customers pay from the invoice link. Payments are recorded automatically." icon={FiCreditCard} action={<Status on={d.razorpay.enabled && !!d.razorpay.keyId} />}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Key ID"><input className={inputCls} placeholder="rzp_live_..." value={rz.keyId} onChange={(e) => setRz({ ...rz, keyId: e.target.value })} /></Field>
          <Secret label="Key secret" has={d.razorpay.hasSecret} value={rz.keySecret} onChange={(v) => setRz({ ...rz, keySecret: v })} />
          <Secret label="Webhook secret" has={d.razorpay.hasWebhookSecret} value={rz.webhookSecret} onChange={(v) => setRz({ ...rz, webhookSecret: v })} hint="You choose it, and enter the same one in Razorpay" />
        </div>
        <div className="mt-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 text-xs space-y-1">
          <p className="font-semibold">Webhook URL for the Razorpay dashboard</p>
          <div className="flex gap-2 items-center"><code className="break-all flex-1">{d.razorpay.webhookUrl}</code><GhostBtn type="button" onClick={() => copy(d.razorpay.webhookUrl)} aria-label="Copy webhook URL"><FiCopy size={13} /></GhostBtn></div>
          <p className="text-slate-500">Turn on the payment_link.paid event. The address must be reachable from the internet (a deployed server, not localhost).</p>
        </div>
        <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={rz.enabled} onChange={(e) => setRz({ ...rz, enabled: e.target.checked })} /> Show “Pay online” to customers</label>
        <div className="flex gap-2 mt-3"><PrimaryBtn type="button" disabled={busy === "razorpay"} onClick={() => save("razorpay", rz, "Razorpay settings saved")}>Save Razorpay</PrimaryBtn>{d.razorpay.keyId && <GhostBtn type="button" onClick={() => reset("razorpay", "Razorpay")}>Disconnect</GhostBtn>}</div>
      </Card>

      <Card title="Online payment log" subtitle="Latest payments reported by Razorpay" padded={false} action={<GhostBtn type="button" onClick={reloadEv} className="!px-3 !py-1.5 text-xs">Refresh</GhostBtn>}>
        {(ev?.data || []).length === 0 ? <div className="p-5"><Empty compact>No online payments yet.</Empty></div> : (
          <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>When</th><th className={th}>Reference</th><th className={`${th} text-right`}>Amount</th><th className={th}>Result</th></tr></thead><tbody>
            {ev.data.map((x) => <tr key={x._id}><td className={td}>{fmtDate(x.createdAt)}</td><td className={`${td} text-xs`}><span className="font-mono">{x.gatewayId}</span>{x.invoiceNumber && <div className="text-slate-500">{x.invoiceNumber}</div>}</td><td className={`${td} text-right tabular-nums`}>{x.amount != null ? money(x.amount) : "—"}</td><td className={td}><Badge value={x.status} tone={x.status === "Recorded" ? "green" : x.status === "Needs review" ? "amber" : "slate"} />{x.note && <div className="text-xs text-slate-500 mt-0.5">{x.note}</div>}</td></tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
};

export default Connections;
