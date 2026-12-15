import React, { useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import toast from "react-hot-toast";
import { Drawer } from "../seo/seoDrawer";
import { Badge, Empty, Field, fmtDate, cardCls, PrimaryBtn, GhostBtn, tableWrap } from "../seo/seoUi";
import { inputCls, btnCls, th, td } from "./resourceUi";
import { resourceApi, apiError, money } from "./resourceApi";
import { useCached } from "./useCached";
import { TableSkeleton, DetailSkeleton } from "./Skeleton";

const TONE = { Available: "green", Assigned: "blue", "In Storage": "slate", "Under Repair": "amber", Damaged: "red", Returned: "violet", Retired: "slate", Disposed: "slate" };
const iso = (d) => (d ? String(d).slice(0, 10) : "");

const DETAILS = [
  ["name", "Asset name", "text", true], ["brand", "Brand"], ["model", "Model"], ["serialNumber", "Serial number"],
  ["purchaseDate", "Purchase date", "date"], ["purchaseValue", "Purchase value (₹)", "number"], ["vendor", "Vendor"],
  ["invoiceRef", "Invoice reference"], ["warrantyExpiry", "Warranty expiry", "date"], ["location", "Office location"],
];

const DetailsForm = ({ asset, categories, conditions, busy, onSave }) => {
  const [v, setV] = useState(() => ({
    ...Object.fromEntries(DETAILS.map(([k, , type]) => [k, type === "date" ? iso(asset?.[k]) : asset?.[k] ?? ""])),
    purchaseValue: asset?.purchaseValue == null ? "" : asset.purchaseValue / 100,
    category: asset?.category || "", condition: asset?.condition || "Good",
  }));
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <form className="grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <Field label="Category *">
        <select className={inputCls} value={v.category} onChange={set("category")} required>
          <option value="">Select</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Condition">
        <select className={inputCls} value={v.condition} onChange={set("condition")}>{conditions.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      {DETAILS.map(([k, label, type = "text", required]) => (
        <Field key={k} label={required ? `${label} *` : label}>
          <input className={inputCls} type={type} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined} value={v[k]} onChange={set(k)} />
        </Field>
      ))}
      <div className="col-span-2"><PrimaryBtn className={btnCls} type="submit" disabled={busy}>{asset ? "Save details" : "Add asset"}</PrimaryBtn></div>
    </form>
  );
};

const Repair = ({ repair, manage, busy, onSave }) => {
  const [v, setV] = useState({ provider: repair.provider || "", estimatedCost: repair.estimatedCost == null ? "" : repair.estimatedCost / 100, expectedDate: iso(repair.expectedDate), actualCost: "", outcome: "" });
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <div className="rounded-lg border border-slate-200 dark:border-white/10 p-2 text-xs space-y-1.5">
      <p className="text-slate-800 dark:text-slate-100"><b>{repair.issue}</b> · {repair.priority} · {repair.reportedByName}, {fmtDate(repair.reportedAt)}</p>
      {repair.impact && <p className="text-slate-500">Impact: {repair.impact}</p>}
      {repair.completedAt ? <p className="text-emerald-600">Done {fmtDate(repair.completedAt)}: {repair.outcome} · {money(repair.actualCost)}</p> : manage && (
        <div className="grid grid-cols-2 gap-1.5">
          <input aria-label="Service provider" className={inputCls} placeholder="Service provider" value={v.provider} onChange={set("provider")} />
          <input aria-label="Estimated cost" className={inputCls} type="number" min="0" placeholder="Estimated cost (₹)" value={v.estimatedCost} onChange={set("estimatedCost")} />
          <input aria-label="Expected completion" title="Expected completion" className={inputCls} type="date" value={v.expectedDate} onChange={set("expectedDate")} />
          <input aria-label="Actual cost" className={inputCls} type="number" min="0" placeholder="Actual cost (₹)" value={v.actualCost} onChange={set("actualCost")} />
          <input aria-label="Outcome" className={`${inputCls} col-span-2`} placeholder="Outcome (to close the repair)" value={v.outcome} onChange={set("outcome")} />
          <div className="col-span-2 flex gap-2">
            <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => onSave({ ...v, repairId: repair._id })}>Save progress</GhostBtn>
            <PrimaryBtn className={btnCls} type="button" disabled={busy || !v.outcome.trim()} onClick={() => onSave({ ...v, repairId: repair._id, complete: true })}>Complete repair</PrimaryBtn>
          </div>
        </div>
      )}
    </div>
  );
};

