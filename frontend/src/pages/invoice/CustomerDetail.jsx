import { useUnsaved } from "./guard";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { LuX, LuPaperclip, LuChevronDown, LuPhone, LuSmartphone, LuPencil, LuTrash2 } from "react-icons/lu";
import { api, act, money, showDate, today, useLoad } from "./api";
import { Badge, Table, Loader } from "./ui";
import Menu from "./Menu";
import { download } from "./CustomerDrawer";
import Transactions from "./CustomerTransactions";

const TABS = ["Overview", "Comments", "Transactions", "Mails", "Statement"];
const KIND = { quotes: "Quote", invoices: "Invoice", challans: "Delivery Challan" };
const terms = (days) => (days ? `Net ${days}` : "Due on Receipt");
const addressText = (a = {}) => [a.attention, a.street1, a.street2, a.city, a.state, a.pincode, a.country, a.phone && `Phone: ${a.phone}`].filter(Boolean).join("\n");
const stamp = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
const sum = (rows, val) => rows.reduce((s, r) => s + val(r), 0);
// Drafts and voided invoices are not money owed
const billed = (docs) => docs.filter((d) => d.kind === "invoices" && d.status === "Sent");

const Income = ({ docs, expenses }) => {
  const [count, setCount] = useState(6);
  const months = Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (count - 1 - i));
    const key = d.toLocaleDateString("en-CA").slice(0, 7);
    return {
      key,
      label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
      income: sum(billed(docs).filter((x) => x.date.startsWith(key)), (x) => x.total),
      expense: sum(expenses.filter((x) => x.date.startsWith(key)), (x) => x.amount),
    };
  });
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  return (
    <section>
      <div className="inv-row" style={{ justifyContent: "space-between" }}>
        <h2>Income and Expense</h2>
        <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Period"><option value={6}>Last 6 Months</option><option value={12}>Last 12 Months</option></select>
      </div>
      <div className="inv-legend"><span><i />Income (invoiced)</span><span><i className="out" />Expense</span></div>
      <div className="inv-chart">
        {months.map((m) => (
          <div key={m.key}>
            <i style={{ height: `${(m.income / max) * 100}%` }} title={`${m.label} income ${money(m.income)}`} />
            <i className="out" style={{ height: `${(m.expense / max) * 100}%` }} title={`${m.label} expense ${money(m.expense)}`} />
          </div>
        ))}
      </div>
      <div className="inv-months">{months.map((m) => <span key={m.key}>{m.label}</span>)}</div>
      <p><b>Total Income (Last {count} Months) - {money(sum(months, (m) => m.income))}</b></p>
    </section>
  );
};

