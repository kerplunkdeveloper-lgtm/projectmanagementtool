// File upload for SEO task attachments (spec §17): one file per request, size-capped,
// documents / spreadsheets / images only. Files are staged on disk, then moved to S3 by the controller.
const path = require("path");
const multer = require("multer");
const cfg = require("../config/seo");

// Belt and braces next to the extension list: never accept content a browser would run
const DANGEROUS_MIME = /^(text\/html|image\/svg\+xml|application\/(xhtml\+xml|javascript|x-javascript)|text\/javascript)$/i;

const isAllowed = (filename = "", mimetype = "") => {
  const ext = path.extname(String(filename)).slice(1).toLowerCase();
  return cfg.ATTACHMENTS.extensions.includes(ext) && !DANGEROUS_MIME.test(String(mimetype));
};

const uploader = multer({
  storage: multer.diskStorage({}),
  limits: { fileSize: cfg.ATTACHMENTS.maxBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    if (isAllowed(file.originalname, file.mimetype)) return cb(null, true);
    cb(new Error("This file type is not allowed. Use an image, PDF, Word, Excel, CSV, text or PowerPoint file."));
  },
});

// Same as multer's .single(), but multer problems come back as a clean JSON 400 instead of a stack trace
const single = (field) => (req, res, next) => {
  uploader.single(field)(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE"
      ? `That file is too large (maximum ${Math.round(cfg.ATTACHMENTS.maxBytes / 1024 / 1024)} MB)`
      : err.message || "Upload failed";
    res.status(400).json({ success: false, message });
  });
};

module.exports = { single, isAllowed };
