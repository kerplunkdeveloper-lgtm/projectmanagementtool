// Report tables built from plain documents. No database here, so every figure can be tested on its own.
// Each report returns { title, columns, rows, totals, summary, note }. Column types: text, money, number, date.
const { r2, payState } = require("./invoiceCalc");

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const sum = (rows, k) => r2(rows.reduce((s, r) => s + (Number(r[k]) || 0), 0));
const totalsOf = (rows, keys) => Object.fromEntries(keys.map((k) => [k, sum(rows, k)]));
const text = (key, label) => ({ key, label, type: "text" });
const money = (key, label) => ({ key, label, type: "money" });
const num = (key, label) => ({ key, label, type: "number" });
const date = (key, label) => ({ key, label, type: "date" });

// Credit notes reduce sales, so their lines and totals count with a minus sign
const signed = (cn, s = -1) => ({
  ...cn, isCredit: true,
  totals: Object.fromEntries(Object.entries(cn.totals || {}).map(([k, v]) => [k, typeof v === "number" && !["tdsPercent"].includes(k) ? r2(v * s) : v])),
  lines: (cn.lines || []).map((l) => ({ ...l, quantity: (l.quantity || 0) * s, taxable: r2((l.taxable || 0) * s), cgst: r2((l.cgst || 0) * s), sgst: r2((l.sgst || 0) * s), igst: r2((l.igst || 0) * s), total: r2((l.total || 0) * s) })),
});

exports.salesByCustomer = (invoices, creditNotes) => {
  const map = new Map();
  const get = (d) => {
    const k = String(d.customer);
    if (!map.has(k)) map.set(k, { customer: d.customerName, invoices: 0, taxable: 0, tax: 0, total: 0, credits: 0 });
    return map.get(k);
  };
  for (const i of invoices) { const g = get(i); g.invoices++; g.taxable = r2(g.taxable + i.totals.taxable); g.tax = r2(g.tax + i.totals.tax); g.total = r2(g.total + i.totals.total); }
  for (const c of creditNotes) { const g = get(c); g.credits = r2(g.credits + c.totals.total); }
  const rows = [...map.values()].map((g) => ({ ...g, net: r2(g.total - g.credits) })).sort((a, b) => b.net - a.net);
  return {
    title: "Sales by customer",
    columns: [text("customer", "Customer"), num("invoices", "Invoices"), money("taxable", "Taxable value"), money("tax", "GST"), money("total", "Invoiced"), money("credits", "Credit notes"), money("net", "Net sales")],
    rows, totals: { ...totalsOf(rows, ["invoices", "taxable", "tax", "total", "credits", "net"]) },
    note: "Issued invoices by invoice date, less credit notes. Void invoices and drafts are left out.",
  };
};

const lineGroups = (docs, keyOf, init) => {
  const map = new Map();
  for (const d of docs) {
    for (const l of d.lines || []) {
      const k = keyOf(l);
      if (!map.has(k)) map.set(k, init(l));
      const g = map.get(k);
      g.quantity = r2(g.quantity + (l.quantity || 0));
      g.taxable = r2(g.taxable + (l.taxable || 0));
      g.cgst = r2(g.cgst + (l.cgst || 0));
      g.sgst = r2(g.sgst + (l.sgst || 0));
      g.igst = r2(g.igst + (l.igst || 0));
    }
  }
  return [...map.values()].map((g) => ({ ...g, tax: r2(g.cgst + g.sgst + g.igst), total: r2(g.taxable + g.cgst + g.sgst + g.igst) }));
};
const zero = { quantity: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 };

exports.salesByItem = (invoices, creditNotes) => {
  const rows = lineGroups([...invoices, ...creditNotes.map((c) => signed(c))], (l) => `${String(l.name).toLowerCase()}|${l.hsnSac || ""}`, (l) => ({ item: l.name, hsnSac: l.hsnSac || "", unit: l.unit || "", ...zero }))
    .sort((a, b) => b.taxable - a.taxable);
  return {
    title: "Sales by item",
    columns: [text("item", "Item / service"), text("hsnSac", "HSN/SAC"), num("quantity", "Quantity"), money("taxable", "Taxable value"), money("tax", "GST"), money("total", "Total")],
    rows, totals: totalsOf(rows, ["taxable", "tax", "total"]),
    note: "Line items of issued invoices, less credit note lines.",
  };
};

