// Fills the Invoice workspace with sample data so every screen has something to show:
// customers, items, invoices in every state, payments, quotes, credit notes, recurring profiles, expenses, projects, timesheets,
// retainers (advances) and delivery challans.
//   node scripts/seedInvoiceSample.js <invoice-user-email>            adds (or refreshes) the sample data
//   node scripts/seedInvoiceSample.js <invoice-user-email> --remove   removes the sample data only
// Writes to the database in backend/.env, for that one account only. Every row it makes is marked `sample: true`,
// so removing never touches data you entered yourself. It does NOT use your real invoice number series (sample
// numbers are DEMO-...) and does NOT change Business Settings.
const path = require("path");
const mongoose = require("mongoose");
const calc = require("../utils/invoiceCalc");

const { r2 } = calc;
const SUPPLIER = {
  businessName: "Kerplunk Media (sample)", gstin: "33AABCK1234F1Z5", pan: "AABCK1234F", state: "Tamil Nadu", address: "12, Anna Salai", city: "Chennai", pincode: "600002",
  phone: "9876500000", email: "accounts@example.com",
  bank: { accountName: "Kerplunk Media", bankName: "Sample Bank", accountNumber: "000123456789", ifsc: "SBIN0000001", branch: "Anna Salai", upi: "kerplunk@sample" },
  lutNumber: "AD330000000001A", signatureName: "Authorised Signatory",
};

const pad = (n) => String(n).padStart(2, "0");
const dayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = (s) => new Date(`${s}T00:00:00.000Z`);

