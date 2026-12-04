const fs = require("fs");
const Lead = require("../models/Lead");
const Client = require("../models/Client");
const FollowUp = require("../models/FollowUp");
const { uploadMedia, deleteMedia, getMediaStream, getMediaSignedUrl } = require("../config/s3");
const { LEAD_STATUSES, LEAD_FILE_FIELDS } = Lead;

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeStatus = (val) => {
  if (!val) return "Need to followup";
  const match = LEAD_STATUSES.find(
    (s) => s.toLowerCase() === String(val).trim().toLowerCase()
  );
  return match || "Need to followup";
};

const normalizeDate = (v) => {
  if (!v) return new Date();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const str = (v) => String(v ?? "").trim();

// Writable lead fields (sheet columns)
const TEXT_FIELDS = [
  "clientName",
  "name",
  "industry",
  "phone",
  "location",
  "interest",
  "source",
  "column12",
  "notes",
];

// The S3 bucket is private, so the browser gets signed links to view Estimate / Proposal files.
// Signing time is rounded down to the hour, so every request in that hour gets the same link
// (thumbnails stay cached instead of re-downloading on each refresh). Valid for 5–6 hours.
const VIEW_URL_TTL_SECONDS = 6 * 60 * 60;
const withViewUrls = async (lead) => {
  if (!lead) return lead;
  const doc = typeof lead.toObject === "function" ? lead.toObject() : lead;
  if (!LEAD_FILE_FIELDS.some((f) => doc[f]?.url)) return doc;
  const signingDate = new Date(Math.floor(Date.now() / 3600000) * 3600000);
  const out = { ...doc };
  await Promise.all(
    LEAD_FILE_FIELDS.map(async (f) => {
      const file = doc[f];
      if (!file?.url) return;
      try {
        const viewUrl = await getMediaSignedUrl(file.key || file.url, VIEW_URL_TTL_SECONDS, { signingDate });
        out[f] = { ...file, viewUrl };
      } catch {
        // S3 not configured: the client falls back to file.url
      }
    })
  );
  return out;
};

const emitLeadSync = (req, action, lead = null) => {
  const io = req.app.get("io");
  if (io) {
    io.emit("lead_updated", { action, leadId: lead?._id });
  }
};

// @desc    Kept for backward compatibility with existing route
// @route   GET /api/leads/client-options
exports.getClientOptions = async (req, res) => {
  try {
    const clients = await Client.find({}).select("companyName").sort({ companyName: 1 }).lean();
    res.status(200).json({ success: true, data: clients });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Column filters: query param -> lead field (matched case-insensitively, whole value)
const COLUMN_FILTERS = {
  company: "clientName",
  client: "name",
  industry: "industry",
  location: "location",
  incharge: "column12",
};

// @desc    Distinct values for the column filter dropdowns
// @route   GET /api/leads/filter-options
exports.getLeadFilterOptions = async (req, res) => {
  try {
    const group = { _id: null };
    Object.entries(COLUMN_FILTERS).forEach(([key, field]) => {
      group[key] = { $addToSet: `$${field}` };
    });
    const [row] = await Lead.aggregate([{ $group: group }]);

    const data = {};
    Object.keys(COLUMN_FILTERS).forEach((key) => {
      const seen = new Map(); // lowercased -> first spelling seen
      (row?.[key] || []).forEach((v) => {
        const val = str(v);
        if (val && !seen.has(val.toLowerCase())) seen.set(val.toLowerCase(), val);
      });
      data[key] = [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    });

    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Get leads with filters, pagination, and status counts
// @route   GET /api/leads
exports.getLeads = async (req, res) => {
  try {
    const { search = "", status = "", source = "", page = 1, limit = 10, withCounts = "1", dateFrom = "", dateTo = "", sort = "desc" } = req.query;

    const baseFilter = {};
    if (source && source !== "All" && source !== "All Sources") {
      baseFilter.source = source;
    }
    Object.entries(COLUMN_FILTERS).forEach(([key, field]) => {
      const val = str(req.query[key]);
      if (val && val !== "All") baseFilter[field] = new RegExp(`^${escapeRegex(val)}$`, "i");
    });
    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      baseFilter.$or = [
        { clientName: regex },
        { name: regex },
        { industry: regex },
        { phone: regex },
        { location: regex },
        { interest: regex },
        { notes: regex },
      ];
    }

    // Date range (inclusive, whole days)
    if (dateFrom || dateTo) {
      const range = {};
      if (dateFrom) {
        const d = new Date(`${dateFrom}T00:00:00.000`);
        if (!Number.isNaN(d.getTime())) range.$gte = d;
      }
      if (dateTo) {
        const d = new Date(`${dateTo}T23:59:59.999`);
        if (!Number.isNaN(d.getTime())) range.$lte = d;
      }
      if (Object.keys(range).length) baseFilter.date = range;
    }

    const dir = sort === "asc" ? 1 : -1;

    const queryFilter = { ...baseFilter };
    if (status && status !== "All" && status !== "All Leads") {
      queryFilter.status = status;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    // Status counts only depend on the base filters, so the client can skip them when just paging.
    const needCounts = !["0", "false"].includes(String(withCounts));

    const [leads, total, statusAgg] = await Promise.all([
      Lead.find(queryFilter)
        .sort({ date: dir, createdAt: dir })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Lead.countDocuments(queryFilter),
      needCounts
        ? Lead.aggregate([
            { $match: baseFilter },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ])
        : Promise.resolve(null),
    ]);

    let counts;
    if (statusAgg) {
      counts = { all: 0 };
      LEAD_STATUSES.forEach((s) => (counts[s] = 0));
      statusAgg.forEach((row) => {
        if (counts[row._id] !== undefined) counts[row._id] = row.count;
        counts.all += row.count;
      });
    }

    res.status(200).json({
      success: true,
      data: await Promise.all(leads.map(withViewUrls)),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
      ...(counts ? { counts } : {}),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Create a lead
// @route   POST /api/leads
exports.createLead = async (req, res) => {
  try {
    const body = req.body || {};
    if (!str(body.phone)) {
      return res.status(400).json({ success: false, message: "Contact number is required" });
    }

    const doc = { date: normalizeDate(body.date), status: normalizeStatus(body.status), createdBy: req.user?._id };
    TEXT_FIELDS.forEach((f) => {
      doc[f] = str(body[f]);
    });
    if (!doc.source) doc.source = "Google";

    const lead = await Lead.create(doc);
    emitLeadSync(req, "create", lead);
    res.status(201).json({ success: true, data: await withViewUrls(lead) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Update a lead
// @route   PUT /api/leads/:id | PATCH /api/leads/:id
exports.updateLead = async (req, res) => {
  try {
    const updates = {};
    TEXT_FIELDS.forEach((f) => {
      if (req.body[f] !== undefined) updates[f] = str(req.body[f]);
    });
    if (req.body.status !== undefined) updates.status = normalizeStatus(req.body.status);
    if (req.body.date !== undefined) updates.date = normalizeDate(req.body.date);

    if (updates.phone !== undefined && !updates.phone) {
      return res.status(400).json({ success: false, message: "Contact number cannot be empty" });
    }

    const lead = await Lead.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!lead) {
      return res.status(404).json({ success: false, message: "Lead not found" });
    }

    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: await withViewUrls(lead) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ---------- Estimate / Proposal documents ----------

const FILE_LABELS = { estimate: "Estimate", proposal: "Proposal" };

// S3 objects of a lead's documents; deleteMedia never throws, so this is fire-and-forget.
const removeLeadFiles = (leads) =>
  Promise.all(
    leads.flatMap((lead) =>
      LEAD_FILE_FIELDS.filter((f) => lead?.[f]?.url).map((f) =>
        deleteMedia({ url: lead[f].url, public_id: lead[f].key })
      )
    )
  );

const discardTempFile = (req) => {
  if (req.file?.path) fs.unlink(req.file.path, () => {});
};

// @desc    Upload (or replace) a lead's estimate / proposal file
// @route   POST /api/leads/:id/files/:field   (multipart, field name "file")
exports.uploadLeadFile = async (req, res) => {
  const { id, field } = req.params;
  try {
    if (!LEAD_FILE_FIELDS.includes(field)) {
      discardTempFile(req);
      return res.status(400).json({ success: false, message: "Unknown document type" });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please choose a file to upload" });
    }
    const existing = await Lead.findById(id).select(field).lean();
    if (!existing) {
      discardTempFile(req);
      return res.status(404).json({ success: false, message: "Lead not found" });
    }

    const uploaded = await uploadMedia(req.file, "lead_files"); // removes the temp file
    const lead = await Lead.findByIdAndUpdate(
      id,
      {
        $set: {
          [field]: {
            url: uploaded.secure_url,
            key: uploaded.key,
            name: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
            uploadedAt: new Date(),
            uploadedBy: req.user?._id,
          },
        },
      },
      { new: true }
    );
    // Old object goes only after the new one is saved.
    if (existing[field]?.url) removeLeadFiles([{ [field]: existing[field] }]);

    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: await withViewUrls(lead), message: `${FILE_LABELS[field]} uploaded` });
  } catch (err) {
    discardTempFile(req);
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Remove a lead's estimate / proposal file
// @route   DELETE /api/leads/:id/files/:field
exports.deleteLeadFile = async (req, res) => {
  const { id, field } = req.params;
  try {
    if (!LEAD_FILE_FIELDS.includes(field)) {
      return res.status(400).json({ success: false, message: "Unknown document type" });
    }
    const previous = await Lead.findById(id).select(field).lean();
    if (!previous) {
      return res.status(404).json({ success: false, message: "Lead not found" });
    }
    const lead = await Lead.findByIdAndUpdate(id, { $set: { [field]: null } }, { new: true });
    removeLeadFiles([previous]);

    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: await withViewUrls(lead), message: `${FILE_LABELS[field]} removed` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Stream a lead's estimate / proposal file (used for download & print)
// @route   GET /api/leads/:id/files/:field[?download=1]
exports.streamLeadFile = async (req, res) => {
  const { id, field } = req.params;
  try {
    if (!LEAD_FILE_FIELDS.includes(field)) {
      return res.status(400).json({ success: false, message: "Unknown document type" });
    }
    const lead = await Lead.findById(id).select(field).lean();
    const file = lead?.[field];
    if (!file?.url) {
      return res.status(404).json({ success: false, message: `${FILE_LABELS[field]} not found` });
    }

    const { body, contentType, contentLength } = await getMediaStream(file.key || file.url);
    const name = file.name || `${field}`;
    const asciiName = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    res.setHeader("Content-Type", file.mimetype || contentType || "application/octet-stream");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    res.setHeader(
      "Content-Disposition",
      `${req.query.download === "1" ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`
    );
    res.setHeader("Cache-Control", "private, max-age=300");
    body.on("error", () => res.destroy());
    body.pipe(res);
  } catch (err) {
    if (res.headersSent) return res.destroy();
    const missing = err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404;
    res.status(missing ? 404 : 500).json({ success: false, message: missing ? "File no longer exists" : err.message });
  }
};

// @desc    Delete a single lead
// @route   DELETE /api/leads/:id
exports.deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findByIdAndDelete(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: "Lead not found" });
    }
    removeLeadFiles([lead]);
    await FollowUp.deleteMany({ lead: lead._id });
    emitLeadSync(req, "delete", lead);
    res.status(200).json({ success: true, message: "Lead deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Bulk delete leads
// @route   POST /api/leads/bulk-delete
exports.bulkDeleteLeads = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: "Lead IDs are required" });
    }
    const withFiles = await Lead.find({ _id: { $in: ids } }).select(LEAD_FILE_FIELDS.join(" ")).lean();
    const result = await Lead.deleteMany({ _id: { $in: ids } });
    removeLeadFiles(withFiles);
    await FollowUp.deleteMany({ lead: { $in: ids } });
    emitLeadSync(req, "bulk_delete");
    res.status(200).json({ success: true, deletedCount: result.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Bulk import leads from parsed CSV rows
// @route   POST /api/leads/import
exports.importLeads = async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.leads) ? req.body.leads : [];
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: "No lead rows provided" });
    }

    const docs = [];
    let skippedCount = 0;

    rows.forEach((row) => {
      if (!str(row?.phone)) {
        skippedCount += 1;
        return;
      }
      const doc = { date: normalizeDate(row?.date), status: normalizeStatus(row?.status), createdBy: req.user?._id };
      TEXT_FIELDS.forEach((f) => {
        doc[f] = str(row?.[f]);
      });
      if (!doc.source) doc.source = "Google";
      docs.push(doc);
    });

    if (docs.length === 0) {
      return res.status(400).json({
        success: false,
        message: "All rows were missing the required Contact Number",
      });
    }

    const inserted = await Lead.insertMany(docs, { ordered: false });
    emitLeadSync(req, "import");
    res.status(201).json({
      success: true,
      insertedCount: inserted.length,
      skippedCount,
      data: inserted,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