const BUCKETS = ["notDue", "d1_15", "d16_30", "d31_45", "d45plus"];
exports.aging = (invoices, today = new Date()) => {
  const rows = [];
  for (const i of invoices) {
    const s = payState(i, today);
    if (s.balance <= 0.004) continue;
    const b = !s.overdue ? 0 : s.daysOverdue <= 15 ? 1 : s.daysOverdue <= 30 ? 2 : s.daysOverdue <= 45 ? 3 : 4;
    const row = { customer: i.customerName, number: i.number, date: day(i.date), dueDate: day(i.dueDate), daysOverdue: s.daysOverdue, balance: s.balance };
    BUCKETS.forEach((k, n) => { row[k] = n === b ? s.balance : 0; });
    rows.push(row);
  }
  rows.sort((a, b) => a.customer.localeCompare(b.customer) || a.dueDate.localeCompare(b.dueDate));
  return {
    title: "Receivables aging",
    columns: [text("customer", "Customer"), text("number", "Invoice"), date("date", "Invoice date"), date("dueDate", "Due date"), num("daysOverdue", "Days overdue"), money("notDue", "Not due"), money("d1_15", "1-15 days"), money("d16_30", "16-30 days"), money("d31_45", "31-45 days"), money("d45plus", "Over 45 days"), money("balance", "Balance")],
    rows, totals: totalsOf(rows, [...BUCKETS, "balance"]),
    note: "All unpaid issued invoices as of today. Payments, credits and write-offs are already taken off.",
  };
};

exports.payments = (payments) => {
  const rows = payments.map((p) => ({ date: day(p.date), receipt: p.receiptNumber, invoice: p.invoiceNumber, customer: p.customerName, mode: p.mode, reference: p.reference || "", amount: p.amount })).sort((a, b) => a.date.localeCompare(b.date));
  const byMode = new Map();
  for (const p of payments) byMode.set(p.mode, r2((byMode.get(p.mode) || 0) + p.amount));
  return {
    title: "Payments received",
    columns: [date("date", "Date"), text("receipt", "Receipt"), text("invoice", "Invoice"), text("customer", "Customer"), text("mode", "Mode"), text("reference", "Reference"), money("amount", "Amount")],
    rows, totals: totalsOf(rows, ["amount"]),
    summary: [...byMode.entries()].map(([label, value]) => ({ label, value })),
    note: "Payments recorded in the period, by payment date. Credit note refunds are not included.",
  };
};

exports.expenses = (expenses, groupBy = "category") => {
  let rows;
  let columns;
  if (groupBy === "detail") {
    rows = expenses.map((e) => ({ date: day(e.date), category: e.category, vendor: e.vendor, description: e.description, customer: e.customerName, billing: e.billingStatus, amount: e.amount, tax: e.taxAmount, total: e.total })).sort((a, b) => a.date.localeCompare(b.date));
    columns = [date("date", "Date"), text("category", "Category"), text("vendor", "Vendor"), text("description", "Description"), text("customer", "Customer"), text("billing", "Billing"), money("amount", "Amount"), money("tax", "GST paid"), money("total", "Total")];
  } else {
    const keyOf = { customer: (e) => e.customerName || "(No customer)", month: (e) => day(e.date).slice(0, 7), category: (e) => e.category }[groupBy] || ((e) => e.category);
    const map = new Map();
    for (const e of expenses) {
      const k = keyOf(e);
      const g = map.get(k) || { group: k, count: 0, amount: 0, tax: 0, total: 0 };
      g.count++; g.amount = r2(g.amount + e.amount); g.tax = r2(g.tax + e.taxAmount); g.total = r2(g.total + e.total);
      map.set(k, g);
    }
    rows = [...map.values()].sort((a, b) => (groupBy === "month" ? a.group.localeCompare(b.group) : b.total - a.total));
    columns = [text("group", { customer: "Customer", month: "Month", category: "Category" }[groupBy] || "Category"), num("count", "Entries"), money("amount", "Amount"), money("tax", "GST paid"), money("total", "Total")];
  }
  const unbilled = expenses.filter((e) => e.billingStatus === "Unbilled");
  return {
    title: "Expenses",
    columns, rows, totals: totalsOf(rows, ["count", "amount", "tax", "total"]),
    summary: [{ label: "Billable, not yet invoiced", value: r2(unbilled.reduce((s, e) => s + e.total, 0)) }],
    note: "Expenses by expense date.",
  };
};

