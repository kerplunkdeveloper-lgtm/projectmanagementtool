import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiCopy, FiMail, FiMessageCircle, FiLink, FiRefreshCw, FiSlash, FiExternalLink } from "react-icons/fi";
import { inputCls, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { invoiceApi, apiError } from "./invoiceApi";
import { Modal } from "./InvoiceUi";

const KIND_PATH = { invoice: "invoices", quote: "quotes", customer: "customers" };

// Share a private link, or send the document by email / WhatsApp (needs the account's own mail / WhatsApp set up in Business Settings)
const ShareSend = ({ open, onClose, kind, doc, onChanged }) => {
  const [url, setUrl] = useState(doc?.shareToken ? "pending" : "");
  const [busy, setBusy] = useState("");
  const [email, setEmail] = useState(doc?.customerInfo?.email || "");
  const [phone, setPhone] = useState(doc?.customerInfo?.whatsapp || doc?.customerInfo?.phone || "");
  const [reminder, setReminder] = useState(false);
  const [live, setLive] = useState(null); // { url }

  const link = async (action) => {
    setBusy("link");
    try {
      const r = await invoiceApi.portalLink(KIND_PATH[kind], doc._id, action ? { action } : {});
      setLive(r.data);
      setUrl(r.data.url || "");
      if (action === "revoke") toast.success("Link turned off");
      else if (action === "new") toast.success("New link created. The old one no longer works.");
      onChanged?.();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); }
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success("Link copied"); } catch { toast.error("Copy failed. Select the link and copy it."); }
  };
  const send = async (channel) => {
    setBusy(channel);
    try {
      const body = { channel, to: channel === "email" ? email : phone };
      if (kind === "invoice" && reminder) body.reminder = true;
      const r = kind === "invoice" ? await invoiceApi.sendInvoice(doc._id, body) : await invoiceApi.sendQuote(doc._id, body);
      toast.success(r.message || "Sent");
      onChanged?.();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(""); }
  };

  const shown = live?.url || "";
  const hadLink = url === "pending" && !live;
  return (
    <Modal open={open} onClose={onClose} width="max-w-lg" title={kind === "invoice" ? "Share invoice" : kind === "quote" ? "Share quote" : "Customer portal link"} footer={<GhostBtn type="button" onClick={onClose}>Close</GhostBtn>}>
      <section className="space-y-2">
        <h3 className="text-sm font-bold flex items-center gap-2"><FiLink size={14} /> Private link</h3>
        <p className="text-xs text-slate-500">{kind === "customer" ? "Anyone with the link sees this customer's issued invoices and can open or pay them." : `Anyone with the link can view this ${kind}${kind === "invoice" ? " and pay it online (if Razorpay is on)" : " and accept or decline it"}.`} No sign-in. You can turn the link off at any time.</p>
        {shown ? (
          <>
            <div className="flex gap-2"><input readOnly className={`${inputCls} text-xs`} value={shown} onFocus={(e) => e.target.select()} aria-label="Private link" /><GhostBtn type="button" onClick={() => copy(shown)} aria-label="Copy link"><FiCopy size={14} /></GhostBtn><a href={shown} target="_blank" rel="noopener noreferrer"><GhostBtn type="button" aria-label="Open link"><FiExternalLink size={14} /></GhostBtn></a></div>
            <div className="flex flex-wrap gap-3 text-xs font-semibold">
              <button type="button" disabled={!!busy} onClick={() => link("new")} className="inline-flex items-center gap-1 text-slate-600 underline"><FiRefreshCw size={12} /> Make a new link</button>
              <button type="button" disabled={!!busy} onClick={() => link("revoke")} className="inline-flex items-center gap-1 text-rose-600 underline"><FiSlash size={12} /> Turn link off</button>
            </div>
          </>
        ) : (
          <PrimaryBtn type="button" disabled={!!busy} onClick={() => link()}>{hadLink ? "Show link" : "Create link"}</PrimaryBtn>
        )}
      </section>

      {kind !== "customer" && (
        <>
      <section className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/10">
        <h3 className="text-sm font-bold flex items-center gap-2"><FiMail size={14} /> Send by email</h3>
        <div className="flex gap-2"><input type="email" className={inputCls} placeholder="customer@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" /><PrimaryBtn type="button" disabled={!!busy || !email} onClick={() => send("email")}>{busy === "email" ? "Sending..." : "Send"}</PrimaryBtn></div>
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-bold flex items-center gap-2"><FiMessageCircle size={14} /> Send by WhatsApp</h3>
        <div className="flex gap-2"><input className={inputCls} placeholder="Mobile number with country code" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="WhatsApp number" /><PrimaryBtn type="button" disabled={!!busy || !phone} onClick={() => send("whatsapp")}>{busy === "whatsapp" ? "Sending..." : "Send"}</PrimaryBtn></div>
      </section>
      {kind === "invoice" && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={reminder} onChange={(e) => setReminder(e.target.checked)} /> Send as a payment reminder</label>
      )}
      <p className="text-xs text-slate-500">Email and WhatsApp go from your own accounts. Set them up under Business Settings, Connections.</p>
        </>
      )}
    </Modal>
  );
};

export default ShareSend;
