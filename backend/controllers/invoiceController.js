// Invoice SaaS module (slice 1): settings, customers, items, invoices with GST, payments, dashboard.
// Every query is scoped to `req.org` (the invoice user's own id), so one account can never read another's data.
const mongoose = require("mongoose");
const Invoice = require("../models/Invoice");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceItem = require("../models/InvoiceItem");
const InvoicePayment = require("../models/InvoicePayment");
const InvoiceSetting = require("../models/InvoiceSetting");
const InvoiceCounter = require("../models/InvoiceCounter");
const InvoiceExpense = require("../models/InvoiceExpense");
const InvoiceProject = require("../models/InvoiceProject");
const InvoiceTimeEntry = require("../models/InvoiceTimeEntry");
const InvoiceChallan = require("../models/InvoiceChallan");
const calc = require("../utils/invoiceCalc");
const { STATES, findState, checkGstin } = require("../utils/indiaStates");

const { r2 } = calc;
const MODES = ["UPI", "Card", "Bank Transfer", "Cash", "Cheque", "Online", "Other"];
const GST_TREATMENTS = ["Registered Business", "Unregistered Business", "Consumer", "Overseas", "SEZ"];
const UNITS = ["nos", "hrs", "days", "months", "pcs", "kg", "ltr", "mtr", "box", "set"];

const fail = (res, code, message) => res.status(code).json({ success: false, message });
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.name === "ValidationError") return fail(res, 400, Object.values(e.errors).map((x) => x.message).join(", "));
    if (e.name === "CastError") return fail(res, 400, "Invalid id");
    console.error("[invoice]", e);
    return fail(res, 500, "Something went wrong. Please try again.");
  }
};

const isId = (v) => mongoose.isValidObjectId(v);
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const str = (v) => (v === undefined || v === null ? "" : String(v).trim());
const toDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const startOfDay = (d = new Date()) => new Date(new Date(d).setHours(0, 0, 0, 0));
const act = (req, action, note = "") => ({ at: new Date(), by: req.user._id, byName: req.user.name, action, note });

// Money still owed on an issued invoice, as a Mongo expression
const BALANCE = { $subtract: ["$totals.payable", { $add: [{ $ifNull: ["$amountPaid", 0] }, { $ifNull: ["$creditApplied", 0] }, { $ifNull: ["$writeOff.amount", 0] }] }] };

const getSettings = async (org) => {
  let s = await InvoiceSetting.findOne({ org });
  if (!s) s = await InvoiceSetting.create({ org });
  return s;
};

const shape = (doc) => {
  const o = doc.toObject ? doc.toObject() : doc;
  return { ...o, pay: calc.payState(o) };
};

// ───────────────────────── meta & settings ─────────────────────────
exports.meta = handle(async (req, res) => {
  const settings = await getSettings(req.org);
  res.json({
    success: true,
    data: {
      access: require("../utils/invoiceAccess").summary(req.invoiceRole || "owner"), states: STATES, gstRates: calc.GST_RATES, expenseCategories: require("./invoiceExpenseController").CATEGORIES, units: UNITS, modes: MODES, gstTreatments: GST_TREATMENTS,
      settings: { template: settings.template, businessName: settings.businessName, gstin: settings.gstin, state: settings.state, defaultPaymentDays: settings.defaultPaymentDays, quoteValidDays: settings.quoteValidDays, defaultTaxRate: settings.defaultTaxRate, roundOff: settings.roundOff, defaultTerms: settings.defaultTerms, defaultNotes: settings.defaultNotes },
    },
  });
});

const TEMPLATE_STYLES = ["classic", "modern", "minimal", "bold"];
const TEMPLATE_FONTS = ["sans", "serif", "mono"];
// Checks the look settings. The logo is a small image kept inside the settings (png, jpeg or webp only; svg can carry scripts).
const readTemplate = (b, cur) => {
  const t = typeof cur?.toObject === "function" ? cur.toObject() : { ...(cur || {}) };
  const out = { style: "classic", accent: "#059669", font: "sans", paper: "A4", title: "TAX INVOICE", logo: "", showLogo: true, headerNote: "", footerNote: "", showHsn: true, showBank: true, showSignature: true, showWords: true, ...t };
  if (b.style !== undefined) { if (!TEMPLATE_STYLES.includes(b.style)) return { error: "Choose one of the ready templates" }; out.style = b.style; }
  if (b.accent !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(str(b.accent))) return { error: "Colour must look like #059669" }; out.accent = str(b.accent).toLowerCase(); }
  if (b.font !== undefined) { if (!TEMPLATE_FONTS.includes(b.font)) return { error: "Choose a font from the list" }; out.font = b.font; }
  if (b.paper !== undefined) { if (!["A4", "Letter"].includes(b.paper)) return { error: "Paper must be A4 or Letter" }; out.paper = b.paper; }
  if (b.title !== undefined) out.title = str(b.title).slice(0, 30) || "TAX INVOICE";
  if (b.headerNote !== undefined) out.headerNote = str(b.headerNote).slice(0, 300);
  if (b.footerNote !== undefined) out.footerNote = str(b.footerNote).slice(0, 300);
  for (const k of ["showLogo", "showHsn", "showBank", "showSignature", "showWords"]) if (b[k] !== undefined) out[k] = !!b[k];
  if (b.logo !== undefined) {
    const logo = String(b.logo || "");
    if (logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 400000)) return { error: "Logo must be a PNG, JPEG or WebP image under 250 KB" };
    out.logo = logo;
  }
  return { value: out };
};

