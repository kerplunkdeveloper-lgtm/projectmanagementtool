const express = require("express");
const { protect } = require("../middleware/auth");
const c = require("../controllers/invoiceController");
const d = require("../controllers/invoiceDocsController");
const x = require("../controllers/invoiceExpenseController");
const rp = require("../controllers/invoiceReportController");
const pj = require("../controllers/invoiceProjectController");
const rt = require("../controllers/invoiceRetainerController");
const ch = require("../controllers/invoiceChallanController");
const cn = require("../controllers/invoiceConnectController");
const gs = require("../controllers/invoiceGstController");
const st = require("../controllers/invoiceStaffController");
const pf = require("../controllers/invoicePdfController");
const rm = require("../controllers/invoiceReminderController");
const access = require("../utils/invoiceAccess");
const User = require("../models/User");

const router = express.Router();

// The invoicing workspace belongs to the "invoiceuser" role only. Each account's data is keyed to its own user id,
// so nothing here can reach another account's customers, invoices or payments.
router.use(protect);

// Staff requests check that the owner account is still active. The answer is kept for 30 seconds so it is not a query on every call.
const ownerCache = new Map();
const ownerActive = async (id) => {
  const key = String(id);
  const hit = ownerCache.get(key);
  if (hit && Date.now() - hit.at < 30000) return hit.ok;
  const owner = await User.findOne({ _id: id, role: "invoiceuser", invoiceOrg: { $exists: false } }).select("accountStatus employmentStatus").lean();
  const ok = !!owner && owner.accountStatus !== "inactive" && owner.employmentStatus !== "relieved";
  if (ownerCache.size > 500) ownerCache.clear();
  ownerCache.set(key, { ok, at: Date.now() });
  return ok;
};
router.use(async (req, res, next) => {
  try {
    if (req.user.role !== "invoiceuser") {
      return res.status(403).json({ success: false, message: "The invoicing workspace is only for the Invoice user account" });
    }
    // Staff work inside the owner's account: their data key is the owner's id, their rights come from their role
    if (req.user.invoiceOrg) {
      if (!(await ownerActive(req.user.invoiceOrg))) {
        return res.status(403).json({ success: false, message: "This invoicing account is not active" });
      }
      req.org = req.user.invoiceOrg;
      req.invoiceRole = access.ROLES[req.user.invoiceRole] && req.user.invoiceRole !== "owner" ? req.user.invoiceRole : "viewer";
    } else {
      req.org = req.user._id;
      req.invoiceRole = "owner";
    }
    const { area, need } = access.areaOf(req.method, req.path);
    if (!access.allows(req.invoiceRole, area, need)) {
      return res.status(403).json({ success: false, message: access.denyMessage(req.invoiceRole, area, need) });
    }
    next();
  } catch (e) {
    next(e);
  }
});

router.get("/meta", c.meta);
router.get("/staff/roles", st.roles);
router.route("/staff").get(st.list).post(st.create);
router.route("/staff/:id").put(st.update).delete(st.remove);
router.post("/staff/:id/password", st.resetPassword);
router.route("/settings").get(c.getSettings).put(c.saveSettings);
router.get("/dashboard", c.dashboard);

router.route("/customers").get(c.listCustomers).post(c.createCustomer);
router.route("/customers/:id").get(c.getCustomer).put(c.updateCustomer).delete(c.deleteCustomer);

router.route("/items").get(c.listItems).post(c.createItem);
router.route("/items/:id").put(c.updateItem).delete(c.deleteItem);

router.post("/invoices/calculate", c.calculate);
router.route("/invoices").get(c.listInvoices).post(c.createInvoice);
router.route("/invoices/:id").get(c.getInvoice).put(c.updateInvoice).delete(c.deleteInvoice);
router.post("/invoices/:id/issue", c.issueInvoice);
router.post("/invoices/:id/shared", c.markShared);
router.post("/invoices/:id/void", c.voidInvoice);
router.post("/invoices/:id/write-off", c.writeOff);
router.post("/invoices/:id/duplicate", c.duplicateInvoice);
router.get("/invoices/:id/pdf", pf.download("invoice"));
router.post("/invoices/:id/reminders", rm.pauseInvoice);
router.route("/reminders").get(rm.overview).put(rm.save);
router.post("/reminders/run", rm.runNow);
router.get("/quotes/:id/pdf", pf.download("quote"));
router.get("/credit-notes/:id/pdf", pf.download("credit"));
router.post("/invoices/:id/payments", c.recordPayment);

