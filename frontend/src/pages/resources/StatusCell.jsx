import React, { useState } from "react";
import toast from "react-hot-toast";
import { Badge, Field, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { resourceApi, apiError, STATUS_TONE } from "./resourceApi";

const OPTIONS = ["New", "Approved", "Ordered", "Delivered", "On Hold", "Rejected"];
const FROM_STATUS = { Submitted: "New", "Purchase Approved": "Approved", Ordered: "Ordered", Delivered: "Delivered", "On Hold": "On Hold", Rejected: "Rejected" };
// Background, text and border colour for each status (also used on the options inside the list)
// [background, text, border]
const COLORS = {
  New: ["#dbeafe", "#1e40af", "#60a5fa"], Approved: ["#dcfce7", "#166534", "#4ade80"], Ordered: ["#ede9fe", "#5b21b6", "#a78bfa"],
  Delivered: ["#ccfbf1", "#115e59", "#2dd4bf"], "On Hold": ["#fef3c7", "#92400e", "#fbbf24"], Rejected: ["#fee2e2", "#991b1b", "#f87171"],
};
// Static class names so Tailwind picks them up; ! beats the base input colours
const CLS = {
  New: "!bg-blue-100 !text-blue-800 !border-blue-400",
  Approved: "!bg-green-100 !text-green-800 !border-green-500",
  Ordered: "!bg-violet-100 !text-violet-800 !border-violet-400",
  Delivered: "!bg-teal-100 !text-teal-800 !border-teal-400",
  "On Hold": "!bg-amber-100 !text-amber-800 !border-amber-400",
  Rejected: "!bg-red-100 !text-red-800 !border-red-400",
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
      <select aria-label={`Status of ${r.requestId}`} className={`${inputCls} !w-auto !py-1 !border-[1.5px] !shadow-none font-semibold ${CLS[current] || CLS.New}`} value={current} onChange={choose} disabled={busy}>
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