exports.getSettings = handle(async (req, res) => {
  const s = await getSettings(req.org);
  const issued = await Invoice.countDocuments({ org: req.org, seq: { $gt: 0 } });
  const counter = await InvoiceCounter.findOne({ org: req.org, series: "invoice" }).lean();
  res.json({ success: true, data: { ...s.toObject(), nextInvoiceNumber: (counter?.seq || 0) + 1, numberLocked: issued > 0 } });
});

exports.saveSettings = handle(async (req, res) => {
  const b = req.body || {};
  const s = await getSettings(req.org);

  const g = checkGstin(b.gstin);
  if (!g.ok) return fail(res, 400, g.message);
  const state = str(b.state);
  if (state && !findState(state)) return fail(res, 400, "Choose your state from the list");
  if (g.gstin && !state) return fail(res, 400, "Choose your state; it decides CGST/SGST or IGST");
  if (g.gstin && state && findState(state).code !== g.state.code) return fail(res, 400, `GSTIN belongs to ${g.state.name}, but the state is ${findState(state).name}`);

  const prefix = str(b.invoicePrefix === undefined ? s.invoicePrefix : b.invoicePrefix);
  if (!/^[A-Za-z0-9/_-]{0,12}$/.test(prefix)) return fail(res, 400, "Invoice prefix can use letters, digits, - _ / (max 12)");
  const rprefix = str(b.receiptPrefix === undefined ? s.receiptPrefix : b.receiptPrefix);
  if (!/^[A-Za-z0-9/_-]{0,12}$/.test(rprefix)) return fail(res, 400, "Receipt prefix can use letters, digits, - _ / (max 12)");
  for (const [k, label] of [["quotePrefix", "Quote"], ["creditNotePrefix", "Credit note"], ["retainerPrefix", "Advance receipt"], ["challanPrefix", "Delivery challan"]]) {
    if (b[k] === undefined) continue;
    if (!/^[A-Za-z0-9/_-]{0,12}$/.test(str(b[k]))) return fail(res, 400, `${label} prefix can use letters, digits, - _ / (max 12)`);
    s[k] = str(b[k]);
  }
  if (b.quoteValidDays !== undefined) s.quoteValidDays = Math.max(0, Math.round(Number(b.quoteValidDays) || 0));

  if (b.template !== undefined) {
    const t = readTemplate(b.template || {}, s.template);
    if (t.error) return fail(res, 400, t.error);
    s.template = t.value;
  }

  const text = ["businessName", "pan", "address", "city", "pincode", "phone", "email", "website", "lutNumber", "defaultTerms", "defaultNotes", "signatureName"];
  for (const k of text) if (b[k] !== undefined) s[k] = str(b[k]);
  s.gstin = g.gstin;
  s.state = state;
  s.invoicePrefix = prefix;
  s.receiptPrefix = rprefix;
  if (b.defaultPaymentDays !== undefined) s.defaultPaymentDays = Math.max(0, Math.round(Number(b.defaultPaymentDays) || 0));
  if (b.defaultTaxRate !== undefined) s.defaultTaxRate = Math.max(0, Number(b.defaultTaxRate) || 0);
  if (b.roundOff !== undefined) s.roundOff = !!b.roundOff;
  if (b.bank && typeof b.bank === "object") {
    for (const k of ["accountName", "bankName", "accountNumber", "ifsc", "branch", "upi"]) if (b.bank[k] !== undefined) s.bank[k] = str(b.bank[k]);
  }

  if (b.nextInvoiceNumber !== undefined) {
    const n = Math.round(Number(b.nextInvoiceNumber));
    const counter = await InvoiceCounter.findOne({ org: req.org, series: "invoice" }).lean();
    const current = (counter?.seq || 0) + 1;
    if (n !== current) {
      const issued = await Invoice.countDocuments({ org: req.org, seq: { $gt: 0 } });
      if (issued > 0) return fail(res, 400, "The next invoice number cannot be changed after an invoice has been issued");
      if (!Number.isInteger(n) || n < 1) return fail(res, 400, "Next invoice number must be 1 or more");
      await InvoiceCounter.findOneAndUpdate({ org: req.org, series: "invoice" }, { $set: { seq: n - 1 } }, { upsert: true });
    }
  }
  await s.save();
  res.json({ success: true, data: s });
});

// ───────────────────────── customers ─────────────────────────
const addressOf = (a = {}) => ({ line1: str(a.line1), line2: str(a.line2), city: str(a.city), state: str(a.state), pincode: str(a.pincode), country: str(a.country) || "India" });

