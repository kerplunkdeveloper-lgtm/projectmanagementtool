// Invoice SaaS module (slice 3): reports. The queries live here; the maths is in utils/invoiceReports.js.
const Invoice = require("../models/Invoice");
const InvoiceCreditNote = require("../models/InvoiceCreditNote");
const InvoicePayment = require("../models/InvoicePayment");
const InvoiceExpense = require("../models/InvoiceExpense");
const InvoiceProject = require("../models/InvoiceProject");
const InvoiceTimeEntry = require("../models/InvoiceTimeEntry");
const reports = require("../utils/invoiceReports");
const { handle, fail, toDate, BALANCE } = require("./invoiceController").shared;

const NAMES = ["sales-by-customer", "sales-by-item", "receivables-aging", "payments-received", "expenses", "gst-summary", "hsn-summary", "sales-register", "tds", "project-hours", "timesheet"];
exports.NAMES = NAMES;

// "2026-04-01" → start of that day; "to" runs to the end of its day
const range = (q) => {
  const from = q.from ? toDate(`${q.from}T00:00:00.000Z`) : null;
  const to = q.to ? toDate(`${q.to}T23:59:59.999Z`) : null;
  if ((q.from && !from) || (q.to && !to)) return { error: "Choose valid dates" };
  if (from && to && from > to) return { error: "The start date is after the end date" };
  return { from, to };
};
const between = (from, to) => (from || to ? { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } : undefined);

exports.run = handle(async (req, res) => {
  const name = req.params.name;
  if (!NAMES.includes(name)) return fail(res, 404, "Report not found");
  const r = range(req.query);
  if (r.error) return fail(res, 400, r.error);
  const dateQ = between(r.from, r.to);
  const withDate = (q) => (dateQ ? { ...q, date: dateQ } : q);
  const sold = () => Invoice.find(withDate({ org: req.org, status: "Sent" })).lean();
  const credits = () => InvoiceCreditNote.find(withDate({ org: req.org, status: { $in: ["Open", "Closed"] } })).lean();
  const org = req.org;

  let out;
  switch (name) {
    case "sales-by-customer": out = reports.salesByCustomer(await sold(), await credits()); break;
    case "sales-by-item": out = reports.salesByItem(await sold(), await credits()); break;
    case "receivables-aging": {
      const open = await Invoice.find({ org, status: "Sent", $expr: { $gt: [BALANCE, 0.004] } }).lean();
      out = reports.aging(open);
      break;
    }
    case "payments-received": out = reports.payments(await InvoicePayment.find(withDate({ org })).lean()); break;
    case "expenses": out = reports.expenses(await InvoiceExpense.find(withDate({ org })).lean(), ["category", "customer", "month", "detail"].includes(req.query.groupBy) ? req.query.groupBy : "category"); break;
    case "gst-summary": out = reports.gstSummary(await sold(), await credits(), await InvoiceExpense.find(withDate({ org })).lean()); break;
    case "hsn-summary": out = reports.hsnSummary(await sold(), await credits()); break;
    case "sales-register": out = reports.salesRegister(await sold(), await credits()); break;
    case "project-hours": {
      const [projects, entries, totals] = await Promise.all([
        InvoiceProject.find({ org }).lean(), InvoiceTimeEntry.find(withDate({ org })).lean(),
        InvoiceTimeEntry.aggregate([{ $match: { org } }, { $group: { _id: "$project", hours: { $sum: "$hours" } } }]),
      ]);
      out = reports.projectHours(projects, entries, new Map(totals.map((t) => [String(t._id), t.hours])));
      break;
    }
    case "timesheet": out = reports.timesheet(await InvoiceTimeEntry.find(withDate({ org })).lean()); break;
    case "tds": out = reports.tds(await sold()); break;
    default: return fail(res, 404, "Report not found");
  }
  res.json({ success: true, data: { name, from: req.query.from || "", to: req.query.to || "", generatedAt: new Date(), ...out } });
});
