import React, { useState } from "react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Badge, Empty, Field, fmtDate, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton } from "./Skeleton";

const TONE = { Active: "green", Paused: "amber", Cancelled: "slate" };
const iso = (d) => (d ? String(d).slice(0, 10) : "");

const SubForm = ({ sub, people, busy, onSave }) => {
  const [v, setV] = useState(() => ({
    name: sub?.name || "", provider: sub?.provider || "", plan: sub?.plan || "", licences: sub?.licences || 1,
    amount: sub ? sub.amount / 100 : "", cycle: sub?.cycle || "Monthly", startDate: iso(sub?.startDate), nextRenewal: iso(sub?.nextRenewal),
    autoRenew: sub?.autoRenew ?? true, status: sub?.status || "Active", assignedTo: sub?.assignedTo || "", department: sub?.department || "",
    paymentOwner: sub?.paymentOwner || "", requestId: sub?.requestId || "",
  }));
  const input = (k, label, type = "text", required = false) => (
    <Field label={label} required={required}>
      <input className={inputCls} type={type} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "any" : undefined} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </Field>
  );
  const select = (k, label, options) => (
    <Field label={label}>
      <select className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
    </Field>
  );
  const persons = [["", "Not assigned"], ...people.map((p) => [p._id, p.name])];
  return (
    <form className="grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      {input("name", "Software name", "text", true)}
      {input("provider", "Provider")}
      {input("plan", "Plan")}
      {input("licences", "Number of licences", "number", true)}
      {input("amount", "Amount per cycle (₹)", "number", true)}
      {select("cycle", "Billing", [["Monthly", "Monthly"], ["Annual", "Annual"]])}
      {input("startDate", "Start date", "date")}
      {input("nextRenewal", "Next renewal date", "date", true)}
      {select("assignedTo", "Assigned employee", persons)}
      {input("department", "Or department")}
      {select("paymentOwner", "Payment owner", persons)}
      {select("status", "Status", [["Active", "Active"], ["Paused", "Paused"], ["Cancelled", "Cancelled"]])}
      {input("requestId", "Request ID (if raised as a request)")}
      <label className="flex items-center gap-2 text-xs self-end pb-2"><input type="checkbox" checked={v.autoRenew} onChange={(e) => setV({ ...v, autoRenew: e.target.checked })} />Auto-renews</label>
      <p className="col-span-2 text-[11px] text-slate-500">Set the next renewal after any payment already counted in the request. Never enter passwords or card details.</p>
      <div className="col-span-2"><PrimaryBtn className={btnCls} type="submit" disabled={busy}>Save</PrimaryBtn></div>
    </form>
  );
};

const RenewForm = ({ sub, busy, onSave }) => {
  const [v, setV] = useState({ amount: sub.amount / 100, date: iso(new Date().toISOString()), reference: "" });
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); onSave({ ...v, dueDate: sub.nextRenewal }); }}>
      <p className="text-xs text-slate-500">Renewal due {fmtDate(sub.nextRenewal)}.</p>
      <Field label="Amount paid (₹)" required><input className={inputCls} type="number" min="0" step="any" required value={v.amount} onChange={set("amount")} /></Field>
      <Field label="Paid on" required><input className={inputCls} type="date" required value={v.date} onChange={set("date")} /></Field>
      <Field label="Transaction reference"><input className={inputCls} value={v.reference} onChange={set("reference")} /></Field>
      <PrimaryBtn className={btnCls} type="submit" disabled={busy}>Record payment</PrimaryBtn>
    </form>
  );
};

const Subscriptions = () => {
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data } = useCached("subscriptions", () => resourceApi.subscriptions(), {}, { version });

  const run = async (call) => {
    setBusy(true);
    try {
      await call();
      toast.success("Saved");
      setOpen(null);
      setVersion((v) => v + 1);
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <TableSkeleton />;
  return (
    <div className="space-y-3">
      {data.canManage && <div className="flex justify-end"><PrimaryBtn className={btnCls} type="button" onClick={() => setOpen({ mode: "edit" })}>+ Add subscription</PrimaryBtn></div>}
      {data.data.length === 0 ? <Empty compact>No subscriptions recorded yet.</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr>{["Software", "Assigned to", "Licences", "Billing", "Amount", "Next renewal", "Payment owner", "Status", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.data.map((s) => (
                <tr key={s._id}>
                  <td className={td}>
                    <b>{s.name}</b><div className="text-[11px] text-slate-400">{[s.provider, s.plan].filter(Boolean).join(" · ")}</div>
                    {s.duplicate && <div className="text-[11px] text-amber-600">Possible duplicate</div>}
                    {s.unused && <div className="text-[11px] text-rose-600">Assigned person has left</div>}
                  </td>
                  <td className={td}>{s.assignedName || s.department || "—"}</td>
                  <td className={td}>{s.licences}</td>
                  <td className={td}>{s.cycle}{s.autoRenew ? " · auto" : ""}</td>
                  <td className={`${td} whitespace-nowrap`}>{money(s.amount)}</td>
                  <td className={`${td} whitespace-nowrap ${s.status === "Active" && new Date(s.nextRenewal) < new Date(new Date().toDateString()) ? "text-rose-600 font-semibold" : ""}`}>{fmtDate(s.nextRenewal)}</td>
                  <td className={td}>{s.paymentOwnerName || "—"}</td>
                  <td className={td}><Badge value={s.status} tone={TONE[s.status]} /></td>
                  <td className={`${td} whitespace-nowrap`}>
                    {data.canRenew && s.status === "Active" && <GhostBtn className={btnCls} type="button" onClick={() => setOpen({ mode: "renew", sub: s })}>Record payment</GhostBtn>}{" "}
                    {data.canManage && <GhostBtn className={btnCls} type="button" onClick={() => setOpen({ mode: "edit", sub: s })}>Edit</GhostBtn>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Drawer open onClose={() => setOpen(null)} title={open.sub?.name || "Add subscription"}>
          {open.mode === "renew"
            ? <RenewForm sub={open.sub} busy={busy} onSave={(v) => run(() => resourceApi.renewSubscription(open.sub._id, v))} />
            : <SubForm sub={open.sub} people={data.people} busy={busy} onSave={(v) => run(() => resourceApi.saveSubscription(open.sub?._id, v))} />}
        </Drawer>
      )}
    </div>
  );
};

export default Subscriptions;
