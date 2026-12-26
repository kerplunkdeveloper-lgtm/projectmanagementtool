import React, { useState } from "react";
import { useNavigate, useSearchParams, useOutletContext, useParams } from "react-router-dom";
import { LuChevronDown, LuPlus, LuEllipsis, LuSlidersHorizontal, LuSearch, LuPencil, LuX } from "react-icons/lu";
import { api, act, money, showDate, useLoad } from "./api";
import { Badge, useSearch, Loader } from "./ui";
import Menu from "./Menu";
import ViewTitle from "./ViewTitle";
import Docs from "./Docs";
import ChallanIntro from "./ChallanIntro";
import View from "./DocView";
import { KINDS, VIEWS } from "./kinds";

const COLUMNS = {
  challans: [
    ["reference", "Reference Number", (c) => c.reference],
    ["customer", "Customer Name", (c) => c.customer?.name],
    ["status", "Status", (c) => <Badge value={c.display} />],
    ["amount", "Amount", (c) => money(c.total), true],
  ],
  quotes: [
    ["reference", "Reference Number", (q) => q.reference],
    ["customer", "Customer Name", (q) => q.customer?.name],
    ["status", "Status", (q) => <Badge value={q.display} />],
    ["validity", "Valid Until", (q) => showDate(q.dueDate)],
    ["amount", "Amount", (q) => money(q.total), true],
  ],
  invoices: [
    ["reference", "Order Number", (i) => i.reference],
    ["customer", "Customer Name", (i) => i.customer?.name],
    ["status", "Status", (i) => <Badge value={i.display} />],
    ["due", "Due Date", (i) => showDate(i.dueDate)],
    ["amount", "Amount", (i) => money(i.total), true],
    ["balance", "Balance Due", (i) => money(i.balance), true],
  ],
};
const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

