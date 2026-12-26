import { useChanged, useUnsaved } from "./guard";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { LuTrash2, LuCirclePlus, LuUpload, LuX, LuSearch, LuSettings, LuFileText, LuChevronUp, LuChevronDown, LuPencil } from "react-icons/lu";
import { api, act, money, today, useLoad } from "./api";
import { Modal } from "./ui";
import CustomerDrawer from "./CustomerDrawer";
import { KINDS, CHALLAN_TYPES } from "./kinds";
import NumberPrefs from "./NumberPrefs";
import { emailDoc } from "./share";
import Menu from "./Menu";
import Customize from "./Customize";

const BLANK = { item: "", name: "", description: "", qty: 1, rate: "", taxPct: 0 };
const TERMS = [[0, "Due on Receipt"], [15, "Net 15"], [30, "Net 30"], [45, "Net 45"], [60, "Net 60"]];
const plusDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); if (Number.isNaN(d.getTime())) return ""; d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// The term that matches the two dates, or "custom"
const termOf = (date, due) => { const hit = TERMS.find(([n]) => plusDays(date, n) === due); return hit ? String(hit[0]) : "custom"; };
const TAXES = [0, 0.25, 3, 5, 12, 18, 28, 40];
const lineAmount = (l) => (Number(l.qty) || 0) * (Number(l.rate) || 0);
const fromItem = (it, qty = 1) => ({ item: it._id, name: it.name, description: it.description, qty, rate: it.rate, taxPct: it.taxPct });

const Row = ({ label, required, hint, children }) => (
  <div className="inv-line">
    <span className={required ? "req" : ""}>{label}{required && "*"}</span>
    <div>{children}{hint && <small>{hint}</small>}</div>
  </div>
);

const BulkItems = ({ items, onClose, onAdd }) => {
  const [qty, setQty] = useState({});
  return (
    <Modal title="Add Items in Bulk" onClose={onClose} onSubmit={() => { onAdd(items.filter((i) => qty[i._id]).map((i) => fromItem(i, qty[i._id]))); onClose(); }}>
      {items.map((i) => (
        <label key={i._id} className="inv-pick">
          <input type="checkbox" checked={!!qty[i._id]} onChange={(e) => setQty({ ...qty, [i._id]: e.target.checked ? 1 : 0 })} />
          <span>{i.name}</span><span>{money(i.rate)}</span>
          <input type="number" min="0" step="any" aria-label={`Quantity of ${i.name}`} value={qty[i._id] || ""} onChange={(e) => setQty({ ...qty, [i._id]: e.target.value })} />
        </label>
      ))}
      {!items.length && <p>No items yet. Add them on the Items page.</p>}
    </Modal>
  );
};

