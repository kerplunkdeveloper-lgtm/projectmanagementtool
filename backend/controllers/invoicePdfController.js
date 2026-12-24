// Invoice SaaS module (slice 7): PDF downloads for invoices, quotes and credit notes (signed-in side).
const Invoice = require("../models/Invoice");
const InvoiceQuote = require("../models/InvoiceQuote");
const InvoiceCreditNote = require("../models/InvoiceCreditNote");
const InvoiceSetting = require("../models/InvoiceSetting");
const pdf = require("../utils/invoicePdf");
const { handle, fail, isId } = require("./invoiceController").shared;

const MODELS = { invoice: Invoice, quote: InvoiceQuote, credit: InvoiceCreditNote };

exports.send = (res, kind, doc, settings) => pdf.buildPdf(kind, doc, settings).then((buf) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${pdf.fileName(kind, doc)}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(buf);
});

exports.download = (kind) => handle(async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Invalid id");
  const doc = await MODELS[kind].findOne({ _id: req.params.id, org: req.org }).lean();
  if (!doc) return fail(res, 404, "Not found");
  if (kind === "invoice" && doc.status === "Draft") { /* drafts can be previewed; the PDF shows DRAFT */ }
  const settings = await InvoiceSetting.findOne({ org: req.org }).select("-integrations").lean();
  await exports.send(res, kind, doc, settings || {});
});
