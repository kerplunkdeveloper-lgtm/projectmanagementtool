import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LuX, LuPencil, LuChevronDown } from "react-icons/lu";
import { money, showDate, useLoad } from "./api";
import { Badge, Table, Loader } from "./ui";
import Menu from "./Menu";

const TABS = ["Overview", "Transactions", "History"];
const KINDS = [["invoices", "Invoices"], ["quotes", "Quotes"], ["challans", "Delivery Challans"]];

// The right-hand side of the item page
const ItemDetail = ({ id, version, onEdit, onClone, onDelete, onActive, onClose }) => {
  const navigate = useNavigate();
  const [tab, setTab] = useState(TABS[0]);
  const [kind, setKind] = useState("invoices");
  const { data } = useLoad(`/items/${id}/overview`, { v: version });
  if (!data) return <div className="inv-detail"><Loader /></div>;
  const it = data.item;
  return (
    <div className="inv-detail">
      <header>
        <h1>{it.name} {it.inactive && <Badge value="Inactive" />}</h1>
        <div className="inv-row">
          <button type="button" className="inv-btn" onClick={() => onEdit(it)} aria-label="Edit"><LuPencil size={14} /></button>
          <Menu right button={<>More <LuChevronDown size={13} /></>}>
            {(close) => <>
              <button type="button" onClick={() => { close(); onClone(it); }}>Clone Item</button>
              <button type="button" onClick={() => { close(); onActive(it, !it.inactive); }}>{it.inactive ? "Mark as Active" : "Mark as Inactive"}</button>
              <button type="button" onClick={() => { close(); onDelete(it); }}>Delete</button>
            </>}
          </Menu>
          <button type="button" className="inv-icon" onClick={onClose} aria-label="Close"><LuX size={18} /></button>
        </div>
      </header>
      <div className="inv-tabs" role="tablist">{TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === "Overview" && (
        <div className="inv-tabbody">
          <dl className="inv-facts">
            <dt>Item Type</dt><dd>Sales Items ({it.itemType || "Service"})</dd>
            {it.unit && <><dt>Unit</dt><dd>{it.unit}</dd></>}
            {it.hsn && <><dt>HSN / SAC</dt><dd>{it.hsn}</dd></>}
            {it.taxPct > 0 && <><dt>GST</dt><dd>{it.taxPct}%</dd></>}
            <dt>Created Source</dt><dd>User</dd>
          </dl>
          <h2>Sales Information</h2>
          <dl className="inv-facts">
            <dt>Selling Price</dt><dd>{money(it.rate)}</dd>
            <dt>Description</dt><dd>{it.description || "—"}</dd>
          </dl>
        </div>
      )}

      {tab === "Transactions" && (
        <div className="inv-tabbody">
          <select style={{ width: "auto", marginBottom: 12 }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Transaction type">{KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
          <Table rows={data.docs.filter((d) => d.kind === kind)} empty="This item has not been used here yet." onRow={(d) => navigate(`/invoiceuser/${d.kind}/${d._id}`)} columns={[
            { label: "Date", render: (d) => showDate(d.date) }, { label: "Number", render: (d) => <b className="inv-blue">{d.number}</b> },
            { label: "Customer", render: (d) => d.customer?.name }, { label: "Status", render: (d) => <Badge value={d.display} /> },
            { label: "Quantity", num: true, render: (d) => d.qty }, { label: "Amount", num: true, render: (d) => money(d.amount) },
          ]} />
        </div>
      )}

      {tab === "History" && (
        <div className="inv-tabbody">
          <Table rows={[...(it.history || [])].reverse().map((h, i) => ({ ...h, _id: `${h.at}-${i}` }))} empty="No history yet." columns={[
            { label: "Date", render: (h) => new Date(h.at).toLocaleString("en-IN") }, { label: "Details", render: (h) => h.text },
          ]} />
        </div>
      )}
    </div>
  );
};

export default ItemDetail;