const readCustomer = (b) => {
  const out = {};
  const name = str(b.displayName);
  if (!name) return { error: "Enter the customer name" };
  out.displayName = name;
  out.type = b.type === "Individual" ? "Individual" : "Business";
  out.companyName = str(b.companyName);
  out.contactName = str(b.contactName);
  out.email = str(b.email).toLowerCase();
  if (out.email && !/^\S+@\S+\.\S+$/.test(out.email)) return { error: "Enter a valid email address" };
  out.phone = str(b.phone);
  out.whatsapp = str(b.whatsapp);
  out.gstTreatment = GST_TREATMENTS.includes(b.gstTreatment) ? b.gstTreatment : "Unregistered Business";
  const g = checkGstin(b.gstin);
  if (!g.ok) return { error: g.message };
  out.gstin = g.gstin;
  if (["Registered Business", "SEZ"].includes(out.gstTreatment) && !out.gstin) return { error: `GSTIN is required for a ${out.gstTreatment.toLowerCase()} customer` };
  if (out.gstTreatment === "Unregistered Business" || out.gstTreatment === "Consumer" || out.gstTreatment === "Overseas") {
    if (out.gstin) return { error: "Remove the GSTIN, or change the GST treatment to Registered Business" };
  }
  out.pan = str(b.pan).toUpperCase();
  out.billing = addressOf(b.billing);
  out.shipping = addressOf(b.shipping);
  let pos = str(b.placeOfSupply);
  if (out.gstTreatment === "Overseas") pos = "Other Territory";
  if (!pos && g.state) pos = g.state.name;
  if (!pos) return { error: "Choose the place of supply" };
  const st = findState(pos);
  if (!st) return { error: "Choose the place of supply from the list" };
  out.placeOfSupply = st.name;
  out.paymentTermsDays = Math.max(0, Math.round(Number(b.paymentTermsDays) || 0));
  out.notes = str(b.notes);
  out.status = b.status === "Inactive" ? "Inactive" : "Active";
  return { value: out };
};

const outstandingByCustomer = async (org) => {
  const rows = await Invoice.aggregate([
    { $match: { org: oid(org), status: "Sent" } },
    { $group: { _id: "$customer", outstanding: { $sum: BALANCE }, billed: { $sum: "$totals.total" }, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

exports.listCustomers = handle(async (req, res) => {
  const q = { org: req.org };
  if (req.query.status && req.query.status !== "all") q.status = req.query.status;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ displayName: re }, { companyName: re }, { email: re }, { phone: re }, { gstin: re }];
  }
  // light=1: pickers and checklists do not need what each customer owes, so the invoice totals are not worked out
  const light = req.query.light === "1";
  const cap = Math.min(2000, Math.max(1, Number(req.query.limit) || 2000));
  const [list, owed] = await Promise.all([InvoiceCustomer.find(q).sort({ displayName: 1 }).limit(cap).lean(), light ? new Map() : outstandingByCustomer(req.org)]);
  const data = light ? list : list.map((c) => ({ ...c, outstanding: r2(owed.get(String(c._id))?.outstanding || 0), invoiceCount: owed.get(String(c._id))?.count || 0 }));
  res.json({ success: true, count: data.length, data });
});

exports.createCustomer = handle(async (req, res) => {
  const { error, value } = readCustomer(req.body || {});
  if (error) return fail(res, 400, error);
  const dup = await InvoiceCustomer.findOne({ org: req.org, displayName: new RegExp(`^${esc(value.displayName)}$`, "i") }).lean();
  if (dup) return fail(res, 409, "A customer with this name already exists");
  const c = await InvoiceCustomer.create({ ...value, org: req.org });
  res.status(201).json({ success: true, data: c });
});

exports.getCustomer = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const c = await InvoiceCustomer.findOne({ _id: req.params.id, org: req.org }).lean();
  if (!c) return fail(res, 404, "Customer not found");
  const invoices = await Invoice.find({ org: req.org, customer: c._id }).sort({ date: -1 }).limit(100).select("-lines -activity -taxSummary -supplier -customerInfo").lean();
  const shaped = invoices.map(shape);
  const issued = shaped.filter((i) => i.status === "Sent");
  res.json({
    success: true,
    data: { ...c, invoices: shaped, summary: { billed: r2(issued.reduce((s, i) => s + i.totals.total, 0)), paid: r2(issued.reduce((s, i) => s + i.pay.paid, 0)), outstanding: r2(issued.reduce((s, i) => s + i.pay.balance, 0)) } },
  });
});

exports.updateCustomer = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const c = await InvoiceCustomer.findOne({ _id: req.params.id, org: req.org });
  if (!c) return fail(res, 404, "Customer not found");
  const { error, value } = readCustomer({ ...c.toObject(), ...req.body });
  if (error) return fail(res, 400, error);
  const dup = await InvoiceCustomer.findOne({ org: req.org, _id: { $ne: c._id }, displayName: new RegExp(`^${esc(value.displayName)}$`, "i") }).lean();
  if (dup) return fail(res, 409, "A customer with this name already exists");
  c.set(value);
  await c.save();
  res.json({ success: true, data: c });
});

