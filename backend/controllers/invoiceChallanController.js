// Invoice SaaS module (slice 5): delivery challans for goods sent before they are invoiced.
const Invoice = require("../models/Invoice");
const InvoiceCustomer = require("../models/InvoiceCustomer");
const InvoiceChallan = require("../models/InvoiceChallan");
const InvoiceCounter = require("../models/InvoiceCounter");
const calc = require("../utils/invoiceCalc");
const { handle, fail, isId, esc, str, toDate, act, getSettings, prepare, shape: shapeInvoice } = require("./invoiceController").shared;

const TYPES = ["Supply on approval", "Job work", "Delivery of goods", "Exhibition or fair", "Others"];
const MODES = ["Road", "Rail", "Air", "Ship"];
const UNITS = ["nos", "hrs", "days", "months", "pcs", "kg", "ltr", "mtr", "box", "set"];
exports.TYPES = TYPES;

const supplierSnapshot = (s) => ({ businessName: s.businessName, gstin: s.gstin, pan: s.pan, state: s.state, address: s.address, city: s.city, pincode: s.pincode, phone: s.phone, email: s.email, bank: s.toObject().bank, lutNumber: s.lutNumber, signatureName: s.signatureName });

const readChallan = async (org, b) => {
  if (!isId(b.customer)) return { error: "Choose a customer" };
  const c = await InvoiceCustomer.findOne({ _id: b.customer, org }).lean();
  if (!c) return { error: "Customer not found" };
  const date = b.date ? toDate(b.date) : new Date();
  if (!date) return { error: "Date is not valid" };
  const rawLines = Array.isArray(b.lines) ? b.lines : [];
  if (!rawLines.length) return { error: "Add at least one item" };
  const lines = [];
  for (const [i, l] of rawLines.entries()) {
    const name = str(l.name);
    const quantity = Number(l.quantity);
    const rate = Number(l.rate) || 0;
    const taxRate = Number(l.taxRate) || 0;
    if (!name) return { error: `Line ${i + 1}: enter the item name` };
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `Line ${i + 1}: quantity must be more than 0` };
    if (rate < 0) return { error: `Line ${i + 1}: rate cannot be negative` };
    if (!calc.GST_RATES.includes(taxRate)) return { error: `Line ${i + 1}: GST rate must be one of ${calc.GST_RATES.join(", ")}%` };
    const hsn = str(l.hsnSac).replace(/\s+/g, "");
    if (hsn && !/^\d{4,8}$/.test(hsn)) return { error: `Line ${i + 1}: HSN must be 4 to 8 digits` };
    lines.push({ item: isId(l.item) ? l.item : null, name, description: str(l.description), hsnSac: hsn, unit: UNITS.includes(l.unit) ? l.unit : "nos", quantity, rate, taxRate });
  }
  const t = b.transport || {};
  const distance = t.distanceKm === "" || t.distanceKm === undefined ? undefined : Number(t.distanceKm);
  if (distance !== undefined && (!Number.isFinite(distance) || distance < 0 || distance > 4000)) return { error: "Distance must be between 0 and 4000 km" };
  return {
    value: {
      customer: c._id, customerName: c.displayName,
      customerInfo: { gstin: c.gstin, gstTreatment: c.gstTreatment, email: c.email, phone: c.phone, whatsapp: c.whatsapp || c.phone, billing: c.billing, shipping: c.shipping },
      date, challanType: TYPES.includes(b.challanType) ? b.challanType : "Delivery of goods", referenceNumber: str(b.referenceNumber),
      placeOfSupply: str(b.placeOfSupply) || c.placeOfSupply || "", gstTreatment: c.gstTreatment, lines, notes: str(b.notes),
      transport: { name: str(t.name), gstin: str(t.gstin).toUpperCase(), vehicleNo: str(t.vehicleNo).toUpperCase(), mode: MODES.includes(t.mode) ? t.mode : "Road", distanceKm: distance, docNo: str(t.docNo) },
    },
  };
};

const pageOf = (req) => { const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50)); const page = Math.max(1, Number(req.query.page) || 1); return { limit, page, skip: (page - 1) * limit }; };

exports.listChallans = handle(async (req, res) => {
  const q = { org: req.org };
  if (["Draft", "Open", "Delivered", "Returned", "Invoiced", "Void"].includes(req.query.status)) q.status = req.query.status;
  if (isId(req.query.customer)) q.customer = req.query.customer;
  if (req.query.search) {
    const re = new RegExp(esc(String(req.query.search).slice(0, 60)), "i");
    q.$or = [{ number: re }, { customerName: re }, { referenceNumber: re }];
  }
  const { limit, page, skip } = pageOf(req);
  const [list, total] = await Promise.all([InvoiceChallan.find(q).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit).select("-lines -activity -supplier -customerInfo").lean(), InvoiceChallan.countDocuments(q)]);
  res.json({ success: true, total, page, pages: Math.max(1, Math.ceil(total / limit)), data: list });
});

const load = async (req, res) => {
  if (!isId(req.params.id)) { fail(res, 400, "Invalid id"); return null; }
  const c = await InvoiceChallan.findOne({ _id: req.params.id, org: req.org });
  if (!c) { fail(res, 404, "Delivery challan not found"); return null; }
  return c;
};

