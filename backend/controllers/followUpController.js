const mongoose = require("mongoose");
const FollowUp = require("../models/FollowUp");
const Lead = require("../models/Lead");
const { FOLLOWUP_TYPES, FOLLOWUP_OUTCOMES } = FollowUp;
const { resolveTransition } = require("../utils/leadFlow");

const emitLeadSync = (req, leadId) => {
  const io = req.app.get("io");
  if (io) io.emit("lead_updated", { action: "update", leadId });
};

// Move a lead's status (and pipeline stage) through the shared flow rules.
const moveLead = async (req, leadId, status) => {
  const existing = await Lead.findById(leadId).select("status pipelineStage closedAt").lean();
  if (!existing || existing.status === status) return;
  await Lead.updateOne({ _id: leadId }, { $set: resolveTransition(existing, { status }) });
  emitLeadSync(req, leadId);
};

const isId = (v) => mongoose.Types.ObjectId.isValid(v);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const emitSync = (req, action, id = null) => {
  const io = req.app.get("io");
  if (io) io.emit("followup_updated", { action, followUpId: id });
};

const populateOpts = [
  { path: "lead", select: "name phone clientName status interest industry location" },
  { path: "assignedTo", select: "name email department" },
  { path: "createdBy", select: "name" },
];

// Tab / status conditions. Categories are exclusive for pending items:
// overdue = pending & scheduled before now, today = pending & due later today, upcoming = pending after today.
const buildTabCondition = (tab, now, dayEnd) => {
  switch (tab) {
    case "overdue":
      return { status: "Pending", scheduledAt: { $lt: now } };
    case "today":
      return { status: "Pending", scheduledAt: { $gte: now, $lt: dayEnd } };
    case "upcoming":
      return { status: "Pending", scheduledAt: { $gte: dayEnd } };
    case "completed":
      return { status: "Completed" };
    default:
      return null;
  }
};

