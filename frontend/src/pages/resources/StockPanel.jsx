import React, { useState } from "react";
import { PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi } from "./resourceApi";
import { useCached } from "./useCached";

// Admin helpers on a request: serve it from existing stock, or add a delivered purchase to the register
const Stock = ({ doc, busy, run }) => {
  const { data } = useCached("stock", () => resourceApi.assets({ available: 1, category: doc.category }), { category: doc.category });
  const single = (doc.approvedQuantity || doc.quantity) === 1;
  return (
    <section className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Check existing stock before buying</h3>
      {!data ? <p className="text-xs text-slate-400">Checking…</p> : data.data.length === 0 ? <p className="text-xs text-slate-500">Nothing free in this category.</p> : data.data.map((a) => (
        <div key={a._id} className="flex items-center gap-2 text-xs">
          <span className="flex-1"><b>{a.assetId}</b> {a.name} · {a.status} · {a.condition}</span>
          {single && a.status !== "Under Repair" && !a.assignedTo && (
            <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => run(() => resourceApi.step(doc._id, "allocate", { assetId: a._id }), "Allocated from stock")}>Allocate this</GhostBtn>
          )}
        </div>
      ))}
    </section>
  );
};

const Register = ({ doc, busy, run }) => {
  const [serials, setSerials] = useState(() => (doc.deliveries || []).map((d) => d.serialNumbers).filter(Boolean).join(", "));
  return (
    <section className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add to Asset Register</h3>
      <p className="text-xs text-slate-500">Creates {doc.approvedQuantity || doc.quantity} record(s) allocated to {doc.requesterName}. Skip this for consumables.</p>
      <input aria-label="Serial numbers" className={inputCls} placeholder="Serial numbers, separated by commas" value={serials} onChange={(e) => setSerials(e.target.value)} />
      <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={() => run(() => resourceApi.step(doc._id, "register-assets", { serialNumbers: serials }), "Added to the register")}>Add to register</PrimaryBtn>
    </section>
  );
};

const StockPanel = (props) => (
  <>
    {props.doc.can.stock && <Stock {...props} />}
    {props.doc.can.register && <Register {...props} />}
  </>
);

export default StockPanel;
