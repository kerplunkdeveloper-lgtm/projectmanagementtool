const os = require("os");
const express = require("express");
const multer = require("multer");
const { protect } = require("../middleware/auth");
const {
  getLeads,
  getPipeline,
  getContacts,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  importLeads,
  getClientOptions,
  getLeadFilterOptions,
  uploadLeadFile,
  deleteLeadFile,
  streamLeadFile,
  getLeadRemarks,
  addLeadRemark,
  deleteLeadRemark,
} = require("../controllers/leadController");

const router = express.Router();

// Estimate / Proposal uploads: images or PDF, one file per request.
const LEAD_FILE_MAX_MB = 15;
const LEAD_FILE_TYPES = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;
const leadFileUpload = multer({
  storage: multer.diskStorage({ destination: os.tmpdir() }),
  limits: { fileSize: LEAD_FILE_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = LEAD_FILE_TYPES.test(file.mimetype || "");
    cb(ok ? null : new Error("Only images (JPG, PNG, WEBP, GIF) or PDF files are allowed"), ok);
  },
}).single("file");

// Turn multer errors into the API's JSON error shape.
const handleLeadFileUpload = (req, res, next) =>
  leadFileUpload(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === "LIMIT_FILE_SIZE" ? `File is too large (max ${LEAD_FILE_MAX_MB} MB)` : err.message;
    return res.status(400).json({ success: false, message });
  });

router.use(protect);

router.get("/client-options", getClientOptions);
router.get("/filter-options", getLeadFilterOptions);
router.get("/pipeline", getPipeline);
router.get("/contacts", getContacts);
router.post("/import", importLeads);
router.post("/bulk-delete", bulkDeleteLeads);

router.route("/").get(getLeads).post(createLead);
router
  .route("/:id/files/:field")
  .get(streamLeadFile)
  .post(handleLeadFileUpload, uploadLeadFile)
  .delete(deleteLeadFile);
router.route("/:id/remarks").get(getLeadRemarks).post(addLeadRemark);
router.delete("/:id/remarks/:remarkId", deleteLeadRemark);
router.route("/:id").put(updateLead).patch(updateLead).delete(deleteLead);

module.exports = router;
