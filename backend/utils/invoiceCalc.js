// Pure invoice maths: no database, so it can be tested on its own.
// Amounts are rupees rounded to 2 decimals. Every figure the invoice shows is computed here, never in the browser.
const { findState } = require("./indiaStates");

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

exports.r2 = r2;
exports.GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

// How GST applies to one supply.
//  intra  -> CGST + SGST (UTGST in a union territory without a legislature)
//  inter  -> IGST
//  none   -> no tax charged (supplier not registered, or export under LUT)
exports.supplyKind = ({ supplierGstin, supplierState, placeOfSupply, gstTreatment }) => {
  if (!supplierGstin) return { kind: "none", reason: "Supplier is not GST registered" };
  if (gstTreatment === "Overseas") return { kind: "none", reason: "Export under LUT (zero rated)" };
  const from = findState(supplierState);
  const to = findState(placeOfSupply);
  if (!from) return { kind: "invalid", reason: "Set your business state in Settings" };
  if (!to) return { kind: "invalid", reason: "Choose the place of supply" };
  if (gstTreatment === "SEZ") return { kind: "inter", reason: "SEZ supply is charged IGST", ut: false };
  return from.code === to.code ? { kind: "intra", ut: to.ut } : { kind: "inter", ut: false };
};

// input: { lines, discountType, discountValue, shipping, adjustment, tdsPercent, roundOff, supply }
exports.calculate = (input) => {
  const supply = input.supply || { kind: "none" };
  const rows = (input.lines || []).map((l) => {
    const quantity = Math.max(0, num(l.quantity));
    const rate = Math.max(0, num(l.rate));
    const gross = r2(quantity * rate);
    const type = l.discountType === "amount" ? "amount" : "percent";
    const dv = Math.max(0, num(l.discountValue));
    const discount = type === "percent" ? r2(gross * clamp(dv, 0, 100) / 100) : r2(Math.min(dv, gross));
    return { ...l, quantity, rate, gross, discount, net: r2(gross - discount), taxRate: Math.max(0, num(l.taxRate)) };
  });

  const lineNet = r2(rows.reduce((s, r) => s + r.net, 0));
  const lineDiscount = r2(rows.reduce((s, r) => s + r.discount, 0));

  // Invoice-level discount reduces the value on which tax is charged, so it is shared out over the lines
  const dType = input.discountType === "amount" ? "amount" : "percent";
  const dValue = Math.max(0, num(input.discountValue));
  const discount = dType === "percent" ? r2(lineNet * clamp(dValue, 0, 100) / 100) : r2(Math.min(dValue, lineNet));
  let left = discount;
  rows.forEach((r, i) => {
    const share = i === rows.length - 1 ? left : r2(lineNet ? (discount * r.net) / lineNet : 0);
    r.share = Math.min(share, r.net);
    left = r2(left - r.share);
  });

  const useTax = supply.kind === "intra" || supply.kind === "inter";
  rows.forEach((r) => {
    r.taxable = r2(r.net - r.share);
    r.cgst = r.sgst = r.igst = 0;
    if (useTax && supply.kind === "intra") {
      r.cgst = r2((r.taxable * r.taxRate) / 200);
      r.sgst = r2((r.taxable * r.taxRate) / 200);
    } else if (useTax) {
      r.igst = r2((r.taxable * r.taxRate) / 100);
    }
    r.tax = r2(r.cgst + r.sgst + r.igst);
    r.total = r2(r.taxable + r.tax);
  });

  const sum = (k) => r2(rows.reduce((s, r) => s + r[k], 0));
  const taxable = sum("taxable");
  const cgst = sum("cgst");
  const sgst = sum("sgst");
  const igst = sum("igst");
  const tax = r2(cgst + sgst + igst);
  const shipping = Math.max(0, r2(num(input.shipping)));
  const adjustment = r2(num(input.adjustment));
  const before = r2(taxable + tax + shipping + adjustment);
  const total = input.roundOff === false ? before : Math.round(before);
  const tdsPercent = clamp(num(input.tdsPercent), 0, 100);
  // TDS is worked out on the value before GST, and is held back from what the customer pays us
  const tds = r2((taxable * tdsPercent) / 100);

  // Tax summary by HSN/SAC and rate (printed on GST invoices)
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.hsnSac || ""}|${r.taxRate}`;
    const g = groups.get(key) || { hsnSac: r.hsnSac || "", taxRate: r.taxRate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    g.taxable = r2(g.taxable + r.taxable);
    g.cgst = r2(g.cgst + r.cgst);
    g.sgst = r2(g.sgst + r.sgst);
    g.igst = r2(g.igst + r.igst);
    groups.set(key, g);
  }

  return {
    supply,
    lines: rows,
    totals: {
      subTotal: lineNet,
      lineDiscount,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      tax,
      shipping,
      adjustment,
      roundOff: r2(total - before),
      total,
      tdsPercent,
      tds,
      payable: r2(total - tds),
      secondTaxLabel: supply.ut ? "UTGST" : "SGST",
    },
    taxSummary: [...groups.values()],
  };
};

// Document and payment state, kept apart: a sent invoice can also be part paid or overdue.
exports.payState = (inv, today = new Date()) => {
  const payable = inv.totals?.payable || 0;
  const paid = r2(inv.amountPaid || 0);
  const writtenOff = r2(inv.writeOff?.amount || 0);
  const credits = r2(inv.creditApplied || 0);
  const balance = Math.max(0, r2(payable - paid - credits - writtenOff));
  const issued = inv.status === "Sent";
  const day = (d) => new Date(d).setHours(0, 0, 0, 0);
  const overdue = issued && balance > 0.004 && inv.dueDate && day(inv.dueDate) < day(today);
  let paymentStatus = "Unpaid";
  if (payable > 0 && balance <= 0.004) paymentStatus = writtenOff > 0 && paid + credits < payable ? "Written Off" : "Paid";
  else if (paid > 0 || credits > 0) paymentStatus = "Partially Paid";
  let displayStatus = inv.status;
  if (issued) displayStatus = overdue ? "Overdue" : paymentStatus === "Unpaid" ? "Sent" : paymentStatus;
  const daysOverdue = overdue ? Math.floor((day(today) - day(inv.dueDate)) / 86400000) : 0;
  return { paid, credits, writtenOff, balance, paymentStatus, overdue: !!overdue, daysOverdue, displayStatus };
};

exports.dueDateFrom = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + Math.max(0, Math.round(num(days))));
  return d;
};
