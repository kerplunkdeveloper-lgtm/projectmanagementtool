import React, { useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { LuPencil, LuMail, LuShare2, LuFileText, LuFileOutput, LuEllipsis, LuSparkles, LuChevronDown, LuTrash2, LuPaperclip, LuX } from "react-icons/lu";
import { api, act, money, showDate } from "./api";
import { Badge, Table } from "./ui";
import Menu from "./Menu";
import DocSheet, { TEMPLATES } from "./DocSheet";
import { download } from "./CustomerDrawer";
import { KINDS } from "./kinds";
import { emailDoc, whatsappDoc, summary } from "./share";
import Templates from "./Templates";

// One quote, invoice or challan: toolbar, next step, the printed page and its details
const View = ({ kind, doc, reload, onClone, onClose }) => {
  const cfg = KINDS[kind];
  const navigate = useNavigate();
  const { settings } = useOutletContext();
  const s = settings.data.settings;
  const [choosing, setChoosing] = useState(false);
  const draft = doc.status === "Draft" && !doc.paid;
  const run = async (promise, msg) => { if (await act(promise, msg)) reload(); };
  const status = (to) => (to !== "Void" || window.confirm("Void this invoice?")) && run(api.post(`/docs/${kind}/${doc._id}/status`, { status: to }), "Updated");
  const convert = async () => {
    const inv = await act(api.post(`/docs/${kind}/${doc._id}/convert`), "Draft invoice created");
    if (inv) navigate(`/invoiceuser/invoices/${inv._id}`);
  };
  const remove = async () => {
    if (window.confirm(`Delete draft ${doc.number}?`) && (await act(api.del(`/docs/${kind}/${doc._id}`), "Deleted"))) navigate(`/invoiceuser/${kind}`);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary(kind, doc, s.businessName)); toast.success("Copied"); } catch { toast.error("Could not copy"); }
  };
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error("That file is larger than 10 MB"); return; }
    const body = new FormData();
    body.append("file", file);
    run(api.post(`/docs/${kind}/${doc._id}/documents`, body), "File attached");
  };
  const canConvert = kind !== "invoices" && !["Invoiced", "Declined", "Returned"].includes(doc.status);
  const canPay = kind === "invoices" && !["Void", "Draft"].includes(doc.status) && doc.balance > 0;
  const sendStatus = cfg.next[doc.status]?.[0];
  const item = (close, label, fn) => <button type="button" onClick={() => { close(); fn(); }}>{label}</button>;

  return (
    <>
      <div className="inv-docbar">
        <h1>{doc.number} <Badge value={doc.display} /></h1>
        {onClose && <button type="button" className="inv-icon" onClick={onClose} aria-label="Close"><LuX size={18} /></button>}
      </div>
      <div className="inv-toolbar">
        {draft && <Link to="edit"><LuPencil size={14} />Edit</Link>}
        <Menu button={<><LuMail size={14} />Send <LuChevronDown size={12} /></>}>
          {(close) => <>{item(close, "Email", () => emailDoc(kind, doc, s.businessName))}{item(close, "WhatsApp", () => whatsappDoc(kind, doc, s.businessName))}</>}
        </Menu>
        <button type="button" onClick={copy}><LuShare2 size={14} />Share</button>
        <Menu button={<><LuFileText size={14} />PDF/Print <LuChevronDown size={12} /></>}>
          {(close) => <>{item(close, "Save as PDF", () => window.print())}{item(close, "Print", () => window.print())}</>}
        </Menu>
        {canConvert && <button type="button" onClick={convert}><LuFileOutput size={14} />Convert to Invoice</button>}
        {canPay && <button type="button" onClick={() => navigate(`/invoiceuser/payments/new?customer=${doc.customer._id}&invoice=${doc._id}&amount=${doc.balance}`)}><LuFileOutput size={14} />Record Payment</button>}
        <Menu label="More actions" button={<LuEllipsis size={15} />}>
          {(close) => <>
            {(cfg.next[doc.status] || []).filter(([to]) => to !== "Void" || !doc.paid).map(([to, label]) => <button type="button" key={to} onClick={() => { close(); status(to); }}>{label}</button>)}
            {onClone && item(close, "Clone", () => onClone(doc))}
            {draft && item(close, "Delete", remove)}
          </>}
        </Menu>
      </div>

      {draft && sendStatus && (
        <div className="inv-next">
          <LuSparkles size={15} /><b>WHAT'S NEXT?</b>
          <span>Email this {cfg.one.toLowerCase()} to your customer, then mark it as {sendStatus[0].toLowerCase()}.</span>
          <button type="button" className="inv-btn primary" onClick={() => emailDoc(kind, doc, s.businessName)}>Send {cfg.one}</button>
          <button type="button" className="inv-btn" onClick={() => status(sendStatus[0])}>{sendStatus[1]}</button>
        </div>
      )}

      <div className="inv-stage">
        <div className="inv-paper">
          {doc.status === "Draft" && <div className="inv-ribbon"><span>Draft</span></div>}
          <DocSheet settings={s} doc={doc} kind={kind} />
        </div>
        <p className="inv-tplnote">PDF Template: '{TEMPLATES.find(([id]) => id === s.template)?.[1] || "Standard"} Template' <button type="button" className="inv-link" onClick={() => setChoosing(true)}>Change</button></p>

        <div className="inv-card inv-more">
          <h2>More Information</h2>
          <dl className="inv-facts">
            {[...(doc.customFields || []).map((c) => [c.label, c.value]), ["Salesperson", doc.salesperson], ["Project", doc.project], ["Subject", doc.subject], ["Created", showDate(String(doc.createdAt).slice(0, 10))]].filter(([, v]) => v).map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}
          </dl>
          {doc.attachments?.map((a) => (
            <div key={a._id} className="inv-file">
              <LuPaperclip size={13} /><span><button type="button" className="inv-link" onClick={() => download(null, a, `docs/${kind}/${doc._id}`)}>{a.name}</button></span>
              <button type="button" className="inv-icon danger" aria-label={`Delete ${a.name}`} onClick={() => window.confirm(`Delete ${a.name}?`) && run(api.del(`/docs/${kind}/${doc._id}/documents/${a._id}`), "File deleted")}><LuTrash2 size={14} /></button>
            </div>
          ))}
          {(doc.attachments?.length || 0) < 3 && <label className="inv-link">+ Attach file<input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => upload(e.target.files[0])} /></label>}
        </div>

        {doc.payments?.length > 0 && (
          <div className="inv-more">
            <h3 className="inv-sub">Payments</h3>
            <Table rows={doc.payments} columns={[
              { label: "Date", render: (p) => showDate(p.date) }, { label: "Mode", render: (p) => p.mode }, { label: "Reference", render: (p) => p.reference },
              { label: "Amount", num: true, render: (p) => money(p.amount) },
              { label: " ", num: true, render: (p) => <Link className="inv-link" to={`/invoiceuser/payments/${p._id}`}>View</Link> },
            ]} />
          </div>
        )}
      </div>
      {choosing && <Templates settings={s} doc={doc} kind={kind} onClose={() => setChoosing(false)} onPicked={settings.reload} />}
    </>
  );
};

export default View;
