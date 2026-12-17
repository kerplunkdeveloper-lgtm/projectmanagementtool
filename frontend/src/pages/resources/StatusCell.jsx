import React, { useState } from "react";
import toast from "react-hot-toast";
import { Badge, Field, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi, apiError, STATUS_TONE } from "./resourceApi";

const OPTIONS = ["New", "Approved", "Ordered", "Delivered", "On Hold", "Rejected"];
const FROM_STATUS = { Submitted: "New", "Purchase Approved": "Approved", Ordered: "Ordered", Delivered: "Delivered", "On Hold": "On Hold", Rejected: "Rejected" };
// Background, text and border colour for each status (also used on the options inside the list)
const COLORS = {
  New: ["#e2e8f0", "#334155"], Approved: ["#bbf7d0", "#166534"], Ordered: ["#ddd6fe", "#5b21b6"],
  Delivered: ["#99f6e4", "#115e59"], "On Hold": ["#fde68a", "#92400e"], Rejected: ["#fecaca", "#991b1b"],
};
const colorOf = (s) => COLORS[s] || COLORS.New;
const iso = (d) => (d ? String(d).slice(0, 10) : "");

// Dropdown for managers. Approved and Ordered ask for the dates; On Hold and Rejected ask for a reason.
const StatusCell = ({ r, shown, onChanged }) => {
  const [pick, setPick] = useState(null);
  const [estimatedDate, setEstimatedDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!r.can.quick) return <Badge value={shown} tone={STATUS_TONE[r.status]} />;

  const current = FROM_STATUS[r.status] || shown;
  const send = async (status, extra = {}) => {
    setBusy(true);
    try {
      await resourceApi.step(r._id, "quick-update", { status, ...extra });
      toast.success(`${r.requestId} is now ${status}`);
      setPick(null);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const choose = (e) => {
    const status = e.target.value;
    if (status === current) return;
    if (["Approved", "Ordered", "On Hold", "Rejected"].includes(status)) {
      setEstimatedDate(iso(r.plannedPurchaseDate));
      setDeliveryDate(iso(r.expectedDeliveryDate));
      setReason("");
      setPick(status);
    } else send(status);
  };

  const dates = ["Approved", "Ordered"].includes(pick);
  const ready = dates ? estimatedDate && deliveryDate : reason.trim();

  return (
    <>
      <select aria-label={`Status of ${r.requestId}`} className={`${inputCls} !w-auto !py-1 font-semibold`} style={{ backgroundColor: colorOf(current)[0], color: colorOf(current)[1], borderColor: colorOf(current)[1] + "55" }} value={current} onChange={choose} disabled={busy}>
        {!OPTIONS.includes(current) && <option value={current}>{current}</option>}
        {OPTIONS.map((o) => <option key={o} value={o} style={{ backgroundColor: colorOf(o)[0], color: colorOf(o)[1] }}>{o}</option>)}
      </select>
      {pick && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => setPick(null)}>
          <div role="dialog" aria-label={`Set ${pick}`} className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161616] p-4 space-y-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{r.requestId} · {r.name} → {pick}</h3>
            {dates ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Estimated date" required><input type="date" className={inputCls} value={estimatedDate} onChange={(e) => setEstimatedDate(e.target.value)} /></Field>
                <Field label="Delivery date" required><input type="date" className={inputCls} value={deliveryDate} min={estimatedDate} onChange={(e) => setDeliveryDate(e.target.value)} /></Field>
              </div>
            ) : (
              <Field label="Reason" required><textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            )}
            <div className="flex justify-end gap-2">
              <GhostBtn className={btnCls} type="button" onClick={() => setPick(null)}>Cancel</GhostBtn>
              <PrimaryBtn className={btnCls} type="button" disabled={busy || !ready} onClick={() => send(pick, dates ? { estimatedDate, deliveryDate } : { reason })}>Save</PrimaryBtn>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StatusCell;