// A printable label: scanning it opens this asset
const Label = ({ asset }) => {
  const url = `${window.location.origin}${window.location.pathname}?tab=assets&asset=${asset._id}`;
  const print = () => {
    const image = document.getElementById(`qr-${asset._id}`).toDataURL();
    const win = window.open("", "_blank");
    if (!win) return toast.error("Allow pop-ups to print the label");
    const doc = win.document;
    const img = doc.createElement("img");
    img.onload = () => win.print();
    const caption = doc.createElement("p");
    caption.textContent = `${asset.assetId} \u00b7 ${asset.name}`;
    doc.body.style.cssText = "font-family:sans-serif;text-align:center";
    doc.body.append(img, caption);
    img.src = image;
  };
  return (
    <div className="flex items-center gap-3">
      <QRCodeCanvas id={`qr-${asset._id}`} value={url} size={72} marginSize={2} />
      <GhostBtn className={btnCls} type="button" onClick={print}>Print QR label</GhostBtn>
    </div>
  );
};

const AssetDrawer = ({ id, list, categories, onClose, onChanged }) => {
  const { data: result, loading } = useCached(`asset-${id}`, () => resourceApi.asset(id), {}, { version: list.version });
  const [fresh, setFresh] = useState(null);
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [issue, setIssue] = useState("");
  const [editing, setEditing] = useState(false);
  const asset = fresh || (loading && !result ? null : result?.data);

  const run = async (call, message) => {
    setBusy(true);
    try {
      const r = await call();
      setFresh(r.data);
      setTo(""); setRemarks(""); setIssue(""); setEditing(false);
      toast.success(message);
      onChanged();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (!asset || asset._id !== id) return <Drawer open onClose={onClose} title="Asset"><DetailSkeleton /></Drawer>;
  const gone = ["Retired", "Disposed"].includes(asset.status);
  // The move control holds either a person's id or "status:<name>"
  const moveBody = to.startsWith("status:") ? { status: to.slice(7), remarks } : { userId: to, remarks };

  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={`${asset.assetId} · ${asset.name}`} subtitle={asset.assignedName ? `With ${asset.assignedName}` : "Not allocated"}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2"><Badge value={asset.status} tone={TONE[asset.status]} /><Badge value={asset.condition} tone="slate" /></div>
        <dl className="grid grid-cols-2 gap-2 text-xs">
          {[["Category", asset.category], ["Brand / model", [asset.brand, asset.model].filter(Boolean).join(" ")], ["Serial number", asset.serialNumber], ["Purchased", fmtDate(asset.purchaseDate)], ["Value", money(asset.purchaseValue)], ["Vendor", asset.vendor], ["Invoice", asset.invoiceRef], ["Warranty until", fmtDate(asset.warrantyExpiry)], ["Location", asset.location], ["Department", asset.department], ["Allocated on", fmtDate(asset.allocationDate)]].map(([k, v]) => (
            <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-slate-800 dark:text-slate-100">{v || "—"}</dd></div>
          ))}
        </dl>

        {asset.can.manage && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label asset={asset} />
            <div className="text-right">
              <p className="text-[11px] text-slate-500">{asset.lastVerifiedAt ? `Verified ${fmtDate(asset.lastVerifiedAt)} by ${asset.lastVerifiedBy}` : "Never physically verified"}</p>
              <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => run(async () => { await resourceApi.assetAction(id, "verify", {}); return resourceApi.asset(id); }, "Marked as verified")}>I have seen this asset</GhostBtn>
            </div>
          </div>
        )}

        {asset.can.acknowledge && <PrimaryBtn className={btnCls} type="button" disabled={busy} onClick={() => run(() => resourceApi.assetAction(id, "acknowledge", {}), "Acknowledged")}>I have received this asset</PrimaryBtn>}

        {asset.can.manage && !gone && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
            <h3 className="text-xs font-bold">Allocate, transfer or return</h3>
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Move to" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Choose</option>
                <optgroup label="Give to">{list.people.map((p) => <option key={p._id} value={p._id}>{p.name}{p.department ? ` (${p.department})` : ""}</option>)}</optgroup>
                <optgroup label="Mark as">{list.statuses.filter((s) => s !== "Assigned").map((s) => <option key={s} value={`status:${s}`}>{s}</option>)}</optgroup>
              </select>
              <input aria-label="Remarks" className={inputCls} placeholder="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <PrimaryBtn className={btnCls} type="button" disabled={busy || !to} onClick={() => run(() => resourceApi.assetAction(id, "move", moveBody), "Saved")}>Save</PrimaryBtn>
          </div>
        )}

        {asset.can.manage && (editing
          ? <DetailsForm asset={asset} categories={categories} conditions={list.conditions} busy={busy} onSave={(v) => run(() => resourceApi.updateAsset(id, v), "Saved")} />
          : <GhostBtn className={btnCls} type="button" onClick={() => setEditing(true)}>Edit details</GhostBtn>)}

        <div className="space-y-2">
          <h3 className="text-xs font-bold">Repairs</h3>
          {asset.repairs.map((r) => <Repair key={`${r._id}-${r.completedAt || ""}`} repair={r} manage={asset.can.manage} busy={busy} onSave={(v) => run(() => resourceApi.assetAction(id, "repair", v), "Repair saved")} />)}
          {asset.can.report && (
            <div className="flex gap-2">
              <input aria-label="Describe the issue" className={inputCls} placeholder="Describe a problem with this asset" value={issue} onChange={(e) => setIssue(e.target.value)} />
              <GhostBtn className={`${btnCls} whitespace-nowrap`} type="button" disabled={busy || !issue.trim()} onClick={() => run(() => resourceApi.assetAction(id, "issue", { issue }), "Issue reported")}>Report issue</GhostBtn>
            </div>
          )}
        </div>

        <div>
          <h3 className="text-xs font-bold mb-1">History</h3>
          {asset.history.map((h, i) => <p key={i} className="text-xs text-slate-600 dark:text-slate-300"><b>{h.action}</b> · {h.byName} · {fmtDate(h.at)}{h.remarks ? ` · ${h.remarks}` : ""}</p>)}
        </div>
      </div>
    </Drawer>
  );
};

