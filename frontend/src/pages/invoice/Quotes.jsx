import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiPlus, FiSearch } from "react-icons/fi";
import { LuFileText } from "react-icons/lu";
import { Segmented, inputCls, PrimaryBtn, Empty, fmtDate, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, money, useLoad, useDebounced } from "./invoiceApi";
import { InvoicePage, StatusBadge, Pager } from "./InvoiceUi";

const FILTERS = ["all", "Draft", "Sent", "Accepted", "Declined", "Expired", "Invoiced"].map((f) => [f, f === "all" ? "All" : f]);

const Quotes = () => {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const { data, loading } = useLoad(() => invoiceApi.quotes({ status, search: q, page }), [status, q, page]);
  const rows = data?.data || [];
  return (
    <InvoicePage title="Quotes" subtitle="Send an estimate, get it accepted, turn it into an invoice" icon={LuFileText} actions={<Link to="/invoiceuser/quotes/new"><PrimaryBtn type="button" className="inline-flex items-center gap-2"><FiPlus size={15} /> New quote</PrimaryBtn></Link>}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented label="Status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <div className="relative flex-1 min-w-[200px]"><FiSearch className="absolute left-3 top-3 text-slate-400" size={15} /><input className={`${inputCls} pl-9`} placeholder="Search number, customer or reference" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
      </div>
      {rows.length === 0 ? <Empty>{loading ? "Loading..." : "No quotes match. Create a quote to send a price to a customer."}</Empty> : (
        <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Quote #</th><th className={th}>Customer</th><th className={th}>Expires</th><th className={`${th} text-right`}>Amount</th><th className={th}>Status</th></tr></thead><tbody>
          {rows.map((x) => (
            <tr key={x._id}>
              <td className={td}>{fmtDate(x.date)}</td>
              <td className={td}><Link className="font-semibold text-emerald-700 dark:text-emerald-300" to={`/invoiceuser/quotes/${x._id}`}>{x.number || "Draft"}</Link>{x.referenceNumber && <div className="text-xs text-slate-400">Ref {x.referenceNumber}</div>}</td>
              <td className={td}>{x.customerName}</td>
              <td className={td}>{fmtDate(x.expiryDate)}</td>
              <td className={`${td} text-right tabular-nums`}>{money(x.totals.total)}</td>
              <td className={td}><StatusBadge value={x.displayStatus} /></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <Pager page={data?.page || 1} pages={data?.pages || 1} total={data?.total || 0} onPage={setPage} />
    </InvoicePage>
  );
};

export default Quotes;