router.route("/quotes").get(d.listQuotes).post(d.createQuote);
router.route("/quotes/:id").get(d.getQuote).put(d.updateQuote).delete(d.deleteQuote);
router.post("/quotes/:id/send", d.sendQuote);
router.post("/quotes/:id/shared", d.quoteShared);
router.post("/quotes/:id/accept", d.decideQuote("Accepted"));
router.post("/quotes/:id/decline", d.decideQuote("Declined"));
router.post("/quotes/:id/convert", d.convertQuote);
router.post("/quotes/:id/duplicate", d.duplicateQuote);

router.route("/credit-notes").get(d.listCreditNotes).post(d.createCreditNote);
router.route("/credit-notes/:id").get(d.getCreditNote).put(d.updateCreditNote).delete(d.deleteCreditNote);
router.post("/credit-notes/:id/issue", d.issueCreditNote);
router.post("/credit-notes/:id/apply", d.applyCredit);
router.post("/credit-notes/:id/refund", d.refundCredit);
router.post("/credit-notes/:id/void", d.voidCreditNote);
router.post("/credit-notes/:id/shared", d.creditNoteShared);

router.route("/recurring").get(d.listRecurring).post(d.createRecurring);
router.route("/recurring/:id").get(d.getRecurring).put(d.updateRecurring).delete(d.deleteRecurring);
router.post("/recurring/:id/pause", d.pauseRecurring);
router.post("/recurring/:id/resume", d.resumeRecurring);
router.post("/recurring/:id/run", d.runNow);

router.route("/expenses").get(x.listExpenses).post(x.createExpense);
router.post("/expenses/bill", x.billExpenses);
router.get("/expenses/unbilled", x.customersWithUnbilled);
router.route("/expenses/:id").put(x.updateExpense).delete(x.deleteExpense);

router.route("/projects").get(pj.listProjects).post(pj.createProject);
router.route("/projects/:id").get(pj.getProject).put(pj.updateProject).delete(pj.deleteProject);
router.route("/time-entries").get(pj.listEntries).post(pj.createEntry);
router.post("/time-entries/bill", pj.billTime);
router.route("/time-entries/:id").put(pj.updateEntry).delete(pj.deleteEntry);

router.route("/retainers").get(rt.listRetainers).post(rt.createRetainer);
router.get("/retainers/customer/:customer", rt.customerAdvances);
router.get("/retainers/:id", rt.getRetainer);
router.post("/retainers/:id/apply", rt.applyRetainer);
router.post("/retainers/:id/refund", rt.refundRetainer);
router.post("/retainers/:id/void", rt.voidRetainer);

router.route("/challans").get(ch.listChallans).post(ch.createChallan);
router.route("/challans/:id").get(ch.getChallan).put(ch.updateChallan).delete(ch.deleteChallan);
router.post("/challans/:id/issue", ch.issueChallan);
router.post("/challans/:id/deliver", ch.deliverChallan);
router.post("/challans/:id/return", ch.returnChallan);
router.post("/challans/:id/void", ch.voidChallan);
router.post("/challans/:id/convert", ch.convertChallan);

router.route("/integrations").get(cn.getIntegrations).put(cn.saveIntegrations);
router.post("/integrations/test-email", cn.testEmail);
router.get("/gateway-events", cn.gatewayEvents);
router.post("/invoices/:id/portal-link", cn.invoiceLink);
router.post("/quotes/:id/portal-link", cn.quoteLink);
router.post("/customers/:id/portal-link", cn.customerLink);
router.post("/invoices/:id/send", cn.sendInvoice);
router.post("/quotes/:id/send-message", cn.sendQuote);
router.get("/invoices/:id/einvoice", cn.einvoiceJson);
router.post("/invoices/:id/einvoice", cn.recordEinvoice);
router.post("/invoices/:id/einvoice/cancel", cn.cancelEinvoice);
router.get("/invoices/:id/eway", cn.ewayJson);
router.post("/invoices/:id/eway", cn.recordEway);
router.post("/invoices/:id/eway/cancel", cn.cancelEway);

router.get("/reports/:name", rp.run);
router.get("/gst/returns", gs.returns);

router.get("/payments", c.listPayments);
router.delete("/payments/:paymentId", c.deletePayment);

module.exports = router;
