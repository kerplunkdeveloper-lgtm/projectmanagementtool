// Invoice SaaS module (slice 6): GSTR-1 and GSTR-3B data from issued invoices and credit notes.
// Pure functions (no database). The JSON follows the GST portal's offline-tool layout, but the app never talks to the
// GST portal: the file is checked here, then uploaded by the user. Always review it in the portal's own validator.
const { r2 } = require("./invoiceCalc");
const { findState, checkGstin } = require("./indiaStates");
const { UQC } = require("./invoiceEinvoice");

const B2CL_LIMIT = 250000; // inter-state sale to an unregistered person above this value (per invoice) goes to B2CL
const INUM_RE = /^[A-Za-z0-9/-]{1,16}$/;
const pad = (n) => String(n).padStart(2, "0");
const dmy = (d) => { const x = new Date(d); return `${pad(x.getUTCDate())}-${pad(x.getUTCMonth() + 1)}-${x.getUTCFullYear()}`; };
const sum = (a) => r2(a.reduce((s, v) => s + v, 0));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Monthly ("2026-12") or quarterly (financial year start 2026, quarter 3 = Oct to Dec 2026). Returns UTC bounds.
exports.resolvePeriod = ({ freq, month, fy, q }) => {
  let y; let m1; let m2;
  if (freq === "quarterly") {
    const fyN = Number(fy);
    const qN = Number(q);
    if (!Number.isInteger(fyN) || fyN < 2017 || fyN > 2100 || ![1, 2, 3, 4].includes(qN)) return { error: "Choose the financial year and quarter" };
    m1 = ((qN - 1) * 3 + 3) % 12; // Q1 starts in April (index 3)
    y = qN === 4 ? fyN + 1 : fyN;
    m2 = m1 + 2;
    if (qN === 4) { m1 = 0; m2 = 2; }
    const from = new Date(Date.UTC(y, m1, 1));
    const to = new Date(Date.UTC(y, m2 + 1, 0, 23, 59, 59, 999));
    return { from, to, fp: `${pad(m2 + 1)}${y}`, label: `${MONTHS[m1]} to ${MONTHS[m2]} ${y} (Q${qN} of FY ${fyN}-${String((fyN + 1) % 100).padStart(2, "0")})`, freq: "quarterly" };
  }
  const m = /^(\d{4})-(\d{2})$/.exec(String(month || ""));
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return { error: "Choose the month" };
  y = Number(m[1]); const mi = Number(m[2]) - 1;
  return { from: new Date(Date.UTC(y, mi, 1)), to: new Date(Date.UTC(y, mi + 1, 0, 23, 59, 59, 999)), fp: `${pad(mi + 1)}${y}`, label: `${MONTHS[mi]} ${y}`, freq: "monthly" };
};

const rateGroups = (lines, sign = 1) => {
  const g = new Map();
  for (const l of lines || []) {
    const k = Number(l.taxRate) || 0;
    const e = g.get(k) || { rt: k, txval: 0, iamt: 0, camt: 0, samt: 0, total: 0 };
    e.txval = r2(e.txval + sign * (l.taxable || 0));
    e.iamt = r2(e.iamt + sign * (l.igst || 0));
    e.camt = r2(e.camt + sign * (l.cgst || 0));
    e.samt = r2(e.samt + sign * (l.sgst || 0));
    e.total = r2(e.total + sign * (l.total || 0));
    g.set(k, e);
  }
  return [...g.values()].sort((a, b) => a.rt - b.rt);
};
const itemsOf = (groups, inter) => groups.map((x, i) => ({ num: i + 1, itm_det: inter ? { rt: x.rt, txval: x.txval, iamt: x.iamt, csamt: 0 } : { rt: x.rt, txval: x.txval, camt: x.camt, samt: x.samt, csamt: 0 } }));
// B2B items keep all three tax fields (the portal accepts the unused ones as 0)
const itemsAll = (groups) => groups.map((x, i) => ({ num: i + 1, itm_det: { rt: x.rt, txval: x.txval, iamt: x.iamt, camt: x.camt, samt: x.samt, csamt: 0 } }));

const prefixOf = (n) => String(n || "").replace(/\d+$/, "");

