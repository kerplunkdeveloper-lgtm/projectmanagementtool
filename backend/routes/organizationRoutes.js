// The signed-in user's own company: name and logo. Everyone in it can read, only admins change the logo.
const express = require("express");
const multer = require("multer");
const { getMyOrganization, updateLogo, removeLogo } = require("../controllers/organizationController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Strict check, because authorize() also lets operation managers through
const adminOnly = (req, res, next) =>
  req.user.role === "admin"
    ? next()
    : res.status(403).json({ success: false, message: "Only admins can change the organization image" });

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const logo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    TYPES.includes(file.mimetype) ? cb(null, true) : cb(new Error("Use a PNG, JPG or WEBP image")),
}).single("logo");

const receiveLogo = (req, res, next) =>
  logo(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image must be 2 MB or smaller" : err.message;
    res.status(400).json({ success: false, message });
  });

router.get("/", protect, getMyOrganization);
router.put("/logo", protect, adminOnly, receiveLogo, updateLogo);
router.delete("/logo", protect, adminOnly, removeLogo);

module.exports = router;