exports.deleteCustomer = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const used = (await Invoice.exists({ org: req.org, customer: req.params.id })) || (await InvoiceExpense.exists({ org: req.org, customer: req.params.id })) || (await InvoiceProject.exists({ org: req.org, customer: req.params.id }));
  if (used) return fail(res, 409, "This customer has invoices, expenses or projects. Mark the customer inactive instead of deleting.");
  const r = await InvoiceCustomer.deleteOne({ _id: req.params.id, org: req.org });
  if (!r.deletedCount) return fail(res, 404, "Customer not found");
  res.json({ success: true });
});

// ───────────────────────── items ─────────────────────────
const readItem = (b) => {
  const name = str(b.name);
  if (!name) return { error: "Enter the item name" };
  const rate = Number(b.rate);
  if (!Number.isFinite(rate) || rate < 0) return { error: "Rate must be 0 or more" };
  const taxRate = Number(b.taxRate === undefined || b.taxRate === "" ? 18 : b.taxRate);
  if (!calc.GST_RATES.includes(taxRate)) return { error: `Tax rate must be one of ${calc.GST_RATES.join(", ")}%` };
  const hsnSac = str(b.hsnSac).replace(/\s+/g, "");
  if (hsnSac && !/^\d{4,8}$/.test(hsnSac)) return { error: "HSN/SAC must be 4 to 8 digits" };
  return {
    value: {
      name, type: b.type === "Goods" ? "Goods" : "Service", sku: str(b.sku), hsnSac, unit: str(b.unit) || "nos",
      rate: r2(rate), taxRate, description: str(b.description), status: b.status === "Inactive" ? "Inactive" : "Active",
    },
  };
};

exports.listItems = handle(async (req, res) => {
  const q = { org: req.org };
  if (req.query.status && req.query.status !== "all") q.status = req.query.status;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ name: re }, { sku: re }, { hsnSac: re }];
  }
  const cap = Math.min(2000, Math.max(1, Number(req.query.limit) || 2000));
  const list = await InvoiceItem.find(q).sort({ name: 1 }).limit(cap).lean();
  res.json({ success: true, count: list.length, data: list });
});

exports.createItem = handle(async (req, res) => {
  const { error, value } = readItem(req.body || {});
  if (error) return fail(res, 400, error);
  if (await InvoiceItem.exists({ org: req.org, name: new RegExp(`^${esc(value.name)}$`, "i") })) return fail(res, 409, "An item with this name already exists");
  res.status(201).json({ success: true, data: await InvoiceItem.create({ ...value, org: req.org }) });
});

exports.updateItem = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const it = await InvoiceItem.findOne({ _id: req.params.id, org: req.org });
  if (!it) return fail(res, 404, "Item not found");
  const { error, value } = readItem({ ...it.toObject(), ...req.body });
  if (error) return fail(res, 400, error);
  if (await InvoiceItem.exists({ org: req.org, _id: { $ne: it._id }, name: new RegExp(`^${esc(value.name)}$`, "i") })) return fail(res, 409, "An item with this name already exists");
  it.set(value);
  await it.save();
  res.json({ success: true, data: it });
});

// Old invoices keep their own copy of each line, so an item can be removed safely
exports.deleteItem = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const r = await InvoiceItem.deleteOne({ _id: req.params.id, org: req.org });
  if (!r.deletedCount) return fail(res, 404, "Item not found");
  res.json({ success: true });
});

