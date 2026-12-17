import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { cardCls, PrimaryBtn, tableWrap } from "../seo/seoUi";
import { inputCls, th, td, btnCls } from "./resourceUi";
import { resourceApi, apiError } from "./resourceApi";
import { TableSkeleton } from "./Skeleton";

const rupees = (n) => (n === null || n === undefined ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n));
const thisMonth = () => new Date().toISOString().slice(0, 7);

// One fixed monthly amount for the whole company. Approved spending is counted against it.
const Budget = ({ version }) => {
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => resourceApi.budget({ month }).then((r) => { setData(r.data); }).catch((e) => toast.error(apiError(e))), [month]);
  useEffect(() => { load(); }, [load, version]);

  const save = async () => {
    setBusy(true);
    try {
      await resourceApi.saveBudget({ amount, month });
      toast.success("Monthly budget saved");
      setAmount("");
      await load();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const over = data && data.remaining !== null && data.remaining < 0;
  const tile = "rounded-lg border border-slate-200/80 dark:border-white/10 px-3 py-2";
  return (
    <div className="space-y-3">
      <div className={`${cardCls} p-2 flex flex-wrap items-center justify-between gap-2`}>
        <p className="text-[11px] text-slate-500">One monthly budget for the whole company. It repeats every month from the month you pick until you change it.</p>
        <input aria-label="Month" type="month" className={`${inputCls} !w-auto`} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      </div>
      {!data ? <TableSkeleton rows={4} /> : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className={tile}><p className="text-[11px] text-slate-500">Monthly budget</p><p className="text-xl font-extrabold tabular-nums">{rupees(data.budget)}</p></div>
            <div className={tile}><p className="text-[11px] text-slate-500">Spent / committed</p><p className="text-xl font-extrabold tabular-nums">{rupees(data.spent)}</p></div>
            <div className={tile}><p className="text-[11px] text-slate-500">Remaining</p><p className={`text-xl font-extrabold tabular-nums ${over ? "text-rose-600" : "text-emerald-600"}`}>{data.remaining === null ? "No budget set" : over ? `${rupees(-data.remaining)} over` : rupees(data.remaining)}</p></div>
          </div>
          {data.canEdit && (
            <div className={`${cardCls} p-2 flex flex-wrap items-center gap-2`}>
              <input aria-label="Monthly budget" type="number" min="0" className={`${inputCls} !w-40`} placeholder="Amount ₹" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <PrimaryBtn className={btnCls} type="button" disabled={busy || !amount} onClick={save}>Set monthly budget</PrimaryBtn>
            </div>
          )}
          {data.departments.length > 0 && (
            <div className={tableWrap}>
              <table className="w-full">
                <thead><tr>{["Department", "Spent / committed"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{data.departments.map((d) => <tr key={d.name}><td className={td}>{d.name}</td><td className={`${td} tabular-nums`}>{rupees(d.spent)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Budget;