exports.buildGstr1 = ({ supplier = {}, invoices = [], voided = [], creditNotes = [], voidedCredits = [], refInvoices = new Map(), challans = [], drafts = 0, fp = "" }) => {
  const errors = [];
  const warnings = [];
  const err = (doc, message) => errors.push({ doc, message });
  const warn = (doc, message) => warnings.push({ doc, message });

  const sg = checkGstin(supplier.gstin);
  if (!supplier.gstin) err("", "Your business has no GSTIN. Add it in Business Settings. (Not GST registered? Then there is no GSTR-1 to file.)");
  else if (!sg.ok) err("", `Your business GSTIN: ${sg.message}`);
  const home = findState(supplier.state);
  if (!home) err("", "Your business state is missing in Business Settings.");
  if (drafts) warn("", `${drafts} draft invoice(s) in this period are not included. Issue them first if they belong to this return.`);

  const b2b = new Map(); const b2cl = new Map(); const b2cs = new Map(); const cdnr = new Map(); const cdnur = []; const expInv = new Map();
  const nil = new Map(); const hsn = new Map();
  const flat = { b2b: [], b2cl: [], b2cs: [], cdnr: [], cdnur: [], exp: [] };
  const unreg3b = new Map();
  const three = { taxable: { txval: 0, iamt: 0, camt: 0, samt: 0 }, zero: { txval: 0, iamt: 0 }, nil: 0 };

  const check = (d, label) => {
    const lg = d.lines || [];
    if (!d.number) { err(label, "has no number"); return false; }
    if (!INUM_RE.test(d.number)) err(d.number, "Number must be 16 characters or fewer, using only letters, digits, / and - (the GST portal rejects anything else). Change the prefix in Business Settings.");
    if (!lg.length) { err(d.number, "has no items"); return false; }
    if (lg.some((l) => !l.hsnSac)) warn(d.number, "Some items have no HSN/SAC code.");
    const diff = Math.abs(sum(lg.map((l) => l.taxable || 0)) - (d.totals?.taxable || 0));
    if (diff > 0.05) warn(d.number, `Item values differ from the document total by ${diff.toFixed(2)}.`);
    return true;
  };
  const posOf = (d) => {
    const st = findState(d.placeOfSupply) || findState(d.customerInfo?.billing?.state);
    if (!st) err(d.number, "Place of supply (state) is missing.");
    return st;
  };

  const addNil = (groups, inter, registered) => {
    const z = groups.find((x) => x.rt === 0);
    if (!z || !z.txval) return;
    const key = `${inter ? "INTR" : "INTRA"}${registered ? "B2B" : "B2C"}`;
    const e = nil.get(key) || { sply_ty: key, expt_amt: 0, nil_amt: 0, ngsup_amt: 0 };
    e.nil_amt = r2(e.nil_amt + z.txval);
    nil.set(key, e);
    three.nil = r2(three.nil + z.txval);
  };
  const addHsn = (d, sign) => {
    for (const l of d.lines || []) {
      const unit = UQC[String(l.unit || "").toLowerCase()] || "OTH";
      const key = `${l.hsnSac || ""}|${unit}|${Number(l.taxRate) || 0}`;
      const e = hsn.get(key) || { hsn_sc: l.hsnSac || "", desc: "", uqc: unit, qty: 0, val: 0, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0, rt: Number(l.taxRate) || 0 };
      e.qty = r2(e.qty + sign * (l.quantity || 0)); e.val = r2(e.val + sign * (l.total || 0)); e.txval = r2(e.txval + sign * (l.taxable || 0));
      e.iamt = r2(e.iamt + sign * (l.igst || 0)); e.camt = r2(e.camt + sign * (l.cgst || 0)); e.samt = r2(e.samt + sign * (l.sgst || 0));
      hsn.set(key, e);
      if (!e.desc) e.desc = String(l.name || "").slice(0, 30);
    }
  };
  const to3b = (groups, kind, inter, posCode) => {
    for (const x of groups) {
      if (kind === "zero") { three.zero.txval = r2(three.zero.txval + x.txval); three.zero.iamt = r2(three.zero.iamt + x.iamt); continue; }
      if (x.rt === 0) continue; // nil rated is counted in addNil
      const t = three.taxable;
      t.txval = r2(t.txval + x.txval); t.iamt = r2(t.iamt + x.iamt); t.camt = r2(t.camt + x.camt); t.samt = r2(t.samt + x.samt);
      if (kind === "b2c" && inter) {
        const e = unreg3b.get(posCode) || { pos: posCode, txval: 0, iamt: 0 };
        e.txval = r2(e.txval + x.txval); e.iamt = r2(e.iamt + x.iamt);
        unreg3b.set(posCode, e);
      }
    }
  };
  const addB2cs = (inter, posCode, groups) => {
    for (const x of groups) {
      if (x.rt === 0) continue;
      const key = `${inter ? "INTER" : "INTRA"}|${posCode}|${x.rt}`;
      const e = b2cs.get(key) || { sply_ty: inter ? "INTER" : "INTRA", rt: x.rt, typ: "OE", pos: posCode, txval: 0, ...(inter ? { iamt: 0 } : { camt: 0, samt: 0 }), csamt: 0 };
      e.txval = r2(e.txval + x.txval);
      if (inter) e.iamt = r2(e.iamt + x.iamt); else { e.camt = r2(e.camt + x.camt); e.samt = r2(e.samt + x.samt); }
      b2cs.set(key, e);
    }
  };
  const flatRows = (list, d, name, kind, groups, extra = {}) => groups.forEach((x) => list.push({ number: d.number, date: dmy(d.date), party: name, ...extra, rate: x.rt, taxable: x.txval, igst: x.iamt, cgst: x.camt, sgst: x.samt, value: r2(d.totals?.total || 0) }));

  // ---------- invoices ----------
  for (const d of invoices) {
    if (!check(d, "An invoice")) continue;
    const pos = posOf(d);
    const posCode = pos?.code || "";
    const inter = d.supplyKind === "inter";
    const groups = rateGroups(d.lines);
    const gstin = String(d.customerInfo?.gstin || "").toUpperCase();
    const overseas = d.gstTreatment === "Overseas";
    const total = r2(d.totals?.total || 0);
    addHsn(d, 1);
    if (d.supplyKind === "none" && !overseas) { err(d.number, "Has no GST split (supplier was unregistered when it was issued)."); continue; }

    if (overseas) {
      const pay = groups.some((x) => x.iamt > 0);
      const e = expInv.get(pay ? "WPAY" : "WOPAY") || { exp_typ: pay ? "WPAY" : "WOPAY", inv: [] };
      e.inv.push({ inum: d.number, idt: dmy(d.date), val: total, itms: groups.map((x) => ({ txval: x.txval, rt: x.rt, iamt: x.iamt, csamt: 0 })) });
      expInv.set(e.exp_typ, e);
      flatRows(flat.exp, d, d.customerName, "exp", groups, { type: e.exp_typ });
      to3b(groups, "zero", true, posCode);
      continue;
    }
    if (gstin) {
      const gc = checkGstin(gstin);
      if (!gc.ok) { err(d.number, `Customer GSTIN: ${gc.message}`); continue; }
      const sez = d.gstTreatment === "SEZ";
      const taxed = sez ? groups : groups.filter((x) => x.rt > 0);
      if (!sez) addNil(groups, inter, true);
      if (taxed.length) {
        const e = b2b.get(gstin) || { ctin: gstin, inv: [] };
        e.inv.push({ inum: d.number, idt: dmy(d.date), val: total, pos: posCode, rchrg: "N", inv_typ: sez ? (taxed.some((x) => x.iamt > 0) ? "SEWP" : "SEWOP") : "R", itms: itemsAll(taxed) });
        b2b.set(gstin, e);
        flatRows(flat.b2b, d, d.customerName, "b2b", taxed, { gstin, pos: posCode, type: sez ? "SEZ" : "Regular" });
      }
      to3b(groups, sez ? "zero" : "taxable", inter, posCode);
      continue;
    }
    // unregistered customer
    addNil(groups, inter, false);
    const taxed = groups.filter((x) => x.rt > 0);
    if (!taxed.length) continue;
    if (inter && total > B2CL_LIMIT) {
      const e = b2cl.get(posCode) || { pos: posCode, inv: [] };
      e.inv.push({ inum: d.number, idt: dmy(d.date), val: total, itms: itemsOf(taxed, true) });
      b2cl.set(posCode, e);
      flatRows(flat.b2cl, d, d.customerName, "b2cl", taxed, { pos: posCode });
    } else {
      addB2cs(inter, posCode, taxed);
    }
    to3b(groups, "b2c", inter, posCode);
  }

  // ---------- credit notes ----------
  for (const d of creditNotes) {
    if (!check(d, "A credit note")) continue;
    const pos = posOf(d);
    const posCode = pos?.code || "";
    const inter = d.supplyKind === "inter";
    const groups = rateGroups(d.lines);
    const neg = rateGroups(d.lines, -1);
    const gstin = String(d.customerInfo?.gstin || "").toUpperCase();
    const total = r2(d.totals?.total || 0);
    addHsn(d, -1);
    if (d.supplyKind === "none" && d.gstTreatment !== "Overseas") { err(d.number, "Has no GST split."); continue; }
    if (d.gstTreatment === "Overseas") {
      const pay = groups.some((x) => x.iamt > 0);
      cdnur.push({ typ: pay ? "EXPWP" : "EXPWOP", ntty: "C", nt_num: d.number, nt_dt: dmy(d.date), val: total, pos: "96", itms: groups.map((x, i) => ({ num: i + 1, itm_det: { rt: x.rt, txval: x.txval, iamt: x.iamt, csamt: 0 } })) });
      flatRows(flat.cdnur, d, d.customerName, "exp", groups, { type: pay ? "EXPWP" : "EXPWOP" });
      to3b(neg, "zero", true, posCode);
      continue;
    }
    if (gstin) {
      const gc = checkGstin(gstin);
      if (!gc.ok) { err(d.number, `Customer GSTIN: ${gc.message}`); continue; }
      const sez = d.gstTreatment === "SEZ";
      const taxed = sez ? groups : groups.filter((x) => x.rt > 0);
      if (!sez) addNil(neg, inter, true);
      if (taxed.length) {
        const e = cdnr.get(gstin) || { ctin: gstin, nt: [] };
        e.nt.push({ ntty: "C", nt_num: d.number, nt_dt: dmy(d.date), val: total, pos: posCode, rchrg: "N", inv_typ: sez ? (taxed.some((x) => x.iamt > 0) ? "SEWP" : "SEWOP") : "R", itms: itemsAll(taxed) });
        cdnr.set(gstin, e);
        flatRows(flat.cdnr, d, d.customerName, "cdnr", taxed, { gstin, pos: posCode, against: d.invoiceNumber || "" });
      }
      to3b(neg, sez ? "zero" : "taxable", inter, posCode);
      continue;
    }
    addNil(neg, inter, false);
    const taxed = groups.filter((x) => x.rt > 0);
    if (!taxed.length) continue;
    const ref = d.invoice ? refInvoices.get(String(d.invoice)) : null;
    if (!ref) warn(d.number, "Credit note is not linked to an invoice, so it is subtracted from B2C small (B2CS).");
    if (ref && !ref.customerInfo?.gstin && ref.supplyKind === "inter" && (ref.totals?.total || 0) > B2CL_LIMIT) {
      cdnur.push({ typ: "B2CL", ntty: "C", nt_num: d.number, nt_dt: dmy(d.date), val: total, pos: posCode, itms: itemsOf(taxed, true) });
      flatRows(flat.cdnur, d, d.customerName, "cdnur", taxed, { type: "B2CL", pos: posCode, against: d.invoiceNumber || "" });
    } else {
      addB2cs(inter, posCode, neg.filter((x) => x.rt > 0));
    }
    to3b(neg, "b2c", inter, posCode);
  }

  // B2CS rows go to the sheet after all credit notes were netted
  for (const e of b2cs.values()) flat.b2cs.push({ number: "", date: "", party: "Unregistered (small)", pos: e.pos, type: e.sply_ty, rate: e.rt, taxable: e.txval, igst: e.iamt || 0, cgst: e.camt || 0, sgst: e.samt || 0, value: r2(e.txval + (e.iamt || 0) + (e.camt || 0) + (e.samt || 0)) });

  // ---------- documents issued ----------
  const docRows = [];
  const series = (docs, cancelled, docNum, docTyp) => {
    const all = [...docs.map((d) => ({ n: d.number, seq: d.seq || 0, cancel: false })), ...cancelled.map((d) => ({ n: d.number, seq: d.seq || 0, cancel: true }))].filter((x) => x.n);
    const byPrefix = new Map();
    for (const x of all) { const k = prefixOf(x.n); const a = byPrefix.get(k) || []; a.push(x); byPrefix.set(k, a); }
    const docsOut = [];
    for (const [, list] of byPrefix) {
      list.sort((a, b) => (a.seq - b.seq) || a.n.localeCompare(b.n, undefined, { numeric: true }));
      const cancel = list.filter((x) => x.cancel).length;
      docsOut.push({ num: docsOut.length + 1, from: list[0].n, to: list[list.length - 1].n, totnum: list.length, cancel, net_issue: list.length - cancel });
      const seqs = list.map((x) => x.seq).filter(Boolean);
      if (seqs.length === list.length && seqs[seqs.length - 1] - seqs[0] + 1 !== list.length) warn(`${list[0].n} to ${list[list.length - 1].n}`, `Numbers are not continuous (${seqs[seqs.length - 1] - seqs[0] + 1 - list.length} missing in this range). Explain gaps in the portal's remarks.`);
    }
    if (docsOut.length) docRows.push({ doc_num: docNum, doc_typ: docTyp, docs: docsOut });
  };
  series(invoices, voided, 1, "Invoices for outward supply");
  series(creditNotes, voidedCredits, 5, "Credit Note");
  const dc = (types) => challans.filter((c) => c.number && types.includes(c.challanType));
  const dcVoid = (types) => challans.filter((c) => c.number && c.status === "Void" && types.includes(c.challanType));
  const live = (types) => dc(types).filter((c) => c.status !== "Void");
  series(live(["Job work"]), dcVoid(["Job work"]), 9, "Delivery Challan for job work");
  series(live(["Supply on approval"]), dcVoid(["Supply on approval"]), 10, "Delivery Challan for supply on approval");
  series(live(["Delivery of goods", "Exhibition or fair", "Others"]), dcVoid(["Delivery of goods", "Exhibition or fair", "Others"]), 12, "Delivery Challan in case other than by way of supply (excluding at S. No. 9 to 11)");

  const hsnRows = [...hsn.values()].sort((a, b) => a.hsn_sc.localeCompare(b.hsn_sc) || a.rt - b.rt).map((x, i) => ({ num: i + 1, ...x }));
  if (hsnRows.some((h) => !h.hsn_sc)) warn("HSN table", "Some items have no HSN/SAC, so the HSN table has a blank code. Add the code on the item.");
  const short = [...new Set(hsnRows.filter((h) => h.hsn_sc && h.hsn_sc.length < 4).map((h) => h.hsn_sc))];
  if (short.length) warn("HSN table", `HSN/SAC ${short.join(", ")} is shorter than 4 digits.`);
  if (hsnRows.some((h) => h.hsn_sc && h.hsn_sc.length === 4)) warn("HSN table", "4 digit HSN is enough only up to Rs 5 crore turnover. Above that, 6 digits are needed.");

  const json = {
    gstin: supplier.gstin || "", fp, gt: 0, cur_gt: 0,
    ...(b2b.size ? { b2b: [...b2b.values()] } : {}),
    ...(b2cl.size ? { b2cl: [...b2cl.values()] } : {}),
    ...(b2cs.size ? { b2cs: [...b2cs.values()].filter((x) => x.txval !== 0) } : {}),
    ...(expInv.size ? { exp: [...expInv.values()] } : {}),
    ...(cdnr.size ? { cdnr: [...cdnr.values()] } : {}),
    ...(cdnur.length ? { cdnur } : {}),
    ...(nil.size ? { nil: { inv: [...nil.values()] } } : {}),
    ...(hsnRows.length ? { hsn: { data: hsnRows } } : {}),
    ...(docRows.length ? { doc_issue: { doc_det: docRows } } : {}),
  };
  if (json.b2cs && !json.b2cs.length) delete json.b2cs;
  warn("", "Aggregate turnover (gt, cur_gt) is left as 0. Enter it in the GST offline tool or portal.");

  const col = (key, label, type = "text") => ({ key, label, type });
  const docCols = [col("number", "Number"), col("date", "Date"), col("party", "Customer")];
  const taxCols = [col("rate", "Rate %", "number"), col("taxable", "Taxable value", "money"), col("igst", "IGST", "money"), col("cgst", "CGST", "money"), col("sgst", "SGST / UTGST", "money"), col("value", "Invoice value", "money")];
  const totalsOf = (rows) => ({ taxable: sum(rows.map((r) => r.taxable)), igst: sum(rows.map((r) => r.igst)), cgst: sum(rows.map((r) => r.cgst)), sgst: sum(rows.map((r) => r.sgst)) });
  const tables = [
    { key: "b2b", title: "B2B invoices (4A)", note: "Registered customers", columns: [...docCols.slice(0, 2), col("gstin", "Customer GSTIN"), col("party", "Customer"), col("pos", "POS"), col("type", "Type"), ...taxCols], rows: flat.b2b },
    { key: "b2cl", title: "B2C large (5)", note: "Unregistered, inter-state, invoice above Rs 2.5 lakh", columns: [...docCols, col("pos", "POS"), ...taxCols], rows: flat.b2cl },
    { key: "b2cs", title: "B2C small (7)", note: "All other unregistered sales, summed by state and rate (net of credit notes)", columns: [col("pos", "POS"), col("type", "Supply"), ...taxCols.slice(0, 5)], rows: flat.b2cs },
    { key: "exp", title: "Exports (6A)", note: "Overseas customers", columns: [...docCols, col("type", "Type"), ...taxCols], rows: flat.exp },
    { key: "cdnr", title: "Credit notes, registered (9B)", note: "", columns: [...docCols.slice(0, 2), col("gstin", "Customer GSTIN"), col("party", "Customer"), col("against", "Against invoice"), col("pos", "POS"), ...taxCols], rows: flat.cdnr },
    { key: "cdnur", title: "Credit notes, unregistered (9B)", note: "Exports and B2C large only. Others are subtracted in B2C small.", columns: [...docCols, col("type", "Type"), col("against", "Against invoice"), ...taxCols], rows: flat.cdnur },
    { key: "nil", title: "Nil rated / exempt (8)", note: "Items with 0% GST, by supply type", columns: [col("sply_ty", "Supply type"), col("nil_amt", "Nil rated value", "money")], rows: [...nil.values()] },
    { key: "hsn", title: "HSN summary (12)", note: "Invoices less credit notes", columns: [col("hsn_sc", "HSN/SAC"), col("desc", "Description"), col("uqc", "UQC"), col("qty", "Quantity", "number"), col("rt", "Rate %", "number"), col("txval", "Taxable value", "money"), col("iamt", "IGST", "money"), col("camt", "CGST", "money"), col("samt", "SGST / UTGST", "money"), col("val", "Total value", "money")], rows: hsnRows },
    { key: "docs", title: "Documents issued (13)", note: "Number ranges, with cancelled counted", columns: [col("type", "Document"), col("from", "From"), col("to", "To"), col("totnum", "Total", "number"), col("cancel", "Cancelled", "number"), col("net_issue", "Net issued", "number")], rows: docRows.flatMap((g) => g.docs.map((x) => ({ type: g.doc_typ, ...x }))) },
  ].map((t) => ({ ...t, totals: ["b2b", "b2cl", "b2cs", "exp", "cdnr", "cdnur"].includes(t.key) ? totalsOf(t.rows) : null }));

  return { ok: errors.length === 0, errors, warnings, json, tables, three: { ...three, unreg: [...unreg3b.values()] }, counts: { invoices: invoices.length, creditNotes: creditNotes.length, cancelled: voided.length } };
};

exports.buildGstr3b = ({ supplier = {}, fp = "", gstr1 }) => {
  // The 3B figures come from the same pass as GSTR-1, so the two always agree.
  const t = gstr1?.three || { taxable: { txval: 0, iamt: 0, camt: 0, samt: 0 }, zero: { txval: 0, iamt: 0 }, nil: 0, unreg: [] };
  const json = {
    gstin: supplier.gstin || "", ret_period: fp,
    sup_details: {
      osup_det: { txval: t.taxable.txval, iamt: t.taxable.iamt, camt: t.taxable.camt, samt: t.taxable.samt, csamt: 0 },
      osup_zero: { txval: t.zero.txval, iamt: t.zero.iamt, csamt: 0 },
      osup_nil_exmp: { txval: t.nil },
      isup_rev: { txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 },
      osup_nongst: { txval: 0 },
    },
    inter_sup: { unreg_details: t.unreg, comp_details: [], uin_details: [] },
  };
  return { json };
};