const AssetRegister = ({ meta, openId, onOpen, onClose }) => {
  const [filters, setFilters] = useState({ search: "", status: "", category: "", page: 1 });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const set = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const { data, loading } = useCached("assets", () => resourceApi.assets(filters), filters, { version });
  const changed = () => setVersion((v) => v + 1);

  const add = async (values) => {
    setBusy(true);
    try {
      await resourceApi.createAsset(values);
      toast.success("Asset added");
      setAdding(false);
      changed();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className={`${cardCls} p-2 flex flex-wrap items-center gap-2`}>
        <input aria-label="Search assets" className={`${inputCls} !w-64`} placeholder="Search ID, name, serial, person" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
        <select aria-label="Status" className={`${inputCls} !w-auto`} value={filters.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All statuses</option>
          {(data?.statuses || []).map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Category" className={`${inputCls} !w-auto`} value={filters.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">All categories</option>
          {meta.categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        {data?.canManage && <PrimaryBtn className={`${btnCls} ml-auto`} type="button" onClick={() => setAdding(true)}>+ Add asset</PrimaryBtn>}
      </div>

      {!data ? <TableSkeleton /> : data.data.length === 0 ? <Empty compact>{meta.caps.seeAll ? "No assets in the register yet." : "No assets are allocated to you."}</Empty> : (
        <div aria-busy={loading} className={`${tableWrap} ${loading ? "opacity-60" : ""}`}>
          <table className="w-full">
            <thead><tr>{["Asset", "Category", "Serial", "Assigned to", "Location", "Condition", "Warranty", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.data.map((a) => (
                <tr key={a._id} className="cursor-pointer" onClick={() => onOpen(a._id)}>
                  <td className={td}><button type="button" className="font-semibold text-left">{a.name}</button><div className="text-[11px] text-emerald-600 font-semibold">{a.assetId}</div></td>
                  <td className={td}>{a.category}</td>
                  <td className={td}>{a.serialNumber || "—"}</td>
                  <td className={td}>{a.assignedName || "—"}{a.awaitingAcknowledgement && <div className="text-[11px] text-amber-600">Not yet acknowledged</div>}</td>
                  <td className={td}>{a.location || "—"}</td>
                  <td className={td}>{a.condition}</td>
                  <td className={`${td} ${a.warrantyExpiry && new Date(a.warrantyExpiry) < new Date() ? "text-rose-600" : ""}`}>{fmtDate(a.warrantyExpiry)}</td>
                  <td className={td}><Badge value={a.status} tone={TONE[a.status]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-slate-500">
          <GhostBtn className={btnCls} type="button" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })}>Previous</GhostBtn>
          Page {data.page} of {data.pages}
          <GhostBtn className={btnCls} type="button" disabled={filters.page >= data.pages} onClick={() => set({ page: filters.page + 1 })}>Next</GhostBtn>
        </div>
      )}

      {adding && (
        <Drawer open onClose={() => setAdding(false)} width="max-w-2xl" title="Add asset">
          <DetailsForm categories={meta.categories} conditions={data.conditions} busy={busy} onSave={add} />
        </Drawer>
      )}
      {openId && data && <AssetDrawer key={openId} id={openId} list={{ ...data, version }} categories={meta.categories} onClose={onClose} onChanged={changed} />}
    </div>
  );
};

export default AssetRegister;
