import React from "react";
import { money, showDate, amountInWords } from "./api";

export const TEMPLATES = [["standard", "Standard"], ["spreadsheet", "Spreadsheet"], ["continental", "Continental"], ["compact", "Compact"]];
const TITLES = { quotes: "QUOTE", invoices: "INVOICE", challans: "DELIVERY CHALLAN" };

// The printed page of a quote, invoice or challan; also the live preview of the template
const DocSheet = ({ settings: s, doc, kind }) => {
  const c = doc.customer || {};
  const taxed = kind !== "challans";
  // Everything is shown unless it was switched off under Customize
  const show = (key) => s.prefs?.[key] !== false;
  const ship = c.shipping || {};
  const shipTo = !show("shipping") ? "" : [ship.attention, ship.street1, ship.street2, ship.city, ship.state, ship.pincode, ship.street1 || ship.city ? ship.country : ""].filter(Boolean).join("\n");
  return (
    <div className={`inv-sheet t-${s.template}`} style={{ background: s.colors.background, color: s.colors.font, "--label": s.colors.label }}>
      <div className="inv-sheet-head">
        <div>
          {s.logo ? <img src={s.logo} alt="" /> : <div className="inv-logo-box">{(s.businessName || "I")[0].toUpperCase()}</div>}
          <b>{s.businessName || "Your business name"}</b>
          <small>{[show("orgAddress") && s.address, show("orgState") && s.state, show("orgGstin") && s.gstin && `GSTIN ${s.gstin}`, show("orgEmail") && s.email, show("orgPhone") && s.phone].filter(Boolean).join("\n")}</small>
        </div>
        <div className="right"><h2>{TITLES[kind]}</h2><small># {doc.number}</small></div>
      </div>
      <div className="inv-sheet-meta">
        <div><em>Bill To</em><b>{c.name}</b><small>{[show("billCompany") && c.company, show("billAddress") && c.address, show("billState") && c.state, show("billGstin") && c.gstin && `GSTIN ${c.gstin}`].filter(Boolean).join("\n")}</small></div>
        {shipTo && <div><em>Ship To</em><small>{shipTo}</small></div>}
        <dl>
          {doc.customFields?.map((x) => <React.Fragment key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></React.Fragment>)}
          {doc.reference && <><dt>{kind === "invoices" ? "Order No." : "Reference"}</dt><dd>{doc.reference}</dd></>}
          {doc.challanType && <><dt>Challan Type</dt><dd>{doc.challanType}</dd></>}
          <dt>Date</dt><dd>{showDate(doc.date)}</dd>
          {doc.dueDate && <><dt>{kind === "quotes" ? "Valid Until" : "Due Date"}</dt><dd>{showDate(doc.dueDate)}</dd></>}
        </dl>
      </div>
      {doc.subject && <p><em>Subject</em>{doc.subject}</p>}
      <table>
        <thead><tr><th>#</th><th>Item &amp; Description</th><th className="num">Qty</th><th className="num">Rate</th>{taxed && <th className="num">Tax</th>}<th className="num">Amount</th></tr></thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i}><td>{i + 1}</td><td>{l.name}<small>{l.description}</small></td><td className="num">{l.qty}</td><td className="num">{money(l.rate)}</td>{taxed && <td className="num">{l.taxPct}%</td>}<td className="num">{money(l.amount)}</td></tr>
          ))}
        </tbody>
      </table>
      <dl className="inv-totals">
          <dt>Sub Total</dt><dd>{money(doc.subTotal)}</dd>
          {doc.discount > 0 && <><dt>Discount ({doc.discountPct}%)</dt><dd>- {money(doc.discount)}</dd></>}
          {doc.tax > 0 && (doc.interState
            ? <><dt>IGST</dt><dd>{money(doc.tax)}</dd></>
            : <><dt>CGST</dt><dd>{money(Math.floor(doc.tax * 50) / 100)}</dd><dt>SGST</dt><dd>{money(doc.tax - Math.floor(doc.tax * 50) / 100)}</dd></>)}
          {!!doc.adjustment && <><dt>Adjustment</dt><dd>{money(doc.adjustment)}</dd></>}
          {doc.deductAmount > 0 && <><dt>{doc.deductType} ({doc.deductRate}%)</dt><dd>{doc.deductType === "TDS" ? "- " : ""}{money(doc.deductAmount)}</dd></>}
          <dt className="grand">Total</dt><dd className="grand">{money(doc.total)}</dd>
          {doc.paid > 0 && <><dt>Paid</dt><dd>- {money(doc.paid)}</dd><dt className="grand">Balance Due</dt><dd className="grand">{money(doc.total - doc.paid)}</dd></>}
        </dl>
      <p className="words"><em>Total In Words</em><b>{amountInWords(doc.total)}</b></p>
      {doc.notes && <p><em>Notes</em>{doc.notes}</p>}
      {kind === "invoices" && (s.upiId || s.bankDetails) && <p><em>Payment details</em>{[s.upiId && `UPI: ${s.upiId}`, s.bankDetails].filter(Boolean).join("\n")}</p>}
      {doc.terms && <p><em>Terms &amp; Conditions</em>{doc.terms}</p>}
      <div className="sign">Authorized Signature</div>
    </div>
  );
};

export default DocSheet;