// ───────────────────────── invoices ─────────────────────────
// Validates the form and works out every amount. Used for save and for the live preview.
const prepare = async (req, body, { strict }) => {
  const settings = await getSettings(req.org);
  const customer = isId(body.customer) ? await InvoiceCustomer.findOne({ _id: body.customer, org: req.org }).lean() : null;
  if (strict && !customer) return { error: "Choose a customer" };

  const date = body.date ? toDate(body.date) : new Date();
  if (!date) return { error: "Invoice date is not valid" };
  const terms = body.paymentTermsDays === undefined || body.paymentTermsDays === "" ? (customer?.paymentTermsDays ?? settings.defaultPaymentDays) : Math.max(0, Math.round(Number(body.paymentTermsDays) || 0));
  const dueDate = body.dueDate ? toDate(body.dueDate) : calc.dueDateFrom(date, terms);
  if (!dueDate) return { error: "Due date is not valid" };
  if (strict && startOfDay(dueDate) < startOfDay(date)) return { error: "Due date cannot be before the invoice date" };

  const gstTreatment = GST_TREATMENTS.includes(body.gstTreatment) ? body.gstTreatment : customer?.gstTreatment || "Unregistered Business";
  const placeOfSupply = gstTreatment === "Overseas" ? "Other Territory" : str(body.placeOfSupply) || customer?.placeOfSupply || "";
  const supply = calc.supplyKind({ supplierGstin: settings.gstin, supplierState: settings.state, placeOfSupply, gstTreatment });
  if (strict && supply.kind === "invalid") return { error: supply.reason };

  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  if (strict && !rawLines.length) return { error: "Add at least one line item" };
  const itemIds = rawLines.map((l) => l.item).filter(isId);
  const items = itemIds.length ? await InvoiceItem.find({ org: req.org, _id: { $in: itemIds } }).select("_id").lean() : [];
  const known = new Set(items.map((i) => String(i._id)));

  const lines = [];
  for (const [i, l] of rawLines.entries()) {
    const name = str(l.name);
    const quantity = Number(l.quantity);
    const rate = Number(l.rate);
    if (strict) {
      if (!name) return { error: `Line ${i + 1}: enter the item or service name` };
      if (!Number.isFinite(quantity) || quantity <= 0) return { error: `Line ${i + 1}: quantity must be more than 0` };
      if (!Number.isFinite(rate) || rate < 0) return { error: `Line ${i + 1}: rate must be 0 or more` };
      const tr = Number(l.taxRate);
      if (!calc.GST_RATES.includes(tr)) return { error: `Line ${i + 1}: tax rate must be one of ${calc.GST_RATES.join(", ")}%` };
      const hsn = str(l.hsnSac).replace(/\s+/g, "");
      if (hsn && !/^\d{4,8}$/.test(hsn)) return { error: `Line ${i + 1}: HSN/SAC must be 4 to 8 digits` };
    }
    lines.push({
      item: known.has(String(l.item)) ? l.item : null, name, description: str(l.description), hsnSac: str(l.hsnSac).replace(/\s+/g, ""), unit: str(l.unit) || "nos",
      quantity, rate, discountType: l.discountType === "amount" ? "amount" : "percent", discountValue: Number(l.discountValue) || 0, taxRate: Number(l.taxRate) || 0,
    });
  }

  const roundOff = body.roundOff === undefined ? settings.roundOff : !!body.roundOff;
  const input = {
    lines, supply: supply.kind === "invalid" ? { kind: "none" } : supply, discountType: body.discountType, discountValue: body.discountValue,
    shipping: body.shipping, adjustment: body.adjustment, tdsPercent: body.tdsPercent, roundOff,
  };
  if (strict) {
    const d = Number(body.discountValue) || 0;
    if (d < 0 || (body.discountType !== "amount" && d > 100)) return { error: "Discount is not valid" };
    if ((Number(body.shipping) || 0) < 0) return { error: "Shipping cannot be negative" };
    const t = Number(body.tdsPercent) || 0;
    if (t < 0 || t > 100) return { error: "TDS must be between 0 and 100%" };
  }
  const result = calc.calculate(input);
  if (strict && result.totals.total < 0) return { error: "Total cannot be negative" };

  return {
    settings, customer, result,
    fields: {
      customer: customer?._id, customerName: customer?.displayName || "",
      customerInfo: customer ? { gstin: customer.gstin, gstTreatment: customer.gstTreatment, email: customer.email, phone: customer.phone, whatsapp: customer.whatsapp || customer.phone, billing: customer.billing, shipping: customer.shipping } : undefined,
      orderNumber: str(body.orderNumber), date, dueDate, paymentTermsDays: terms, placeOfSupply, gstTreatment,
      supplyKind: supply.kind === "invalid" ? "none" : supply.kind, supplyNote: supply.reason || "", salesperson: str(body.salesperson), currency: "INR",
      lines: result.lines, discountType: input.discountType === "amount" ? "amount" : "percent", discountValue: Math.max(0, Number(body.discountValue) || 0),
      shipping: result.totals.shipping, adjustment: result.totals.adjustment, tdsPercent: result.totals.tdsPercent, roundOff,
      totals: result.totals, taxSummary: result.taxSummary,
      notes: body.notes === undefined ? settings.defaultNotes : str(body.notes), terms: body.terms === undefined ? settings.defaultTerms : str(body.terms),
    },
  };
};

exports.calculate = handle(async (req, res) => {
  const p = await prepare(req, req.body || {}, { strict: false });
  if (p.error) return fail(res, 400, p.error);
  res.json({ success: true, data: { supply: p.result.supply, lines: p.result.lines, totals: p.result.totals, taxSummary: p.result.taxSummary, dueDate: p.fields.dueDate, placeOfSupply: p.fields.placeOfSupply } });
});

// Gives the invoice its number and freezes the supplier details
const issue = async (req, inv, settings) => {
  if (!settings.businessName) return "Add your business name in Settings before issuing an invoice";
  const seq = await InvoiceCounter.next(req.org, "invoice");
  inv.seq = seq;
  inv.number = `${settings.invoicePrefix}${String(seq).padStart(5, "0")}`;
  inv.status = "Sent";
  inv.issuedAt = new Date();
  inv.sentAt = inv.issuedAt;
  inv.supplier = {
    businessName: settings.businessName, gstin: settings.gstin, pan: settings.pan, state: settings.state, address: settings.address, city: settings.city, pincode: settings.pincode,
    phone: settings.phone, email: settings.email, bank: settings.toObject().bank, lutNumber: settings.lutNumber, signatureName: settings.signatureName,
  };
  inv.activity.push(act(req, "Issued", inv.number));
  return null;
};