exports.gstSummary = (invoices, creditNotes, expenses) => {
  const sumTax = (docs) => ({ taxable: sum(docs.map((d) => d.totals), "taxable"), cgst: sum(docs.map((d) => d.totals), "cgst"), sgst: sum(docs.map((d) => d.totals), "sgst"), igst: sum(docs.map((d) => d.totals), "igst") });
  const out = sumTax(invoices);
  const cn = sumTax(creditNotes);
  const rowOf = (label, v, extra = {}) => ({ label, taxable: v.taxable, cgst: v.cgst, sgst: v.sgst, igst: v.igst, tax: r2(v.cgst + v.sgst + v.igst), ...extra });
  const net = { taxable: r2(out.taxable - cn.taxable), cgst: r2(out.cgst - cn.cgst), sgst: r2(out.sgst - cn.sgst), igst: r2(out.igst - cn.igst) };
  const itcTax = sum(expenses, "taxAmount");
  const itcBase = sum(expenses, "amount");
  const rows = [
    rowOf("Outward supplies (issued invoices)", out),
    rowOf("Less: credit notes", { taxable: -cn.taxable, cgst: -cn.cgst, sgst: -cn.sgst, igst: -cn.igst }),
    rowOf("Net output tax", net),
    { label: "Input tax on expenses (estimate)", taxable: itcBase, cgst: 0, sgst: 0, igst: 0, tax: itcTax },
    { label: "Net GST payable (estimate)", taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: r2(rowOf("", net).tax - itcTax) },
  ];
  return {
    title: "GST summary",
    columns: [text("label", ""), money("taxable", "Taxable value"), money("cgst", "CGST"), money("sgst", "SGST / UTGST"), money("igst", "IGST"), money("tax", "Total GST")],
    rows, totals: null,
    note: "An estimate for planning, not a return. Expense GST is not split into CGST/SGST/IGST and input credit eligibility must be checked by your accountant before filing GSTR-3B.",
  };
};

exports.hsnSummary = (invoices, creditNotes) => {
  const rows = lineGroups([...invoices, ...creditNotes.map((c) => signed(c))], (l) => `${l.hsnSac || ""}|${l.taxRate}`, (l) => ({ hsnSac: l.hsnSac || "(none)", unit: l.unit || "", taxRate: l.taxRate, ...zero }))
    .sort((a, b) => a.hsnSac.localeCompare(b.hsnSac));
  const missing = rows.filter((r) => r.hsnSac === "(none)").length;
  return {
    title: "HSN / SAC summary",
    columns: [text("hsnSac", "HSN/SAC"), text("unit", "Unit"), num("taxRate", "GST %"), num("quantity", "Quantity"), money("taxable", "Taxable value"), money("cgst", "CGST"), money("sgst", "SGST / UTGST"), money("igst", "IGST"), money("total", "Total value")],
    rows, totals: totalsOf(rows, ["taxable", "cgst", "sgst", "igst", "total"]),
    note: missing ? "Some lines have no HSN/SAC code. Add the code on the item so this table is complete for GSTR-1." : "Issued invoices less credit notes, grouped by HSN/SAC and rate (as needed for GSTR-1).",
  };
};

