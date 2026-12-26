import React from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { LuArrowLeft, LuBan, LuCheck, LuMail, LuPaperclip, LuPencil, LuPrinter, LuTrash2 } from "react-icons/lu";
import { api, act, money, showDate, amountInWords } from "./api";
import { Badge, Table } from "./ui";
import { download } from "./CustomerDrawer";
import { emailPayment } from "./share";

const PaymentView = ({ payment: p, reload }) => {
  const navigate = useNavigate();
  const { settings } = useOutletContext();
  const business = settings.data.settings.businessName;
  const path = `/payments/${p._id}`;
  const run = async (promise, done) => { if (await act(promise, done)) reload(); };
  const remove = async () => {
    if (!window.confirm(`Delete payment ${p.number}? The invoices it was applied to become due again.`)) return;
    if (await act(api.del(path), "Deleted")) navigate("/invoiceuser/payments");
  };
  const upload = (file) => {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    run(api.post(`${path}/documents`, data), "File attached");
  };

  return (
    <>
      <div className="inv-head">
        <div className="inv-row">
          <Link className="inv-icon" to="/invoiceuser/payments" aria-label="Back to payments"><LuArrowLeft size={18} /></Link>
          <h1>Payment {p.number}</h1><Badge value={p.status} />
        </div>
        <div className="inv-row">
          {p.status === "Draft" && <>
            <button type="button" className="inv-btn" onClick={() => navigate(`/invoiceuser/payments/${p._id}/edit`)}><LuPencil size={14} /> Edit</button>
            <button type="button" className="inv-btn primary" onClick={() => run(api.post(`${path}/paid`), "Marked as paid")}><LuCheck size={14} /> Mark as Paid</button>
          </>}
          {p.status === "Paid" && <>
            <button type="button" className="inv-btn" onClick={() => emailPayment(p, business)}><LuMail size={14} /> Thank-you email</button>
            <button type="button" className="inv-btn" onClick={() => window.confirm("Void this payment? The invoices it was applied to become due again.") && run(api.post(`${path}/void`), "Payment voided")}><LuBan size={14} /> Void</button>
          </>}
          <button type="button" className="inv-btn" onClick={() => window.print()}><LuPrinter size={14} /> Print</button>
          <button type="button" className="inv-btn danger" onClick={remove}><LuTrash2 size={14} /> Delete</button>
        </div>
      </div>
      <div className="inv-body">
        <div className="inv-card inv-receipt">
          <h2>Payment Receipt</h2>
          <p>{business}</p>
          <dl className="inv-facts">
            <dt>Received From</dt><dd>{p.customer?.name}</dd>
            <dt>Payment Date</dt><dd>{showDate(p.date)}</dd>
            <dt>Payment Mode</dt><dd>{p.mode}</dd>
            {p.reference && <><dt>Reference#</dt><dd>{p.reference}</dd></>}
            <dt>Amount Received</dt><dd><b>{money(p.amount)}</b></dd>
            <dt>In Words</dt><dd>{amountInWords(p.amount)}</dd>
            {p.unused > 0 && <><dt>Amount in Excess</dt><dd>{money(p.unused)}</dd></>}
          </dl>
          {p.allocations.length > 0 && <>
            <h3 className="inv-sub">Payment for</h3>
            <Table rows={p.allocations.map((a) => ({ ...a, _id: a.invoice?._id }))} onRow={(a) => a._id && navigate(`/invoiceuser/invoices/${a._id}`)} columns={[
              { label: "Invoice Number", render: (a) => a.invoice?.number || "Deleted invoice" }, { label: "Invoice Date", render: (a) => showDate(a.invoice?.date) },
              { label: "Invoice Amount", num: true, render: (a) => money(a.invoice?.total) },
              ...(p.tds ? [{ label: "TDS Amount", num: true, render: (a) => money(a.tds) }] : []),
              { label: "Payment Amount", num: true, render: (a) => money(a.amount) },
            ]} />
          </>}
        </div>
        <div className="inv-card inv-more">
          <h2>More Information</h2>
          <dl className="inv-facts">
            {p.bankCharges > 0 && <><dt>Bank Charges</dt><dd>{money(p.bankCharges)}</dd></>}
            <dt>Notes</dt><dd>{p.notes || "-"}</dd>
          </dl>
          {p.attachments?.map((a) => (
            <div key={a._id} className="inv-file">
              <LuPaperclip size={13} /><span><button type="button" className="inv-link" onClick={() => download(null, a, `payments/${p._id}`)}>{a.name}</button></span>
              <button type="button" className="inv-icon danger" aria-label={`Delete ${a.name}`} onClick={() => window.confirm(`Delete ${a.name}?`) && run(api.del(`${path}/documents/${a._id}`), "File deleted")}><LuTrash2 size={14} /></button>
            </div>
          ))}
          {(p.attachments?.length || 0) < 3 && <label className="inv-link">+ Attach file<input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => upload(e.target.files[0])} /></label>}
        </div>
      </div>
    </>
  );
};

export default PaymentView;
