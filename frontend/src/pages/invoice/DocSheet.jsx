import React from "react";
import { fmtDate } from "../seo/seoUi";
import { money, amountInWords } from "./invoiceApi";

// The printable page for invoices, quotes, credit notes and challans, also used by the customer portal.
// Everything about its look comes from the account's invoice template (style, colour, font, paper, notes, toggles).

export const TEMPLATE_DEFAULTS = {
  style: "classic", accent: "#059669", font: "sans", paper: "A4", title: "", logo: "", showLogo: true,
  headerNote: "", footerNote: "", showHsn: true, showBank: true, showSignature: true, showWords: true,
};
export const tpl = (t) => ({ ...TEMPLATE_DEFAULTS, ...(t || {}) });

export const STYLES = [
  { id: "classic", name: "Classic", hint: "Clean, accent title, light table" },
  { id: "modern", name: "Modern", hint: "Colour band and filled table header" },
  { id: "minimal", name: "Minimal", hint: "Thin lines, lots of white space" },
  { id: "bold", name: "Bold", hint: "Large coloured header" },
];
export const FONTS = [["sans", "Sans-serif"], ["serif", "Serif"], ["mono", "Monospace"]];
const FONT_STACK = {
  sans: "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', ui-serif, serif",
  mono: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
};

// Text colour that stays readable on the template colour
export const onColor = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? "#14210a" : "#ffffff";
};
// Accent used as TEXT on white: very light colours are darkened so the title is still readable
export const inkOn = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#047857";
  const n = parseInt(m[1], 16);
  const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  if (L < 0.3) return `#${m[1]}`;
  const k = 0.55;
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};

const addrLines = (a = {}) => [a.line1, a.line2, [a.city, a.pincode].filter(Boolean).join(" "), a.state].filter(Boolean);
const supplierLines = (s = {}) => [s.address, [s.city, s.pincode].filter(Boolean).join(" "), s.state].filter(Boolean);

// ---- adapters: every kind of document becomes the same plain shape ----
// doc: invoice | quote | credit note straight from the API. opts: { title, meta, footerRows, badge, amountLabel, pay, irn, eway }
export const fromDoc = (doc, opts = {}) => {
  const sup = doc.supplier || {};
  const ci = doc.customerInfo || {};
  return {
    title: opts.title, badge: opts.badge, number: doc.number || "DRAFT",
    business: { name: sup.businessName || "Your business", lines: supplierLines(sup), gstin: sup.gstin, pan: sup.pan, phone: sup.phone, email: sup.email },
    partyLabel: opts.partyLabel || "Bill to",
    party: { name: doc.customerName, lines: addrLines(ci.billing), gstin: ci.gstin }, shipTo: addrLines(ci.shipping).join(", "),
    meta: [...(opts.meta || []), ["Place of supply", doc.placeOfSupply || "—"]],
    lines: doc.lines || [], totals: doc.totals, taxSummary: doc.taxSummary, notes: doc.notes, terms: doc.terms,
    bank: sup.bank, signatory: sup.signatureName, footerRows: opts.footerRows || [], amountLabel: opts.amountLabel || "Total",
    words: opts.words != null ? opts.words : doc.totals?.total, supplyNote: doc.supplyKind === "none" && doc.supplyNote ? `${doc.supplyNote}${doc.gstTreatment === "Overseas" && sup.lutNumber ? `. LUT: ${sup.lutNumber}` : ""}` : "",
    irn: opts.irn || null, eway: opts.eway || null, template: opts.template, tplTitle: !!opts.tplTitle,
  };
};