// Builds every sample document in memory (no database), so it can be checked on its own.
exports.build = (org, supplierOverride, now = new Date()) => {
  const supplier = supplierOverride || SUPPLIER;
  const ago = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return utc(dayStr(d)); };
  const plus = (date, n) => { const d = new Date(date); d.setUTCDate(d.getUTCDate() + n); return d; };
  const firstOfMonth = (offset) => utc(dayStr(new Date(now.getFullYear(), now.getMonth() + offset, 1)));
  const id = () => new mongoose.Types.ObjectId();
  const by = { createdBy: org, sample: true, org };
  const act = (action, note = "", at = new Date()) => ({ at, by: org, byName: "Invoice User", action, note });

  // ---- customers ----
  const C = {};
  const cust = (key, v) => {
    const addr = { line1: v.line1, line2: "", city: v.city, state: v.state, pincode: v.pincode, country: v.country || "India" };
    C[key] = { _id: id(), ...by, type: v.type || "Business", displayName: v.name, companyName: v.company || v.name, contactName: v.contact, email: v.email, phone: v.phone, whatsapp: v.phone,
      gstTreatment: v.treat, gstin: v.gstin || "", pan: v.pan || "", placeOfSupply: v.state === "" ? "" : v.pos || v.state, billing: addr, shipping: addr, paymentTermsDays: v.terms ?? 15, notes: "[SAMPLE] demo customer", status: v.status || "Active" };
  };
  cust("acme", { name: "Acme Retail Pvt Ltd", contact: "Ravi Kumar", email: "ravi@acme.example", phone: "9840011111", treat: "Registered Business", gstin: "33AABCA1234F1Z5", pan: "AABCA1234F", line1: "45, Mount Road", city: "Chennai", state: "Tamil Nadu", pincode: "600006", terms: 15 });
  cust("bluewave", { name: "Bluewave Foods", contact: "Meera Shetty", email: "meera@bluewave.example", phone: "9845022222", treat: "Registered Business", gstin: "29AABCB5678G1Z3", pan: "AABCB5678G", line1: "7, MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560001", terms: 30 });
  cust("cafe", { name: "Chennai Cafe", type: "Individual", contact: "Karthik", email: "karthik@cafe.example", phone: "9840033333", treat: "Unregistered Business", line1: "3, Beach Road", city: "Chennai", state: "Tamil Nadu", pincode: "600041", terms: 15 });
  cust("clinic", { name: "Sunrise Clinic", contact: "Dr. Anitha", email: "anitha@sunrise.example", phone: "9840044444", treat: "Registered Business", gstin: "33AABCS9012H1Z1", pan: "AABCS9012H", line1: "22, Cathedral Road", city: "Chennai", state: "Tamil Nadu", pincode: "600086", terms: 15 });
  cust("globex", { name: "Globex Inc", contact: "John Miller", email: "john@globex.example", phone: "+14155550123", treat: "Overseas", line1: "500 Market Street", city: "San Francisco", state: "California", pincode: "94105", country: "United States", pos: "Other Territory", terms: 30 });
  cust("old", { name: "Old Town Traders", contact: "Suresh", email: "suresh@oldtown.example", phone: "9840055555", treat: "Unregistered Business", line1: "9, Bazaar Street", city: "Madurai", state: "Tamil Nadu", pincode: "625001", status: "Inactive" });

  // ---- items ----
  const I = {};
  const item = (key, name, type, hsn, unit, rate, tax, description) => { I[key] = { _id: id(), ...by, name, type, sku: `SAMPLE-${key.toUpperCase()}`, hsnSac: hsn, unit, rate, taxRate: tax, description, status: "Active" }; };
  item("seo", "SEO Retainer (monthly)", "Service", "998361", "months", 25000, 18, "Monthly SEO and reporting");
  item("smm", "Social Media Management", "Service", "998361", "months", 30000, 18, "Posts, stories and community");
  item("shoot", "Video Shoot (half day)", "Service", "998397", "days", 15000, 18, "Camera crew and basic edit");
  item("web", "Website Design", "Service", "998314", "nos", 60000, 18, "Up to 8 pages");
  item("host", "Hosting (yearly)", "Service", "998315", "nos", 5000, 18, "Managed hosting and SSL");
  item("logo", "Logo Design", "Service", "998391", "nos", 8000, 18, "3 concepts, 2 revisions");
  item("brochure", "Printed Brochures (100)", "Goods", "4911", "box", 3500, 12, "A4 tri-fold, matte");

  const line = (key, qty, extra = {}) => { const it = I[key]; return { item: it._id, name: it.name, description: it.description, hsnSac: it.hsnSac, unit: it.unit, quantity: qty, rate: extra.rate ?? it.rate, taxRate: extra.taxRate ?? it.taxRate, discountType: extra.dt || "percent", discountValue: extra.dv || 0 }; };
  const custLine = (name, description, rate, tax, hsn = "") => ({ item: null, name, description, hsnSac: hsn, unit: "nos", quantity: 1, rate, taxRate: tax, discountType: "percent", discountValue: 0 });

  // Works out supply and every amount the same way the app does, and returns the shared document fields
  const compose = (ck, lines, o = {}) => {
    const c = C[ck];
    const supply = calc.supplyKind({ supplierGstin: supplier.gstin, supplierState: supplier.state, placeOfSupply: c.placeOfSupply, gstTreatment: c.gstTreatment });
    if (supply.kind === "invalid") throw new Error(`Sample data: ${supply.reason}`);
    const r = calc.calculate({ lines, supply, discountType: o.discountType, discountValue: o.discountValue, shipping: o.shipping, tdsPercent: o.tdsPercent, roundOff: true });
    return {
      customer: c._id, customerName: c.displayName,
      customerInfo: { gstin: c.gstin, gstTreatment: c.gstTreatment, email: c.email, phone: c.phone, whatsapp: c.whatsapp, billing: c.billing, shipping: c.shipping },
      placeOfSupply: c.placeOfSupply, gstTreatment: c.gstTreatment, supplyKind: supply.kind, supplyNote: supply.reason || "", currency: "INR",
      lines: r.lines, discountType: o.discountType === "amount" ? "amount" : "percent", discountValue: o.discountValue || 0, shipping: r.totals.shipping, adjustment: 0,
      tdsPercent: r.totals.tdsPercent, roundOff: true, totals: r.totals, taxSummary: r.taxSummary,
    };
  };

  // ---- invoices ----
  const invoices = [];
  const payments = [];
  let invSeq = 0;
  let rcSeq = 0;
  const invoice = (ck, lines, o) => {
    const doc = compose(ck, lines, o);
    const date = o.date;
    const terms = o.terms ?? C[ck].paymentTermsDays;
    const inv = {
      _id: o.id || id(), ...by, ...doc, salesperson: "Sample data", orderNumber: o.po || "", date, dueDate: plus(date, terms), paymentTermsDays: terms,
      status: o.status || "Sent", amountPaid: 0, creditApplied: o.creditApplied || 0, notes: "Thank you for your business.", terms: "Payment is due by the due date. Late payments may attract interest.",
      activity: [act("Created", "", date)], recurringKey: o.recurringKey, recurring: o.recurring, sourceQuote: o.sourceQuote,
    };
    if (inv.status !== "Draft") {
      invSeq += 1;
      inv.seq = 0; // sample numbers do not use the real invoice series
      inv.number = `DEMO-INV-${String(invSeq).padStart(3, "0")}`;
      inv.supplier = supplier;
      inv.issuedAt = date;
      inv.sentAt = date;
      inv.activity.push(act("Issued", inv.number, date));
    }
    if (inv.status === "Void") { inv.voidedAt = plus(date, 1); inv.voidReason = o.voidReason || "Raised by mistake"; inv.activity.push(act("Voided", inv.voidReason, inv.voidedAt)); }
    for (const [amount, mode, onDay, reference] of o.pay || []) {
      rcSeq += 1;
      const when = onDay instanceof Date ? onDay : plus(date, onDay);
      const receipt = `DEMO-RC-${String(rcSeq).padStart(3, "0")}`;
      payments.push({ _id: id(), ...by, invoice: inv._id, invoiceNumber: inv.number, customer: inv.customer, customerName: inv.customerName, receiptNumber: receipt, amount: amount === "full" ? inv.totals.payable : amount === "rest" ? r2(inv.totals.payable - inv.amountPaid - inv.creditApplied) : amount, date: when, mode, reference: reference || "", notes: "[SAMPLE]", recordedBy: org });
      const p = payments[payments.length - 1];
      inv.amountPaid = r2(inv.amountPaid + p.amount);
      inv.activity.push(act("Payment recorded", `${receipt}: ${p.amount}`, when));
    }
    if (o.writeOffRest) {
      const balance = r2(inv.totals.payable - inv.amountPaid - inv.creditApplied);
      inv.writeOff = { amount: balance, reason: o.writeOffRest, at: plus(date, 90) };
      inv.activity.push(act("Written off", `${balance}: ${o.writeOffRest}`, inv.writeOff.at));
    }
    invoices.push(inv);
    return inv;
  };

  const i1 = invoice("acme", [line("seo", 1), line("smm", 1)], { date: ago(75), pay: [["full", "UPI", 12, "UPI-88231"]] });
  const i2 = invoice("bluewave", [line("web", 1), line("host", 1)], { date: ago(50), terms: 30, po: "PO-2291", pay: [[40000, "Bank Transfer", 20, "NEFT-77120"], ["rest", "UPI", 32, "UPI-99314"]] });
  const i3 = invoice("cafe", [line("logo", 1), line("brochure", 2)], { date: ago(45), terms: 15 }); // overdue about 30 days
  const i4 = invoice("acme", [line("shoot", 3, { dt: "percent", dv: 10 })], { date: ago(25), terms: 15, pay: [[10000, "Cheque", 13, "CHQ-004512"]] }); // overdue, part paid
  const i5 = invoice("clinic", [line("smm", 1)], { date: ago(5), terms: 15, tdsPercent: 10 }); // not due yet, with TDS
  const i6 = invoice("globex", [line("seo", 3, { rate: 90000, taxRate: 0 })], { date: ago(8), terms: 30 }); // export, no GST
  const i7 = invoice("acme", [line("seo", 1)], { date: ago(0), status: "Draft" });
  const i8 = invoice("cafe", [line("logo", 2)], { date: ago(60), status: "Void", voidReason: "Raised to the wrong customer" });
  const i9 = invoice("clinic", [line("logo", 1)], { date: ago(100), terms: 15, pay: [[7000, "UPI", 20, "UPI-55120"]], writeOffRest: "Customer closed; balance not recoverable" });
  const cn2Id = id();
  const i10 = invoice("bluewave", [line("shoot", 2)], { date: ago(35), terms: 15, creditApplied: 5900 });
  const q4Id = id();
  const i11 = invoice("acme", [line("web", 1)], { date: ago(14), terms: 15, sourceQuote: q4Id, pay: [[30000, "Bank Transfer", 3, "NEFT-61007"]] });

  // a recurring profile that has already made three invoices (two paid)
  const recId = id();
  const recDates = [-2, -1, 0].map(firstOfMonth);
  const recRuns = [];
  recDates.forEach((d, n) => {
    const inv = invoice("acme", [line("host", 1, { rate: 1500 }), line("seo", 1)], { date: d, terms: 15, recurring: recId, recurringKey: `${recId}:${dayStr(d).slice(0, 10)}`, pay: n < 2 ? [["full", "Bank Transfer", 6, `NEFT-${5000 + n}`]] : [] });
    recRuns.push({ run: n, date: d.toISOString().slice(0, 10), invoice: inv._id, number: inv.number, at: d });
  });

  // ---- expenses (some billable) ----
  const expenses = [];
  const expense = (o) => {
    const amount = o.amount;
    const taxAmount = r2((amount * (o.tax || 0)) / 100);
    const c = o.customer ? C[o.customer] : null;
    expenses.push({
      _id: id(), ...by, date: ago(o.days), category: o.category, vendor: o.vendor, description: o.description, amount, taxRate: o.tax || 0, taxAmount, total: r2(amount + taxAmount),
      paymentMode: o.mode || "UPI", reference: o.ref || "", notes: "[SAMPLE]", billable: !!o.billable, customer: c?._id, customerName: c?.displayName || "",
      billingStatus: o.billable ? (o.invoice ? "Invoiced" : "Unbilled") : "Non-billable", invoice: o.invoice?._id,
    });
  };
  expense({ days: 80, category: "Rent", vendor: "Anna Towers", description: "Office rent", amount: 25000, tax: 18, mode: "Bank Transfer", ref: "RENT-OCT" });
  expense({ days: 50, category: "Rent", vendor: "Anna Towers", description: "Office rent", amount: 25000, tax: 18, mode: "Bank Transfer", ref: "RENT-NOV" });
  expense({ days: 20, category: "Rent", vendor: "Anna Towers", description: "Office rent", amount: 25000, tax: 18, mode: "Bank Transfer", ref: "RENT-DEC" });
  expense({ days: 40, category: "Advertising & Marketing", vendor: "Google Ads", description: "Own brand campaign", amount: 12000, tax: 18, mode: "Card" });
  expense({ days: 30, category: "Utilities & Internet", vendor: "ACT Fibernet", description: "Office internet", amount: 1499, tax: 18, mode: "UPI" });
  expense({ days: 28, category: "Software & Subscriptions", vendor: "Adobe", description: "Creative Cloud team plan", amount: 4200, tax: 18, mode: "Card" });
  expense({ days: 18, category: "Meals & Entertainment", vendor: "Saravana Bhavan", description: "Team lunch", amount: 2100, tax: 5, mode: "Cash" });
  expense({ days: 15, category: "Office Supplies", vendor: "Stationery Mart", description: "Printer paper and toner", amount: 900, tax: 12, mode: "UPI" });
  expense({ days: 10, category: "Professional Fees", vendor: "R. Kumar & Co", description: "Accounting, quarterly", amount: 8000, tax: 18, mode: "Bank Transfer" });
  expense({ days: 6, category: "Bank Charges", vendor: "Sample Bank", description: "Account charges", amount: 350, tax: 0, mode: "Bank Transfer" });
  expense({ days: 9, category: "Travel", vendor: "Ola", description: "Cab to Acme meeting", amount: 1800, tax: 5, billable: true, customer: "acme" });
  expense({ days: 7, category: "Advertising & Marketing", vendor: "Meta Ads", description: "Campaign spend for Acme launch", amount: 15000, tax: 18, mode: "Card", billable: true, customer: "acme" });
  // two billable expenses already put on a draft invoice for Bluewave
  const bw1 = { days: 12, category: "Software & Subscriptions", vendor: "Envato", description: "Stock footage licence", amount: 4000, tax: 18, mode: "Card", billable: true, customer: "bluewave" };
  const bw2 = { days: 11, category: "Equipment", vendor: "Reel Rentals", description: "Lens and light rental for shoot", amount: 6500, tax: 18, mode: "UPI", billable: true, customer: "bluewave" };
  const i12 = invoice("bluewave", [custLine(bw1.description, "Software & Subscriptions", bw1.amount, 18), custLine(bw2.description, "Equipment", bw2.amount, 18)], { date: ago(0), status: "Draft" });
  i12.activity = [act("Created", "From 2 billable expenses")];
  expense({ ...bw1, invoice: i12 });
  expense({ ...bw2, invoice: i12 });

  // ---- projects and logged time ----
  const projects = [];
  const timeEntries = [];
  const project = (key, v) => {
    const c = C[v.customer];
    const p = { _id: id(), ...by, name: v.name, customer: c._id, customerName: c.displayName, description: v.description, billingMethod: v.method, rate: v.rate || 0, taxRate: 18, hsnSac: v.hsn || "", fixedAmount: v.fixed || 0, budgetHours: v.budget || 0, status: v.status || "Active", startDate: ago(v.startDays), tasks: v.tasks };
    projects.push(p);
    return p;
  };
  const entry = (p, days, hours, task, o = {}) => {
    const billable = p.billingMethod === "Hourly" && o.billable !== false;
    timeEntries.push({ _id: id(), ...by, project: p._id, projectName: p.name, customer: p.customer, customerName: p.customerName, date: ago(days), hours, task, notes: o.notes || "", billable, rate: billable ? p.rate : 0, billingStatus: billable ? (o.invoice ? "Invoiced" : "Unbilled") : "Non-billable", invoice: o.invoice?._id });
  };
  const pAcme = project("acme", { customer: "acme", name: "Website revamp", description: "New marketing site, 8 pages", method: "Hourly", rate: 1500, hsn: "998314", budget: 120, startDays: 45, tasks: ["Design", "Development", "QA"] });
  const pBlue = project("blue", { customer: "bluewave", name: "Brand shoot support", description: "On-set support and editing", method: "Hourly", rate: 1200, hsn: "998397", budget: 40, startDays: 20, tasks: ["Shoot", "Editing"] });
  const pClinic = project("clinic", { customer: "clinic", name: "Social media retainer", description: "Fixed monthly retainer, hours tracked for review", method: "Fixed", fixed: 30000, budget: 60, startDays: 90, tasks: ["Content", "Community"] });
  project("old", { customer: "old", name: "Website maintenance", description: "Internal upkeep, not billed", method: "Non-billable", status: "On Hold", startDays: 120, tasks: [] });
  // 32 hours already billed on an invoice
  const billedLines = [["Design", 12], ["Development", 20]];
  const i14 = invoice("acme", billedLines.map(([t, h]) => ({ item: null, name: `${pAcme.name} - ${t}`, description: "", hsnSac: "998314", unit: "hrs", quantity: h, rate: 1500, taxRate: 18, discountType: "percent", discountValue: 0 })), { date: ago(20), terms: 15 });
  [[34, 5, "Design"], [33, 7, "Design"], [30, 8, "Development"], [28, 12, "Development"]].forEach(([d, h, t]) => entry(pAcme, d, h, t, { invoice: i14, notes: "Billed" }));
  [[6, 4, "Design", "Homepage revisions"], [5, 6.5, "Development", "Contact form and blog"], [3, 2, "QA", "Cross-browser checks"], [1, 3.25, "Development", "Fixes from review"]].forEach(([d, h, t, n]) => entry(pAcme, d, h, t, { notes: n }));
  [[9, 3, "Shoot"], [8, 4.5, "Shoot"], [4, 6, "Editing"], [2, 2.5, "Editing"]].forEach(([d, h, t]) => entry(pBlue, d, h, t));
  [[14, 3, "Content"], [10, 2.5, "Community"], [4, 4, "Content"]].forEach(([d, h, t]) => entry(pClinic, d, h, t));
  entry(pClinic, 2, 1.5, "Community", { billable: false });

  // ---- quotes ----
  const quotes = [];
  let qSeq = 0;
  const quote = (ck, lines, o) => {
    const doc = compose(ck, lines, o);
    const q = { _id: o.id || id(), ...by, ...doc, salesperson: "Sample data", referenceNumber: o.ref || "", date: o.date, expiryDate: plus(o.date, o.valid ?? 15), status: o.status, notes: "Thank you for the opportunity.", terms: "Valid for the period shown. Prices exclude any third-party costs.", activity: [act("Created", "", o.date)] };
    delete q.tdsPercent;
    if (o.status !== "Draft") { qSeq += 1; q.seq = 0; q.number = `DEMO-QT-${String(qSeq).padStart(3, "0")}`; q.supplier = supplier; q.issuedAt = o.date; q.activity.push(act("Sent", q.number, o.date)); }
    if (["Accepted", "Invoiced"].includes(o.status)) { q.decidedAt = plus(o.date, 3); q.activity.push(act("Accepted", "", q.decidedAt)); }
    if (o.status === "Declined") { q.decidedAt = plus(o.date, 4); q.declineReason = "Went with a lower budget option"; q.activity.push(act("Declined", q.declineReason, q.decidedAt)); }
    if (o.invoice) q.invoice = o.invoice._id;
    quotes.push(q);
    return q;
  };
  quote("cafe", [line("logo", 1), line("brochure", 4)], { date: ago(0), status: "Draft" });
  quote("clinic", [line("web", 1), line("host", 1)], { date: ago(3), status: "Sent" });
  quote("bluewave", [line("seo", 6)], { date: ago(40), status: "Sent", valid: 15 }); // expired
  quote("acme", [line("web", 1)], { id: q4Id, date: ago(20), status: "Invoiced", invoice: i11 });
  quote("globex", [line("smm", 3, { rate: 80000, taxRate: 0 })], { date: ago(30), status: "Declined" });
  quote("acme", [line("shoot", 4)], { date: ago(6), status: "Accepted" });

  // ---- credit notes ----
  const creditNotes = [];
  let cnSeq = 0;
  const creditNote = (ck, lines, o) => {
    const doc = compose(ck, lines, {});
    delete doc.tdsPercent;
    const cn = { _id: o.id || id(), ...by, ...doc, date: o.date, status: o.status, reason: o.reason, notes: "[SAMPLE]", applied: 0, refunded: 0, allocations: [], refunds: [], activity: [act("Created", "", o.date)] };
    if (o.invoice) { cn.invoice = o.invoice._id; cn.invoiceNumber = o.invoice.number; }
    if (o.status !== "Draft") { cnSeq += 1; cn.seq = 0; cn.number = `DEMO-CN-${String(cnSeq).padStart(3, "0")}`; cn.supplier = supplier; cn.issuedAt = o.date; cn.activity.push(act("Issued", cn.number, o.date)); }
    if (o.applyTo) { cn.applied = o.applyTo[1]; cn.allocations.push({ invoice: o.applyTo[0]._id, invoiceNumber: o.applyTo[0].number, amount: o.applyTo[1], at: plus(o.date, 1) }); cn.activity.push(act("Applied", `${o.applyTo[1]} to ${o.applyTo[0].number}`, plus(o.date, 1))); }
    if (o.status === "Void") { cn.voidedAt = plus(o.date, 1); cn.voidReason = "Issued twice"; cn.activity.push(act("Voided", cn.voidReason, cn.voidedAt)); }
    creditNotes.push(cn);
    return cn;
  };
  creditNote("acme", [custLine("Shoot discount (1 day not delivered)", "", 2000, 18, "998397")], { date: ago(10), status: "Open", reason: "Part of the service was not delivered", invoice: i4 });
  creditNote("bluewave", [custLine("Rework credit", "Re-shoot at our cost", 10000, 18, "998397")], { id: cn2Id, date: ago(30), status: "Open", reason: "Re-shoot at our cost", invoice: i10, applyTo: [i10, 5900] });
  creditNote("clinic", [custLine("Logo revision credit", "", 1500, 18, "998391")], { date: ago(1), status: "Draft", reason: "Goodwill" });
  creditNote("cafe", [custLine("Duplicate billing", "", 8000, 18, "998391")], { date: ago(55), status: "Void", reason: "Duplicate entry", invoice: i8 });

  // ---- recurring profiles ----
  const recurring = [];
  const tpl = (lines, extra = {}) => ({ placeOfSupply: C.acme.placeOfSupply, gstTreatment: C.acme.gstTreatment, salesperson: "Sample data", orderNumber: "", lines, discountType: "percent", discountValue: 0, shipping: 0, adjustment: 0, tdsPercent: 0, roundOff: true, notes: "Thank you for your business.", terms: "", ...extra });
  const tplLines = (ls) => ls.map(({ item, name, description, hsnSac, unit, quantity, rate, discountType, discountValue, taxRate }) => ({ item, name, description, hsnSac, unit, quantity, rate, discountType, discountValue, taxRate }));
  recurring.push({
    _id: recId, ...by, name: "[Sample] Acme hosting + SEO (monthly)", status: "Active", customer: C.acme._id, customerName: C.acme.displayName, frequency: "Monthly", interval: 1,
    startDate: dayStr(recDates[0]), endDate: "", runCount: 3, nextRunDate: dayStr(firstOfMonth(1)),
    // drafts only: the real scheduler would otherwise issue an invoice on the next run date
    autoIssue: false, paymentTermsDays: 15, template: tpl(tplLines([line("host", 1, { rate: 1500 }), line("seo", 1)])), lastRunAt: recDates[2], lastError: "", runs: recRuns,
  });
  recurring.push({
    _id: id(), ...by, name: "[Sample] Sunrise Clinic social media (quarterly)", status: "Paused", customer: C.clinic._id, customerName: C.clinic.displayName, frequency: "Quarterly", interval: 1,
    startDate: dayStr(firstOfMonth(-4)), endDate: "", runCount: 1, nextRunDate: dayStr(firstOfMonth(-1)), autoIssue: false, paymentTermsDays: 15,
    template: tpl(tplLines([line("smm", 3)]), { placeOfSupply: C.clinic.placeOfSupply, gstTreatment: C.clinic.gstTreatment }), lastError: "", runs: [],
  });
  recurring.push({
    _id: id(), ...by, name: "[Sample] Old Town Traders yearly hosting (ended)", status: "Ended", customer: C.old._id, customerName: C.old.displayName, frequency: "Yearly", interval: 1,
    startDate: "2025-01-01", endDate: "2026-01-01", runCount: 2, nextRunDate: "", autoIssue: false, paymentTermsDays: 15,
    template: tpl(tplLines([line("host", 1)]), { placeOfSupply: C.old.placeOfSupply, gstTreatment: C.old.gstTreatment }), lastError: "", runs: [],
  });

  // ---- retainers (advances held for a customer). Sample numbers do not touch the real counter ----
  const retainers = [];
  let rSeq = 0;
  const retainer = (ck, v) => {
    const c = C[ck];
    rSeq += 1;
    const r = { _id: id(), ...by, number: `DEMO-ADV-${String(rSeq).padStart(3, "0")}`, seq: 0, status: v.status || "Open", customer: c._id, customerName: c.displayName, date: ago(v.days), amount: v.amount, mode: v.mode || "UPI", reference: v.ref || "", notes: "[SAMPLE]", applied: 0, refunded: v.refunded || 0, allocations: [], refunds: [], activity: [act("Received", v.amount.toFixed(2), ago(v.days))] };
    if (v.refunded) { r.refunds.push({ amount: v.refunded, date: ago(v.days - 3), mode: "Bank Transfer", reference: "REFUND-1", at: ago(v.days - 3) }); r.activity.push(act("Refunded", v.refunded.toFixed(2), ago(v.days - 3))); }
    if (r.status === "Void") { r.voidedAt = ago(v.days - 1); r.voidReason = "Received in the wrong account"; r.activity.push(act("Voided", r.voidReason, r.voidedAt)); }
    retainers.push(r);
  };
  retainer("clinic", { days: 12, amount: 20000, ref: "UTR-ADV-1" });
  retainer("cafe", { days: 25, amount: 10000, refunded: 2000, mode: "Cash" });
  retainer("old", { days: 70, amount: 5000, refunded: 5000, status: "Closed", mode: "Bank Transfer" });
  retainer("bluewave", { days: 40, amount: 3000, status: "Void" });

  // ---- delivery challans ----
  const challans = [];
  let dcSeq = 0;
  const challan = (ck, lines, v) => {
    const c = C[ck];
    const issued = v.status !== "Draft";
    if (issued) dcSeq += 1;
    const d = {
      _id: id(), ...by, number: issued ? `DEMO-DC-${String(dcSeq).padStart(3, "0")}` : "", seq: 0, status: v.status, challanType: v.type || "Delivery of goods", customer: c._id, customerName: c.displayName,
      customerInfo: { gstin: c.gstin, gstTreatment: c.gstTreatment, email: c.email, phone: c.phone, whatsapp: c.whatsapp, billing: c.billing, shipping: c.shipping }, supplier: issued ? supplier : undefined,
      referenceNumber: v.ref || "", date: ago(v.days), placeOfSupply: c.placeOfSupply, gstTreatment: c.gstTreatment,
      lines: lines.map(([key, qty]) => { const it = I[key]; return { item: it._id, name: it.name, description: it.description, hsnSac: it.hsnSac, unit: it.unit, quantity: qty, rate: it.rate, taxRate: it.taxRate }; }),
      transport: v.transport || { name: "", gstin: "", vehicleNo: "", mode: "Road" }, notes: "[SAMPLE]", activity: [act("Created", "", ago(v.days))],
    };
    if (issued) { d.issuedAt = ago(v.days); d.activity.push(act("Issued", d.number, ago(v.days))); }
    if (v.status === "Delivered") { d.deliveredAt = ago(v.days - 2); d.activity.push(act("Delivered", "", d.deliveredAt)); }
    if (v.status === "Returned") { d.returnedAt = ago(v.days - 5); d.activity.push(act("Returned", "Goods not needed", d.returnedAt)); }
    if (v.status === "Void") { d.voidReason = "Wrong customer"; d.activity.push(act("Voided", d.voidReason, ago(v.days - 1))); }
    challans.push(d);
  };
  challan("acme", [["brochure", 4]], { status: "Draft", days: 0 });
  challan("bluewave", [["brochure", 10]], { status: "Open", days: 3, ref: "PO-7781", transport: { name: "Sri Logistics", gstin: "", vehicleNo: "TN09AB1234", mode: "Road", distanceKm: 40, docNo: "LR-5521" } });
  challan("cafe", [["brochure", 6]], { status: "Delivered", days: 14, type: "Supply on approval" });
  challan("old", [["brochure", 2]], { status: "Returned", days: 30, type: "Exhibition or fair" });
  challan("clinic", [["brochure", 1]], { status: "Void", days: 20 });

  return { customers: Object.values(C), items: Object.values(I), invoices, payments, quotes, creditNotes, recurring, expenses, projects, timeEntries, retainers, challans };
};

