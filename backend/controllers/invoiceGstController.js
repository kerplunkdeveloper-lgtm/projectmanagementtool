// Invoice SaaS module (slice 6): GSTR-1 and GSTR-3B data. Queries live here; the maths is in utils/invoiceGstr.js.
const Invoice = require("../models/Invoice");
const InvoiceCreditNote = require("../models/InvoiceCreditNote");
const InvoiceChallan = require("../models/InvoiceChallan");
const gstr = require("../utils/invoiceGstr");
const { handle, fail, getSettings } = require("./invoiceController").shared;

exports.returns = handle(async (req, res) => {
  const period = gstr.resolvePeriod(req.query);
  if (period.error) return fail(res, 400, period.error);
  const org = req.org;
  const inRange = { $gte: period.from, $lte: period.to };
  const [settings, invoices, voided, drafts, creditNotes, voidedCredits, challans] = await Promise.all([
    getSettings(org),
    Invoice.find({ org, status: "Sent", date: inRange }).sort({ seq: 1 }).lean(),
    Invoice.find({ org, status: "Void", date: inRange, number: { $ne: "" } }).select("number seq").lean(),
    Invoice.countDocuments({ org, status: "Draft", date: inRange }),
    InvoiceCreditNote.find({ org, status: { $in: ["Open", "Closed"] }, date: inRange }).sort({ seq: 1 }).lean(),
    InvoiceCreditNote.find({ org, status: "Void", date: inRange, number: { $ne: "" } }).select("number seq").lean(),
    InvoiceChallan.find({ org, status: { $ne: "Draft" }, date: inRange, number: { $ne: "" } }).select("number seq challanType status").lean(),
  ]);

  // B2C large vs small depends on the invoice a credit note refers to
  const refIds = [...new Set(creditNotes.filter((c) => c.invoice).map((c) => String(c.invoice)))];
  const refs = refIds.length ? await Invoice.find({ org, _id: { $in: refIds } }).select("customerInfo.gstin supplyKind totals.total").lean() : [];
  const refInvoices = new Map(refs.map((r) => [String(r._id), r]));

  const supplier = { gstin: settings.gstin, state: settings.state };
  const r1 = gstr.buildGstr1({ supplier, invoices, voided, creditNotes, voidedCredits, refInvoices, challans, drafts, fp: period.fp });
  const r3 = gstr.buildGstr3b({ supplier, fp: period.fp, gstr1: r1 });
  const { three, ...gstr1 } = r1;
  res.json({
    success: true,
    data: {
      period: { label: period.label, freq: period.freq, fp: period.fp, from: period.from, to: period.to },
      supplier: { gstin: settings.gstin || "", name: settings.legalName || settings.businessName || "", state: settings.state || "" },
      gstr1, gstr3b: r3.json, three, generatedAt: new Date(),
    },
  });
});
