import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiPlus, FiSearch } from "react-icons/fi";
import { LuReceiptIndianRupee } from "react-icons/lu";
import { Segmented, inputCls, PrimaryBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, useDebounced } from "./invoiceApi";
import { InvoicePage, StatusBadge, Pager } from "./InvoiceUi";

const FILTERS = ["all", "Draft", "Unpaid", "Overdue", "Partially Paid", "Paid", "Void"].map((f) => [f, f === "all" ? "All" : f]);

const Invoices = () => {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const { data, loading } = useLoad(() => invoiceApi.invoices({ status, search: q, from, to, page }), [status, q, from, to, page]);
  const rows = data?.data || [];

  return (
    <InvoicePage title="Invoices" subtitle="Create, send and track every invoice" icon={LuReceiptIndianRupee} actions={<Link to="/invoiceuser/invoices/new"><PrimaryBtn type="button" className="inline-flex items-center gap-2"><FiPlus size={15} /> New invoice</PrimaryBtn></Link>}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented label="Status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search number, customer or PO" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <input type="date" aria-label="From date" className={`${inputCls} !w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label="To date" className={`${inputCls} !w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No invoices match. Try another filter, or create a new invoice."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Invoice #</th><th className={th}>Customer</th><th className={th}>Due</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Balance</th><th className={th}>Status</th></tr></thead><tbody>
          {rows.map((i) => (
            <tr key={i._id}>
              <td className={td}>{fmtDate(i.date)}</td>
              <td className={td}><Link className="font-semibold text-emerald-700 dark:text-emerald-300" to={`/invoiceuser/invoices/${i._id}`}>{i.number || "Draft"}</Link>{i.orderNumber && <div className="text-xs text-slate-400">PO {i.orderNumber}</div>}</td>
              <td className={td}>{i.customerName}</td>
              <td className={td}>{fmtDate(i.dueDate)}{i.pay.overdue && <div className="text-xs text-rose-600">{i.pay.daysOverdue} day(s) late</div>}</td>
              <td className={`${td} text-right tabular-nums`}>{money(i.totals.total)}</td>
              <td className={`${td} text-right tabular-nums font-semibold`}>{i.status === "Sent" ? money(i.pay.balance) : "—"}</td>
              <td className={td}><StatusBadge value={i.pay.displayStatus} /></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />
    </InvoicePage>
  );
};

export default Invoices;