exports.listInvoices = handle(async (req, res) => {
  const q = { org: req.org };
  const filter = String(req.query.status || "all");
  const today = startOfDay();
  const exprs = [];
  if (filter === "Draft" || filter === "Void") q.status = filter;
  else if (filter === "Unpaid") { q.status = "Sent"; exprs.push({ $gt: [BALANCE, 0.004] }); }
  else if (filter === "Overdue") { q.status = "Sent"; q.dueDate = { $lt: today }; exprs.push({ $gt: [BALANCE, 0.004] }); }
  else if (filter === "Partially Paid") { q.status = "Sent"; q.$or = [{ amountPaid: { $gt: 0 } }, { creditApplied: { $gt: 0 } }]; exprs.push({ $gt: [BALANCE, 0.004] }); }
  else if (filter === "Paid") { q.status = "Sent"; exprs.push({ $lte: [BALANCE, 0.004] }); }
  if (exprs.length) q.$expr = exprs.length === 1 ? exprs[0] : { $and: exprs };

  if (isId(req.query.customer)) q.customer = req.query.customer;
  const from = req.query.from && toDate(req.query.from);
  const to = req.query.to && toDate(req.query.to);
  if (from || to) q.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ number: re }, { customerName: re }, { orderNumber: re }];
  }

  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [list, total] = await Promise.all([
    Invoice.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-lines -activity -taxSummary -supplier -customerInfo").lean(),
    Invoice.countDocuments(q),
  ]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list.map(shape) });
});

exports.createInvoice = handle(async (req, res) => {
  const p = await prepare(req, req.body || {}, { strict: true });
  if (p.error) return fail(res, 400, p.error);
  const inv = new Invoice({ ...p.fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created")] });
  if (req.body.issue) {
    const err = await issue(req, inv, p.settings);
    if (err) return fail(res, 400, err);
  }
  await inv.save();
  res.status(201).json({ success: true, data: shape(inv) });
});

const load = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const inv = await Invoice.findOne({ _id: req.params.id, org: req.org });
  if (!inv) { fail(res, 404, "Invoice not found"); return null; }
  return inv;
};

exports.getInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  const [payments, settings] = await Promise.all([InvoicePayment.find({ org: req.org, invoice: inv._id }).sort({ date: -1, createdAt: -1 }).lean(), getSettings(req.org)]);
  const data = shape(inv);
  // A draft has no frozen supplier yet, so it shows the current business details
  if (inv.status === "Draft") data.supplier = { businessName: settings.businessName, gstin: settings.gstin, pan: settings.pan, state: settings.state, address: settings.address, city: settings.city, pincode: settings.pincode, phone: settings.phone, email: settings.email, bank: settings.toObject().bank, lutNumber: settings.lutNumber, signatureName: settings.signatureName };
  res.json({ success: true, data: { ...data, payments } });
});

exports.updateInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  if (inv.status === "Void") return fail(res, 409, "A void invoice cannot be edited");
  if (inv.eInvoice?.irn && !inv.eInvoice.cancelledAt) return fail(res, 409, "This invoice has an IRN, so it cannot be edited. Cancel the IRN within 24 hours, or raise a credit note.");
  if (inv.status === "Sent" && (inv.amountPaid > 0 || inv.creditApplied > 0 || inv.writeOff?.amount > 0)) return fail(res, 409, "This invoice has payments or credits. Remove them first, or raise a credit note.");
  const p = await prepare(req, req.body || {}, { strict: true });
  if (p.error) return fail(res, 400, p.error);
  inv.set(p.fields);
  inv.activity.push(act(req, "Edited"));
  await inv.save();
  res.json({ success: true, data: shape(inv) });
});

exports.issueInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  if (inv.status !== "Draft") return fail(res, 409, "Only a draft can be issued");
  const err = await issue(req, inv, await getSettings(req.org));
  if (err) return fail(res, 400, err);
  await inv.save();
  res.json({ success: true, data: shape(inv) });
});

// Records that the invoice was shared (email/WhatsApp are sent from the browser for now)
exports.markShared = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  if (inv.status !== "Sent") return fail(res, 409, "Issue the invoice first");
  const via = ["Email", "WhatsApp", "Download", "Print"].includes(req.body?.via) ? req.body.via : "Shared";
  inv.activity.push(act(req, `Shared by ${via}`));
  await inv.save();
  res.json({ success: true });
});

// Billable expenses and logged hours that were put on this invoice go back to Unbilled so they can be billed again
const releaseExpenses = async (org, invoiceId) => {
  const back = { $set: { billingStatus: "Unbilled" }, $unset: { invoice: 1, claimToken: 1 } };
  await InvoiceExpense.updateMany({ org, invoice: invoiceId }, back);
  await InvoiceTimeEntry.updateMany({ org, invoice: invoiceId }, back);
  // A challan that was billed on this invoice can be billed again
  await InvoiceChallan.updateMany({ org, invoice: invoiceId, status: "Invoiced" }, { $set: { status: "Open" }, $unset: { invoice: 1 } });
};