// @route GET /api/followups
exports.getFollowUps = async (req, res) => {
  try {
    const {
      tab = "all",
      search = "",
      type = "",
      assignedTo = "",
      status = "",
      leadId = "",
      from = "",
      to = "",
      dayEnd: dayEndRaw = "",
      weekStart: weekStartRaw = "",
      page = 1,
      limit = 25,
    } = req.query;

    const now = new Date();
    const fallbackEnd = new Date(now);
    fallbackEnd.setHours(23, 59, 59, 999);
    const dayEnd = toDate(dayEndRaw) || fallbackEnd;
    const fallbackWeek = new Date(now);
    fallbackWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    fallbackWeek.setHours(0, 0, 0, 0);
    const weekStart = toDate(weekStartRaw) || fallbackWeek;

    const base = {};
    if (type && FOLLOWUP_TYPES.includes(type)) base.type = type;
    if (assignedTo && isId(assignedTo)) base.assignedTo = assignedTo;
    if (leadId && isId(leadId)) base.lead = leadId;

    const fromD = toDate(from);
    const toD = toDate(to);
    if (fromD || toD) {
      base.scheduledAt = {};
      if (fromD) base.scheduledAt.$gte = fromD;
      if (toD) base.scheduledAt.$lte = toD;
    }

    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      const leadIds = await Lead.find({
        $or: [{ name: rx }, { phone: rx }, { clientName: rx }, { interest: rx }],
      })
        .select("_id")
        .limit(500)
        .lean();
      base.lead = { $in: leadIds.map((l) => l._id) };
      if (leadId && isId(leadId)) base.lead = { $in: leadIds.map((l) => l._id).filter((i) => String(i) === leadId) };
    }

    const statusCond =
      status === "Scheduled"
        ? { status: "Pending", scheduledAt: { $gte: now } }
        : status === "Overdue"
          ? { status: "Pending", scheduledAt: { $lt: now } }
          : status === "Completed"
            ? { status: "Completed" }
            : null;
    const tabCond = buildTabCondition(tab, now, dayEnd);

    const filter = { ...base };
    const and = [tabCond, statusCond].filter(Boolean);
    if (and.length) filter.$and = and;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

    const countOf = (cond) => FollowUp.countDocuments({ ...base, ...cond });

    const [data, total, all, today, overdue, upcoming, completed, completedWeek] = await Promise.all([
      FollowUp.find(filter)
        .sort(tab === "completed" ? { completedAt: -1 } : { scheduledAt: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate(populateOpts)
        .lean(),
      FollowUp.countDocuments(filter),
      countOf({}),
      countOf(buildTabCondition("today", now, dayEnd)),
      countOf(buildTabCondition("overdue", now, dayEnd)),
      countOf(buildTabCondition("upcoming", now, dayEnd)),
      countOf({ status: "Completed" }),
      countOf({ status: "Completed", completedAt: { $gte: weekStart } }),
    ]);

    res.status(200).json({
      success: true,
      data,
      total,
      page: pageNum,
      limit: limitNum,
      counts: { all, today, overdue, upcoming, completed, completedWeek },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const validatePayload = async (body, { partial = false } = {}) => {
  const out = {};
  const err = (message) => ({ error: message });

  if (!partial || body.lead !== undefined) {
    if (!body.lead || !isId(body.lead)) return err("Please select a lead");
    const exists = await Lead.exists({ _id: body.lead });
    if (!exists) return err("Selected lead no longer exists");
    out.lead = body.lead;
  }
  if (!partial || body.type !== undefined) {
    if (!FOLLOWUP_TYPES.includes(body.type)) return err("Invalid follow-up type");
    out.type = body.type;
  }
  if (!partial || body.scheduledAt !== undefined) {
    const d = toDate(body.scheduledAt);
    if (!d) return err("Scheduled date and time is required");
    out.scheduledAt = d;
  }
  if (!partial || body.assignedTo !== undefined) {
    if (!body.assignedTo || !isId(body.assignedTo)) return err("Please choose who this is assigned to");
    out.assignedTo = body.assignedTo;
  }
  if (!partial || body.purpose !== undefined) {
    if (!body.purpose || !String(body.purpose).trim()) return err("Purpose is required");
    out.purpose = String(body.purpose).trim();
  }
  if (body.notes !== undefined) out.notes = String(body.notes || "").trim();
  if (body.reminderMinutes !== undefined) {
    const r = body.reminderMinutes;
    out.reminderMinutes = r === null || r === "" ? null : Math.max(0, Number(r) || 0);
  }
  if (body.nextFollowUpAt !== undefined) {
    out.nextFollowUpAt = body.nextFollowUpAt ? toDate(body.nextFollowUpAt) : null;
    if (body.nextFollowUpAt && !out.nextFollowUpAt) return err("Invalid next follow-up date");
  }
  return { value: out };
};

const loadPopulated = (id) => FollowUp.findById(id).populate(populateOpts).lean();

// @route POST /api/followups
exports.createFollowUp = async (req, res) => {
  try {
    const { value, error } = await validatePayload(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const doc = await FollowUp.create({ ...value, createdBy: req.user?._id });
    // Scheduling the first follow-up means the lead is being worked: New lead -> Under followup (Contacted)
    const lead = await Lead.findById(doc.lead).select("status").lean();
    if (lead?.status === "New lead") await moveLead(req, doc.lead, "Under followup");
    emitSync(req, "create", doc._id);
    res.status(201).json({ success: true, data: await loadPopulated(doc._id) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @route PUT /api/followups/:id  (edit / reschedule)
exports.updateFollowUp = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
    const { value, error } = await validatePayload(req.body, { partial: true });
    if (error) return res.status(400).json({ success: false, message: error });
    const doc = await FollowUp.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: "Follow-up not found" });
    emitSync(req, "update", doc._id);
    res.status(200).json({ success: true, data: await loadPopulated(doc._id) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @route POST /api/followups/:id/complete
exports.completeFollowUp = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
    const { outcome, outcomeNotes = "", nextFollowUpAt = null, updateLeadStatus = false } = req.body;
    if (!FOLLOWUP_OUTCOMES.includes(outcome)) {
      return res.status(400).json({ success: false, message: "Please choose an outcome" });
    }
    const next = nextFollowUpAt ? toDate(nextFollowUpAt) : null;
    if (nextFollowUpAt && !next) {
      return res.status(400).json({ success: false, message: "Invalid next follow-up date" });
    }

    const doc = await FollowUp.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Follow-up not found" });

    doc.status = "Completed";
    doc.outcome = outcome;
    doc.outcomeNotes = String(outcomeNotes || "").trim();
    doc.completedAt = new Date();
    if (next) doc.nextFollowUpAt = next;

    let createdNext = null;
    if (next && !doc.nextFollowUpCreated) {
      createdNext = await FollowUp.create({
        lead: doc.lead,
        type: doc.type,
        purpose: `Next follow-up: ${doc.purpose}`.slice(0, 300),
        scheduledAt: next,
        assignedTo: doc.assignedTo,
        reminderMinutes: doc.reminderMinutes,
        createdBy: req.user?._id,
      });
      doc.nextFollowUpCreated = true;
    }
    await doc.save();

    if (updateLeadStatus) {
      // Outcome -> lead status (valid Lead statuses only; pipeline stage follows automatically)
      const map = {
        Converted: "Won",
        "Not interested": "Not required",
        "No response": "No Response",
        Interested: "Under followup",
        "Needs more time": "Under followup",
      };
      if (map[outcome]) await moveLead(req, doc.lead, map[outcome]);
    }

    emitSync(req, "complete", doc._id);
    res.status(200).json({
      success: true,
      data: await loadPopulated(doc._id),
      nextFollowUp: createdNext ? await loadPopulated(createdNext._id) : null,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @route POST /api/followups/:id/reopen
exports.reopenFollowUp = async (req, res) => {
  try {
    const doc = await FollowUp.findByIdAndUpdate(
      req.params.id,
      { status: "Pending", outcome: "", outcomeNotes: "", completedAt: null },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: "Follow-up not found" });
    emitSync(req, "reopen", doc._id);
    res.status(200).json({ success: true, data: await loadPopulated(doc._id) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @route DELETE /api/followups/:id
exports.deleteFollowUp = async (req, res) => {
  try {
    const doc = await FollowUp.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Follow-up not found" });
    emitSync(req, "delete", doc._id);
    res.status(200).json({ success: true, message: "Follow-up deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
