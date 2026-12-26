import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LuChevronDown, LuChevronRight, LuChevronLeft, LuFilter, LuCirclePlus, LuArrowUpDown } from "react-icons/lu";
import { money, showDate } from "./api";
import { Badge } from "./ui";
import Menu from "./Menu";

const PER_PAGE = 10;

// One collapsible block: status filter, sortable column, "New" and paging
const Section = ({ id, title, columns, rows, sortKey, empty, add, onRow }) => {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState("All");
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(0);
  const [counted, setCounted] = useState(false);
  const statuses = ["All", ...new Set(rows.map((r) => r.status))];
  const current = statuses.includes(status) ? status : "All";
  const list = rows
    .filter((r) => current === "All" || r.status === current)
    .sort((a, b) => String(a[sortKey] || "").localeCompare(String(b[sortKey] || "")) * (asc ? 1 : -1));
  const last = Math.max(0, Math.ceil(list.length / PER_PAGE) - 1);
  const at = Math.min(page, last);
  const shown = list.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE);
  const newButton = (className, children) => (add.to
    ? <Link className={className} to={add.to}>{children}</Link>
    : <button type="button" className={className} onClick={add.onClick}>{children}</button>);
  return (
    <section className="inv-section" id={id}>
      <header>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? <LuChevronDown size={14} /> : <LuChevronRight size={14} />}{title}</button>
        <span className="tools">
          {rows.length > 0 && (
            <Menu right className="inv-tool" button={<><LuFilter size={13} />Status: {current}<LuChevronDown size={12} /></>}>
              {(close) => statuses.map((s) => <button type="button" key={s} onClick={() => { setStatus(s); setPage(0); close(); }}>{s}</button>)}
            </Menu>
          )}
          {newButton("inv-tool", <><LuCirclePlus size={14} />New</>)}
        </span>
      </header>
      {open && (
        <>
          <div className="inv-scroll">
            <table className="inv-table">
              <thead>
                <tr>{columns.map((c) => (
                  <th key={c.label} className={c.num ? "num" : ""}>
                    {c.key === sortKey ? <button type="button" onClick={() => setAsc((a) => !a)}>{c.label} <LuArrowUpDown size={10} /></button> : c.label}
                  </th>
                ))}</tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._id} className={onRow ? "click" : ""} onClick={onRow ? () => onRow(r) : undefined}>
                    {columns.map((c) => <td key={c.label} className={c.num ? "num" : ""}>{c.render ? c.render(r) : r[c.key] || "-"}</td>)}
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={columns.length} className="none">{empty}{newButton("inv-link", "- Add New")}</td></tr>}
              </tbody>
            </table>
          </div>
          {list.length > 0 && (
            <div className="inv-pager">
              <span>Total Count: {counted ? list.length : <button type="button" className="inv-link" style={{ padding: 0 }} onClick={() => setCounted(true)}>View</button>}</span>
              <span>
                <button type="button" className="inv-icon" disabled={at === 0} onClick={() => setPage(at - 1)} aria-label="Previous page"><LuChevronLeft size={13} /></button>
                {at * PER_PAGE + 1} - {at * PER_PAGE + shown.length}
                <button type="button" className="inv-icon" disabled={at === last} onClick={() => setPage(at + 1)} aria-label="Next page"><LuChevronRight size={13} /></button>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
};

// Time entries grouped by project name
const projectsOf = (time) => {
  const map = new Map();
  time.forEach((t) => {
    const p = map.get(t.project) || { _id: t.project, name: t.project, rates: new Set(), hours: 0, open: 0 };
    p.rates.add(t.rate);
    p.hours += t.hours;
    if (!t.invoice) p.open += t.hours;
    map.set(t.project, p);
  });
  return [...map.values()].map((p) => ({ ...p, method: "Hourly Rate", rate: p.rates.size === 1 ? money([...p.rates][0]) : "Varies", status: p.open > 0 ? "Unbilled" : "Invoiced" }));
};

const statusCell = { key: "status", label: "Status", render: (r) => <Badge value={r.status} /> };
const amountCell = (key = "total") => ({ key, label: "Amount", num: true, render: (r) => money(r[key]) });
const numberCell = (label) => ({ key: "number", label, render: (r) => <span className="inv-blue">{r.number || "-"}</span> });
const dateCell = { key: "date", label: "Date", render: (r) => showDate(r.date) };

const Transactions = ({ data }) => {
  const navigate = useNavigate();
  const { customer, docs, payments, expenses, time } = data;
  const of = (kind) => docs.filter((d) => d.kind === kind).map((d) => ({ ...d, status: d.display }));
  const invoiceNumbers = new Map(of("invoices").map((d) => [d._id, d.number]));
  const open = (kind) => (r) => navigate(`/invoiceuser/${kind}/${r._id}`);
  const create = (path) => ({ to: `/invoiceuser/${path}?customer=${customer._id}` });

  const sections = [
    { id: "tx-invoices", title: "Invoices", sortKey: "date", rows: of("invoices"), onRow: open("invoices"), add: create("invoices/new"), empty: "There are no invoices",
      columns: [dateCell, numberCell("Invoice number"), { key: "reference", label: "Order number" }, amountCell(), { key: "balance", label: "Balance due", num: true, render: (r) => money(r.balance) }, statusCell] },
    { id: "tx-payments", title: "Customer Payments", sortKey: "date", add: create("payments/new"), empty: "No payments have been received or recorded yet.",
      rows: payments, onRow: open("payments"),
      columns: [dateCell, numberCell("Payment number"), { key: "reference", label: "Reference number" }, { key: "mode", label: "Payment mode" }, amountCell("amount"), { key: "unused", label: "Unused amount", num: true, render: (r) => money(r.unused) }, statusCell] },
    { id: "tx-quotes", title: "Quotes", sortKey: "date", rows: of("quotes"), onRow: open("quotes"), add: create("quotes/new"), empty: "There are no quotes",
      columns: [dateCell, numberCell("Quote#"), { key: "reference", label: "Reference number" }, amountCell(), statusCell] },
    { id: "tx-challans", title: "Delivery Challans", sortKey: "date", rows: of("challans"), onRow: open("challans"), add: create("challans/new"), empty: "There are no Delivery Challans",
      columns: [numberCell("Delivery challan#"), { key: "reference", label: "Reference number" }, dateCell, amountCell(), statusCell] },
    { id: "tx-expenses", title: "Expenses", sortKey: "date", add: create("expenses"), empty: "There are no expenses",
      rows: expenses.map((x) => ({ ...x, status: x.invoice ? "Invoiced" : "Unbilled" })),
      columns: [dateCell, { key: "category", label: "Expense category" }, { key: "invoice", label: "Invoice number", render: (r) => invoiceNumbers.get(r.invoice) || "-" }, amountCell("amount"), statusCell] },
    { id: "tx-projects", title: "Projects", sortKey: "name", rows: projectsOf(time), add: create("time"), empty: "There are no projects.",
      columns: [{ key: "name", label: "Project name" }, { key: "method", label: "Billing method" }, { key: "rate", label: "Rate", num: true }, { key: "hours", label: "Hours", num: true, render: (r) => r.hours }, statusCell] },
  ];

  return (
    <div className="inv-tabbody">
      <Menu className="inv-goto" button={<>Go to transactions <LuChevronDown size={14} /></>}>
        {(close) => sections.map((s) => <button type="button" key={s.id} onClick={() => { close(); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth" }); }}>{s.title}</button>)}
      </Menu>
      {sections.map((s) => <Section key={s.id} {...s} />)}
          </div>
  );
};

export default Transactions;