// What the customer portal receives (no staff details, no ids of the account)
export const fromPublic = (v) => {
  const isQuote = v.kind === "quote";
  const meta = isQuote
    ? [["Quote date", fmtDate(v.date)], ["Valid until", fmtDate(v.expiryDate)], ["Reference", v.referenceNumber]]
    : [["Invoice date", fmtDate(v.date)], ["Due date", fmtDate(v.dueDate)], ["PO number", v.orderNumber]];
  const rows = [];
  if (!isQuote) {
    if (v.paid > 0) rows.push(["Paid", `- ${money(v.paid)}`]);
    if (v.credits > 0) rows.push(["Credits applied", `- ${money(v.credits)}`]);
    rows.push(["Balance due", money(v.balance)]);
  }
  const t = v.totals || {};
  return {
    title: isQuote ? "QUOTE" : (v.business?.gstin ? "TAX INVOICE" : "INVOICE"), number: v.number, badge: v.status === "Void" ? "VOID" : v.status === "Paid" ? "PAID" : "",
    business: { name: v.business?.name || "", lines: v.business?.address || [], gstin: v.business?.gstin, phone: v.business?.phone, email: v.business?.email },
    partyLabel: "Bill to", party: { name: v.customer?.name, lines: addrLines(v.customer?.billing), gstin: v.customer?.gstin }, shipTo: "",
    meta: [...meta, ["Place of supply", v.placeOfSupply || "—"]],
    lines: v.lines || [], totals: t, taxSummary: v.taxSummary, notes: v.notes, terms: v.terms,
    bank: v.bank, signatory: "", footerRows: rows, amountLabel: "Total", words: t.payable != null ? t.payable : t.total,
    supplyNote: "", irn: v.eInvoice || null, eway: null, template: v.template, tplTitle: !isQuote,
  };
};

const Th = ({ children, right, style, cls = "" }) => <th style={style} className={`px-2.5 py-2 font-semibold ${right ? "text-right" : "text-left"} ${cls}`}>{children}</th>;