exports.voidInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  const reason = str(req.body?.reason);
  if (inv.status !== "Sent") return fail(res, 409, "Only an issued invoice can be voided");
  if (!reason) return fail(res, 400, "Enter the reason for voiding");
  if (inv.amountPaid > 0 || inv.creditApplied > 0) return fail(res, 409, "This invoice has payments or credits applied. Remove them first.");
  if (inv.eInvoice?.irn && !inv.eInvoice.cancelledAt) return fail(res, 409, "This invoice has an IRN. Cancel the IRN first (within 24 hours), or raise a credit note.");
  inv.status = "Void";
  inv.voidedAt = new Date();
  inv.voidReason = reason;
  inv.activity.push(act(req, "Voided", reason));
  await inv.save();
  await releaseExpenses(req.org, inv._id);
  res.json({ success: true, data: shape(inv) });
});

exports.writeOff = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  const reason = str(req.body?.reason);
  if (inv.status !== "Sent") return fail(res, 409, "Only an issued invoice can be written off");
  if (!reason) return fail(res, 400, "Enter the reason for writing off");
  const { balance } = calc.payState(inv);
  if (balance <= 0.004) return fail(res, 409, "Nothing is outstanding on this invoice");
  inv.writeOff = { amount: balance, reason, at: new Date() };
  inv.activity.push(act(req, "Written off", `${balance.toFixed(2)}: ${reason}`));
  await inv.save();
  res.json({ success: true, data: shape(inv) });
});

exports.duplicateInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  const body = inv.toObject();
  const copy = await prepare(req, {
    ...body, customer: String(body.customer), date: new Date(), dueDate: undefined, paymentTermsDays: body.paymentTermsDays,
    lines: body.lines.map((l) => ({ ...l, item: l.item ? String(l.item) : undefined })),
  }, { strict: false });
  if (copy.error) return fail(res, 400, copy.error);
  const draft = new Invoice({ ...copy.fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created", `Copy of ${inv.number || "draft"}`)] });
  await draft.save();
  res.status(201).json({ success: true, data: shape(draft) });
});

exports.deleteInvoice = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  if (inv.status !== "Draft") return fail(res, 409, "Only a draft can be deleted. Void an issued invoice instead.");
  await inv.deleteOne();
  await releaseExpenses(req.org, inv._id);
  res.json({ success: true });
});

// ───────────────────────── payments ─────────────────────────
exports.recordPayment = handle(async (req, res) => {
  const inv = await load(req, res);
  if (!inv) return;
  const b = req.body || {};
  if (inv.status !== "Sent") return fail(res, 409, inv.status === "Draft" ? "Issue the invoice before recording a payment" : "A void invoice cannot take payments");
  const amount = r2(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, "Enter the amount received");
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return fail(res, 400, "Payment date is not valid");
  if (startOfDay(date) > startOfDay()) return fail(res, 400, "Payment date cannot be in the future");
  if (startOfDay(date) < startOfDay(inv.date)) return fail(res, 400, "Payment date cannot be before the invoice date");
  const mode = MODES.includes(b.mode) ? b.mode : "UPI";

  // One atomic step: only add the amount if it still fits in the balance, so two quick payments cannot overpay
  const updated = await Invoice.findOneAndUpdate(
    { _id: inv._id, org: req.org, status: "Sent", $expr: { $lte: [{ $add: [{ $ifNull: ["$amountPaid", 0] }, { $ifNull: ["$creditApplied", 0] }, { $ifNull: ["$writeOff.amount", 0] }, amount] }, { $add: ["$totals.payable", 0.004] }] } },
    { $inc: { amountPaid: amount } },
    { new: true }
  );
  if (!updated) {
    const { balance } = calc.payState(inv);
    return fail(res, 400, `Amount is more than the balance due (${balance.toFixed(2)})`);
  }

  try {
    const settings = await getSettings(req.org);
    const seq = await InvoiceCounter.next(req.org, "receipt");
    const payment = await InvoicePayment.create({
      org: req.org, invoice: inv._id, invoiceNumber: inv.number, customer: inv.customer, customerName: inv.customerName,
      receiptNumber: `${settings.receiptPrefix}${String(seq).padStart(5, "0")}`, amount, date, mode, reference: str(b.reference), notes: str(b.notes), recordedBy: req.user._id,
    });
    updated.activity.push(act(req, "Payment received", `${amount.toFixed(2)} by ${mode} (${payment.receiptNumber})`));
    await updated.save();
    res.status(201).json({ success: true, data: { payment, invoice: shape(updated) } });
  } catch (e) {
    await Invoice.updateOne({ _id: inv._id }, { $inc: { amountPaid: -amount } }); // undo, the payment was not saved
    throw e;
  }
});

