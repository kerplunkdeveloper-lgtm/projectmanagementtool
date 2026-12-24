import React from "react";
import { Link } from "react-router-dom";
import { LuCircleHelp } from "react-icons/lu";
import { Card, tableWrap, th, td } from "../seo/seoUi";
import { InvoicePage } from "./InvoiceUi";

const MAP = [
  ["Make an invoice", "Sidebar: Sales > Invoices > New invoice (or top bar: + New)", "/invoiceuser/invoices/new", "Save as draft, then Issue. The number is given on issue."],
  ["Send an invoice", "Open the invoice > Share / Send", "/invoiceuser/invoices", "Link, email or WhatsApp. Email and WhatsApp need Connections set up."],
  ["Record a payment", "Open an issued invoice > Record payment", "/invoiceuser/invoices", "Or use an advance: Use advance. Online payments appear by themselves."],
  ["Take an advance", "Sales > Retainers > Record advance", "/invoiceuser/retainers", "Apply it to an invoice later, or refund it."],
  ["Send goods before billing", "Sales > Delivery challans > New challan", "/invoiceuser/challans", "Issue and print it. Convert to an invoice when you bill."],
  ["Send a price quote", "Sales > Quotes > New quote", "/invoiceuser/quotes", "Share the link: the customer can accept or decline online."],
  ["Give a refund or discount after billing", "Sales > Credit notes", "/invoiceuser/credit-notes", "Apply it to an invoice or refund it."],
  ["Bill every month automatically", "Sales > Recurring invoices", "/invoiceuser/recurring", "Choose draft or auto-issue."],
  ["Bill hours", "Time & costs > Projects, then Timesheet", "/invoiceuser/timesheet", "Select unbilled entries and Bill."],
  ["Recover an expense from a customer", "Time & costs > Expenses (mark Billable)", "/invoiceuser/expenses", "Select it and Bill to customer."],
  ["Change how the invoice looks", "Account > Business Settings > Invoice template", "/invoiceuser/business-settings", "Colour, logo, layout, upload a template file."],
  ["E-invoice (IRN) and e-way bill", "Open an issued invoice, scroll to the E-invoice and E-way cards", "/invoiceuser/invoices", "Check, download the JSON, upload on the government portal, save the number back."],
  ["Let customers see their invoices", "Customers: link icon on the row", "/invoiceuser/customers", "A private link, no password. Turn it off any time."],
  ["Set up email, WhatsApp, Razorpay", "Account > Business Settings > Connections", "/invoiceuser/business-settings", "Your own accounts. Secrets are stored encrypted."],
  ["Send payment reminders by themselves", "Account > Business Settings > Reminders", "/invoiceuser/business-settings", "Pick the days before and after the due date. Needs email or WhatsApp in Connections. Pause one invoice from its page."],
  ["Download an invoice as PDF", "Open an invoice, quote or credit note > Download PDF", "/invoiceuser/invoices", "Made on the server in your template colours. Also attached to emails and reminders."],
  ["Give your accountant or team a login", "Account > Business Settings > Team (owner only)", "/invoiceuser/business-settings", "Roles: Manager, Sales, Accountant, Viewer."],
  ["Prepare GSTR-1 and GSTR-3B", "Insights > GST returns", "/invoiceuser/gst", "Pick the month, fix the checks, download the JSON or Excel."],
  ["See reports and GST summary", "Insights > Reports", "/invoiceuser/reports", "Export CSV or Excel, or print."],
  ["Log out", "Top bar > Logout (also bottom of the sidebar)", "", ""],
];

const Help = () => (
  <InvoicePage title="Help & guide" subtitle="Where to find each feature" icon={LuCircleHelp}>
    <Card title="Normal order of work">
      <ol className="text-sm space-y-1.5 list-decimal pl-5">
        <li>Business Settings: name, GSTIN, state, bank, invoice look.</li>
        <li>Add customers and items.</li>
        <li>Create an invoice, check it, <b>Issue</b> it.</li>
        <li>Share it. Record payments (or let Razorpay do it).</li>
        <li>Check Dashboard and Reports.</li>
      </ol>
    </Card>
    <div className={tableWrap}>
      <table className="w-full"><thead><tr><th className={th}>I want to</th><th className={th}>Where</th><th className={th}>Good to know</th></tr></thead><tbody>
        {MAP.map(([want, where, to, note]) => (
          <tr key={want}><td className={`${td} font-semibold`}>{to ? <Link className="text-emerald-700 dark:text-emerald-300" to={to}>{want}</Link> : want}</td><td className={td}>{where}</td><td className={`${td} text-slate-500`}>{note}</td></tr>
        ))}
      </tbody></table>
    </div>
    <p className="text-xs text-slate-500">The yellow tips under each page title can be closed with the X. To see them again, clear this site's data in the browser.</p>
  </InvoicePage>
);

export default Help;
