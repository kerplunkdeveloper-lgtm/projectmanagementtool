import React, { useState } from "react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Empty, Field, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton } from "./Skeleton";

const FIELDS = [["name", "Vendor name"], ["contactPerson", "Contact person"], ["phone", "Phone"], ["email", "Email"], ["category", "Product category"], ["gst", "GST number"], ["paymentTerms", "Payment terms"], ["address", "Address"], ["remarks", "Remarks"]];

const Vendors = () => {
  const [version, setVersion] = useState(0);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data } = useCached("vendors", () => resourceApi.vendors(), {}, { version });
  if (!data) return <TableSkeleton />;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await resourceApi.saveVendor(edit._id, edit);
      toast.success("Vendor saved");
      setEdit(null);
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {data.canManage && <div className="flex justify-end"><PrimaryBtn className={btnCls} type="button" onClick={() => setEdit({ name: "" })}>+ Add vendor</PrimaryBtn></div>}
      {!data.data.length ? <Empty compact>No vendors yet.</Empty> : (
        <div className={tableWrap}>
          <table className="w-full">
            <thead><tr>{["Vendor", "Contact", "GST", "Quotations", "Orders", "Ordered", "Paid", "Outstanding", "Late", ""].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.data.map((v) => (
                <tr key={v.nameKey}>
                  <td className={td}><b>{v.name}</b><div className="text-[10px] text-slate-400">{v.unsaved ? "Details not saved yet" : [v.category, v.active ? "" : "Inactive"].filter(Boolean).join(" \u00b7 ")}</div></td>
                  <td className={td}>{v.contactPerson || "\u2014"}<div className="text-[10px] text-slate-400">{[v.phone, v.email].filter(Boolean).join(" \u00b7 ")}</div></td>
                  <td className={td}>{v.gst || "\u2014"}</td>
                  <td className={td}>{v.stats?.quotations || 0}</td>
                  <td className={td}>{v.stats?.orders || 0}</td>
                  <td className={`${td} tabular-nums`}>{money(v.stats?.ordered || 0)}</td>
                  <td className={`${td} tabular-nums`}>{money(v.stats?.paid || 0)}</td>
                  <td className={`${td} tabular-nums`}>{money(v.stats?.due || 0)}</td>
                  <td className={`${td} ${v.stats?.late ? "text-rose-600 font-semibold" : ""}`}>{v.stats?.late || 0}</td>
                  <td className={td}>{data.canManage && <GhostBtn className={btnCls} type="button" onClick={() => setEdit(v)}>{v.unsaved ? "Add details" : "Edit"}</GhostBtn>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Drawer open onClose={() => setEdit(null)} title={edit._id ? edit.name : "Add vendor"}>
          <form className="grid grid-cols-2 gap-2" onSubmit={save}>
            {FIELDS.map(([k, label]) => (
              <Field key={k} label={label} required={k === "name"}>
                <input className={inputCls} required={k === "name"} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
              </Field>
            ))}
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Active</label>
            <p className="col-span-2 text-[11px] text-slate-500">Do not record bank passwords or card details.</p>
            <div className="col-span-2"><PrimaryBtn className={btnCls} type="submit" disabled={busy}>Save</PrimaryBtn></div>
          </form>
        </Drawer>
      )}
    </div>
  );
};

export default Vendors;