const Activity = ({ customer, docs, payments }) => {
  const events = [
    ...docs.map((d) => ({ id: d._id, at: d.createdAt, title: `${KIND[d.kind]} added`, text: `${KIND[d.kind]} ${d.number} of amount ${money(d.total)} created`, to: `/invoiceuser/${d.kind}/${d._id}` })),
    ...payments.map((p) => ({ id: p._id, at: p.createdAt, title: "Payment received", text: `${money(p.amount)} received for ${p.invoice?.number || "an invoice"}`, to: p.invoice && `/invoiceuser/invoices/${p.invoice._id}` })),
    { id: customer._id, at: customer.createdAt, title: "Contact added", text: `${customer.name} was added` },
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return (
    <div className="inv-timeline">
      {events.map((e) => (
        <div key={e.id} className="inv-card">
          <small>{stamp(e.at)}</small>
          <div><b>{e.title}</b></div>
          <div>{e.text} {e.to && <Link className="inv-blue" to={e.to}>View Details</Link>}</div>
        </div>
      ))}
    </div>
  );
};

const Overview = ({ data, onEdit }) => {
  const { customer: c, docs, payments, expenses } = data;
  const person = [c.salutation, c.firstName, c.lastName].filter(Boolean).join(" ") || c.name;
  const others = [
    ["Customer Type", c.customerType], ["Default Currency", "INR"], ["Portal Status", c.portal ? "Enabled" : "Disabled"], ["Customer Language", c.language || "English"],
    ["GSTIN", c.gstin], ["PAN", c.pan], ["Website", c.website], ["Department", c.department], ["Designation", c.designation],
    ["X", c.x], ["Skype", c.skype], ["Facebook", c.facebook], ...(c.customFields || []).map((f) => [f.label, f.value]), ["Remarks", c.remarks],
  ].filter(([, v]) => v);
  return (
    <div className="inv-overview">
      <div className="inv-about">
        <div className="inv-person">
          <b>{c.company || c.name}</b>
          <div className="who">
            <span className="inv-avatar">{c.name[0].toUpperCase()}</span>
            <div>
              <b>{person}</b>
              <div>{c.email}</div>
              {c.workPhone && <div><LuPhone size={13} />{c.workCode} {c.workPhone}</div>}
              {c.mobile && <div><LuSmartphone size={13} />{c.mobileCode} {c.mobile}</div>}
            </div>
          </div>
        </div>
        <details open>
          <summary>Address</summary>
          {[["Billing Address", c.billing], ["Shipping Address", c.shipping]].map(([name, a]) => (
            <div key={name}>
              <div className="inv-row" style={{ justifyContent: "space-between" }}><span>{name}</span><button type="button" className="inv-icon" onClick={onEdit} aria-label={`Edit ${name}`}><LuPencil size={13} /></button></div>
              <address>{addressText(a) || "—"}</address>
            </div>
          ))}
        </details>
        <details open>
          <summary>Other Details</summary>
          <dl>{others.map(([k, v], i) => <React.Fragment key={`${k}-${i}`}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
        </details>
        {c.contacts?.length > 0 && (
          <details open>
            <summary>Contact Persons</summary>
            {c.contacts.map((p) => <address key={p._id || p.email}>{[[p.salutation, p.firstName, p.lastName].filter(Boolean).join(" "), p.email, p.workPhone, p.mobile].filter(Boolean).join("\n")}</address>)}
          </details>
        )}
      </div>
      <div className="inv-main-col">
        <section><p>Payment due period</p><div>{terms(c.paymentTerms)}</div></section>
        <section>
          <h2>Receivables</h2>
          <Table rows={[{ name: "INR - Indian Rupee" }]} columns={[
            { label: "Currency", render: (r) => r.name },
            { label: "Outstanding receivables", num: true, render: () => money(sum(billed(docs), (d) => d.balance)) },
            { label: "Unused credits", num: true, render: () => money(0) },
          ]} />
        </section>
        <Income docs={docs} expenses={expenses} />
        <Activity customer={c} docs={docs} payments={payments} />
      </div>
    </div>
  );
};

const Comments = ({ customer, reload }) => {
  const [text, setText] = useState("");
  useUnsaved(!!text.trim());
  const add = async (e) => {
    e.preventDefault();
    if (await act(api.post(`/customers/${customer._id}/comments`, { text }), "Comment added")) { setText(""); reload(); }
  };
  return (
    <div className="inv-tabbody">
      <form onSubmit={add}>
        <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment (only you can see it)" aria-label="Comment" />
        <p><button type="submit" className="inv-btn primary" disabled={!text.trim()}>Add Comment</button></p>
      </form>
      {[...(customer.comments || [])].reverse().map((m) => (
        <div key={m._id} className="inv-card inv-comment">
          <div><small className="inv-blue">{stamp(m.at)}</small>{"\n"}{m.text}</div>
          <button type="button" className="inv-icon danger" aria-label="Delete comment" onClick={async () => { if (window.confirm("Delete this comment?") && (await act(api.del(`/customers/${customer._id}/comments/${m._id}`), "Deleted"))) reload(); }}><LuTrash2 size={14} /></button>
        </div>
      ))}
    </div>
  );
};

const Statement = ({ customer, docs, payments }) => {
  const [range, setRange] = useState({ from: `${today().slice(0, 7)}-01`, to: today() });
  const all = [
    ...billed(docs).map((d) => ({ _id: d._id, date: d.date, text: `Invoice ${d.number}`, amount: d.total, paid: 0 })),
    ...payments.map((p) => ({ _id: p._id, date: p.date, text: `Payment for ${p.invoice?.number || "invoice"}`, amount: 0, paid: p.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  const opening = sum(all.filter((r) => r.date < range.from), (r) => r.amount - r.paid);
  const inRange = all.filter((r) => r.date >= range.from && r.date <= range.to);
  const rows = inRange.map((r, i) => ({ ...r, balance: opening + sum(inRange.slice(0, i + 1), (x) => x.amount - x.paid) }));
  const balance = rows.length ? rows[rows.length - 1].balance : opening;
  return (
    <div className="inv-tabbody">
      <div className="inv-row" style={{ marginBottom: 12 }}>
        {["from", "to"].map((k) => <input key={k} type="date" style={{ width: "auto" }} value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} aria-label={k} />)}
        <button type="button" className="inv-btn" onClick={() => window.print()}>Print / PDF</button>
      </div>
      <div className="inv-paper">
        <div className="inv-sheet">
          <h2>Statement of Accounts</h2>
          <p><b>{customer.name}</b>{"\n"}{showDate(range.from)} to {showDate(range.to)}{"\n"}Opening balance: {money(opening)}</p>
          <table>
            <thead><tr><th>Date</th><th>Transaction</th><th className="num">Amount</th><th className="num">Payment</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {rows.map((r) => <tr key={r._id}><td>{showDate(r.date)}</td><td>{r.text}</td><td className="num">{r.amount ? money(r.amount) : ""}</td><td className="num">{r.paid ? money(r.paid) : ""}</td><td className="num">{money(r.balance)}</td></tr>)}
              {!rows.length && <tr><td colSpan={5}>No transactions in this period.</td></tr>}
            </tbody>
          </table>
          <p><b>Balance due: {money(balance)}</b></p>
        </div>
      </div>
    </div>
  );
};

const Attachments = ({ customer, reload }) => {
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error("That file is larger than 10 MB"); return; }
    const body = new FormData();
    body.append("file", file);
    if (await act(api.post(`/customers/${customer._id}/documents`, body), "File uploaded")) reload();
  };
  return (
    <Menu right label="Attachments" button={<><LuPaperclip size={14} />{customer.documents?.length || ""}</>}>
      {() => <>
        {customer.documents?.map((d) => <button type="button" key={d._id} onClick={() => download(customer._id, d)}>{d.name}</button>)}
        {(customer.documents?.length || 0) < 3
          ? <label className="item">+ Upload file<input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => upload(e.target.files[0])} /></label>
          : <p>Maximum 3 files</p>}
      </>}
    </Menu>
  );
};

// The right-hand side of the customer page
const CustomerDetail = ({ id, version, onEdit, onDelete, onActive, onClose, onChanged }) => {
  const [tab, setTab] = useState(TABS[0]);
  const { data, reload } = useLoad(`/customers/${id}/overview`, { v: version });
  if (!data) return <div className="inv-detail"><Loader /></div>;
  const c = data.customer;
  const changed = () => { reload(); onChanged(); };
  return (
    <div className="inv-detail">
      <header>
        <h1>{c.name} {c.inactive && <Badge value="Inactive" />}</h1>
        <div className="inv-row">
          <button type="button" className="inv-btn" onClick={() => onEdit(c)}>Edit</button>
          <Attachments customer={c} reload={reload} />
          <Menu right className="inv-btn primary" button={<>New Transaction <LuChevronDown size={13} /></>}>
            {() => [["invoices/new", "Invoice"], ["quotes/new", "Quote"], ["challans/new", "Delivery Challan"], ["expenses", "Expense"]].map(([path, name]) => <Link key={path} className="item" to={`/invoiceuser/${path}?customer=${c._id}`}>{name}</Link>)}
          </Menu>
          <Menu right button={<>More <LuChevronDown size={13} /></>}>
            {(close) => <>
              <button type="button" onClick={async () => { close(); await onActive(c, !c.inactive); }}>{c.inactive ? "Mark as Active" : "Mark as Inactive"}</button>
              <button type="button" onClick={() => { close(); onDelete(c); }}>Delete</button>
            </>}
          </Menu>
          <button type="button" className="inv-icon" onClick={onClose} aria-label="Close"><LuX size={18} /></button>
        </div>
      </header>
      <div className="inv-tabs" role="tablist">{TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === "Overview" && <Overview data={data} onEdit={() => onEdit(c)} />}
      {tab === "Comments" && <Comments customer={c} reload={changed} />}
      {tab === "Transactions" && <Transactions data={data} />}
      {tab === "Mails" && <div className="inv-tabbody"><p>Sending email is not available yet, so there are no mails to show.</p></div>}
      {tab === "Statement" && <Statement customer={c} docs={data.docs} payments={data.payments} />}
    </div>
  );
};

export default CustomerDetail;
