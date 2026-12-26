const express = require("express");
const path = require("path");
const multer = require("multer");
const { protect } = require("../middleware/auth");
const c = require("../controllers/invoicingController");

const router = express.Router();

const FILE_TYPES = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt"];
const uploader = multer({
  storage: multer.memoryStorage(),
  defParamCharset: "utf8",
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(FILE_TYPES.includes(path.extname(file.originalname).toLowerCase()) ? null : new Error("Use a PDF, image, Word, Excel, CSV or text file"), true),
}).single("file");
const upload = (req, res, next) => uploader(req, res, (err) => (err
  ? res.status(400).json({ success: false, message: err.code === "LIMIT_FILE_SIZE" ? "That file is larger than 10 MB" : err.message })
  : next()));

// Only the Invoice account itself. Every query is scoped to req.org, its own user id.
router.use(protect, (req, res, next) => {
  if (req.user.role !== "invoiceuser" || req.user.invoiceOrg) {
    return res.status(403).json({ success: false, message: "The invoicing workspace is only for the Invoice user account" });
  }
  req.org = req.user._id;
  next();
});

router.route("/settings").get(c.getSettings).put(c.saveSettings);
router.get("/reports", c.reports);
router.get("/dashboard", c.dashboard);
router.route("/payments").get(c.payments).post(c.addPayment);
router.route("/payments/:id").get(c.payment).put(c.updatePayment).delete(c.removePayment);
router.post("/payments/:id/paid", c.markPaid);
router.post("/payments/:id/void", c.voidPayment);
router.post("/payments/:pid/documents", upload, c.addDocument);
router.route("/payments/:pid/documents/:fileId").get(c.getDocument).delete(c.removeDocument);

router.get("/next-number/:kind", c.nextNumber);
router.put("/numbering/:kind", c.saveNumbering);
router.post("/docs/:kind/:id/documents", upload, c.addDocument);
router.route("/docs/:kind/:id/documents/:fileId").get(c.getDocument).delete(c.removeDocument);

router.route("/docs/:kind").get(c.docs).post(c.createDoc);
router.route("/docs/:kind/:id").get(c.doc).put(c.updateDoc).delete(c.removeDoc);
router.post("/docs/:kind/:id/status", c.setStatus);
router.post("/docs/:kind/:id/convert", c.convert);

router.post("/customers/:id/documents", upload, c.addDocument);
router.route("/customers/:id/documents/:fileId").get(c.getDocument).delete(c.removeDocument);

router.get("/customers/:id/overview", c.customerOverview);
router.post("/customers/:id/comments", c.addComment);
router.delete("/customers/:id/comments/:commentId", c.removeComment);
router.post("/customers/:id/active", c.setActive);

router.get("/items/:id/overview", c.itemOverview);
router.post("/items/:id/active", c.setItemActive);

router.post("/bill/:type", c.bill);
router.route("/:type").get(c.list).post(c.create);
router.route("/:type/:id").put(c.update).delete(c.remove);

module.exports = router;
