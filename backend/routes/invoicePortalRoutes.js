const express = require("express");
const rateLimit = require("express-rate-limit");
const p = require("../controllers/invoicePortalController");

// Public routes for customers: no sign-in. The private link (a long random token) is the only key, so the rate is limited.
const router = express.Router();
router.use(rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many requests. Please wait a minute." } }));

router.get("/i/:token", p.viewInvoice);
router.post("/i/:token/pay", p.payInvoice);
router.get("/i/:token/pdf", p.pdfInvoice);
router.get("/q/:token/pdf", p.pdfQuote);
router.get("/c/:token/i/:id/pdf", p.pdfCustomerInvoice);
router.get("/q/:token", p.viewQuote);
router.post("/q/:token/accept", p.acceptQuote);
router.post("/q/:token/decline", p.declineQuote);
router.get("/c/:token", p.viewCustomer);
router.get("/c/:token/i/:id", p.viewCustomerInvoice);
router.post("/c/:token/i/:id/pay", p.payCustomerInvoice);

module.exports = router;
