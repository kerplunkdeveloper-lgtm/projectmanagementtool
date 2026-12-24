import React, { useState } from "react";
import { createPortal } from "react-dom";
import { FiX, FiInfo, FiChevronRight } from "react-icons/fi";
import { Badge } from "../seo/seoUi";
import { STATUS_TONE } from "./invoiceApi";

// "How this works" strip shown under each page title (closed for good with the X; Help page lists everything)
export const FLOWS = {
  "Customers": ["Add a customer with GST details", "Create invoices, quotes or challans for them", "Use the link icon on a row to share their portal"],
  "Items": ["Save what you sell once (name, HSN/SAC, rate, GST)", "Pick the item while creating any invoice or quote", "Inactive items stay in old documents"],
  "Quotes": ["Create a quote and mark it sent (or share the link)", "Customer accepts or declines", "Convert an accepted quote to an invoice"],
  "Invoices": ["Create a draft and check the tax split", "Issue it: the invoice number is given now", "Share by email, WhatsApp or link, then record the payment"],
  "Recurring invoices": ["Make a profile with customer, items and how often", "It creates a draft (or issues it) on every date", "Pause or end the profile any time"],
  "Retainers": ["Record the advance when money arrives early", "Open the advance and Apply it to an invoice", "Refund what is left, or void a mistaken entry"],
  "Delivery challans": ["Create a challan for goods leaving now", "Issue it, print it, mark Delivered or Returned", "Convert it to a draft invoice when you bill"],
  "Credit notes": ["Raise a credit note for a return or a discount", "Issue it, then apply it to an invoice or refund it", "Invoices show the credit as already applied"],
  "Payments received": ["Payments are recorded from an issued invoice (Record payment)", "Online payments appear here by themselves (Razorpay)", "Each payment gets a receipt number"],
  "Projects": ["Create a project for a customer (hourly, fixed or non-billable)", "Log hours in Timesheet", "Bill unbilled hours: a draft invoice is made for you"],
  "Timesheet": ["Pick the project and log your hours", "Billable hours stay Unbilled until you bill them", "Select entries and choose Bill to create a draft invoice"],
  "Expenses": ["Add each expense with its GST", "Mark an expense billable for a customer to recover it", "Select billable ones and Bill to customer"],
  "Reports": ["Choose a report on the left and set the dates", "Export to CSV or Excel, or print", "GST summary is an estimate to help with filing"],
  "GST returns": ["Pick the month (or quarter) and fix anything under Checks", "Download the GSTR-1 JSON and upload it in the GST portal or offline tool", "Use the GSTR-3B table to fill table 3.1 in your return"],
  "Business settings": ["Business: name, GSTIN, state, address (needed to issue)", "Template, Connections and Reminders: how documents look and go out", "Team: add staff logins with limited roles (owner only)"],
};
const FlowHint = ({ title }) => {
  const steps = FLOWS[title];
  const key = `invHint:${title}`;
  const [shut, setShut] = useState(() => localStorage.getItem(key) === "1");
  if (!steps || shut) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 dark:border-white/10 bg-emerald-50 dark:bg-emerald-500/10 px-3.5 py-2.5 text-[13px]" role="note">
      <FiInfo className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" size={15} />
      <ol className="flex-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-slate-700 dark:text-slate-200">
        {steps.map((t, i) => (<li key={t} className="inline-flex items-center gap-1.5"><b className="text-emerald-700 dark:text-emerald-300">{i + 1}.</b> {t}{i < steps.length - 1 && <FiChevronRight className="text-slate-400" size={13} />}</li>))}
      </ol>
      <button type="button" onClick={() => { localStorage.setItem(key, "1"); setShut(true); }} className="shrink-0 p-1 rounded text-slate-500 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Hide this tip"><FiX size={14} /></button>
    </div>
  );
};

// Page frame for the invoice workspace: a quiet title row (Zoho-style), then the content
export const InvoicePage = ({ title, subtitle, icon: Icon, actions, children }) => (
  <div className="p-3 sm:p-5 lg:p-7 space-y-5 max-w-[1440px] mx-auto">
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pb-1">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <span className="shrink-0 h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200 dark:ring-white/10 flex items-center justify-center">
            <Icon size={19} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold tracking-tight leading-tight text-slate-900 dark:text-white truncate">{title}</h1>
          {subtitle && <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
    <FlowHint title={title} />
    {children}
  </div>
);

export const StatusBadge = ({ value }) => <Badge value={value} tone={STATUS_TONE[value]} />;

// Small centred dialog for confirmations and one-field forms
export const Modal = ({ open, onClose, title, children, footer, width = "max-w-md" }) => {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className={`relative w-full ${width} rounded-2xl bg-white dark:bg-[#161616] border border-slate-200 dark:border-white/10 shadow-2xl`}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-white/10">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Close"><FiX size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/10 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};

export const selectCls = "w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] text-slate-800 dark:text-slate-100 shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500";

export const Pager = ({ page, pages, total, onPage }) =>
  pages > 1 ? (
    <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
      <span>{total} records</span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40">Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40">Next</button>
      </div>
    </div>
  ) : null;