const DocSheet = ({ d }) => {
  const T = tpl(d.template);
  const accent = /^#[0-9a-f]{6}$/i.test(T.accent) ? T.accent : TEMPLATE_DEFAULTS.accent;
  const ink = inkOn(accent);
  const on = onColor(accent);
  const t = d.totals || {};
  const style = T.style;
  const custom = (T.title || "").trim();
  const title = d.tplTitle && custom && !(custom.toUpperCase() === "TAX INVOICE" && !d.business.gstin) ? custom : d.title;
  const hasDisc = (t.discount || 0) + (t.lineDiscount || 0) > 0;
  const showHsn = T.showHsn && d.lines.some((l) => l.hsnSac);
  const bank = d.bank?.accountNumber ? d.bank : null;
  const page = T.paper === "Letter" ? "Letter" : "A4";

  const headFill = style === "modern" ? { background: accent, color: on } : style === "bold" ? { background: "#111827", color: "#fff" } : style === "minimal" ? { borderBottom: `1.5px solid ${accent}`, color: "#475569" } : { background: "#f1f5f9", borderBottom: `2px solid ${accent}`, color: "#334155" };
  const rowLine = style === "minimal" ? "1px solid #eef0f3" : "1px solid #e5e7eb";

  const logo = T.showLogo && T.logo ? <img src={T.logo} alt="" style={{ maxHeight: 54, maxWidth: 170, objectFit: "contain" }} /> : null;
  const biz = (
    <div>
      {logo && <div className="mb-2">{logo}</div>}
      <h2 className="text-lg font-bold leading-tight" style={style === "bold" ? { color: on } : undefined}>{d.business.name}</h2>
      <div className="text-[11px] leading-relaxed mt-1" style={{ color: style === "bold" ? on : "#475569", opacity: style === "bold" ? 0.9 : 1 }}>
        {d.business.lines.map((l) => <div key={l}>{l}</div>)}
        {d.business.gstin && <div>GSTIN: {d.business.gstin}</div>}{d.business.pan && <div>PAN: {d.business.pan}</div>}
        {d.business.phone && <div>{d.business.phone}</div>}{d.business.email && <div>{d.business.email}</div>}
      </div>
    </div>
  );
  const heading = (
    <div className="text-right">
      <h1 className={style === "minimal" ? "text-sm font-semibold uppercase" : "text-2xl font-extrabold uppercase"} style={{ letterSpacing: "0.08em", color: style === "bold" ? on : style === "minimal" ? "#64748b" : ink }}>{title}</h1>
      <div className="text-sm mt-1" style={{ color: style === "bold" ? on : undefined }}><b>{d.number}</b></div>
      {d.badge && <div className="font-bold" style={{ color: d.badge === "PAID" ? "#047857" : "#e11d48" }}>{d.badge}</div>}
    </div>
  );

  return (
    <>
      <style>{`@page { size: ${page}; margin: 10mm; } @media print { .doc-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <div id="invoice-print" className="doc-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm overflow-hidden mx-auto w-full" style={{ maxWidth: page === "Letter" ? 850 : 900, fontFamily: FONT_STACK[T.font] || FONT_STACK.sans }}>
        {style === "modern" && <div style={{ height: 10, background: accent }} />}
        {style === "bold" ? (
          <div className="flex flex-wrap justify-between gap-6 px-6 md:px-10 py-7" style={{ background: accent, color: on }}>{biz}{heading}</div>
        ) : (
          <div className="flex flex-wrap justify-between gap-6 px-6 md:px-10 pt-7" style={style === "minimal" ? { paddingTop: 36 } : undefined}>{biz}{heading}</div>
        )}
        {T.headerNote && <p className="px-6 md:px-10 pt-3 text-[11px] text-slate-500 whitespace-pre-line">{T.headerNote}</p>}

        <div className="px-6 md:px-10 pb-8 pt-5">
          <div className="grid sm:grid-cols-2 gap-6 text-sm">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{d.partyLabel}</p>
              <p className="font-bold">{d.party.name}</p>
              <div className="text-[11px] text-slate-600 leading-relaxed">{d.party.lines.map((l) => <div key={l}>{l}</div>)}{d.party.gstin && <div>GSTIN: {d.party.gstin}</div>}</div>
              {d.shipTo && <><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-2">Ship to</p><div className="text-[11px] text-slate-600">{d.shipTo}</div></>}
            </div>
            <div className="text-[11px] space-y-1 sm:text-right">{d.meta.filter(([, v]) => v).map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}</div>
          </div>

          <div className="overflow-x-auto mt-5">
            <table className="w-full text-[11px]" style={{ minWidth: 520 }}>
              <thead><tr style={headFill}><Th>#</Th><Th>Item</Th>{showHsn && <Th>HSN/SAC</Th>}<Th right>Qty</Th><Th right>Rate</Th>{hasDisc && <Th right>Disc.</Th>}<Th right>GST</Th><Th right>Amount</Th></tr></thead>
              <tbody>{d.lines.map((l, i) => (
                <tr key={i} style={{ borderBottom: rowLine }} className="align-top">
                  <td className="px-2.5 py-2">{i + 1}</td>
                  <td className="px-2.5 py-2"><b>{l.name}</b>{l.description && <div className="text-slate-500">{l.description}</div>}</td>
                  {showHsn && <td className="px-2.5 py-2">{l.hsnSac}</td>}
                  <td className="px-2.5 py-2 text-right">{l.quantity} {l.unit}</td>
                  <td className="px-2.5 py-2 text-right">{money(l.rate)}</td>
                  {hasDisc && <td className="px-2.5 py-2 text-right">{l.discount ? money(l.discount) : ""}</td>}
                  <td className="px-2.5 py-2 text-right">{l.taxRate}%</td>
                  <td className="px-2.5 py-2 text-right">{money(l.taxable)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          <div className="flex justify-end mt-4"><dl className="w-full sm:w-72 text-[13px] space-y-1">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(t.subTotal)}</dd></div>
            {t.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>- {money(t.discount)}</dd></div>}
            {t.cgst > 0 && <><div className="flex justify-between"><dt>CGST</dt><dd>{money(t.cgst)}</dd></div><div className="flex justify-between"><dt>{t.secondTaxLabel}</dt><dd>{money(t.sgst)}</dd></div></>}
            {t.igst > 0 && <div className="flex justify-between"><dt>IGST</dt><dd>{money(t.igst)}</dd></div>}
            {t.shipping > 0 && <div className="flex justify-between"><dt>Shipping</dt><dd>{money(t.shipping)}</dd></div>}
            {t.adjustment !== 0 && t.adjustment != null && <div className="flex justify-between"><dt>Adjustment</dt><dd>{money(t.adjustment)}</dd></div>}
            {t.roundOff !== 0 && t.roundOff != null && <div className="flex justify-between"><dt>Round off</dt><dd>{money(t.roundOff)}</dd></div>}
            <div className="flex justify-between font-extrabold text-base pt-1" style={{ borderTop: `2px solid ${accent}` }}><dt>{d.amountLabel}</dt><dd>{money(t.total)}</dd></div>
            {t.tds > 0 && <><div className="flex justify-between"><dt>TDS ({t.tdsPercent}%)</dt><dd>- {money(t.tds)}</dd></div><div className="flex justify-between font-bold"><dt>Net payable</dt><dd>{money(t.payable)}</dd></div></>}
            {d.footerRows.map(([k, v, tone]) => <div key={k} className={`flex justify-between ${tone === "soft" ? "" : "font-semibold"}`} style={tone === "soft" ? { color: ink } : undefined}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl></div>
          {T.showWords && d.words != null && <p className="text-[11px] mt-3"><b>Amount in words:</b> {amountInWords(d.words)}</p>}

          {d.taxSummary?.length > 0 && t.tax > 0 && (
            <div className="overflow-x-auto mt-4"><table className="w-full text-[10.5px]" style={{ minWidth: 420 }}>
              <thead><tr className="bg-slate-50 text-left"><th className="p-1.5">HSN/SAC</th><th className="p-1.5 text-right">Taxable</th><th className="p-1.5 text-right">Rate</th><th className="p-1.5 text-right">CGST</th><th className="p-1.5 text-right">{t.secondTaxLabel}</th><th className="p-1.5 text-right">IGST</th></tr></thead>
              <tbody>{d.taxSummary.map((g, i) => <tr key={i} className="border-b border-slate-100"><td className="p-1.5">{g.hsnSac || "—"}</td><td className="p-1.5 text-right">{money(g.taxable)}</td><td className="p-1.5 text-right">{g.taxRate}%</td><td className="p-1.5 text-right">{money(g.cgst)}</td><td className="p-1.5 text-right">{money(g.sgst)}</td><td className="p-1.5 text-right">{money(g.igst)}</td></tr>)}</tbody>
            </table></div>
          )}
          {d.supplyNote && <p className="text-[11px] mt-3 text-slate-600">{d.supplyNote}</p>}

          {(d.irn || d.eway) && (
            <div className="mt-4 text-[10.5px] text-slate-600 rounded-lg border border-slate-200 px-3 py-2 space-y-0.5">
              {d.irn && <div>IRN: <b className="break-all">{d.irn.irn}</b>{d.irn.ackNo ? <> · Ack No: <b>{d.irn.ackNo}</b></> : null}{d.irn.ackDate ? <> · Ack date: <b>{fmtDate(d.irn.ackDate)}</b></> : null}</div>}
              {d.eway && <div>E-way bill: <b>{d.eway.number}</b>{d.eway.validUpto ? <> · Valid until: <b>{fmtDate(d.eway.validUpto)}</b></> : null}{d.eway.vehicleNo ? <> · Vehicle: <b>{d.eway.vehicleNo}</b></> : null}</div>}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-6 mt-6 text-[11px]">
            <div>
              {d.notes && <><p className="font-bold">Notes</p><p className="whitespace-pre-line text-slate-600">{d.notes}</p></>}
              {d.terms && <><p className="font-bold mt-2">Terms & conditions</p><p className="whitespace-pre-line text-slate-600">{d.terms}</p></>}
            </div>
            <div>
              {T.showBank && bank && <><p className="font-bold">Bank details</p><div className="text-slate-600">{bank.accountName}<br />{bank.bankName} {bank.branch}<br />A/c {bank.accountNumber} · IFSC {bank.ifsc}{bank.upi && <><br />UPI {bank.upi}</>}</div></>}
              {T.showSignature && <div className="mt-8 text-right">For {d.business.name}<div className="mt-8 border-t border-slate-300 inline-block pt-1 min-w-[160px]">{d.signatory || "Authorised signatory"}</div></div>}
            </div>
          </div>
          {T.footerNote && <p className="mt-6 pt-3 text-center text-[11px] text-slate-500 whitespace-pre-line" style={{ borderTop: `1px solid ${style === "minimal" ? "#e5e7eb" : accent}` }}>{T.footerNote}</p>}
        </div>
      </div>
    </>
  );
};

export const PRINT_CSS = "@media print { body * { visibility: hidden !important; } #invoice-print, #invoice-print * { visibility: visible !important; } #invoice-print { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; border: 0 !important; border-radius: 0 !important; } }";
export const PrintStyle = () => <style>{PRINT_CSS}</style>;

export default DocSheet;
