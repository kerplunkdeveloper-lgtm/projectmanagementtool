const Lead = require("../models/Lead");
const Client = require("../models/Client");
const FollowUp = require("../models/FollowUp");
const { LEAD_STATUSES } = Lead;

const normalizeStatus = (val) => {
  if (!val) return "New";
  const match = LEAD_STATUSES.find(
    (s) => s.toLowerCase() === String(val).trim().toLowerCase()
  );
  return match || "New";
};

const normalizeValue = (v) => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const emitLeadSync = (req, action, lead = null) => {
  const io = req.app.get("io");
  if (io) {
    io.emit("lead_updated", { action, leadId: lead?._id });
  }
};

const resolveClientFields = async (clientId, clientName) => {
  const cleanId = clientId && String(clientId).trim() ? String(clientId).trim() : null;
  let cleanName = String(clientName || "").trim();

  if (cleanId && !cleanName) {
    const found = await Client.findById(cleanId).select("companyName").lean();
    if (found?.companyName) cleanName = found.companyName;
  }

  return { client: cleanId, clientName: cleanName };
};

// @desc    All clients (id + company name only) for lead dropdowns, visible to every CRM user
// @route   GET /api/leads/client-options
exports.getClientOptions = async (req, res) => {
  try {
    const clients = await Client.find({})
      .select("companyName")
      .sort({ companyName: 1 })
      .lean();
    res.status(200).json({ success: true, data: clients });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Get leads with filters, pagination, and status counts
// @route   GET /api/leads
exports.getLeads = async (req, res) => {
  try {
    const {
      search = "",
      status = "",
      source = "",
      client = "",
      page = 1,
      limit = 50,
    } = req.query;

    const baseFilter = {};
    if (source && source !== "All" && source !== "All Sources") {
      baseFilter.source = source;
    }
    if (client && client !== "All" && client !== "All Clients") {
      baseFilter.client = client;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), "i");
      baseFilter.$or = [
        { name: regex },
        { phone: regex },
        { email: regex },
        { interest: regex },
        { clientName: regex },
      ];
    }

    const queryFilter = { ...baseFilter };
    if (status && status !== "All" && status !== "All Leads") {
      queryFilter.status = status;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [leads, total, statusAgg] = await Promise.all([
      Lead.find(queryFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate("client", "companyName")
        .populate("createdBy", "name")
        .lean(),
      Lead.countDocuments(queryFilter),
      Lead.aggregate([
        { $match: baseFilter },
        { $group: { _id: "$status", count: { $sum: 1 }, value: { $sum: { $ifNull: ["$value", 0] } } } },
      ]),
    ]);

    const counts = {
      all: 0,
      New: 0,
      Contacted: 0,
      Qualified: 0,
      Proposal: 0,
      Won: 0,
      Lost: 0,
    };
    const values = { pipeline: 0, won: 0, lost: 0 };
    statusAgg.forEach((row) => {
      if (row._id === "Won") values.won += row.value || 0;
      else if (row._id === "Lost") values.lost += row.value || 0;
      else values.pipeline += row.value || 0;
      if (counts[row._id] !== undefined) {
        counts[row._id] = row.count;
      }
      counts.all += row.count;
    });

    res.status(200).json({
      success: true,
      data: leads,
      total,
      page: pageNum,
      limit: limitNum,
      counts,
      values,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Create a single lead manually
// @route   POST /api/leads
exports.createLead = async (req, res) => {
  try {
    const {
      name,
      countryCode = "+91",
      phone,
      email = "",
      source = "Manual",
      status = "New",
      interest = "",
      value = 0,
      notes = "",
      client = null,
      clientName = "",
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Name is required" });
    }
    if (!phone || !String(phone).trim()) {
      return res.status(400).json({ success: false, message: "Phone is required" });
    }

    const clientFields = await resolveClientFields(client, clientName);

    const lead = await Lead.create({
      name: String(name).trim(),
      countryCode: String(countryCode || "+91").trim(),
      phone: String(phone).trim(),
      email: String(email || "").trim().toLowerCase(),
      source: String(source || "Manual").trim(),
      status: normalizeStatus(status),
      interest: String(interest || "").trim(),
      value: normalizeValue(value),
      notes: String(notes || "").trim(),
      ...clientFields,
      createdBy: req.user?._id,
    });

    const populated = await Lead.findById(lead._id)
      .populate("client", "companyName")
      .populate("createdBy", "name")
      .lean();

    emitLeadSync(req, "create", lead);
    res.status(201).json({ success: true, data: populated || lead });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Update a lead
// @route   PUT /api/leads/:id | PATCH /api/leads/:id
exports.updateLead = async (req, res) => {
  try {
    const allowedFields = [
      "name",
      "countryCode",
      "phone",
      "email",
      "source",
      "status",
      "interest",
      "value",
      "notes",
      "client",
      "clientName",
    ];
    const updates = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field === "value") {
          updates.value = normalizeValue(req.body.value);
        } else if (field === "status") {
          updates.status = normalizeStatus(req.body.status);
        } else if (field === "client") {
          updates.client =
            req.body.client && String(req.body.client).trim()
              ? String(req.body.client).trim()
              : null;
        } else {
          updates[field] =
            typeof req.body[field] === "string"
              ? req.body[field].trim()
              : req.body[field];
        }
      }
    });

    if (updates.client !== undefined) {
      const resolved = await resolveClientFields(
        updates.client,
        updates.clientName
      );
      updates.client = resolved.client;
      if (updates.clientName === undefined || !updates.clientName) {
        updates.clientName = resolved.clientName;
      }
    }

    if (updates.name !== undefined && !updates.name) {
      return res.status(400).json({ success: false, message: "Name cannot be empty" });
    }
    if (updates.phone !== undefined && !updates.phone) {
      return res.status(400).json({ success: false, message: "Phone cannot be empty" });
    }

    const lead = await Lead.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate("client", "companyName")
      .populate("createdBy", "name");

    if (!lead) {
      return res.status(404).json({ success: false, message: "Lead not found" });
    }

    emitLeadSync(req, "update", lead);
    res.status(200).json({ success: true, data: lead });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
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
    const result = await Lead.deleteMany({ _id: { $in: ids } });
    await FollowUp.deleteMany({ lead: { $in: ids } });
    emitLeadSync(req, "bulk_delete");
    res.status(200).json({
      success: true,
      deletedCount: result.deletedCount || 0,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc    Bulk import leads from parsed CSV/file rows
// @route   POST /api/leads/import
exports.importLeads = async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.leads) ? req.body.leads : [];
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: "No lead rows provided" });
    }

    const allClients = await Client.find({}).select("_id companyName").lean();
    const clientByName = new Map();
    allClients.forEach((c) => {
      if (c.companyName) {
        clientByName.set(c.companyName.trim().toLowerCase(), c);
      }
    });

    const docs = [];
    let skippedCount = 0;

    rows.forEach((row) => {
      const name = String(row?.name || "").trim();
      const phone = String(row?.phone || "").trim();
      if (!name || !phone) {
        skippedCount += 1;
        return;
      }

      const rawClientName = String(row?.clientName || "").trim();
      const matchedClient = rawClientName
        ? clientByName.get(rawClientName.toLowerCase())
        : null;

      docs.push({
        name,
        countryCode: String(row?.countryCode || "+91").trim() || "+91",
        phone,
        email: String(row?.email || "").trim().toLowerCase(),
        source: String(row?.source || "Manual").trim() || "Manual",
        status: normalizeStatus(row?.status),
        interest: String(row?.interest || "").trim(),
        value: normalizeValue(row?.value),
        notes: String(row?.notes || "").trim(),
        client: matchedClient ? matchedClient._id : row?.client || null,
        clientName: matchedClient ? matchedClient.companyName : rawClientName,
        createdBy: req.user?._id,
      });
    });

    if (docs.length === 0) {
      return res.status(400).json({
        success: false,
        message: "All rows were missing required Name or Phone fields",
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