const MODELS = () => ({
  customers: require("../models/InvoiceCustomer"), items: require("../models/InvoiceItem"), invoices: require("../models/Invoice"), payments: require("../models/InvoicePayment"),
  quotes: require("../models/InvoiceQuote"), creditNotes: require("../models/InvoiceCreditNote"), recurring: require("../models/InvoiceRecurring"), expenses: require("../models/InvoiceExpense"),
  projects: require("../models/InvoiceProject"), timeEntries: require("../models/InvoiceTimeEntry"),
  retainers: require("../models/InvoiceRetainer"), challans: require("../models/InvoiceChallan"),
});

if (require.main === module) {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
  (async () => {
    const [email, flag] = process.argv.slice(2);
    if (!email || (flag && flag !== "--remove")) {
      console.log("Usage: node scripts/seedInvoiceSample.js <invoice-user-email> [--remove]");
      process.exit(1);
    }
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    const User = require("../models/User");
    const InvoiceSetting = require("../models/InvoiceSetting");
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || user.role !== "invoiceuser") {
      console.log("No Invoice user account with this email. Nothing changed.");
      await mongoose.disconnect();
      process.exit(1);
    }
    const models = MODELS();
    // Refresh = remove the old sample rows first (only rows marked sample), then add again
    let removed = 0;
    for (const m of Object.values(models)) removed += (await m.deleteMany({ org: user._id, sample: true })).deletedCount;
    if (flag === "--remove") {
      console.log(`Removed ${removed} sample rows. Your own data was not touched.`);
      await mongoose.disconnect();
      return;
    }
    // Use the real Business Settings for the printed supplier details only when they are complete; otherwise a sample business
    const s = await InvoiceSetting.findOne({ org: user._id });
    const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
    const supplier = s && s.businessName && s.gstin && s.state ? pick(s.toObject(), ["businessName", "gstin", "pan", "state", "address", "city", "pincode", "phone", "email", "bank", "lutNumber", "signatureName"]) : SUPPLIER;
    const docs = exports.build(user._id, supplier);
    for (const [k, m] of Object.entries(models)) await m.insertMany(docs[k]);
    console.log(`Sample data ${removed ? "refreshed" : "added"}: ${Object.entries(docs).map(([k, v]) => `${v.length} ${k}`).join(", ")}.`);
    console.log("Sample numbers start with DEMO-. Your real invoice numbers and Business Settings were not changed.");
    await mongoose.disconnect();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