exports.getChallan = handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  const data = c.toObject();
  if (c.status === "Draft") data.supplier = supplierSnapshot(await getSettings(req.org));
  res.json({ success: true, data });
});

exports.createChallan = handle(async (req, res) => {
  const r = await readChallan(req.org, req.body || {});
  if (r.error) return fail(res, 400, r.error);
  const c = await InvoiceChallan.create({ ...r.value, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created")] });
  res.status(201).json({ success: true, data: c });
});

exports.updateChallan = handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  if (c.status !== "Draft") return fail(res, 409, "Only a draft challan can be edited");
  const r = await readChallan(req.org, { ...c.toObject(), customer: String(c.customer), ...req.body });
  if (r.error) return fail(res, 400, r.error);
  c.set(r.value);
  c.activity.push(act(req, "Edited"));
  await c.save();
  res.json({ success: true, data: c });
});

exports.issueChallan = handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  if (c.status !== "Draft") return fail(res, 409, "Only a draft can be issued");
  const s = await getSettings(req.org);
  if (!s.businessName) return fail(res, 400, "Add your business name in Settings before issuing a challan");
  const seq = await InvoiceCounter.next(req.org, "challan");
  const done = await InvoiceChallan.findOneAndUpdate(
    { _id: c._id, org: req.org, status: "Draft" },
    { $set: { status: "Open", seq, number: `${s.challanPrefix}${String(seq).padStart(5, "0")}`, issuedAt: new Date(), supplier: supplierSnapshot(s) }, $push: { activity: act(req, "Issued") } },
    { new: true }
  );
  if (!done) return fail(res, 409, "This challan changed. Refresh and try again.");
  res.json({ success: true, data: done });
});

// Open -> Delivered, or Open/Delivered -> Returned
const moveTo = (to, from, label) => handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  const set = { status: to };
  if (to === "Delivered") set.deliveredAt = new Date();
  if (to === "Returned") set.returnedAt = new Date();
  const done = await InvoiceChallan.findOneAndUpdate({ _id: c._id, org: req.org, status: { $in: from } }, { $set: set, $push: { activity: act(req, label, str(req.body?.note)) } }, { new: true });
  if (!done) return fail(res, 409, `A challan that is ${c.status} cannot be marked ${to}`);
  res.json({ success: true, data: done });
});
exports.deliverChallan = moveTo("Delivered", ["Open"], "Delivered");
exports.returnChallan = moveTo("Returned", ["Open", "Delivered"], "Returned");

exports.voidChallan = handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  const reason = str(req.body?.reason);
  if (!reason) return fail(res, 400, "Enter the reason");
  const done = await InvoiceChallan.findOneAndUpdate({ _id: c._id, org: req.org, status: { $in: ["Open", "Delivered", "Returned"] } }, { $set: { status: "Void", voidReason: reason }, $push: { activity: act(req, "Voided", reason) } }, { new: true });
  if (!done) return fail(res, 409, "Only an issued challan that is not yet invoiced can be voided");
  res.json({ success: true, data: done });
});

exports.deleteChallan = handle(async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  if (c.status !== "Draft") return fail(res, 409, "Only a draft can be deleted. Void an issued challan instead.");
  await c.deleteOne();
  res.json({ success: true });
});

// Turns the challan into a DRAFT invoice. The status moves first (atomic), so it cannot be invoiced twice.
exports.convertChallan = handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const prev = await InvoiceChallan.findOne({ _id: req.params.id, org: req.org }).select("status").lean();
  if (!prev) return fail(res, 404, "Delivery challan not found");
  const claimed = await InvoiceChallan.findOneAndUpdate({ _id: req.params.id, org: req.org, status: { $in: ["Open", "Delivered"] } }, { $set: { status: "Invoiced" } }, { new: true });
  if (!claimed) return fail(res, 409, prev.status === "Invoiced" ? "This challan is already invoiced" : "Issue the challan first. A returned or void challan cannot be invoiced.");
  try {
    const c = claimed.toObject();
    const p = await prepare(req, { customer: String(c.customer), date: new Date(), orderNumber: c.referenceNumber || c.number, placeOfSupply: c.placeOfSupply, gstTreatment: c.gstTreatment, notes: `Against delivery challan ${c.number}`, lines: c.lines.map((l) => ({ ...l, item: l.item ? String(l.item) : undefined })) }, { strict: true });
    if (p.error) throw new Error(p.error);
    const inv = new Invoice({ ...p.fields, org: req.org, status: "Draft", createdBy: req.user._id, activity: [act(req, "Created", `From delivery challan ${c.number}`)] });
    await inv.save();
    claimed.invoice = inv._id;
    claimed.activity.push(act(req, "Converted to invoice"));
    await claimed.save();
    res.status(201).json({ success: true, data: { invoice: shapeInvoice(inv), challan: claimed } });
  } catch (e) {
    await InvoiceChallan.updateOne({ _id: claimed._id }, { $set: { status: prev.status } });
    return fail(res, 400, `Could not convert: ${e.message}`);
  }
});
