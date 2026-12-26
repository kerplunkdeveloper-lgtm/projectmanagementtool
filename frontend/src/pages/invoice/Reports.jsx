import React, { useState } from "react";
import { money, today, useLoad } from "./api";
import { Page, Table } from "./ui";

const NAMES = ["Sales by customer", "Sales by item", "Receivables aging", "Payments by mode", "Expenses by category"];
const csv = (name, rows) => {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps
  const cell = (v) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [["Name", "Amount"], ...rows.map((r) => [r.name, r.amount])].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const Reports = () => {
  const year = Number(today().slice(0, 4)) - (Number(today().slice(5, 7)) < 4 ? 1 : 0);
  const [range, setRange] = useState({ from: `${year}-04-01`, to: today() });
  const [name, setName] = useState(NAMES[0]);
  const data = useLoad("/reports", range).data;
  return (
    <Page title="Reports" actions={<>
      <select value={name} onChange={(e) => setName(e.target.value)} aria-label="Report">{NAMES.map((n) => <option key={n}>{n}</option>)}</select>
      {["from", "to"].map((k) => <input key={k} type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} aria-label={k} />)}
      <button type="button" className="inv-btn" disabled={!data?.[name].length} onClick={() => csv(name, data[name])}>Export CSV</button>
    </>}>
      {name === "Receivables aging" && <p className="inv-note">Aging shows what is unpaid today; the date range does not apply.</p>}
      <Table rows={data?.[name]} empty="No data for this period." columns={[{ label: "Name", render: (r) => r.name }, { label: "Amount", num: true, render: (r) => money(r.amount) }]} />
    </Page>
  );
};

export default Reports;
