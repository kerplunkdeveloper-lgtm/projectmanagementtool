import React, { useState } from "react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Empty, Field, fmtDate, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, apiError } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton } from "./Skeleton";

// Consumables counted by quantity
const Stock = () => {
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const { data } = useCached("consumables", () => resourceApi.stock(), {}, { version });
  if (!data) return <TableSkeleton />;

  const show = (mode, item) => {
    setOpen({ mode, item });
    setForm(mode === "edit" ? { name: item?.name || "", unit: item?.unit || "Nos", location: item?.location || "", minimum: item?.minimum ?? 0, quantity: 0 } : { count: "", note: "" });
  };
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
  const field = (k, label, type = "text", required = false) => (
    <Field label={label} required={required}>
      <input className={inputCls} type={type} required={required} min={type === "number" ? "0" : undefined} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </Field>
  );
  const submit = (e) => {
    e.preventDefault();
    const { mode, item } = open;
    run(() => (mode === "edit" ? resourceApi.saveStock(item?._id, form) : resourceApi.adjustStock(item._id, { change: (mode === "add" ? 1 : -1) * Number(form.count), note: form.note })));
  };

  return (
    <div className="space-y-2">
      {data.canManage && <div className="flex justify-end"><PrimaryBtn className={btnCls} type="button" onClick={() => show("edit")}>+ Add item</PrimaryBtn></div>}
      {!data.data.length ? <Empty compact>No consumables recorded. Add cables, mouse, stationery and similar items.</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr>{["Item", "Office", "In stock", "Minimum", "Last change", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.data.map((s) => {
                const last = s.history[s.history.length - 1];
                return (
                  <tr key={s._id}>
                    <td className={td}><b>{s.name}</b></td>
                    <td className={td}>{s.location || "\u2014"}</td>
                    <td className={`${td} tabular-nums font-bold ${s.quantity <= s.minimum ? "text-rose-600" : ""}`}>{s.quantity} {s.unit}</td>
                    <td className={td}>{s.minimum}</td>
                    <td className={td}>{last ? `${last.change > 0 ? "+" : ""}${last.change} \u00b7 ${last.byName} \u00b7 ${fmtDate(last.at)}${last.note ? ` \u00b7 ${last.note}` : ""}` : "\u2014"}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {data.canManage && [["add", "Add"], ["issue", "Give out"], ["edit", "Edit"]].map(([m, label]) => <GhostBtn key={m} className={`${btnCls} mr-1`} type="button" onClick={() => show(m, s)}>{label}</GhostBtn>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Drawer open onClose={() => setOpen(null)} title={open.item?.name || "Add item"}>
          <form className="space-y-2" onSubmit={submit}>
            {open.mode === "edit" ? (
              <>
                {field("name", "Item name", "text", true)}
                {field("unit", "Unit")}
                {field("location", "Office location")}
                {!open.item && field("quantity", "Opening count", "number", true)}
                {field("minimum", "Alert when stock reaches", "number", true)}
              </>
            ) : (
              <>
                {field("count", open.mode === "add" ? "How many added" : "How many given out", "number", true)}
                {field("note", open.mode === "add" ? "Note" : "Given to / note")}
              </>
            )}
            <PrimaryBtn className={btnCls} type="submit" disabled={busy}>Save</PrimaryBtn>
          </form>
        </Drawer>
      )}
    </div>
  );
};

export default Stock;
