import { useChanged } from "./guard";
import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LuPencil, LuTrash2 } from "react-icons/lu";
import { api, act, money, showDate, today, useLoad } from "./api";
import { Page, Field, Modal, Table, useSearch } from "./ui";

// Expenses and time entries share one screen; only the columns and form fields differ
const F = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
const billed = { label: "Status", render: (r) => (r.invoice ? <span className="inv-badge s-invoiced">Invoiced</span> : <span className="inv-badge">Unbilled</span>) };

const TYPES = {
  expenses: {
    title: "Expenses", one: "Expense", billable: true,
    fields: [F("date", "Date", "date", { required: true }), F("category", "Category", "text", { required: true }), F("amount", "Amount (₹)", "number", { required: true }), F("vendor", "Vendor"), F("customer", "Bill to customer", "customer"), F("notes", "Notes", "area", { wide: true })],
    columns: [["Date", (r) => showDate(r.date)], ["Category", (r) => r.category], ["Vendor", (r) => r.vendor], ["Customer", (r) => r.customer?.name], ["Amount", (r) => money(r.amount), true]],
  },
  time: {
    title: "Time Tracking", one: "Time entry", billable: true,
    fields: [F("date", "Date", "date", { required: true }), F("project", "Project", "text", { required: true }), F("task", "Task"), F("hours", "Hours", "number", { required: true }), F("rate", "Rate per hour (₹)", "number"), F("customer", "Customer", "customer")],
    columns: [["Date", (r) => showDate(r.date)], ["Project", (r) => r.project], ["Task", (r) => r.task], ["Customer", (r) => r.customer?.name], ["Hours", (r) => r.hours, true], ["Amount", (r) => money(r.hours * r.rate), true]],
  },
};

const RecordForm = ({ type, row, preset, onClose, onSaved }) => {
  const cfg = TYPES[type];
  const customers = useLoad("/customers").data || [];
  const [form, setForm] = useState(() => ({ ...(cfg.billable ? { date: today() } : {}), ...(!row && preset?.customer ? preset : {}), ...row, ...(row?.customer ? { customer: row.customer._id } : {}) }));
  const [saving, setSaving] = useState(false);
  const dirty = useChanged(form);
  const submit = async () => {
    setSaving(true);
    const saved = await act(row?._id ? api.put(`/${type}/${row._id}`, form) : api.post(`/${type}`, form), "Saved");
    setSaving(false);
    if (saved) { onSaved(saved); onClose(); }
  };
  const input = (f) => {
    const props = { value: form[f.key] ?? "", required: f.required, onChange: (e) => setForm({ ...form, [f.key]: e.target.value }) };
    if (f.type === "area") return <textarea rows={2} {...props} />;
    if (f.type === "customer") return <select {...props}><option value="">None</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>;
    return <input type={f.type} {...(f.type === "number" ? { min: 0, step: "any" } : {})} {...props} />;
  };
  return (
    <Modal dirty={dirty} title={`${row?._id ? "Edit" : "New"} ${cfg.one}`} onClose={onClose} onSubmit={submit} saving={saving}>
      {cfg.fields.map((f) => <Field key={f.key} label={f.label + (f.required ? " *" : "")} wide={f.wide}>{input(f)}</Field>)}
    </Modal>
  );
};

const Records = ({ type }) => {
  const cfg = TYPES[type];
  const navigate = useNavigate();
  const { data, reload } = useLoad(`/${type}`);
  const rows = useSearch(data);
  const [params] = useSearchParams();
  // "New Transaction > Expense" on a customer arrives here with ?customer=
  const asked = params.get("customer") || "";
  const [edit, setEdit] = useState(() => (asked ? {} : null));
  const [picked, setPicked] = useState([]);
  const remove = async (r) => {
    if (window.confirm(`Delete this ${cfg.one.toLowerCase()}?`) && (await act(api.del(`/${type}/${r._id}`), "Deleted"))) { setPicked([]); reload(); }
  };
  const bill = async () => {
    const doc = await act(api.post(`/bill/${type}`, { ids: picked }), "Draft invoice created");
    if (doc) navigate(`/invoiceuser/invoices/${doc._id}`);
  };
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const columns = [
    ...(cfg.billable ? [{ label: "", render: (r) => !r.invoice && r.customer && <input type="checkbox" checked={picked.includes(r._id)} onChange={() => toggle(r._id)} aria-label="Select" /> }] : []),
    ...cfg.columns.map(([label, render, num]) => ({ label, render, num })),
    ...(cfg.billable ? [billed] : []),
    {
      label: " ", num: true,
      render: (r) => !r.invoice && (
        <span className="inv-row end">
          <button type="button" className="inv-icon" onClick={() => setEdit(r)} aria-label="Edit"><LuPencil size={14} /></button>
          <button type="button" className="inv-icon danger" onClick={() => remove(r)} aria-label="Delete"><LuTrash2 size={14} /></button>
        </span>
      ),
    },
  ];
  return (
    <Page title={cfg.title} actions={<>
      {picked.length > 0 && <button type="button" className="inv-btn" onClick={bill}>Create invoice ({picked.length})</button>}
      <button type="button" className="inv-btn primary" onClick={() => setEdit({})}>+ New</button>
    </>}>
      <Table columns={columns} rows={rows} />
      {edit && <RecordForm type={type} row={edit._id ? edit : null} preset={{ customer: asked }} onClose={() => setEdit(null)} onSaved={reload} />}
    </Page>
  );
};

export default Records;
