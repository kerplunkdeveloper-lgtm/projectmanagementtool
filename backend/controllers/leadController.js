const fs = require("fs");
const Lead = require("../models/Lead");
const Client = require("../models/Client");
const FollowUp = require("../models/FollowUp");
const { uploadMedia, deleteMedia, getMediaStream, getMediaSignedUrl } = require("../config/s3");
const { LEAD_STATUSES, LEAD_FILE_FIELDS, PIPELINE_STAGES, PIPELINE_PRIORITIES } = Lead;
const { STAGE_DEFAULT_PROB, derivePipelineStage, resolveTransition } = require("../utils/leadFlow");

const normalizeStage = (val) => {
  if (!val) return null;
  return PIPELINE_STAGES.find((s) => s.toLowerCase() === String(val).trim().toLowerCase()) || null;
};

const normalizePriority = (val) => {
  if (!val) return "Medium";
  return PIPELINE_PRIORITIES.find((p) => p.toLowerCase() === String(val).trim().toLowerCase()) || "Medium";
};

const toNumOrNull = (val) => {
  if (val === "" || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const toOptionalDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const normalizeTags = (val) => {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : String(val).split(",");
  const seen = new Set();
  const out = [];
  arr.forEach((t) => {
    const clean = str(t);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  });
  return out;
};

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeStatus = (val) => {
  if (!val) return "New lead";
  const match = LEAD_STATUSES.find(
    (s) => s.toLowerCase() === String(val).trim().toLowerCase()
  );
  return match || "New lead";
};

const normalizeDate = (v) => {
  if (!v) return new Date();
  // Indian sheets use DD/MM/YYYY (also DD-MM-YYYY, DD.MM.YYYY). `new Date()` would read
  // 01/02/2026 as 2 Jan and reject 15/01/2026, so parse it as day-first (stored as UTC midnight,
  // the same as the form's YYYY-MM-DD dates).
  const m = String(v).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) {
    const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d : new Date();
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const str = (v) => String(v ?? "").trim();

// Services: array (or "A, B" / "A | B" string from CSV) -> unique trimmed list
const normalizeServices = (val) => {
  if (val === undefined || val === null || val === "") return [];
  const arr = Array.isArray(val) ? val : String(val).split(/[,|;]/);
  const seen = new Set();
  return arr
    .map(str)
    .filter((v) => v && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
};

// ---------- Remarks history ----------
// Every remark is kept in Lead.remarks (oldest first); Lead.notes mirrors the newest one.

const remarkEntry = (text, user, at = new Date()) => ({
  text,
  by: user?._id || null,
  byName: str(user?.name),
  createdAt: at,
});

// Leads saved before the history existed only have `notes`: keep that text as the first entry.
const legacyRemarks = (lead) =>
  lead?.notes && !(lead.remarksCount > 0) && !(lead.remarks?.length)
    ? [
        {
          text: lead.notes,
          by: null,
          byName: "",
          createdAt: lead.notesUpdatedAt || lead.updatedAt || lead.createdAt || new Date(),
        },
      ]
    : [];

// Fields set on a new lead whose Remarks box was filled in
const firstRemarkFields = (text, user) => {
  const entry = remarkEntry(text, user);
  return { notes: text, notesUpdatedAt: entry.createdAt, remarks: [entry], remarksCount: 1 };
};

const REMARK_SELECT = "notes notesUpdatedAt remarks remarksCount updatedAt createdAt";

// API shape: newest first, plus the summary fields the table shows
const remarksPayload = (lead) => ({
  notes: lead.notes || "",
  notesUpdatedAt: lead.notesUpdatedAt || null,
  remarksCount: lead.remarksCount || 0,
  remarks: [...legacyRemarks(lead).map((r) => ({ ...r, _id: "legacy", legacy: true })), ...(lead.remarks || [])].reverse(),
});

const canDeleteRemark = (user, remark) => {
  const role = String(user?.role || "").toLowerCase();
  return ["admin", "operationmanager", "operation manager"].includes(role) || (remark.by && String(remark.by) === String(user?._id));
};

// Writable lead fields (sheet columns)
const TEXT_FIELDS = [
  "dealName",
  "clientName",
  "name",
  "email",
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
    console.error("getPipeline error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};





// Column filters: query param -> lead field (matched case-insensitively, whole value)
const COLUMN_FILTERS = {
  company: "clientName",
  client: "name",
  industry: "industry",
  service: "service",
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
      (row?.[key] || []).flat().forEach((v) => {
        const val = str(v);
        if (val && !seen.has(val.toLowerCase())) seen.set(val.toLowerCase(), val);
      });
      data[key] = [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    });

    res.status(200).json({ success: true, data });
  } catch (err) {
    console.error("getPipeline error:", err);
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
        { service: regex },
        { notes: regex },
        { "remarks.text": regex }, // earlier remarks too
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
        .select("-remarks") // history is loaded on demand (GET /:id/remarks)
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
    console.error("getPipeline error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};





// @desc    Get sales pipeline deals + KPIs (continuous with Leads)
// @route   GET /api/leads/pipeline
exports.getPipeline = async (req, res) => {
  try {
    const {
      search = "",
      owner = "",
      industry = "",
      dealSize = "",
      period = "all",
      dateFrom = "",
      dateTo = "",
      includeLost = "0",
    } = req.query;

    const filter = {};
    if (owner && owner !== "All") filter.column12 = new RegExp(`^${escapeRegex(owner)}$`, "i");
    if (industry && industry !== "All") filter.industry = new RegExp(`^${escapeRegex(industry)}$`, "i");
    // service is an array: matches deals that include this service
    if (req.query.service && req.query.service !== "All") {
      filter.service = new RegExp(`^${escapeRegex(str(req.query.service))}$`, "i");
    }

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { clientName: regex },
        { name: regex },
        { phone: regex },
        { industry: regex },
        { location: regex },
        { interest: regex },
        { service: regex },
        { column12: regex },
        { notes: regex },
      ];
    }

    // Explicit dateFrom/dateTo takes precedence; otherwise fall back to period preset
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
      if (Object.keys(range).length) filter.date = range;
    } else if (period && period !== "all") {
      const now = new Date();
      let start = null;
      if (period === "month") {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
      } else if (period === "30d") {
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      } else if (period === "quarter") {
        const qMonth = Math.floor(now.getMonth() / 3) * 3;
        start = new Date(now.getFullYear(), qMonth, 1);
      } else if (period === "year") {
        start = new Date(now.getFullYear(), 0, 1);
      }
      if (start) filter.date = { $gte: start };
    }

    if (dealSize && dealSize !== "all") {
      if (dealSize === "lt1l") filter.dealValue = { $lt: 100000 };
      else if (dealSize === "1l-5l") filter.dealValue = { $gte: 100000, $lt: 500000 };
      else if (dealSize === "5l-20l") filter.dealValue = { $gte: 500000, $lt: 2000000 };
      else if (dealSize === "gt20l") filter.dealValue = { $gte: 2000000 };
    }

    const rawLeads = await Lead.find(filter)
      .select("-remarks")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const showLost = ["1", "true"].includes(String(includeLost));

    const deals = [];
    let activeCount = 0;
    let openCount = 0;
    let pipelineValue = 0;
    let wonValue = 0;
    let wonCount = 0;
    let wonThisMonthCount = 0;
    let wonThisMonthValue = 0;
    let lostCount = 0;
    let cycleSumDays = 0;
    let cycleCount = 0;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    for (const raw of rawLeads) {
      const stage = derivePipelineStage(raw);
      const val = Number(raw.dealValue) || 0;
      const prob =
        raw.probability !== null && raw.probability !== undefined
          ? raw.probability
          : (STAGE_DEFAULT_PROB[stage] ?? 10);

      if (stage === "Lost") {
        lostCount += 1;
        if (!showLost) continue;
      } else {
        activeCount += 1;
        if (stage === "Won") {
          wonCount += 1;
          wonValue += val;
          const closedDt = new Date(raw.closedAt || raw.updatedAt || raw.date || raw.createdAt);
          if (!Number.isNaN(closedDt.getTime()) && closedDt >= monthStart) {
            wonThisMonthCount += 1;
            wonThisMonthValue += val;
          }
          const startDt = new Date(raw.date || raw.createdAt);
          const endDt = new Date(raw.closedAt || raw.updatedAt || Date.now());
          if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())) {
            const days = Math.max(0, Math.round((endDt - startDt) / (1000 * 60 * 60 * 24)));
            cycleSumDays += days;
            cycleCount += 1;
          }
        } else {
          openCount += 1;
          pipelineValue += val;
        }
      }

      deals.push({
        ...raw,
        pipelineStage: stage,
        probability: prob,
        dealValue: val,
        priority: raw.priority || "Medium",
      });
    }

    const closedTotal = wonCount + lostCount;
    const winRateBase = closedTotal > 0 ? closedTotal : activeCount;
    const winRate = winRateBase > 0 ? Math.round((wonCount / winRateBase) * 1000) / 10 : 0;
    const avgSalesCycleDays = cycleCount > 0 ? Math.round(cycleSumDays / cycleCount) : 0;

    res.status(200).json({
      success: true,
      data: await Promise.all(deals.map(withViewUrls)),
      kpis: {
        totalDeals: activeCount,
        openDeals: openCount,
        pipelineValue,
        wonValue,
        wonCount,
        wonThisMonthCount,
        wonThisMonthValue,
        lostCount,
        winRate,
        avgSalesCycleDays,
      },
    });
  } catch (err) {
    console.error("getPipeline error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Get contacts list + KPIs (continuous with Leads, Deals, FollowUps)
// @route   GET /api/leads/contacts
exports.getContacts = async (req, res) => {
  try {
    const {
      search = "",
      lifecycle = "All",
      company = "All",
      owner = "All",
      tag = "All",
      dateFrom = "",
      dateTo = "",
    } = req.query;

    const filter = {};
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
      if (Object.keys(range).length) filter.date = range;
    }
    if (company && company !== "All") filter.clientName = new RegExp(`^${escapeRegex(company)}$`, "i");
    if (owner && owner !== "All") filter.column12 = new RegExp(`^${escapeRegex(owner)}$`, "i");
    if (tag && tag !== "All") filter.tags = new RegExp(`^${escapeRegex(tag)}$`, "i");

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { name: regex },
        { clientName: regex },
        { email: regex },
        { phone: regex },
        { location: regex },
        { column12: regex },
        { tags: regex },
      ];
    }

    if (lifecycle && lifecycle !== "All") {
      if (lifecycle === "New Lead") filter.status = "New lead";
      else if (lifecycle === "Under Followup") filter.status = "Under followup";
      else if (lifecycle === "Customer" || lifecycle === "Won") filter.status = "Won";
      else if (lifecycle === "Not Required") filter.status = "Not required";
      else if (lifecycle === "No Response") filter.status = "No Response";
      else if (lifecycle === "Lost") filter.status = { $in: ["Not required", "No Response"] };
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // KPIs + tag list are computed in MongoDB instead of loading every lead into Node.
    const [rawLeads, [meta = {}] = []] = await Promise.all([
      Lead.find(filter).select("-__v -remarks").sort({ updatedAt: -1, date: -1 }).lean(),
      Lead.aggregate([
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalContacts: { $sum: 1 },
                  newThisMonth: {
                    $sum: { $cond: [{ $gte: [{ $ifNull: ["$date", "$createdAt"] }, monthStart] }, 1, 0] },
                  },
                  activeProspects: {
                    $sum: { $cond: [{ $in: ["$status", ["New lead", "Under followup"]] }, 1, 0] },
                  },
                  customers: { $sum: { $cond: [{ $eq: ["$status", "Won"] }, 1, 0] } },
                },
              },
            ],
            tags: [{ $unwind: "$tags" }, { $group: { _id: "$tags" } }],
          },
        },
      ]),
    ]);

    // Follow-up activity only for the contacts being returned
    const latestFollowUps = rawLeads.length
      ? await FollowUp.aggregate([
          { $match: { lead: { $in: rawLeads.map((l) => l._id) } } },
          { $group: { _id: "$lead", lastActivityAt: { $max: "$updatedAt" }, count: { $sum: 1 } } },
        ])
      : [];

    const activityMap = new Map();
    latestFollowUps.forEach((row) => {
      if (row._id) activityMap.set(String(row._id), { lastActivityAt: row.lastActivityAt, followUpCount: row.count });
    });

    const contacts = rawLeads.map((lead) => {
      const stage = derivePipelineStage(lead);
      const act = activityMap.get(String(lead._id));
      const lastActivityAt = act?.lastActivityAt || lead.updatedAt || lead.date || lead.createdAt;
      let lifecycleStage = "New Lead";
      if (lead.status === "Won") lifecycleStage = "Won";
      else if (lead.status === "Under followup") lifecycleStage = "Under Followup";
      else if (lead.status === "Not required") lifecycleStage = "Not Required";
      else if (lead.status === "No Response") lifecycleStage = "No Response";

      return {
        ...lead,
        pipelineStage: stage,
        lifecycleStage,
        lastActivityAt,
        followUpCount: act?.followUpCount || 0,
        tags: Array.isArray(lead.tags) ? lead.tags : [],
        isStarred: Boolean(lead.isStarred),
      };
    });

    const totals = meta.totals?.[0] || {};
    const tagSet = new Map();
    (meta.tags || []).forEach(({ _id }) => {
      const clean = str(_id);
      if (clean && !tagSet.has(clean.toLowerCase())) tagSet.set(clean.toLowerCase(), clean);
    });

    res.status(200).json({
      success: true,
      data: contacts,
      tags: [...tagSet.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })),
      kpis: {
        totalContacts: totals.totalContacts || 0,
        newThisMonth: totals.newThisMonth || 0,
        activeProspects: totals.activeProspects || 0,
        customers: totals.customers || 0,
      },
    });
  } catch (err) {
    console.error("getContacts error:", err);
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

    const doc = {
      date: normalizeDate(body.date),
      createdBy: req.user?._id,
      ...resolveTransition(null, {
        status: body.status !== undefined ? normalizeStatus(body.status) : null,
        stage: normalizeStage(body.pipelineStage) || (body.status === undefined ? "New Lead" : null),
        closedAt: toOptionalDate(body.closedAt),
        probabilityGiven: body.probability !== undefined,
      }),
    };
    if (doc.probability === null) delete doc.probability;
    if (body.dealValue !== undefined) doc.dealValue = Math.max(0, Number(body.dealValue) || 0);
    if (body.probability !== undefined) {
      const p = toNumOrNull(body.probability);
      if (p !== null) doc.probability = Math.min(100, Math.max(0, p));
    }
    if (body.expectedCloseDate !== undefined) doc.expectedCloseDate = toOptionalDate(body.expectedCloseDate);
    if (body.priority !== undefined) doc.priority = normalizePriority(body.priority);
    if (body.tags !== undefined) doc.tags = normalizeTags(body.tags);
    if (body.isStarred !== undefined) doc.isStarred = Boolean(body.isStarred);

    TEXT_FIELDS.forEach((f) => {
      doc[f] = str(body[f]);
    });
    doc.service = normalizeServices(body.service);
    if (!doc.source) doc.source = "Google";
    if (doc.notes) Object.assign(doc, firstRemarkFields(doc.notes, req.user));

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
    if (req.body.service !== undefined) updates.service = normalizeServices(req.body.service);
    if (req.body.date !== undefined) updates.date = normalizeDate(req.body.date);
    if (req.body.dealValue !== undefined) updates.dealValue = Math.max(0, Number(req.body.dealValue) || 0);
    if (req.body.probability !== undefined) {
      const p = toNumOrNull(req.body.probability);
      updates.probability = p === null ? null : Math.min(100, Math.max(0, p));
    }
    if (req.body.expectedCloseDate !== undefined) updates.expectedCloseDate = toOptionalDate(req.body.expectedCloseDate);
    if (req.body.priority !== undefined) updates.priority = normalizePriority(req.body.priority);
    if (req.body.tags !== undefined) updates.tags = normalizeTags(req.body.tags);
    if (req.body.isStarred !== undefined) updates.isStarred = Boolean(req.body.isStarred);

    // Status / stage changes go through the shared flow rules so every CRM page stays in sync.
    const nextStage = normalizeStage(req.body.pipelineStage);
    const nextStatus = req.body.status !== undefined ? normalizeStatus(req.body.status) : null;
    if (nextStage || nextStatus) {
      const existing = await Lead.findById(req.params.id).select("status pipelineStage closedAt").lean();
      if (!existing) return res.status(404).json({ success: false, message: "Lead not found" });
      Object.assign(
        updates,
        resolveTransition(existing, {
          status: nextStatus,
          stage: nextStage,
          closedAt: toOptionalDate(req.body.closedAt),
          probabilityGiven: req.body.probability !== undefined,
        })
      );
    }

    if (updates.phone !== undefined && !updates.phone) {
      return res.status(400).json({ success: false, message: "Contact number cannot be empty" });
    }

    // Remarks: a new / changed remark is appended to the history instead of overwriting it.
    // `newRemark` adds one explicitly; a changed `notes` (other CRM pages) is logged the same way.
    const ops = {};
    const newRemark = str(req.body.newRemark);
    if (newRemark || updates.notes !== undefined) {
      const cur = await Lead.findById(req.params.id)
        .select("notes notesUpdatedAt remarksCount updatedAt createdAt")
        .lean();
      if (!cur) return res.status(404).json({ success: false, message: "Lead not found" });
      const text = newRemark || updates.notes;
      if (text && text !== cur.notes) {
        const entry = remarkEntry(text, req.user);
        const legacy = legacyRemarks(cur);
        Object.assign(updates, { notes: text, notesUpdatedAt: entry.createdAt });
        ops.$push = { remarks: { $each: [...legacy, entry] } };
        ops.$inc = { remarksCount: legacy.length + 1 };
      } else if (text) {
        delete updates.notes; // unchanged
      }
      // An empty `notes` just clears the latest remark shown in the table; the history stays.
    }
    if (Object.keys(updates).length) ops.$set = updates;

    const lead = await Lead.findByIdAndUpdate(req.params.id, ops, {
      new: true,
      runValidators: true,
    }).select("-remarks");
    if (!lead) {
      return res.status(404).json({ success: false, message: "Lead not found" });
    }

    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: await withViewUrls(lead) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Remark history of a lead (newest first)
// @route   GET /api/leads/:id/remarks
exports.getLeadRemarks = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id).select(REMARK_SELECT).lean();
    if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
    res.status(200).json({ success: true, data: remarksPayload(lead) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Add a follow-up remark (becomes the latest remark)
// @route   POST /api/leads/:id/remarks
exports.addLeadRemark = async (req, res) => {
  try {
    const text = str(req.body?.text);
    if (!text) return res.status(400).json({ success: false, message: "Remark cannot be empty" });
    if (text.length > 2000) return res.status(400).json({ success: false, message: "Remark is too long (max 2000 characters)" });

    const cur = await Lead.findById(req.params.id).select("notes notesUpdatedAt remarksCount updatedAt createdAt").lean();
    if (!cur) return res.status(404).json({ success: false, message: "Lead not found" });

    const entry = remarkEntry(text, req.user);
    const legacy = legacyRemarks(cur);
    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      {
        $push: { remarks: { $each: [...legacy, entry] } },
        $set: { notes: text, notesUpdatedAt: entry.createdAt },
        $inc: { remarksCount: legacy.length + 1 },
      },
      { new: true, runValidators: true }
    )
      .select(REMARK_SELECT)
      .lean();

    emitLeadSync(req, "update", lead);
    res.status(201).json({ success: true, data: remarksPayload(lead) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Delete a remark (its author, or admin / operation manager)
// @route   DELETE /api/leads/:id/remarks/:remarkId
exports.deleteLeadRemark = async (req, res) => {
  try {
    const { id, remarkId } = req.params;
    const cur = await Lead.findById(id).select(REMARK_SELECT).lean();
    if (!cur) return res.status(404).json({ success: false, message: "Lead not found" });

    let update;
    if (remarkId === "legacy") {
      // The pre-history remark only lives in `notes`
      if (!legacyRemarks(cur).length) return res.status(404).json({ success: false, message: "Remark not found" });
      if (!canDeleteRemark(req.user, { by: null })) {
        return res.status(403).json({ success: false, message: "Only an admin can delete this remark" });
      }
      update = { $set: { notes: "", notesUpdatedAt: null } };
    } else {
      const remark = (cur.remarks || []).find((r) => String(r._id) === String(remarkId));
      if (!remark) return res.status(404).json({ success: false, message: "Remark not found" });
      if (!canDeleteRemark(req.user, remark)) {
        return res.status(403).json({ success: false, message: "You can only delete your own remarks" });
      }
      const remaining = cur.remarks.filter((r) => r !== remark);
      const last = remaining[remaining.length - 1];
      update = {
        $pull: { remarks: { _id: remark._id } },
        $set: { notes: last?.text || "", notesUpdatedAt: last?.createdAt || null, remarksCount: remaining.length },
      };
    }

    const lead = await Lead.findByIdAndUpdate(id, update, { new: true }).select(REMARK_SELECT).lean();
    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: remarksPayload(lead) });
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
    console.error("getPipeline error:", err);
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
    console.error("getPipeline error:", err);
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
    console.error("getPipeline error:", err);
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
      const doc = {
        date: normalizeDate(row?.date),
        createdBy: req.user?._id,
        ...resolveTransition(null, { status: normalizeStatus(row?.status) }),
      };
      if (doc.probability === null) delete doc.probability;
      TEXT_FIELDS.forEach((f) => {
        doc[f] = str(row?.[f]);
      });
      doc.service = normalizeServices(row?.service);
      if (!doc.source) doc.source = "Google";
      if (doc.notes) Object.assign(doc, firstRemarkFields(doc.notes, req.user));
      const value = Number(String(row?.dealValue ?? "").replace(/[^0-9.]/g, ""));
      if (value > 0) doc.dealValue = value;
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