const exportCsv = (kind, rows) => {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps
  const cell = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [["Date", "Number", "Reference", "Customer", "Status", kind === "quotes" ? "Valid Until" : "Due Date", "Amount", "Balance"], ...rows.map((q) => [q.date, q.number, q.reference, q.customer?.name, q.display, q.dueDate, q.total, q.balance])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = `${kind}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// The right-hand side: the quote itself with its actions
const Detail = ({ kind, id, version, onChanged, onClone }) => {
  const navigate = useNavigate();
  const { settings } = useOutletContext();
  const { data, reload } = useLoad(`/docs/${kind}/${id}`, { v: version });
  if (!data || !settings.data) return <div className="inv-detail"><Loader /></div>;
  return (
    <div className="inv-detail">
      <View kind={kind} doc={data} reload={() => { reload(); onChanged(); }} onClone={onClone} onClose={() => navigate(`/invoiceuser/${kind}`)} />
    </div>
  );
};

const ListPage = ({ kind, id }) => {
  const views = VIEWS[kind];
  const allColumns = COLUMNS[kind];
  const one = KINDS[kind].one.toLowerCase();
  const storeKey = { quotes: "invQuote", invoices: "invInvoice", challans: "invChallan" }[kind];
  // A challan is "opened" where a quote or invoice is "sent"
  const issued = kind === "challans" ? "Open" : "Sent";
  const navigate = useNavigate();
  const { data, reload } = useLoad(`/docs/${kind}`);
  const searched = useSearch(data);
  const [favourite, setFavourite] = useState(() => stored(`${storeKey}View`, "all"));
  const [params] = useSearchParams();
  const [viewKey, setViewKey] = useState(() => params.get("view") || favourite);
  const [hidden, setHidden] = useState(() => stored(`${storeKey}Hidden`, []));
  const [picked, setPicked] = useState([]);
  const [version, setVersion] = useState(0);

  const current = views[viewKey] ? viewKey : "all";
  const rows = searched?.filter(views[current][1]);
  const chosen = (rows || []).filter((q) => picked.includes(q._id));
  const columns = allColumns.filter((c) => !hidden.includes(c[0]));
  const open = (docId) => navigate(`/invoiceuser/${kind}/${docId}`);
  const add = () => navigate(`/invoiceuser/${kind}/new`);
  const toggle = (quoteId) => setPicked((p) => (p.includes(quoteId) ? p.filter((x) => x !== quoteId) : [...p, quoteId]));
  const refresh = () => { reload(); setVersion((v) => v + 1); };
  const star = (key) => { setFavourite(key); localStorage.setItem(`${storeKey}View`, JSON.stringify(key)); };
  const toggleColumn = (key) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    localStorage.setItem(`${storeKey}Hidden`, JSON.stringify(next));
  };

  // Only drafts can be marked as sent or deleted; the others are left as they are
  const onDrafts = async (verb, run) => {
    const drafts = chosen.filter((q) => q.status === "Draft");
    if (!drafts.length) { window.alert(`Only draft ${kind} can be ${verb}.`); return; }
    const skipped = chosen.length - drafts.length;
    if (!window.confirm(`${drafts.length} draft ${one}(s) will be ${verb}.${skipped ? ` ${skipped} other(s) will be left as they are.` : ""} Continue?`)) return;
    let openGone = false;
    for (const q of drafts) if (await act(run(q))) openGone = openGone || q._id === id;
    setPicked([]);
    if (openGone && verb === "deleted") navigate(`/invoiceuser/${kind}`);
    refresh();
  };
  const markSent = () => onDrafts(`marked as ${issued.toLowerCase()}`, (q) => api.post(`/docs/${kind}/${q._id}/status`, { status: issued }));
  const remove = () => onDrafts("deleted", (q) => api.del(`/docs/${kind}/${q._id}`));
  const clone = async (q) => {
    const { challanType, reference, subject, salesperson, project, lines, discountPct, adjustment, deductType, deductRate, notes, terms, customFields } = q;
    const body = { customer: q.customer._id, challanType, reference, subject, salesperson, project, lines, discountPct, adjustment, deductType, deductRate, notes, terms, customFields };
    const saved = await act(api.post(`/docs/${kind}`, body), "Cloned as a draft");
    if (saved) { refresh(); open(saved._id); }
  };

  const title = <ViewTitle views={views} current={current} favourite={favourite} onPick={(key) => { setViewKey(key); setPicked([]); }} onStar={star} />;
  const actions = (compact) => (
    <div className="inv-row">
      {chosen.length > 0 && !compact && <>
        <button type="button" className="inv-btn" onClick={markSent}>Mark as {issued}</button>
        <button type="button" className="inv-btn danger" onClick={remove}>Delete ({chosen.length})</button>
      </>}
      <button type="button" className="inv-btn primary" onClick={add} aria-label={`New ${one}`}><LuPlus size={14} />{!compact && " New"}</button>
      <Menu right label="More actions" button={<LuEllipsis size={15} />}>
        {(close) => <>
          <button type="button" onClick={() => { exportCsv(kind, rows || []); close(); }}>Export CSV</button>
          <button type="button" onClick={() => { refresh(); close(); }}>Refresh List</button>
        </>}
      </Menu>
    </div>
  );

  if (id) {
    return (
      <div className="inv-split-view">
        <aside className="inv-rail">
          {chosen.length > 0 ? (
            <header className="inv-bulk">
              <input type="checkbox" aria-label="Select all" checked={chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((q) => q._id) : [])} />
              <Menu button={<>Bulk Actions <LuChevronDown size={13} /></>}>
                {(close) => <>
                  <button type="button" onClick={() => { close(); markSent(); }}>Mark as {issued}</button>
                  <button type="button" onClick={() => { close(); remove(); }}>Delete</button>
                </>}
              </Menu>
              <span className="count"><b>{chosen.length}</b> Selected</span>
              <button type="button" className="inv-icon danger" onClick={() => setPicked([])} aria-label="Clear selection"><LuX size={17} /></button>
            </header>
          ) : <header>{title}{actions(true)}</header>}
          {rows?.map((q) => (
            <div key={q._id} className={`entry${q._id === id ? " on" : ""}`} onClick={() => open(q._id)}>
              <input type="checkbox" checked={picked.includes(q._id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(q._id)} aria-label={`Select ${q.number}`} />
              <div>{q.customer?.name}<small>{q.number} · {showDate(q.date)}</small><small><Badge value={q.display} /></small></div>
              <b>{money(q.total)}</b>
            </div>
          ))}
        </aside>
        <Detail key={id} kind={kind} id={id} version={version} onChanged={reload} onClone={clone} />
      </div>
    );
  }

  // Nothing created yet: explain what a challan is for and how it moves
  if (kind === "challans" && data && !data.length) {
    return (
      <>
        <div className="inv-head">{title}{actions(false)}</div>
        <ChallanIntro onCreate={add} />
      </>
    );
  }

  return (
    <>
      <div className="inv-head">{title}{actions(false)}</div>
      <div className="inv-scroll">
        <table className="inv-table inv-list">
          <thead>
            <tr>
              <th className="tight">
                <Menu className="inv-icon" label="Choose columns" button={<LuSlidersHorizontal size={14} />}>
                  {() => allColumns.map(([key, label]) => <label key={key} className="item"><span>{label}</span><input type="checkbox" checked={!hidden.includes(key)} onChange={() => toggleColumn(key)} /></label>)}
                </Menu>
              </th>
              <th className="tight"><input type="checkbox" aria-label="Select all" checked={!!rows?.length && chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((q) => q._id) : [])} /></th>
              <th>Date</th>
              <th>{{ quotes: "Quote Number", invoices: "Invoice#", challans: "Delivery Challan#" }[kind]}</th>
              {columns.map(([key, label, , num]) => <th key={key} className={num ? "num" : ""}>{label}</th>)}
              <th className="tight"><button type="button" className="inv-icon" aria-label="Search" onClick={() => document.querySelector(".inv-search input")?.focus()}><LuSearch size={14} /></button></th>
            </tr>
          </thead>
          <tbody>
            {rows?.map((q) => (
              <tr key={q._id} className={`click${picked.includes(q._id) ? " on" : ""}`} onClick={() => open(q._id)}>
                <td />
                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={picked.includes(q._id)} onChange={() => toggle(q._id)} aria-label={`Select ${q.number}`} /></td>
                <td>{showDate(q.date)}</td>
                <td><span className="inv-blue">{q.number}</span></td>
                {columns.map(([key, , render, num]) => <td key={key} className={num ? "num" : ""}>{render(q)}</td>)}
                <td>
                  {q.status === "Draft" && (
                    <Menu right className="inv-roundbtn" label={`Actions for ${q.number}`} button={<LuChevronDown size={13} />}>
                      {(close) => <button type="button" onClick={() => { close(); navigate(`/invoiceuser/${kind}/${q._id}/edit`); }}><span><LuPencil size={13} /> Edit</span></button>}
                    </Menu>
                  )}
                </td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={columns.length + 5} className="inv-empty">{rows ? `There are no ${views[current][0].toLowerCase().replace("all ", "")}` : <Loader className="small" />}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
};

// New and edit use the shared document editor; everything else is the list / split view
const DocsPage = ({ kind }) => {
  const { id, mode } = useParams();
  if (id === "new" || mode === "edit") return <Docs key={id} kind={kind} />;
  return <ListPage kind={kind} id={id} />;
};

export default DocsPage;