exports.salesRegister = (invoices, creditNotes) => {
  const rows = [...invoices.map((i) => ({ ...i, kind: "Invoice" })), ...creditNotes.map((c) => ({ ...signed(c), kind: "Credit note" }))].map((d) => ({
    date: day(d.date), type: d.customerInfo?.gstin ? "B2B" : "B2C", doc: d.kind, number: d.number, customer: d.customerName, gstin: d.customerInfo?.gstin || "", place: d.placeOfSupply || "",
    taxable: d.totals.taxable, cgst: d.totals.cgst, sgst: d.totals.sgst, igst: d.totals.igst, total: d.totals.total,
  })).sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  return {
    title: "Sales register",
    columns: [date("date", "Date"), text("type", "B2B / B2C"), text("doc", "Document"), text("number", "Number"), text("customer", "Customer"), text("gstin", "GSTIN"), text("place", "Place of supply"), money("taxable", "Taxable value"), money("cgst", "CGST"), money("sgst", "SGST / UTGST"), money("igst", "IGST"), money("total", "Total")],
    rows, totals: totalsOf(rows, ["taxable", "cgst", "sgst", "igst", "total"]),
    note: "Document-wise sales data to prepare GSTR-1. Credit notes are shown with a minus sign.",
  };
};

exports.projectHours = (projects, entries, allHours = new Map()) => {
  const rows = projects.map((p) => {
    const mine = entries.filter((e) => String(e.project) === String(p._id));
    const hours = sum(mine, "hours");
    const money2 = (list) => r2(list.reduce((s, e) => s + e.hours * e.rate, 0));
    const total = allHours.get(String(p._id)) ?? hours;
    return {
      project: p.name, customer: p.customerName, method: p.billingMethod, status: p.status, hours,
      billableHours: sum(mine.filter((e) => e.billable), "hours"),
      unbilled: money2(mine.filter((e) => e.billingStatus === "Unbilled")), billed: money2(mine.filter((e) => e.billingStatus === "Invoiced")),
      budgetHours: p.budgetHours || 0, usedPercent: p.budgetHours > 0 ? r2((total / p.budgetHours) * 100) : "",
    };
  }).filter((r) => r.hours > 0 || r.status === "Active").sort((a, b) => b.hours - a.hours);
  return {
    title: "Project hours",
    columns: [text("project", "Project"), text("customer", "Customer"), text("method", "Billing"), text("status", "Status"), num("hours", "Hours"), num("billableHours", "Billable hours"), money("unbilled", "Unbilled value"), money("billed", "Billed value"), num("budgetHours", "Budget hours"), num("usedPercent", "Budget used %")],
    rows, totals: totalsOf(rows, ["hours", "billableHours", "unbilled", "billed"]),
    note: "Hours logged in the period. Budget used % counts all hours ever logged on the project. Active projects with no time are listed too.",
  };
};

exports.timesheet = (entries) => {
  const rows = entries.map((e) => ({ date: day(e.date), project: e.projectName, customer: e.customerName, task: e.task, notes: e.notes || "", hours: e.hours, rate: e.rate, amount: r2(e.hours * e.rate), billing: e.billingStatus }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.project.localeCompare(b.project));
  return {
    title: "Timesheet",
    columns: [date("date", "Date"), text("project", "Project"), text("customer", "Customer"), text("task", "Task"), text("notes", "Notes"), num("hours", "Hours"), money("rate", "Rate"), money("amount", "Amount"), text("billing", "Billing")],
    rows, totals: totalsOf(rows, ["hours", "amount"]),
    note: "Every time entry in the period, by date.",
  };
};

exports.tds = (invoices) => {
  const rows = invoices.filter((i) => (i.totals.tds || 0) > 0).map((i) => ({ date: day(i.date), number: i.number, customer: i.customerName, taxable: i.totals.taxable, tdsPercent: i.totals.tdsPercent, tds: i.totals.tds, payable: i.totals.payable })).sort((a, b) => a.date.localeCompare(b.date));
  return {
    title: "TDS receivable",
    columns: [date("date", "Date"), text("number", "Invoice"), text("customer", "Customer"), money("taxable", "Taxable value"), num("tdsPercent", "TDS %"), money("tds", "TDS held back"), money("payable", "Net payable")],
    rows, totals: totalsOf(rows, ["taxable", "tds", "payable"]),
    note: "TDS the customer will deduct, to match against Form 26AS.",
  };
};
