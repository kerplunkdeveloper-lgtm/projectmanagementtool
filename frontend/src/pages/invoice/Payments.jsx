import React, { useState } from "react";
import { useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { LuPlus, LuEllipsis } from "react-icons/lu";
import { money, showDate, useLoad } from "./api";
import { PAYMENT_VIEWS } from "./kinds";
import { Badge, Loader, Table, useSearch } from "./ui";
import Menu from "./Menu";
import ViewTitle from "./ViewTitle";
import PaymentForm from "./PaymentForm";
import PaymentView from "./PaymentView";
import PaymentIntro from "./PaymentIntro";

const exportCsv = (rows) => {
  const cell = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [["Date", "Payment #", "Reference", "Customer", "Invoice#", "Mode", "Amount", "Unused Amount", "Status"], ...rows.map((p) => [p.date, p.number, p.reference, p.customer?.name, p.invoiceNumbers, p.mode, p.amount, p.unused, p.status])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "payments-received.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const List = () => {
  const navigate = useNavigate();
  const { data, reload } = useLoad("/payments");
  const searched = useSearch(data);
  const [favourite, setFavourite] = useState(() => localStorage.getItem("invPaymentView") || "all");
  const [viewKey, setViewKey] = useState(favourite);
  const current = PAYMENT_VIEWS[viewKey] ? viewKey : "all";
  const rows = searched?.filter(PAYMENT_VIEWS[current][1]);
  const add = () => navigate("/invoiceuser/payments/new");
  const star = (key) => { setFavourite(key); localStorage.setItem("invPaymentView", key); };

  return (
    <>
      <div className="inv-head">
        <ViewTitle views={PAYMENT_VIEWS} current={current} favourite={favourite} onPick={setViewKey} onStar={star} />
        <div className="inv-row">
          <button type="button" className="inv-btn primary" onClick={add}><LuPlus size={14} /> New</button>
          <Menu right label="More actions" button={<LuEllipsis size={15} />}>
            {(close) => <>
              <button type="button" onClick={() => { exportCsv(rows || []); close(); }}>Export CSV</button>
              <button type="button" onClick={() => { reload(); close(); }}>Refresh List</button>
            </>}
          </Menu>
        </div>
      </div>
      {!data ? <Loader /> : !data.length ? <PaymentIntro /> : (
        <div className="inv-body">
          <Table rows={rows} empty="No payments in this view." onRow={(p) => navigate(`/invoiceuser/payments/${p._id}`)} columns={[
            { label: "Date", render: (p) => showDate(p.date) }, { label: "Payment #", render: (p) => <span className="inv-blue">{p.number}</span> },
            { label: "Reference", render: (p) => p.reference || "-" }, { label: "Customer Name", render: (p) => p.customer?.name },
            { label: "Invoice#", render: (p) => p.invoiceNumbers || "-" }, { label: "Mode", render: (p) => p.mode },
            { label: "Amount", num: true, render: (p) => money(p.amount) }, { label: "Unused Amount", num: true, render: (p) => money(p.unused) },
            { label: "Status", render: (p) => <Badge value={p.status} /> },
          ]} />
        </div>
      )}
    </>
  );
};

// /payments, /payments/new, /payments/:id and /payments/:id/edit
const Payments = () => {
  const { id, mode } = useParams();
  const [params] = useSearchParams();
  const { settings } = useOutletContext();
  const editing = id && id !== "new" && mode === "edit";
  const existing = useLoad(id && id !== "new" ? `/payments/${id}` : "");

  if (!id) return <List />;
  if (!settings.data || (id !== "new" && !existing.data)) return <Loader />;
  if (id === "new") return <PaymentForm key={params.toString()} preset={{ customer: params.get("customer") || "", invoice: params.get("invoice") || "", amount: params.get("amount") || "" }} />;
  if (editing && existing.data.status === "Draft") return <PaymentForm key={id} payment={existing.data} />;
  return <PaymentView payment={existing.data} reload={existing.reload} />;
};

export default Payments;
