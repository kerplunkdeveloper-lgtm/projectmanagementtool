import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiSearch } from "react-icons/fi";
import { LuWallet } from "react-icons/lu";
import { inputCls, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, useDebounced } from "./invoiceApi";
import { InvoicePage, selectCls, Pager } from "./InvoiceUi";

const Payments = () => {
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const { data, loading } = useLoad(() => invoiceApi.payments({ search: q, mode, from, to, page }), [q, mode, from, to, page]);
  const { data: meta } = useLoad(() => invoiceApi.meta(), []);
  const rows = data?.data || [];

  return (
    <InvoicePage title="Payments received" subtitle={data ? `Total in this view: ${money(data.totalAmount)}` : "Receipts for every payment"} icon={LuWallet}>
      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search receipt, invoice, customer or reference" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <select className={`${selectCls} !w-44`} value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }}><option value="">All modes</option>{(meta?.data?.modes || []).map((m) => <option key={m}>{m}</option>)}</select>
        <input type="date" aria-label="From date" className={`${inputCls} !w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label="To date" className={`${inputCls} !w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No payments recorded yet. Open an issued invoice and choose Record payment."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Receipt #</th><th className={th}>Invoice</th><th className={th}>Customer</th><th className={th}>Mode</th><th className={th}>Reference</th><th className={`${th} text-right`}>Amount</th></tr></thead><tbody>
          {rows.map((p) => (
            <tr key={p._id}>
              <td className={td}>{fmtDate(p.date)}</td><td className={`${td} font-semibold`}>{p.receiptNumber}</td>
              <td className={td}><Link className="text-emerald-700 dark:text-emerald-300 font-semibold" to={`/invoiceuser/invoices/${p.invoice}`}>{p.invoiceNumber}</Link></td>
              <td className={td}>{p.customerName}</td><td className={td}>{p.mode}</td><td className={td}>{p.reference || "—"}</td>
              <td className={`${td} text-right tabular-nums font-semibold`}>{money(p.amount)}</td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />
    </InvoicePage>
  );
};

export default Payments;
