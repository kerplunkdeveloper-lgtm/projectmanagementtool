import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiCheckCircle, FiCircle, FiX } from "react-icons/fi";
import { Card } from "../seo/seoUi";
import { invoiceApi, useLoad } from "./invoiceApi";

// "Getting started" on the dashboard: shows what is done and where to do the next thing
const SetupChecklist = ({ dashboard }) => {
  const [shut, setShut] = useState(() => localStorage.getItem("invSetupShut") === "1");
  // Closed for good: no data is fetched at all
  return shut ? null : <Checklist dashboard={dashboard} onShut={() => setShut(true)} />;
};

const Checklist = ({ dashboard, onShut }) => {
  const { data: st } = useLoad(() => invoiceApi.settings(), []);
  const { data: cu } = useLoad(() => invoiceApi.customers({ status: "Active", light: 1, limit: 1 }), []);
  const { data: it } = useLoad(() => invoiceApi.items({ status: "Active", limit: 1 }), []);
  const { data: ig } = useLoad(() => invoiceApi.integrations(), []);
  const s = st?.data;
  if (!s || !cu || !it || !ig) return null;
  const g = ig.data;
  const issued = (dashboard?.recentInvoices || []).some((i) => i.number);
  const steps = [
    ["Add your business details", "Name, GSTIN and state are needed before you can issue an invoice", "/invoiceuser/business-settings", !!(s.businessName && s.state)],
    ["Add bank / UPI details", "Printed on invoices so customers know where to pay", "/invoiceuser/business-settings", !!s.bank?.accountNumber || !!s.bank?.upi],
    ["Choose your invoice look", "Business Settings, then the Invoice template tab: colour, logo, layout", "/invoiceuser/business-settings", !!(s.template && (s.template.logo || s.template.style !== "classic" || (s.template.accent || "").toLowerCase() !== "#059669"))],
    ["Add your first customer", "Customers, then Add customer", "/invoiceuser/customers?new=1", (cu.data || []).length > 0],
    ["Add the items you sell", "Items, so they can be picked in one click", "/invoiceuser/items", (it.data || []).length > 0],
    ["Create and issue an invoice", "Invoices, then New invoice. Press Issue when it looks right", "/invoiceuser/invoices/new", issued],
    ["Connect email or online payments (optional)", "Business Settings, then Connections: send from your own email, accept Razorpay payments", "/invoiceuser/business-settings", !!(g.email.enabled || g.razorpay.enabled || g.whatsapp.enabled)],
  ];
  const done = steps.filter((x) => x[3]).length;
  const required = steps.slice(0, 6).every((x) => x[3]);
  if (required && done === steps.length) return null;
  return (
    <Card title="Getting started" subtitle={`${done} of ${steps.length} done`} action={<button type="button" onClick={() => { localStorage.setItem("invSetupShut", "1"); onShut(); }} className="p-1 rounded text-slate-500 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Hide getting started"><FiX size={15} /></button>}>
      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden mb-3"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ul className="grid md:grid-cols-2 gap-x-6 gap-y-1">
        {steps.map(([title, hint, to, ok]) => (
          <li key={title}>
            <Link to={to} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-black/[0.03] dark:hover:bg-white/5">
              {ok ? <FiCheckCircle className="mt-0.5 shrink-0 text-emerald-600" size={16} /> : <FiCircle className="mt-0.5 shrink-0 text-slate-400" size={16} />}
              <span><span className={`block text-sm font-semibold ${ok ? "line-through text-slate-400" : ""}`}>{title}</span><span className="block text-xs text-slate-500">{hint}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default SetupChecklist;
