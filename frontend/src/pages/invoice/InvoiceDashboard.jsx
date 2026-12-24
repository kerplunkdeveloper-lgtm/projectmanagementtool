import React from "react";
import { Link } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import { LuReceiptIndianRupee, LuWallet, LuTriangleAlert, LuClock } from "react-icons/lu";
import { StatCard, Card, Empty, fmtDate, PrimaryBtn, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad } from "./invoiceApi";
import { InvoicePage, StatusBadge } from "./InvoiceUi";
import SetupChecklist from "./SetupChecklist";

const InvoiceDashboard = () => {
  const { data, loading } = useLoad(() => invoiceApi.dashboard(), []);
  const d = data?.data;
  const max = d ? Math.max(1, ...d.months.map((m) => Math.max(m.invoiced, m.collected))) : 1;
  const agingMax = d ? Math.max(1, ...d.aging.map((a) => a.amount)) : 1;

  return (
    <InvoicePage
      title="Dashboard" subtitle="Receivables, collections and what needs follow-up" icon={LuReceiptIndianRupee}
      actions={<Link to="/invoiceuser/invoices/new"><PrimaryBtn type="button" className="inline-flex items-center gap-2"><FiPlus size={15} /> New invoice</PrimaryBtn></Link>}
    >
      {!d ? (
        <Empty compact>{loading ? "Loading..." : "Could not load the dashboard."}</Empty>
      ) : (
        <>
          <SetupChecklist dashboard={d} />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard compact label="Total receivables" value={money(d.receivables, 0)} icon={LuWallet} tone="blue" hint="Unpaid on issued invoices" />
            <StatCard compact label="Overdue" value={money(d.overdueAmount, 0)} icon={LuTriangleAlert} tone="rose" hint={`${d.overdueCount} invoice(s)`} />
            <StatCard compact label="Due in 7 days" value={money(d.dueSoon, 0)} icon={LuClock} tone="amber" hint={`${d.dueSoonCount} invoice(s)`} />
            <StatCard compact label="Collected this month" value={money(d.collectedThisMonth, 0)} icon={LuReceiptIndianRupee} tone="emerald" hint={`Invoiced ${money(d.invoicedThisMonth, 0)}`} />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card title="Invoiced vs collected" subtitle="Last 6 months">
              <div className="flex items-end gap-3 h-44">
                {d.months.map((m) => (
                  <div key={m.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div className="flex items-end gap-1 w-full h-full justify-center">
                      <div title={`Invoiced ${money(m.invoiced)}`} className="w-1/3 rounded-t bg-sky-400" style={{ height: `${(m.invoiced / max) * 100}%` }} />
                      <div title={`Collected ${money(m.collected)}`} className="w-1/3 rounded-t bg-emerald-500" style={{ height: `${(m.collected / max) * 100}%` }} />
                    </div>
                    <span className="text-[11px] text-slate-500">{m.label}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-4 text-xs text-slate-500"><span><i className="inline-block h-2 w-2 rounded-sm bg-sky-400 mr-1" />Invoiced</span><span><i className="inline-block h-2 w-2 rounded-sm bg-emerald-500 mr-1" />Collected</span></div>
            </Card>

            <Card title="Receivables aging" subtitle="Unpaid amount by how late it is">
              <div className="space-y-2.5">
                {d.aging.map((a, i) => (
                  <div key={a.label}>
                    <div className="flex justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">{a.label} <span className="text-slate-400">({a.count})</span></span><b className="tabular-nums">{money(a.amount, 0)}</b></div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden"><div className={`h-full rounded-full ${i === 0 ? "bg-sky-500" : i < 3 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${(a.amount / agingMax) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card title="Recent invoices" padded={false} action={<Link to="/invoiceuser/invoices" className="text-xs font-semibold text-emerald-600">View all</Link>}>
              {d.recentInvoices.length === 0 ? <div className="p-4"><Empty compact>No invoices yet. Create your first one.</Empty></div> : (
                <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Invoice</th><th className={th}>Customer</th><th className={`${th} text-right`}>Amount</th><th className={th}>Status</th></tr></thead><tbody>
                  {d.recentInvoices.map((i) => (
                    <tr key={i._id}><td className={td}><Link className="font-semibold text-emerald-700 dark:text-emerald-300" to={`/invoiceuser/invoices/${i._id}`}>{i.number || "Draft"}</Link></td><td className={td}>{i.customerName}</td><td className={`${td} text-right tabular-nums`}>{money(i.totals.total)}</td><td className={td}><StatusBadge value={i.pay.displayStatus} /></td></tr>
                  ))}
                </tbody></table></div>
              )}
            </Card>
            <Card title="Top outstanding customers" padded={false}>
              {d.topCustomers.length === 0 ? <div className="p-4"><Empty compact>Nothing is outstanding.</Empty></div> : (
                <div className={tableWrap}><table className="w-full"><tbody>
                  {d.topCustomers.map((c) => (
                    <tr key={c.customer}><td className={td}>{c.name}<div className="text-xs text-slate-400">{c.invoices} unpaid invoice(s)</div></td><td className={`${td} text-right font-bold tabular-nums`}>{money(c.outstanding)}</td></tr>
                  ))}
                </tbody></table></div>
              )}
            </Card>
          </div>
          <p className="text-xs text-slate-400">Last payments: {d.recentPayments.length ? d.recentPayments.map((p) => `${money(p.amount, 0)} from ${p.customerName} (${fmtDate(p.date)})`).join(" · ") : "none yet"}. {d.drafts} draft invoice(s), {d.customers} active customer(s).</p>
        </>
      )}
    </InvoicePage>
  );
};

export default InvoiceDashboard;
