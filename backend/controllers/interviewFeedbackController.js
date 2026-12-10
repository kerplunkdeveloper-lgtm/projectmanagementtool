const mongoose = require("mongoose");
const InterviewFeedback = require("../models/InterviewFeedback");
const Candidate = require("../models/Candidate");
const { broadcast, notifyTeam } = require("../utils/hrRealtime");

const normRole = (u) => (u?.role || "").toLowerCase().replace(/[\s_]/g, "");
const isLeadership = (u) => ["admin", "operationmanager"].includes(normRole(u));
const isHr = (u) => {
  const dept = (u?.department || "").toLowerCase().trim();
  return ["humanresource", "hr"].includes(normRole(u)) || dept === "hr" || dept.includes("human resource");
};

exports.authorize = (req, res, next) => {
  if (isLeadership(req.user) || isHr(req.user)) return next();
  return res.status(403).json({ success: false, message: "Interview Feedback is available for HR, Admin and Operation Manager only" });
};

const normMobile = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// ---------- public (QR, no login) ----------
exports.publicSubmit = async (req, res) => {
  try {
    const b = req.body || {};
    if (b.website) return res.json({ success: true }); // honeypot

    const name = String(b.name || "").trim();
    const phoneNorm = normMobile(b.phone);
    const rating = Number(b.rating);
    const feedback = String(b.feedback || "").trim();

    if (name.length < 2) return fail(res, 400, "Please enter your name");
    if (phoneNorm.length < 10) return fail(res, 400, "Enter a valid 10 digit phone number");
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(res, 400, "Please give a star rating (1 to 5)");
    if (feedback.length < 5) return fail(res, 400, "Please write a few words about your interview experience");

    // Same person sending the same text again within 10 minutes = double tap, not a new entry
    const dupe = await InterviewFeedback.findOne({ phoneNorm, feedback, createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) } });
    if (dupe) return res.json({ success: true, message: "Thank you for your feedback!" });

    const candidate = await Candidate.findOne({ mobileNorm: phoneNorm }).select("_id candidateId designation");
    const doc = await InterviewFeedback.create({
      name: name.slice(0, 100),
      phone: String(b.phone).trim().slice(0, 20),
      phoneNorm,
      rating,
      feedback: feedback.slice(0, 2000),
      candidate: candidate?._id,
      candidateId: candidate?.candidateId || "",
      designation: candidate?.designation || "",
    });

    if (candidate) {
      Candidate.updateOne(
        { _id: candidate._id },
        { $push: { activities: { type: "note", message: `Submitted interview feedback (${rating}/5 stars)`, byName: "Candidate (QR)", at: new Date() } } }
      ).catch(() => {});
    }

    notifyTeam(req, {
      type: "interview_feedback_new",
      message: `New interview feedback from ${doc.name} (${rating}/5 stars)`,
      link: "hr-tasks?tab=interview-feedback",
    });
    broadcast(req, { kind: "feedback", action: "created", id: String(doc._id), name: doc.name, rating });

    res.status(201).json({ success: true, message: "Thank you for your feedback!" });
  } catch (e) {
    console.error("[interviewFeedback:publicSubmit]", e);
    fail(res, 500, "Server error");
  }
};

// ---------- HR side ----------
exports.list = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = {};
    if (req.query.search) {
      if (typeof req.query.search !== "string") return fail(res, 400, "Invalid search");
      const search = req.query.search.trim();
      const r = new RegExp(esc(search), "i");
      const digits = search.replace(/\D/g, "");
      filter.$or = [{ name: r }, { feedback: r }];
      if (digits.length >= 3) filter.$or.push({ phoneNorm: new RegExp(digits) });
    }
    if (req.query.rating) {
      const rating = Number(req.query.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(res, 400, "Rating must be 1 to 5");
      filter.rating = rating;
    }

    const [rows, total, stats] = await Promise.all([
      InterviewFeedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      InterviewFeedback.countDocuments(filter),
      InterviewFeedback.aggregate([{ $group: { _id: "$rating", count: { $sum: 1 } } }]),
    ]);
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    stats.forEach((s) => { dist[s._id] = s.count; });
    const all = Object.values(dist).reduce((a, b) => a + b, 0);
    const sum = Object.entries(dist).reduce((a, [k, v]) => a + Number(k) * v, 0);
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      summary: { total: all, average: all ? Math.round((sum / all) * 10) / 10 : 0, distribution: dist },
    });
  } catch (e) {
    console.error("[interviewFeedback:list]", e);
    fail(res, 500, "Server error");
  }
};

exports.remove = async (req, res) => {
  try {
    if (!isLeadership(req.user)) return fail(res, 403, "Only Admin / Operation Manager can delete feedback");
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Invalid id");
    const d = await InterviewFeedback.findByIdAndDelete(req.params.id);
    if (!d) return fail(res, 404, "Feedback not found");
    res.json({ success: true });
  } catch (e) {
    console.error("[interviewFeedback:remove]", e);
    fail(res, 500, "Server error");
  }
};
