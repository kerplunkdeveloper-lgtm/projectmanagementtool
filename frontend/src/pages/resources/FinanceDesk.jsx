import React, { useState } from "react";
import toast from "react-hot-toast";
import { cardCls, Empty, fmtDate, GhostBtn, tableWrap } from "../seo/seoUi";
import { th, td, btnCls } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton } from "./Skeleton";

const Table = ({ title, heads, rows, empty }) => (
  <section className="space-y-1.5">
    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h3>
    {!rows.length ? <Empty compact>{empty}</Empty> : (
      <div className={tableWrap}>
        <table className="w-full">
          <thead><tr>{heads.map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
    )}
  </section>
);

// Daily work of Accounts: what to pay, and which invoices need checking
const FinanceDesk = ({ version, onOpen, onChanged }) => {
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const { data: result } = useCached("finance", () => resourceApi.finance(), {}, { version: version * 1000 + saved });
  const data = result?.data;
  if (!data) return <TableSkeleton />;

  const verify = async (id) => {
    setBusy(true);
    try {
      await resourceApi.step(id, "verify-invoice", {});
      toast.success("Invoice verified");
      setSaved((n) => n + 1);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };
  const link = (r) => <button type="button" className="font-semibold text-emerald-600" onClick={() => onOpen(r.id)}>{r.requestId}</button>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {data.buckets.map((b, i) => (
          <div key={b.name} className={`${cardCls} px-3 py-2`}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{b.name}</p>
            <p className={`text-base font-extrabold tabular-nums ${i && b.amount ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>{money(b.amount)}</p>
          </div>
        ))}
      </div>
      <Table title="To pay" empty="Nothing is outstanding." heads={["Request", "Item", "Vendor", "Due", "Age", "Amount", ""]}
        rows={data.payables.map((p, i) => (
          <tr key={i}>
            <td className={td}>{link(p)}</td><td className={td}>{p.name}</td><td className={td}>{p.vendor || "\u2014"}</td>
            <td className={`${td} whitespace-nowrap`}>{fmtDate(p.date)}</td><td className={td}>{p.bucket}</td><td className={`${td} tabular-nums font-bold`}>{money(p.amount)}</td>
            <td className={td}>{data.canAct && <GhostBtn className={btnCls} type="button" onClick={() => onOpen(p.id)}>Record payment</GhostBtn>}</td>
          </tr>
        ))} />
      <Table title="Invoice checks" empty="Every invoice matches." heads={["Request", "Item", "Vendor", "Approved", "Invoice", "What to check", ""]}
        rows={data.checks.map((c) => (
          <tr key={c.id}>
            <td className={td}>{link(c)}</td><td className={td}>{c.name}</td><td className={td}>{c.vendor || "\u2014"}</td>
            <td className={`${td} tabular-nums`}>{money(c.approved)}</td><td className={`${td} tabular-nums`}>{money(c.invoice)}</td>
            <td className={td}>{c.issues.map((x) => <div key={x} className="text-amber-700 dark:text-amber-300">{x}</div>)}</td>
            <td className={td}>{data.canAct && c.canVerify && <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => verify(c.id)}>Mark verified</GhostBtn>}</td>
          </tr>
        ))} />
      <p className="text-[11px] text-slate-500">Payment register, vendor ledger, ageing and GST summary can be downloaded from the Reports tab.</p>
    </div>
  );
};

export default FinanceDesk;
