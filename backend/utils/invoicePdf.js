// Invoice SaaS module (slice 7): PDF of an invoice, quote or credit note, drawn on the server with pdfkit.
// It follows the account's template (style, accent colour, font, paper, logo, notes and the show/hide switches), so the
// PDF in an email matches the page on screen closely, though it is drawn separately and is not pixel identical.
// Limits: the built-in PDF fonts have no rupee sign or Indian scripts, so "Rs" is used and other characters
// outside Latin-1 print as "?". A WebP logo cannot be placed (PNG and JPEG can).
const PDFDocument = require("pdfkit");
const calc = require("./invoiceCalc");

const FONTS = {
  sans: ["Helvetica", "Helvetica-Bold"],
  serif: ["Times-Roman", "Times-Bold"],
  mono: ["Courier", "Courier-Bold"],
};
const DEFAULTS = { style: "classic", accent: "#059669", font: "sans", paper: "A4", title: "TAX INVOICE", logo: "", showLogo: true, headerNote: "", footerNote: "", showHsn: true, showBank: true, showSignature: true, showWords: true };

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const below1000 = (n) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${below100(n % 100)}` : ""}` : below100(n));
const words = (n) => {
  if (n === 0) return "Zero";
  const parts = [];
  for (const [size, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"]]) {
    if (n >= size) { parts.push(`${words(Math.floor(n / size))} ${name}`); n %= size; }
  }
  if (n > 0) parts.push(below1000(n));
  return parts.join(" ");
};
const amountInWords = (amount) => {
  const total = Math.round((Number(amount) || 0) * 100);
  return `${words(Math.floor(total / 100))} Rupees${total % 100 ? ` and ${below100(total % 100)} Paise` : ""} Only`;
};
exports.amountInWords = amountInWords;

const money = (n) => `Rs ${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dmy = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? "" : `${String(x.getDate()).padStart(2, "0")}-${String(x.getMonth() + 1).padStart(2, "0")}-${x.getFullYear()}`;
};
// Standard PDF fonts only draw Latin-1 (plus a few punctuation marks). Anything else would come out as garbage.
const safe = (v) => String(v ?? "").replace(/₹/g, "Rs ").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
const addrLines = (a = {}) => [a.line1, a.line2, [a.city, a.pincode].filter(Boolean).join(" "), a.state].filter(Boolean);
const supplierLines = (s = {}) => [s.address, [s.city, s.pincode].filter(Boolean).join(" "), s.state].filter(Boolean);

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const onColor = (hex) => (lum(hex) > 0.5 ? "#111827" : "#ffffff");
// A readable version of the accent for thin text on white
const inkOn = (hex) => (lum(hex) > 0.6 ? "#334155" : hex);

// ───────────── what to print, for each kind of document ─────────────
// settings: the InvoiceSetting document (plain object). doc: invoice | quote | credit note (plain object).
exports.describe = (kind, doc, settings = {}) => {
  const sup = doc.supplier || {};
  const ci = doc.customerInfo || {};
  const t = doc.totals || {};
  let title; let meta; let footerRows = []; let amountLabel = "Total"; let badge = ""; let words = t.total; let tplTitle = false;
  if (kind === "invoice") {
    title = sup.gstin ? "TAX INVOICE" : "INVOICE"; tplTitle = true;
    meta = [["Invoice date", dmy(doc.date)], ["Due date", dmy(doc.dueDate)], ["PO number", doc.orderNumber], ["Salesperson", doc.salesperson]];
    badge = doc.status === "Void" ? "VOID" : "";
    words = t.payable;
    if (doc.status === "Sent") {
      const pay = calc.payState(doc);
      footerRows = [...(pay.paid > 0 ? [["Paid", `- ${money(pay.paid)}`]] : []), ...(pay.credits > 0 ? [["Credits applied", `- ${money(pay.credits)}`]] : []), ["Balance due", money(pay.balance)]];
    }
  } else if (kind === "quote") {
    title = "QUOTE";
    meta = [["Quote date", dmy(doc.date)], ["Valid until", dmy(doc.expiryDate)], ["Reference", doc.referenceNumber], ["Salesperson", doc.salesperson]];
    badge = doc.status === "Declined" ? "DECLINED" : "";
  } else {
    title = "CREDIT NOTE"; amountLabel = "Credit total";
    meta = [["Credit note date", dmy(doc.date)], ["Against invoice", doc.invoiceNumber], ["Reason", doc.reason]];
    badge = doc.status === "Void" ? "VOID" : "";
    if (doc.status !== "Draft") {
      const left = doc.status === "Open" ? Math.max(0, calc.r2((t.total || 0) - (doc.applied || 0) - (doc.refunded || 0))) : 0;
      footerRows = [["Applied to invoices", money(doc.applied || 0)], ["Refunded", money(doc.refunded || 0)], ["Credit left", money(left)]];
    }
  }
  return {
    kind, title, tplTitle, badge, number: doc.number || "DRAFT",
    business: { name: sup.businessName || settings.businessName || "Your business", lines: supplierLines(sup.businessName ? sup : settings), gstin: sup.gstin || settings.gstin, pan: sup.pan || settings.pan, phone: sup.phone || settings.phone, email: sup.email || settings.email },
    party: { name: doc.customerName, lines: addrLines(ci.billing), gstin: ci.gstin }, shipTo: addrLines(ci.shipping).join(", "),
    meta: [...meta, ["Place of supply", doc.placeOfSupply || "-"]].filter(([, v]) => v),
    lines: doc.lines || [], totals: t, taxSummary: doc.taxSummary || [], notes: doc.notes, terms: doc.terms,
    bank: sup.bank || settings.bank, signatory: sup.signatureName || settings.signatureName, footerRows, amountLabel, words,
    supplyNote: doc.supplyKind === "none" && doc.supplyNote ? `${doc.supplyNote}${doc.gstTreatment === "Overseas" && (sup.lutNumber || settings.lutNumber) ? `. LUT: ${sup.lutNumber || settings.lutNumber}` : ""}` : "",
    irn: kind === "invoice" && doc.eInvoice?.irn && !doc.eInvoice.cancelledAt ? doc.eInvoice : null,
    eway: kind === "invoice" && doc.eWayBill?.number && !doc.eWayBill.cancelledAt ? doc.eWayBill : null,
    template: settings.template,
  };
};

exports.fileName = (kind, doc) => `${String(doc.number || kind).replace(/[^A-Za-z0-9_-]+/g, "_")}.pdf`;

// ───────────── drawing ─────────────
exports.render = (d) => new Promise((resolve, reject) => {
  const T = { ...DEFAULTS, ...(d.template && typeof d.template.toObject === "function" ? d.template.toObject() : d.template || {}) };
  const accent = /^#[0-9a-f]{6}$/i.test(T.accent) ? T.accent : DEFAULTS.accent;
  const [reg, bold] = FONTS[T.font] || FONTS.sans;
  const size = T.paper === "Letter" ? "LETTER" : "A4";
  const pdf = new PDFDocument({ size, margin: 0, info: { Title: `${d.title} ${d.number}`, Producer: "Invoicing" } });
  const chunks = [];
  pdf.on("data", (c) => chunks.push(c));
  pdf.on("end", () => resolve(Buffer.concat(chunks)));
  pdf.on("error", reject);

  try {
    const W = pdf.page.width;
    const H = pdf.page.height;
    const M = 40;
    const CW = W - M * 2;
    const BOTTOM = H - 50;
    const ink = inkOn(accent);
    const style = T.style;
    const t = d.totals || {};
    const txt = (s, x, y, o = {}) => pdf.text(safe(s), x, y, o);
    const f = (b, s) => pdf.font(b ? bold : reg).fontSize(s);
    const hasDisc = (t.discount || 0) + (t.lineDiscount || 0) > 0;
    const showHsn = T.showHsn && d.lines.some((l) => l.hsnSac);
    const bank = d.bank?.accountNumber ? d.bank : null;
    const custom = String(T.title || "").trim();
    const title = d.tplTitle && custom && !(custom.toUpperCase() === "TAX INVOICE" && !d.business.gstin) ? custom : d.title;

    // top band
    if (style === "modern") pdf.rect(0, 0, W, 12).fill(accent);
    if (style === "bold") pdf.rect(0, 0, W, 12).fill("#111827");
    let y = 30;

    // business (left) and title (right)
    let logoH = 0;
    if (T.showLogo && T.logo) {
      try {
        const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(T.logo);
        if (m) { pdf.image(Buffer.from(m[2], "base64"), M, y, { fit: [150, 48] }); logoH = 52; }
      } catch (_) { logoH = 0; }
    }
    let ly = y + logoH;
    f(true, 14).fillColor("#111827");
    txt(d.business.name, M, ly, { width: CW * 0.55 });
    ly = pdf.y + 2;
    f(false, 8.5).fillColor("#475569");
    const bl = [...d.business.lines, d.business.gstin ? `GSTIN: ${d.business.gstin}` : "", d.business.pan ? `PAN: ${d.business.pan}` : "", [d.business.phone, d.business.email].filter(Boolean).join("  |  ")].filter(Boolean);
    for (const l of bl) { txt(l, M, ly, { width: CW * 0.55 }); ly = pdf.y + 1; }
    if (T.headerNote) { f(false, 8.5).fillColor("#64748b"); txt(T.headerNote, M, ly + 2, { width: CW * 0.55 }); ly = pdf.y; }

    f(true, 20).fillColor(style === "bold" ? "#111827" : ink);
    txt(title, M + CW * 0.5, y, { width: CW * 0.5, align: "right" });
    f(true, 10).fillColor("#111827");
    txt(`# ${d.number}`, M + CW * 0.5, pdf.y + 2, { width: CW * 0.5, align: "right" });
    if (d.badge) { f(true, 11).fillColor("#be123c"); txt(d.badge, M + CW * 0.5, pdf.y + 3, { width: CW * 0.5, align: "right" }); }
    y = Math.max(ly, pdf.y) + 10;

    const rule = style === "minimal" ? "#cbd5e1" : accent;
    pdf.moveTo(M, y).lineTo(W - M, y).lineWidth(style === "minimal" ? 0.7 : 1.5).strokeColor(rule).stroke();
    y += 12;

    // bill to (left) and meta (right)
    const top = y;
    f(true, 8).fillColor("#64748b");
    txt("BILL TO", M, y);
    f(true, 10.5).fillColor("#111827");
    txt(d.party.name, M, pdf.y + 2, { width: CW * 0.5 });
    f(false, 9).fillColor("#475569");
    for (const l of [...d.party.lines, d.party.gstin ? `GSTIN: ${d.party.gstin}` : ""].filter(Boolean)) txt(l, M, pdf.y + 1, { width: CW * 0.5 });
    if (d.shipTo) { f(true, 8).fillColor("#64748b"); txt("SHIP TO", M, pdf.y + 6); f(false, 9).fillColor("#475569"); txt(d.shipTo, M, pdf.y + 1, { width: CW * 0.5 }); }
    const leftEnd = pdf.y;
    let my = top;
    for (const [k, v] of d.meta) {
      f(false, 9).fillColor("#64748b");
      txt(`${k}:`, M + CW * 0.55, my, { width: CW * 0.2 });
      f(true, 9).fillColor("#111827");
      txt(v, M + CW * 0.55 + CW * 0.2, my, { width: CW * 0.25, align: "right" });
      my = Math.max(my + 13, pdf.y + 3);
    }
    y = Math.max(leftEnd, my) + 14;

    // items table
    const cols = [{ k: "#", w: 22, a: "left" }, { k: "Item", w: 0, a: "left" }];
    if (showHsn) cols.push({ k: "HSN/SAC", w: 52, a: "left" });
    cols.push({ k: "Qty", w: 50, a: "right" }, { k: "Rate", w: 62, a: "right" });
    if (hasDisc) cols.push({ k: "Disc.", w: 52, a: "right" });
    cols.push({ k: "GST", w: 34, a: "right" }, { k: "Amount", w: 68, a: "right" });
    const fixed = cols.reduce((s, c) => s + c.w, 0);
    cols[1].w = CW - fixed;
    let x0 = M;
    for (const c of cols) { c.x = x0; x0 += c.w; }

    const headFill = style === "modern" ? accent : style === "bold" ? "#111827" : style === "minimal" ? null : "#f1f5f9";
    const headInk = style === "modern" ? onColor(accent) : style === "bold" ? "#ffffff" : style === "minimal" ? "#475569" : "#334155";
    const head = () => {
      if (headFill) pdf.rect(M, y, CW, 20).fill(headFill);
      f(true, 8.5).fillColor(headInk);
      for (const c of cols) txt(c.k, c.x + 4, y + 6, { width: c.w - 8, align: c.a });
      if (style === "classic" || style === "minimal") pdf.moveTo(M, y + 20).lineTo(W - M, y + 20).lineWidth(style === "classic" ? 1.5 : 1).strokeColor(accent).stroke();
      y += 20;
    };
    const ensure = (h) => { if (y + h > BOTTOM) { pdf.addPage(); y = 40; return true; } return false; };
    head();

    d.lines.forEach((l, i) => {
      f(true, 9);
      const nameH = pdf.heightOfString(safe(l.name), { width: cols[1].w - 8 });
      f(false, 8);
      const descH = l.description ? pdf.heightOfString(safe(l.description), { width: cols[1].w - 8 }) : 0;
      const rowH = Math.max(18, nameH + descH + 10);
      if (ensure(rowH)) head();
      const cell = (c, s, b = false) => { f(b, 9).fillColor("#1e293b"); txt(s, c.x + 4, y + 5, { width: c.w - 8, align: c.a }); };
      cell(cols[0], String(i + 1));
      f(true, 9).fillColor("#111827"); txt(l.name, cols[1].x + 4, y + 5, { width: cols[1].w - 8 });
      if (l.description) { f(false, 8).fillColor("#64748b"); txt(l.description, cols[1].x + 4, pdf.y + 1, { width: cols[1].w - 8 }); }
      let ci = 2;
      if (showHsn) cell(cols[ci++], l.hsnSac || "");
      cell(cols[ci++], `${l.quantity} ${l.unit || ""}`.trim());
      cell(cols[ci++], money(l.rate).replace("Rs ", ""));
      if (hasDisc) cell(cols[ci++], l.discount ? money(l.discount).replace("Rs ", "") : "");
      cell(cols[ci++], `${l.taxRate || 0}%`);
      cell(cols[ci++], money(l.taxable).replace("Rs ", ""));
      y += rowH;
      pdf.moveTo(M, y).lineTo(W - M, y).lineWidth(0.5).strokeColor(style === "minimal" ? "#eef0f3" : "#e5e7eb").stroke();
    });
    f(false, 7.5).fillColor("#94a3b8");
    txt("Amounts in the table are before GST. Rs = Indian rupees.", M, y + 3);
    y += 18;

    // totals
    const rows = [["Subtotal", money(t.subTotal)]];
    if (t.discount > 0) rows.push(["Discount", `- ${money(t.discount)}`]);
    if (t.cgst > 0) rows.push(["CGST", money(t.cgst)], [t.secondTaxLabel || "SGST", money(t.sgst)]);
    if (t.igst > 0) rows.push(["IGST", money(t.igst)]);
    if (t.shipping > 0) rows.push(["Shipping", money(t.shipping)]);
    if (t.adjustment) rows.push(["Adjustment", money(t.adjustment)]);
    if (t.roundOff) rows.push(["Round off", money(t.roundOff)]);
    const tdsRows = t.tds > 0 ? [[`TDS (${t.tdsPercent}%)`, `- ${money(t.tds)}`], ["Net payable", money(t.payable), true]] : [];
    const need = (rows.length + tdsRows.length + d.footerRows.length) * 14 + 40;
    ensure(need);
    const bx = M + CW - 230;
    const line = (k, v, strong = false) => {
      f(strong, 9.5).fillColor("#1e293b");
      txt(k, bx, y, { width: 120 });
      txt(v, bx + 110, y, { width: 120, align: "right" });
      y += 14;
    };
    for (const [k, v] of rows) line(k, v);
    pdf.moveTo(bx, y).lineTo(W - M, y).lineWidth(1.5).strokeColor(accent).stroke();
    y += 4;
    f(true, 11).fillColor("#111827");
    txt(d.amountLabel, bx, y, { width: 110 });
    txt(money(t.total), bx + 90, y, { width: 140, align: "right" });
    y += 18;
    for (const [k, v, s] of tdsRows) line(k, v, !!s);
    for (const [k, v] of d.footerRows) line(k, v, /Balance|left/i.test(k));

    if (T.showWords && d.words != null) {
      ensure(30);
      f(true, 9).fillColor("#111827");
      txt("Amount in words: ", M, y, { continued: true, width: CW });
      f(false, 9).fillColor("#334155");
      pdf.text(safe(amountInWords(d.words)), { width: CW });
      y = pdf.y + 10;
    }

    // tax summary
    if (d.taxSummary.length && t.tax > 0) {
      const cw = [CW - 5 * 70, 70, 70, 70, 70, 70];
      ensure(30 + d.taxSummary.length * 16);
      const hd = ["HSN/SAC", "Taxable", "Rate", "CGST", t.secondTaxLabel || "SGST", "IGST"];
      pdf.rect(M, y, CW, 16).fill("#f8fafc");
      let cx = M;
      f(true, 8).fillColor("#475569");
      hd.forEach((h, i) => { txt(h, cx + 4, y + 4, { width: cw[i] - 8, align: i ? "right" : "left" }); cx += cw[i]; });
      y += 16;
      for (const g of d.taxSummary) {
        cx = M;
        const vals = [g.hsnSac || "-", money(g.taxable).replace("Rs ", ""), `${g.taxRate}%`, money(g.cgst).replace("Rs ", ""), money(g.sgst).replace("Rs ", ""), money(g.igst).replace("Rs ", "")];
        f(false, 8.5).fillColor("#334155");
        vals.forEach((v, i) => { txt(v, cx + 4, y + 4, { width: cw[i] - 8, align: i ? "right" : "left" }); cx += cw[i]; });
        y += 16;
        pdf.moveTo(M, y).lineTo(W - M, y).lineWidth(0.4).strokeColor("#e2e8f0").stroke();
      }
      y += 8;
    }
    if (d.supplyNote) { ensure(24); f(false, 8.5).fillColor("#475569"); txt(d.supplyNote, M, y, { width: CW }); y = pdf.y + 8; }
    if (d.irn || d.eway) {
      ensure(40);
      f(false, 8).fillColor("#475569");
      if (d.irn) { txt(`IRN: ${d.irn.irn}${d.irn.ackNo ? `   Ack No: ${d.irn.ackNo}` : ""}${d.irn.ackDate ? `   Ack date: ${dmy(d.irn.ackDate)}` : ""}`, M, y, { width: CW }); y = pdf.y + 2; }
      if (d.eway) { txt(`E-way bill: ${d.eway.number}${d.eway.validUpto ? `   Valid until: ${dmy(d.eway.validUpto)}` : ""}${d.eway.vehicleNo ? `   Vehicle: ${d.eway.vehicleNo}` : ""}`, M, y, { width: CW }); y = pdf.y + 2; }
      y += 6;
    }

    // notes, terms, bank, signature
    ensure(110);
    const colW = CW / 2 - 10;
    const by = y;
    let ny = by;
    if (d.notes) { f(true, 9).fillColor("#111827"); txt("Notes", M, ny, { width: colW }); f(false, 8.5).fillColor("#475569"); txt(d.notes, M, pdf.y + 1, { width: colW }); ny = pdf.y + 6; }
    if (d.terms) { f(true, 9).fillColor("#111827"); txt("Terms & conditions", M, ny, { width: colW }); f(false, 8.5).fillColor("#475569"); txt(d.terms, M, pdf.y + 1, { width: colW }); ny = pdf.y + 6; }
    let ry = by;
    const rx = M + CW / 2 + 10;
    if (T.showBank && bank) {
      f(true, 9).fillColor("#111827"); txt("Bank details", rx, ry, { width: colW });
      f(false, 8.5).fillColor("#475569");
      for (const l of [bank.accountName, [bank.bankName, bank.branch].filter(Boolean).join(" "), `A/c ${bank.accountNumber}  IFSC ${bank.ifsc || ""}`, bank.upi ? `UPI ${bank.upi}` : ""].filter(Boolean)) txt(l, rx, pdf.y + 1, { width: colW });
      ry = pdf.y + 8;
    }
    if (T.showSignature) {
      ry = Math.max(ry, by) + 8;
      f(false, 8.5).fillColor("#475569");
      txt(`For ${d.business.name}`, rx, ry, { width: colW, align: "right" });
      const sy = pdf.y + 28;
      pdf.moveTo(rx + colW - 150, sy).lineTo(rx + colW, sy).lineWidth(0.6).strokeColor("#94a3b8").stroke();
      txt(d.signatory || "Authorised signatory", rx, sy + 3, { width: colW, align: "right" });
      ry = pdf.y;
    }
    y = Math.max(ny, ry) + 12;
    if (T.footerNote) {
      ensure(30);
      pdf.moveTo(M, y).lineTo(W - M, y).lineWidth(0.6).strokeColor(style === "minimal" ? "#e5e7eb" : accent).stroke();
      f(false, 8.5).fillColor("#64748b");
      txt(T.footerNote, M, y + 6, { width: CW, align: "center" });
    }
    pdf.end();
  } catch (e) {
    reject(e);
  }
});

exports.buildPdf = (kind, doc, settings) => exports.render(exports.describe(kind, doc, settings));