const FindCustomer = ({ customers, onClose, onPick }) => {
  const [q, setQ] = useState("");
  const hits = customers.filter((c) => `${c.name} ${c.company} ${c.email} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30);
  return (
    <Modal title="Search Customer" onClose={onClose} onSubmit={() => { if (hits[0]) onPick(hits[0]._id); onClose(); }}>
      <div className="inv-field wide">
        <input autoFocus placeholder="Name, company, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        {hits.map((c) => <button type="button" key={c._id} className="inv-findrow" onClick={() => { onPick(c._id); onClose(); }}><b>{c.name}</b> <small>{c.company} {c.email}</small></button>)}
        {!hits.length && <p>No customer matches.</p>}
      </div>
    </Modal>
  );
};

// New / edit form of a quote, invoice or delivery challan
const Editor = ({ kind, doc }) => {
  const cfg = KINDS[kind];
  const navigate = useNavigate();
  const { settings } = useOutletContext();
  const s = settings.data.settings;
  const [params] = useSearchParams();
  const customers = useLoad("/customers");
  const items = (useLoad("/items").data || []).filter((i) => !i.inactive);
  const time = useLoad("/time").data || [];
  const earlier = useLoad(`/docs/${kind}`).data || [];
  const upcoming = useLoad(`/next-number/${kind}`);
  const manual = !!s.numbering?.[kind]?.manual;
  const nextNumber = manual ? "" : upcoming.data;
  const [numbering, setNumbering] = useState(false);
  const [editing, setEditing] = useState(false);
  const challan = kind === "challans";
  const [adding, setAdding] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState([]);
  const [finding, setFinding] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  // The simplified view is for invoices: it hides the fields that are rarely used
  const [simple, setSimple] = useState(() => kind === "invoices" && localStorage.getItem("invSimpleInvoice") !== "0");
  const [termsOpen, setTermsOpen] = useState(false);
  const toggleSimple = (on) => { setSimple(on); localStorage.setItem("invSimpleInvoice", on ? "1" : "0"); };
  const shows = (key) => s.prefs?.[key] !== false;
  const [f, setF] = useState(() => (doc
    ? { challanType: doc.challanType || "", customFields: doc.customFields || [], customer: doc.customer._id, number: doc.number, reference: doc.reference || "", date: doc.date, dueDate: doc.dueDate, salesperson: doc.salesperson || "", project: doc.project || "", subject: doc.subject || "", discountPct: doc.discountPct, adjustment: doc.adjustment || "", deductType: doc.deductType || "", deductRate: doc.deductRate || "", notes: doc.notes, terms: doc.terms, lines: doc.lines }
    : { challanType: "", customFields: [], customer: params.get("customer") || "", number: null, reference: "", date: today(), dueDate: "", salesperson: "", project: "", subject: "", discountPct: 0, adjustment: "", deductType: "", deductRate: "", notes: s.notes || "Looking forward for your business.", terms: s.terms, lines: [{ ...BLANK }] }));
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const changed = useChanged(f);
  const leave = useUnsaved(changed || files.length > 0);
  const bind = (key) => ({ value: f[key] ?? "", onChange: (e) => set({ [key]: e.target.value }) });
  const setLine = (i, patch) => set({ lines: f.lines.map((l, n) => (n === i ? { ...l, ...patch } : l)) });
  const pickName = (i, name) => {
    const it = items.find((x) => x.name === name);
    setLine(i, it ? { ...fromItem(it), qty: f.lines[i].qty } : { item: "", name });
  };
  // Choosing a customer applies their payment terms to the due date
  const pickCustomer = (id) => {
    const c = customers.data?.find((x) => x._id === id);
    set({ customer: id, project: "", ...(kind === "invoices" && c ? { dueDate: plusDays(f.date, c.paymentTerms || 0) } : {}) });
  };
  const changeDate = (date) => {
    const term = kind === "invoices" && f.dueDate ? termOf(f.date, f.dueDate) : "custom";
    set({ date, ...(term !== "custom" ? { dueDate: plusDays(date, Number(term)) } : {}) });
  };
  const custom = (label) => f.customFields.find((x) => x.label === label)?.value || "";
  const setCustom = (label, value) => set({ customFields: [...f.customFields.filter((x) => x.label !== label), { label, value }] });
  const customLabels = [...new Set([...(s.customFields || []), ...f.customFields.map((x) => x.label)])];
  const chosenCustomer = customers.data?.find((c) => c._id === f.customer);
  const addRows = (rows) => set({ lines: [...f.lines.filter((l) => l.name), ...rows] });

  // Shown while typing; the server works out the saved figures itself
  const sub = f.lines.reduce((a, l) => a + lineAmount(l), 0);
  const cut = 1 - (Number(f.discountPct) || 0) / 100;
  const tax = challan ? 0 : f.lines.reduce((a, l) => a + lineAmount(l) * cut * ((Number(l.taxPct) || 0) / 100), 0);
  const adjustment = Number(f.adjustment) || 0;
  const deduct = f.deductType ? ((f.deductType === "TDS" ? sub * cut : sub * cut + tax) * (Number(f.deductRate) || 0)) / 100 : 0;
  const total = sub * cut + tax + adjustment + (f.deductType === "TDS" ? -deduct : deduct);

  const projects = [...new Set(time.filter((t) => t.customer?._id === f.customer).map((t) => t.project))];
  const people = [...new Set(earlier.map((d) => d.salesperson).filter(Boolean))];
  const slots = 3 - (doc?.attachments?.length || 0);
  const pickFiles = (list) => {
    const next = [...files, ...Array.from(list)];
    if (next.some((x) => x.size > 10 * 1024 * 1024)) { toast.error("Each file must be 10 MB or smaller"); return; }
    if (next.length > slots) { toast.error("You can upload a maximum of 3 files"); return; }
    setFiles(next);
  };

  const save = async (send, markSent) => {
    if (!f.customer) { toast.error("Choose a customer"); return; }
    if (!f.lines.some((l) => l.name.trim())) { toast.error("Add at least one item"); return; }
    if (challan && !f.challanType) { toast.error("Choose the challan type"); return; }
    if (manual && !doc && !f.number?.trim()) { toast.error(`Enter the ${cfg.one.toLowerCase()} number`); return; }
    setSaving(true);
    const saved = await act(doc ? api.put(`/docs/${kind}/${doc._id}`, f) : api.post(`/docs/${kind}`, { ...f, number: f.number || "" }), "Saved");
    if (saved) {
      // The document exists now, so a failed upload is reported but does not keep the form open (that would create it twice)
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        await act(api.post(`/docs/${kind}/${saved._id}/documents`, body));
      }
      // Stays a draft until the person has really sent it and marks it as sent
      if (markSent) await act(api.post(`/docs/${kind}/${saved._id}/status`, { status: kind === "challans" ? "Open" : "Sent" }), "Marked as sent");
      if (send) emailDoc(kind, { ...saved, customer: customers.data?.find((c) => c._id === f.customer) }, s.businessName);
      navigate(`/invoiceuser/${kind}/${saved._id}`);
    }
    setSaving(false);
  };

  return (
    <>
    <form className="inv-docform" onSubmit={(e) => { e.preventDefault(); save(false); }}>
      <div className="inv-formhead">
        <LuFileText size={22} />
        <h1>{doc ? `Edit ${doc.number}` : `New ${cfg.one}`}</h1>
        {kind === "invoices" && <label className="sep">Use Simplified View <input type="checkbox" className="inv-switch" checked={simple} onChange={(e) => toggleSimple(e.target.checked)} /></label>}
        <button type="button" className="inv-link right" onClick={() => setCustomizing(true)}><LuSettings size={13} /> Customize {cfg.one.toLowerCase()}</button>
      </div>
      <div className="body">
        <div className="zone soft">
          <Row label="Customer Name" required>
            <div className="inv-field-join">
              <select value={f.customer} onChange={(e) => pickCustomer(e.target.value)}>
                <option value="">Select or add a customer</option>
                {customers.data?.filter((c) => !c.inactive || c._id === f.customer).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
              <button type="button" onClick={() => setFinding(true)} aria-label="Search customer"><LuSearch size={15} /></button>
            </div>
            <button type="button" className="inv-link" onClick={() => setAdding(true)}>+ New customer</button>
          </Row>
          {chosenCustomer && (
            <div className="inv-addresses">
              {[["Billing Address", chosenCustomer.billing], ["Shipping Address", chosenCustomer.shipping]].map(([title, a = {}]) => (
                <div key={title}>
                  <span>{title} <button type="button" className="inv-icon" onClick={() => setEditing(true)} aria-label={`Edit ${title}`}><LuPencil size={12} /></button></span>
                  <address>{[a.attention, a.street1, a.street2, a.city, a.state, a.pincode, a.country].filter(Boolean).join("\n") || "—"}</address>
                </div>
              ))}
              <a className="inv-link" href={`/invoiceuser/customers/${chosenCustomer._id}`} target="_blank" rel="noreferrer">{chosenCustomer.name}'s details ›</a>
            </div>
          )}
        </div>

        <div className="zone">
          <Row label={cfg.number} required>
            <div className="inv-field-join number">
              <input maxLength={40} value={f.number ?? nextNumber ?? ""} onChange={(e) => set({ number: e.target.value })} disabled={!!doc} />
              {!doc && <button type="button" onClick={() => setNumbering(true)} aria-label="Number preferences"><LuSettings size={15} /></button>}
            </div>
          </Row>
          {!simple && <Row label={cfg.ref}><input maxLength={100} {...bind("reference")} /></Row>}
          <div className="dates">
            <Row label={cfg.date} required><input type="date" required value={f.date} onChange={(e) => changeDate(e.target.value)} /></Row>
            {kind === "invoices" && (
              <Row label="Terms">
                <select value={f.dueDate ? termOf(f.date, f.dueDate) : "custom"} onChange={(e) => e.target.value !== "custom" && set({ dueDate: plusDays(f.date, Number(e.target.value)) })}>
                  {TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  <option value="custom">Custom</option>
                </select>
              </Row>
            )}
            {cfg.due && <Row label={cfg.due}><input type="date" min={f.date} {...bind("dueDate")} /></Row>}
          </div>
          {challan && (
            <Row label="Challan Type" required>
              <select value={f.challanType} onChange={(e) => set({ challanType: e.target.value })}>
                <option value="">Choose a proper challan type.</option>
                {CHALLAN_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Row>
          )}
          {customLabels.map((label) => <Row key={label} label={label}><input maxLength={300} value={custom(label)} onChange={(e) => setCustom(label, e.target.value)} /></Row>)}
        </div>

        {!simple && !challan && (
          <div className="zone">
            <Row label="Salesperson">
              <input list="inv-people" maxLength={100} placeholder="Select or add salesperson" {...bind("salesperson")} />
              <datalist id="inv-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
            </Row>
            <Row label="Project Name" hint={f.customer ? "" : "Select a customer to associate a project."}>
              <input list="inv-projects" maxLength={100} disabled={!f.customer} placeholder="Select a project" {...bind("project")} />
              <datalist id="inv-projects">{projects.map((p) => <option key={p} value={p} />)}</datalist>
            </Row>
            <Row label="Subject"><textarea rows={1} maxLength={500} placeholder={`Let your customer know what this ${cfg.one} is for`} {...bind("subject")} /></Row>
          </div>
        )}

        <div className="zone">
          <div className="inv-itemtable">
            <h3>Item Table</h3>
            <div className="inv-scroll">
              <table className="inv-table lines">
                <thead><tr><th>Item details</th><th className="num">Quantity</th><th className="num">Rate</th>{!challan && <th>Tax (GST)</th>}<th className="num">Amount</th><th /></tr></thead>
                <tbody>
                  {f.lines.map((l, i) => (
                    <tr key={i}>
                      <td>
                        <input list="inv-items" placeholder="Type or click to select an item." value={l.name} onChange={(e) => pickName(i, e.target.value)} />
                        {l.name && <input placeholder="Description" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />}
                      </td>
                      {["qty", "rate"].map((k) => <td key={k}><input className="num" type="number" min="0" step="any" placeholder="0.00" value={l[k]} onChange={(e) => setLine(i, { [k]: e.target.value })} aria-label={k} /></td>)}
                      {!challan && <td>
                        <select value={l.taxPct} onChange={(e) => setLine(i, { taxPct: Number(e.target.value) })} aria-label="Tax">
                          {[...new Set([...TAXES, Number(l.taxPct) || 0])].map((t) => <option key={t} value={t}>{t ? `GST ${t}%` : "No tax"}</option>)}
                        </select>
                      </td>}
                      <td className="num"><b>{money(lineAmount(l))}</b></td>
                      <td>{f.lines.length > 1 && <button type="button" className="inv-icon danger" onClick={() => set({ lines: f.lines.filter((_, n) => n !== i) })} aria-label="Remove row"><LuTrash2 size={14} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <datalist id="inv-items">{items.map((i) => <option key={i._id} value={i.name} />)}</datalist>
            </div>
          </div>

          <div className="inv-under">
            <div>
              <div className="inv-row">
                <button type="button" className="inv-chip" onClick={() => set({ lines: [...f.lines, { ...BLANK }] })}><LuCirclePlus size={14} />Add New Row</button>
                <button type="button" className="inv-chip" onClick={() => setBulk(true)}><LuCirclePlus size={14} />Add Items in Bulk</button>
              </div>
              <label className="inv-field" style={{ marginTop: 28 }}><span>Customer Notes</span><textarea rows={3} {...bind("notes")} /><small>Will be displayed on the {cfg.one.toLowerCase()}</small></label>
              {simple && (
                <>
                  {termsOpen || f.terms
                    ? <label className="inv-field"><span>Terms &amp; Conditions</span><textarea rows={3} {...bind("terms")} /></label>
                    : <p><button type="button" className="inv-chip" onClick={() => setTermsOpen(true)}><LuCirclePlus size={14} />Add Terms and conditions</button></p>}
                  <p><button type="button" className="inv-chip" onClick={() => setCustomizing("Payments")}><LuCirclePlus size={14} />Add Payment Details</button></p>
                </>
              )}
            </div>
            <div>
            {simple && (
              <>
                <div className="inv-totalonly"><span>Total ( ₹ )</span><span>{money(total)}</span></div>
                <p className="inv-toright"><button type="button" className="inv-link" onClick={() => setSummaryOpen((o) => !o)}>{summaryOpen ? "Hide" : "Show"} Total Summary {summaryOpen ? <LuChevronUp size={13} /> : <LuChevronDown size={13} />}</button></p>
              </>
            )}
            {(!simple || summaryOpen) && <div className="inv-sumbox">
              <div><b>Sub Total</b><span /><b>{money(sub)}</b></div>
              {(shows("discount") || Number(f.discountPct) > 0) && <div><span>Discount</span><div className="inv-join"><input type="number" min="0" max="100" step="any" {...bind("discountPct")} aria-label="Discount percent" /><i>%</i></div><span>{money(sub * (1 - cut))}</span></div>}
              {(shows("adjustment") || adjustment !== 0) && <div><span>Adjustment</span><input type="number" step="any" {...bind("adjustment")} aria-label="Adjustment" /><span>{money(adjustment)}</span></div>}
              {!challan && (shows("tds") || f.deductType) && <div>
                <span>TDS / TCS</span>
                <div className="pair">
                  <select {...bind("deductType")} aria-label="TDS or TCS"><option value="">None</option><option>TDS</option><option>TCS</option></select>
                  <input type="number" min="0" max="100" step="any" placeholder="%" disabled={!f.deductType} {...bind("deductRate")} aria-label="TDS or TCS percent" />
                </div>
                <span>{f.deductType === "TDS" ? "- " : ""}{money(deduct)}</span>
              </div>}
              {!challan && <div><span>Tax (GST)</span><span /><span>{money(tax)}</span></div>}
              <div className="grand"><span>Total</span><span /><span>{money(total)}</span></div>
            </div>}
            </div>
          </div>
        </div>

        {!simple && <div className="zone soft">
          <div className="inv-under">
            <label className="inv-field"><span>Terms &amp; Conditions</span><textarea rows={4} placeholder="Enter the terms and conditions of your business to be displayed in your transaction" {...bind("terms")} /></label>
            <div>
              <span>Attach File(s) to {cfg.one}</span>
              <p><label className="inv-upload small"><LuUpload size={14} /> Upload File<input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} /></label></p>
              {files.map((x, i) => <div key={`${x.name}-${i}`} className="inv-file"><span>{x.name}</span><button type="button" className="inv-icon danger" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={`Remove ${x.name}`}><LuX size={14} /></button></div>)}
              <small>You can upload a maximum of 3 files, 10MB each{doc?.attachments?.length ? ` (${doc.attachments.length} already attached)` : ""}.</small>
            </div>
          </div>
        </div>}
      </div>
      <footer>
        <button type="submit" className="inv-btn" disabled={saving}>{saving ? "Saving…" : "Save as Draft"}</button>
        {!challan && <span className="inv-splitbtn">
          <button type="button" className="inv-btn primary" disabled={saving} onClick={() => save(true)}>Save and Send</button>
          <Menu className="inv-btn primary" label="More save options" button={<LuChevronUp size={13} />}>
            {(close) => <button type="button" onClick={() => { close(); save(false, true); }}>Save and Mark as {kind === "challans" ? "Open" : "Sent"}</button>}
          </Menu>
        </span>}
        <button type="button" className="inv-btn" onClick={() => leave(() => navigate(doc ? `/invoiceuser/${kind}/${doc._id}` : `/invoiceuser/${kind}`))}>Cancel</button>
      </footer>
    </form>
    {bulk && <BulkItems items={items} onClose={() => setBulk(false)} onAdd={addRows} />}
    {finding && <FindCustomer customers={(customers.data || []).filter((c) => !c.inactive)} onClose={() => setFinding(false)} onPick={pickCustomer} />}
    {customizing && <Customize cfg={cfg} kind={kind} settings={s} doc={{ ...f, number: f.number || nextNumber, customer: customers.data?.find((c) => c._id === f.customer) || {}, lines: f.lines.map((l) => ({ ...l, amount: lineAmount(l) })), subTotal: sub, discount: sub * (1 - cut), tax, adjustment, total, paid: 0 }} start={customizing === "Payments" ? "Payments" : "Preferences"} onClose={() => setCustomizing(false)} onSaved={settings.reload} />}
    {numbering && <NumberPrefs kind={kind} label={cfg.one.toLowerCase()} current={s.numbering?.[kind]} preview={upcoming.data || ""} onClose={() => setNumbering(false)} onSaved={() => { set({ number: null }); settings.reload(); upcoming.reload(); }} />}
    {editing && chosenCustomer && <CustomerDrawer row={chosenCustomer} onClose={() => setEditing(false)} onSaved={() => customers.reload()} />}
    {adding && <CustomerDrawer onClose={() => setAdding(false)} onSaved={(c) => { customers.reload(); set({ customer: c._id }); }} />}
    </>
  );
};

export default Editor;