exports.deletePayment = handle(async (req, res) => {
  if (!isId(req.params.paymentId)) return fail(res, 400, "Invalid id");
  const p = await InvoicePayment.findOne({ _id: req.params.paymentId, org: req.org });
  if (!p) return fail(res, 404, "Payment not found");
  const inv = await Invoice.findOne({ _id: p.invoice, org: req.org });
  await p.deleteOne();
  if (inv) {
    const left = await InvoicePayment.aggregate([{ $match: { invoice: inv._id } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]);
    inv.amountPaid = r2(left[0]?.sum || 0);
    inv.activity.push(act(req, "Payment deleted", `${p.amount.toFixed(2)} (${p.receiptNumber})`));
    await inv.save();
  }
  res.json({ success: true, data: inv ? shape(inv) : null });
});

exports.listPayments = handle(async (req, res) => {
  const q = { org: req.org };
  if (isId(req.query.customer)) q.customer = req.query.customer;
  if (MODES.includes(req.query.mode)) q.mode = req.query.mode;
  const from = req.query.from && toDate(req.query.from);
  const to = req.query.to && toDate(req.query.to);
  if (from || to) q.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ receiptNumber: re }, { invoiceNumber: re }, { customerName: re }, { reference: re }];
  }
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [list, total, sum] = await Promise.all([
    InvoicePayment.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    InvoicePayment.countDocuments(q),
    InvoicePayment.aggregate([{ $match: { ...q, org: oid(req.org), ...(q.customer ? { customer: oid(q.customer) } : {}) } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]),
  ]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), totalAmount: r2(sum[0]?.sum || 0), data: list });
});

// ───────────────────────── dashboard ─────────────────────────
exports.dashboard = handle(async (req, res) => {
  const now = new Date();
  const today = startOfDay(now);
  const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: monthKey(d), label: d.toLocaleString("en-IN", { month: "short" }), invoiced: 0, collected: 0 });
  }
  const since = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  // Only invoices that still owe money are loaded (paid ones can be thousands); the monthly "invoiced" figures are summed by the database.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [issued, monthly, payments, drafts, customers, recent, recentPayments] = await Promise.all([
    Invoice.find({ org: req.org, status: "Sent", $expr: { $gt: [BALANCE, 0.004] } }).select("number customer customerName date dueDate totals.total totals.payable amountPaid creditApplied writeOff").limit(20000).lean(),
    Invoice.aggregate([
      { $match: { org: oid(req.org), status: "Sent", date: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$date", timezone: tz } }, total: { $sum: "$totals.total" } } },
    ]),
    InvoicePayment.find({ org: req.org, date: { $gte: since } }).select("amount date").lean(),
    Invoice.countDocuments({ org: req.org, status: "Draft" }),
    InvoiceCustomer.countDocuments({ org: req.org, status: "Active" }),
    Invoice.find({ org: req.org }).sort({ createdAt: -1 }).limit(6).select("-lines -activity -taxSummary -supplier -customerInfo").lean(),
    InvoicePayment.find({ org: req.org }).sort({ date: -1, createdAt: -1 }).limit(6).lean(),
  ]);

  let receivables = 0, overdueAmount = 0, overdueCount = 0, dueSoon = 0, dueSoonCount = 0;
  const aging = [
    { label: "Not due", amount: 0, count: 0 }, { label: "1-15 days", amount: 0, count: 0 }, { label: "16-30 days", amount: 0, count: 0 },
    { label: "31-45 days", amount: 0, count: 0 }, { label: "Over 45 days", amount: 0, count: 0 },
  ];
  const byCustomer = new Map();
  const soon = new Date(today.getTime() + 7 * 86400000);
  for (const inv of issued) {
    const s = calc.payState(inv, now);
    if (s.balance <= 0.004) continue;
    receivables += s.balance;
    const bucket = !s.overdue ? 0 : s.daysOverdue <= 15 ? 1 : s.daysOverdue <= 30 ? 2 : s.daysOverdue <= 45 ? 3 : 4;
    aging[bucket].amount += s.balance;
    aging[bucket].count += 1;
    if (s.overdue) { overdueAmount += s.balance; overdueCount += 1; }
    else if (startOfDay(inv.dueDate) <= soon) { dueSoon += s.balance; dueSoonCount += 1; }
    const c = byCustomer.get(String(inv.customer)) || { customer: inv.customer, name: inv.customerName, outstanding: 0, invoices: 0 };
    c.outstanding += s.balance;
    c.invoices += 1;
    byCustomer.set(String(inv.customer), c);
  }
  for (const row of monthly) {
    const m = months.find((x) => x.key === row._id);
    if (m) m.invoiced = r2(row.total);
  }
  for (const p of payments) {
    const m = months.find((x) => x.key === monthKey(new Date(p.date)));
    if (m) m.collected = r2(m.collected + p.amount);
  }
  const thisMonth = months[months.length - 1];

  res.json({
    success: true,
    data: {
      receivables: r2(receivables), overdueAmount: r2(overdueAmount), overdueCount, dueSoon: r2(dueSoon), dueSoonCount,
      invoicedThisMonth: thisMonth.invoiced, collectedThisMonth: thisMonth.collected, drafts, customers,
      aging: aging.map((a) => ({ ...a, amount: r2(a.amount) })), months,
      topCustomers: [...byCustomer.values()].sort((a, b) => b.outstanding - a.outstanding).slice(0, 5).map((c) => ({ ...c, outstanding: r2(c.outstanding) })),
      recentInvoices: recent.map(shape), recentPayments,
    },
  });
});

// Used by the quote, credit note and recurring controllers so every document is validated and worked out the same way
exports.shared = { handle, fail, isId, oid, esc, str, toDate, startOfDay, act, getSettings, prepare, issue, shape, BALANCE };
