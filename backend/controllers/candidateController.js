const mongoose = require("mongoose");
const Candidate = require("../models/Candidate");
const User = require("../models/User");
const { uploadMedia } = require("../config/s3");
const { broadcast, notifyTeam } = require("../utils/hrRealtime");

const { STATUSES } = Candidate;
const REASON_STATUSES = ["Rejected", "On Hold"];
const DAY = 24 * 60 * 60 * 1000;

// ---------- access ----------
const normRole = (u) => (u?.role || "").toLowerCase().replace(/[\s_]/g, "");
const isLeadership = (u) => ["admin", "operationmanager"].includes(normRole(u));
const isHr = (u) => {
  const dept = (u?.department || "").toLowerCase().trim();
  return ["humanresource", "hr"].includes(normRole(u)) || dept === "hr" || dept.includes("human resource");
};

exports.authorize = (req, res, next) => {
  if (isLeadership(req.user) || isHr(req.user)) return next();
  return res.status(403).json({ success: false, message: "Candidate Database is available for HR, Admin and Operation Manager only" });
};

// ---------- helpers ----------
const normMobile = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const normEmail = (v) => String(v || "").trim().toLowerCase();
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const num = (v) => (v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? undefined : Number(v));
const date = (v) => {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fail = (res, code, message, extra = {}) => res.status(code).json({ success: false, message, ...extra });
const serverError = (res, where, err) => {
  console.error(`[candidateController:${where}]`, err);
  return fail(res, 500, "Server error");
};
const log = (req, type, message, extra = {}) => ({
  type,
  message,
  by: req.user?._id,
  byName: req.user?.name || "",
  at: new Date(),
  ...extra,
});

// Only http(s) links are stored, so a stored link can never be a javascript: URL
const safeUrl = (v) => {
  const s = String(v || "").trim().slice(0, 500);
  if (!s) return "";
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    return ["http:", "https:"].includes(u.protocol) && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
};

const EDITABLE = [
  "fullName", "email", "location", "designation", "department", "experienceType", "currentCompany",
  "noticePeriod", "source", "hrRemarks",
];

const applyBody = (doc, b) => {
  EDITABLE.forEach((k) => {
    if (b[k] !== undefined) doc[k] = typeof b[k] === "string" ? b[k].trim() : b[k];
  });
  if (b.mobile !== undefined) {
    doc.mobile = String(b.mobile).trim();
    doc.mobileNorm = normMobile(b.mobile);
  }
  if (b.email !== undefined) doc.emailNorm = normEmail(b.email);
  ["portfolioLink", "resumeLink"].forEach((k) => {
    if (b[k] !== undefined) doc[k] = safeUrl(b[k]) || "";
  });
  ["experienceYears", "currentSalary", "expectedSalary"].forEach((k) => {
    if (b[k] !== undefined) doc[k] = num(b[k]);
  });
  ["interviewDate", "followUpDate", "expectedJoiningDate"].forEach((k) => {
    if (b[k] !== undefined) doc[k] = date(b[k]) || undefined;
  });
  if (b.futureHiring !== undefined) doc.futureHiring = b.futureHiring === true || b.futureHiring === "true";
  if (b.assessment !== undefined) {
    const a = String(b.assessment).trim().toLowerCase();
    doc.assessment = a === "yes" ? "Yes" : a === "no" ? "No" : "";
  }
  if (b.skills !== undefined) {
    doc.skills = (Array.isArray(b.skills) ? b.skills : String(b.skills).split(",")).map((s) => String(s).trim()).filter(Boolean);
  }
  if (b.assignedHr !== undefined) doc.assignedHr = mongoose.isValidObjectId(b.assignedHr) ? b.assignedHr : undefined;
};

const validate = (b, partial = false) => {
  if (!partial || b.fullName !== undefined) if (!String(b.fullName || "").trim()) return "Full name is required";
  if (!partial || b.mobile !== undefined) if (normMobile(b.mobile).length < 10) return "Enter a valid 10 digit mobile number";
  if (b.email && !isEmail(String(b.email).trim())) return "Enter a valid email address";
  if (b.expectedSalary !== undefined && b.expectedSalary !== "" && num(b.expectedSalary) === undefined) return "Invalid expected salary";
  for (const k of ["portfolioLink", "resumeLink"]) {
    if (b[k] && safeUrl(b[k]) === null) return `Enter a valid ${k === "resumeLink" ? "résumé" : "portfolio"} link`;
  }
  return null;
};

const findDuplicate = (mobileNorm, emailNorm, excludeId) => {
  const or = [];
  if (mobileNorm) or.push({ mobileNorm });
  if (emailNorm) or.push({ emailNorm });
  if (!or.length) return null;
  const q = { $or: or };
  if (excludeId) q._id = { $ne: excludeId };
  return Candidate.findOne(q);
};

// ---------- filters ----------
const buildQuery = (q) => {
  const f = {};
  if (q.search) {
    const r = new RegExp(esc(q.search.trim()), "i");
    const digits = q.search.replace(/\D/g, "");
    f.$or = [{ fullName: r }, { designation: r }, { email: r }, { candidateId: r }, { skills: r }];
    if (digits.length >= 3) f.$or.push({ mobileNorm: new RegExp(digits) });
  }
  if (q.status && q.status !== "All") f.status = { $in: String(q.status).split(",") };
  if (q.department) f.department = q.department;
  if (q.designation) f.designation = new RegExp(`^${esc(q.designation)}$`, "i");
  if (q.source) f.source = q.source;
  if (["Yes", "No"].includes(q.assessment)) f.assessment = q.assessment;
  if (q.assignedHr) f.assignedHr = q.assignedHr;
  if (q.futureHiring === "true") f.futureHiring = true;
  if (q.minRating) f.interviewRating = { $gte: Number(q.minRating) };
  if (q.minExp || q.maxExp) {
    f.experienceYears = {};
    if (q.minExp) f.experienceYears.$gte = Number(q.minExp);
    if (q.maxExp) f.experienceYears.$lte = Number(q.maxExp);
  }
  if (q.maxSalary) f.expectedSalary = { $lte: Number(q.maxSalary) };
  if (q.skill) f.skills = new RegExp(esc(q.skill), "i");

  const now = new Date();
  const sod = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const eod = new Date(sod.getTime() + DAY);
  const open = { $nin: ["Joined", "Rejected", "Not Interested", "Did Not Join", "Offer Declined"] };
  switch (q.quick) {
    case "shortlisted": f.status = "Shortlisted"; break;
    case "joined": f.status = "Joined"; break;
    case "future": f.futureHiring = true; break;
    case "followups": f.followUpDate = { $ne: null }; f.status = open; break;
    case "today": f.followUpDate = { $gte: sod, $lt: eod }; break;
    case "upcoming": f.followUpDate = { $gte: eod }; break;
    case "overdue": f.followUpDate = { $lt: sod }; f.status = open; break;
    case "interviews": f.interviewDate = { $gte: sod }; f.status = "Interview Scheduled"; break;
    case "awaiting": f.status = { $in: ["Offer Accepted", "Selected"] }; break;
    default: break;
  }
  return f;
};

const SORTABLE = ["currentSalary", "location", "fullName", "designation", "assessment", "experienceYears", "expectedSalary", "interviewDate", "status", "followUpDate", "updatedAt", "createdAt", "interviewRating"];

// ---------- list / summary ----------
exports.getCandidates = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 8));
    const sortBy = SORTABLE.includes(req.query.sortBy) ? req.query.sortBy : "updatedAt";
    const sort = { [sortBy]: req.query.order === "asc" ? 1 : -1, _id: -1 };
    const filter = buildQuery(req.query);
    const [rows, total] = await Promise.all([
      Candidate.find(filter)
        .select("-activities -documents -applications")
        .populate("assignedHr", "name")
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Candidate.countDocuments(filter),
    ]);
    res.json({ success: true, data: rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } });
  } catch (e) {
    serverError(res, "getCandidates", e);
  }
};

exports.getSummary = async (req, res) => {
  try {
    const now = new Date();
    const sod = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const open = { $nin: ["Joined", "Rejected", "Not Interested", "Did Not Join", "Offer Declined"] };
    const [byStatus, followups, future, overdue, today] = await Promise.all([
      Candidate.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Candidate.countDocuments({ followUpDate: { $ne: null }, status: open }),
      Candidate.countDocuments({ futureHiring: true }),
      Candidate.countDocuments({ followUpDate: { $lt: sod }, status: open }),
      Candidate.countDocuments({ followUpDate: { $gte: sod, $lt: new Date(sod.getTime() + DAY) } }),
    ]);
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    byStatus.forEach((r) => { counts[r._id] = r.count; });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    res.json({ success: true, data: { total, counts, followups, future, overdue, today } });
  } catch (e) {
    serverError(res, "getSummary", e);
  }
};

exports.getCandidate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Invalid id");
    const c = await Candidate.findById(req.params.id)
      .populate("assignedHr", "name")
      .populate("employee", "name email")
      .populate("activities.by", "name")
      .lean();
    if (!c) return fail(res, 404, "Candidate not found");
    c.activities = (c.activities || []).sort((a, b) => new Date(b.at) - new Date(a.at));
    res.json({ success: true, data: c });
  } catch (e) {
    serverError(res, "getCandidate", e);
  }
};

exports.checkDuplicate = async (req, res) => {
  try {
    const dup = await findDuplicate(normMobile(req.query.mobile), normEmail(req.query.email), req.query.excludeId);
    res.json({ success: true, data: dup ? { _id: dup._id, candidateId: dup.candidateId, fullName: dup.fullName, designation: dup.designation, status: dup.status, mobile: dup.mobile, email: dup.email } : null });
  } catch (e) {
    serverError(res, "checkDuplicate", e);
  }
};

// ---------- create / update ----------
// Created date can be set by HR (backdating). Only a valid, non-future date is accepted.
const applyCreatedAt = (doc, v) => {
  if (v === undefined || v === null || v === "") return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "Invalid created date";
  if (d.getTime() > Date.now() + 24 * 3600 * 1000) return "Created date cannot be in the future";
  doc.set("createdAt", d, { overwriteImmutable: true });
  return null;
};

exports.createCandidate = async (req, res) => {
  try {
    const err = validate(req.body);
    if (err) return fail(res, 400, err);
    const mobileNorm = normMobile(req.body.mobile);
    const emailNorm = normEmail(req.body.email);
    const dup = await findDuplicate(mobileNorm, emailNorm);
    if (dup) {
      return fail(res, 409, `Candidate already exists (${dup.candidateId} - ${dup.fullName})`, {
        duplicate: { _id: dup._id, candidateId: dup.candidateId, fullName: dup.fullName },
      });
    }
    const c = new Candidate({ candidateId: await Candidate.nextCandidateId(), status: "Applied" });
    applyBody(c, req.body);
    const cErr = applyCreatedAt(c, req.body.createdAt);
    if (cErr) return fail(res, 400, cErr);
    if (!c.assignedHr) c.assignedHr = req.user._id;
    if (req.body.status && STATUSES.includes(req.body.status)) c.status = req.body.status;
    c.source = c.source || "Manual";
    c.createdBy = c.lastUpdatedBy = req.user._id;
    c.applications.push({ designation: c.designation, department: c.department, source: c.source, outcome: c.status });
    c.activities.push(log(req, "created", `Candidate added${c.source ? ` (${c.source})` : ""}`));
    if (req.body.interviewDate || req.body.interviewRating !== undefined && req.body.interviewRating !== "") {
      const rating = num(req.body.interviewRating);
      if (rating !== undefined) c.interviewRating = Math.min(10, rating);
      c.interviews.push({
        designation: c.designation,
        date: c.interviewDate,
        interviewedBy: req.body.interviewedBy || "",
        rating: c.interviewRating,
        feedback: req.body.interviewFeedback || "",
        addedBy: req.user._id,
      });
    }
    await c.save();
    res.status(201).json({ success: true, data: c });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, "Candidate ID clash, please retry");
    serverError(res, "createCandidate", e);
  }
};

exports.updateCandidate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Invalid id");
    const err = validate(req.body, true);
    if (err) return fail(res, 400, err);
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    if (req.body.mobile !== undefined || req.body.email !== undefined) {
      const dup = await findDuplicate(
        req.body.mobile !== undefined ? normMobile(req.body.mobile) : c.mobileNorm,
        req.body.email !== undefined ? normEmail(req.body.email) : c.emailNorm,
        c._id
      );
      if (dup) return fail(res, 409, `Mobile / email already used by ${dup.candidateId} - ${dup.fullName}`);
    }
    const followBefore = c.followUpDate?.getTime();
    applyBody(c, req.body);
    const cErr = applyCreatedAt(c, req.body.createdAt);
    if (cErr) return fail(res, 400, cErr);
    c.lastUpdatedBy = req.user._id;
    if (c.followUpDate && c.followUpDate.getTime() !== followBefore) {
      c.activities.push(log(req, "followup", `Next follow-up set to ${c.followUpDate.toDateString()}`));
    } else {
      c.activities.push(log(req, "update", "Details updated"));
    }
    await c.save();
    res.json({ success: true, data: c });
  } catch (e) {
    serverError(res, "updateCandidate", e);
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const { status, reason = "" } = req.body;
    if (!STATUSES.includes(status)) return fail(res, 400, "Invalid status");
    if (REASON_STATUSES.includes(status) && String(reason).trim().length < 3) {
      return fail(res, 400, `A reason is required for ${status}`);
    }
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    if (c.status === status) return res.json({ success: true, data: c });
    const from = c.status;
    c.status = status;
    c.statusReason = REASON_STATUSES.includes(status) ? String(reason).trim() : "";
    c.lastUpdatedBy = req.user._id;
    const app = c.applications[c.applications.length - 1];
    if (app) app.outcome = status;
    c.activities.push(log(req, "status", `Status changed from ${from} to ${status}`, { fromStatus: from, toStatus: status, reason: String(reason).trim() }));
    await c.save();
    res.json({ success: true, data: c });
  } catch (e) {
    serverError(res, "updateStatus", e);
  }
};

// ---------- sub records ----------
exports.addInterview = async (req, res) => {
  try {
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    const { date: d, interviewedBy, rating, feedback, designation, outcome } = req.body;
    const r = num(rating);
    if (r !== undefined && (r < 0 || r > 10)) return fail(res, 400, "Rating must be between 0 and 10");
    const iv = {
      designation: designation || c.designation,
      date: date(d),
      interviewedBy: interviewedBy || "",
      rating: r,
      feedback: feedback || "",
      outcome: outcome || "",
      addedBy: req.user._id,
    };
    c.interviews.push(iv);
    if (iv.date) c.interviewDate = iv.date;
    if (r !== undefined) c.interviewRating = r;
    c.lastUpdatedBy = req.user._id;
    c.activities.push(log(req, "interview", `Interview recorded${iv.interviewedBy ? ` by ${iv.interviewedBy}` : ""}${r !== undefined ? ` (${r}/10)` : ""}`));
    await c.save();
    res.status(201).json({ success: true, data: c });
  } catch (e) {
    serverError(res, "addInterview", e);
  }
};

exports.addNote = async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (!message) return fail(res, 400, "Note cannot be empty");
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    c.activities.push(log(req, "note", message.slice(0, 1000)));
    c.lastUpdatedBy = req.user._id;
    await c.save();
    res.status(201).json({ success: true, data: c });
  } catch (e) {
    serverError(res, "addNote", e);
  }
};

exports.addApplication = async (req, res) => {
  try {
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    const designation = String(req.body.designation || "").trim();
    if (!designation) return fail(res, 400, "Designation is required");
    c.applications.push({ designation, department: req.body.department || "", source: req.body.source || "Manual", outcome: "Applied" });
    c.designation = designation;
    if (req.body.department) c.department = req.body.department;
    c.status = "Applied";
    c.statusReason = "";
    c.lastUpdatedBy = req.user._id;
    c.activities.push(log(req, "application", `New application for ${designation}`));
    await c.save();
    res.status(201).json({ success: true, data: c });
  } catch (e) {
    serverError(res, "addApplication", e);
  }
};

exports.uploadDocument = async (req, res) => {
  try {
    if (!req.file) return fail(res, 400, "No file uploaded");
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    const result = await uploadMedia(req.file, "candidates");
    c.documents.push({
      name: req.file.originalname,
      url: result.secure_url,
      fileType: req.file.mimetype,
      size: req.file.size,
      kind: ["Resume", "Portfolio", "Other"].includes(req.body.kind) ? req.body.kind : "Other",
      uploadedBy: req.user._id,
    });
    c.activities.push(log(req, "document", `Document uploaded: ${req.file.originalname}`));
    c.lastUpdatedBy = req.user._id;
    await c.save();
    res.status(201).json({ success: true, data: c });
  } catch (e) {
    serverError(res, "uploadDocument", e);
  }
};

exports.deleteDocument = async (req, res) => {
  try {
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    const d = c.documents.id(req.params.docId);
    if (!d) return fail(res, 404, "Document not found");
    c.activities.push(log(req, "document", `Document removed: ${d.name}`));
    d.deleteOne();
    await c.save();
    res.json({ success: true, data: c });
  } catch (e) {
    serverError(res, "deleteDocument", e);
  }
};

// ---------- convert to employee ----------
exports.convertToEmployee = async (req, res) => {
  try {
    const c = await Candidate.findById(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    if (c.employee) return fail(res, 409, "Candidate is already converted to an employee");
    if (!["Joined", "Offer Accepted", "Selected"].includes(c.status)) {
      return fail(res, 400, "Only Selected / Offer Accepted / Joined candidates can be converted");
    }
    const email = normEmail(req.body.email || c.email);
    if (!isEmail(email)) return fail(res, 400, "A valid email is required to create the employee");
    const password = String(req.body.password || "");
    if (password.length < 6) return fail(res, 400, "Password must be at least 6 characters");
    if (await User.findOne({ email })) return fail(res, 409, "An employee with this email already exists");

    const role = ["team", "humanresource", "socialmediamanager"].includes(req.body.role) ? req.body.role : "team";
    const user = await User.create({
      name: c.fullName,
      email,
      password,
      role,
      department: req.body.department || c.department || undefined,
      location: c.location || "",
      salary: num(req.body.salary) ?? c.expectedSalary ?? undefined,
    });
    c.employee = user._id;
    const from = c.status;
    c.status = "Joined";
    c.lastUpdatedBy = req.user._id;
    c.activities.push(log(req, "convert", "Converted to employee", from !== "Joined" ? { fromStatus: from, toStatus: "Joined" } : {}));
    await c.save();
    res.json({ success: true, data: c, employee: { _id: user._id, name: user.name, email: user.email } });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, "An employee with this email already exists");
    serverError(res, "convertToEmployee", e);
  }
};

exports.deleteCandidate = async (req, res) => {
  try {
    if (!isLeadership(req.user)) return fail(res, 403, "Only Admin / Operation Manager can delete candidates");
    const c = await Candidate.findByIdAndDelete(req.params.id);
    if (!c) return fail(res, 404, "Candidate not found");
    res.json({ success: true, message: "Candidate deleted" });
  } catch (e) {
    serverError(res, "deleteCandidate", e);
  }
};

// ---------- import / export ----------
const csvCell = (v) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

exports.exportCandidates = async (req, res) => {
  try {
    const rows = await Candidate.find(buildQuery(req.query)).populate("assignedHr", "name").sort({ createdAt: -1 }).lean();
    const fmt = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
    const head = ["Candidate ID", "Name", "Mobile", "Email", "Designation", "Assessment", "Department", "Experience (yrs)", "Expected Salary", "Current Salary", "Notice Period", "Source", "Status", "Interview Date", "Rating", "Next Follow-up", "Future Hiring", "Assigned HR", "Last Updated"];
    const lines = [head.join(",")];
    rows.forEach((r) =>
      lines.push([r.candidateId, r.fullName, r.mobile, r.email, r.designation, r.assessment, r.department, r.experienceYears, r.expectedSalary, r.currentSalary, r.noticePeriod, r.source, r.status, fmt(r.interviewDate), r.interviewRating, fmt(r.followUpDate), r.futureHiring ? "Yes" : "No", r.assignedHr?.name, fmt(r.updatedAt)].map(csvCell).join(","))
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="candidates.csv"');
    res.send("﻿" + lines.join("\n"));
  } catch (e) {
    serverError(res, "exportCandidates", e);
  }
};

exports.importCandidates = async (req, res) => {
  try {
    const rows = Array.isArray(req.body.rows) ? req.body.rows.slice(0, 1000) : [];
    if (!rows.length) return fail(res, 400, "No rows to import");
    let created = 0;
    const skipped = [];
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const err = validate(r);
      if (err) { skipped.push({ row: i + 2, reason: err }); continue; }
      if (await findDuplicate(normMobile(r.mobile), normEmail(r.email))) { skipped.push({ row: i + 2, reason: "Duplicate" }); continue; }
      const c = new Candidate({ candidateId: await Candidate.nextCandidateId() });
      applyBody(c, r);
      if (r.status && STATUSES.includes(r.status)) c.status = r.status;
      c.source = c.source || "Import";
      c.assignedHr = req.user._id;
      c.createdBy = c.lastUpdatedBy = req.user._id;
      c.applications.push({ designation: c.designation, department: c.department, source: c.source, outcome: c.status });
      c.activities.push(log(req, "created", "Imported from file"));
      await c.save();
      created += 1;
    }
    res.json({ success: true, data: { created, skipped } });
  } catch (e) {
    serverError(res, "importCandidates", e);
  }
};

// ---------- public QR registration (no login) ----------
exports.publicApply = async (req, res) => {
  try {
    const b = req.body || {};
    if (b.website) return res.json({ success: true }); // honeypot: bots fill hidden field
    const err = validate(b);
    if (err) return fail(res, 400, err);
    if (!b.email || !isEmail(String(b.email).trim())) return fail(res, 400, "Enter a valid email address");
    const isExperienced = b.experienceType === "Experienced";
    const expYears = num(b.experienceYears) ?? (isExperienced ? undefined : 0);
    if (expYears === undefined || expYears < 0 || expYears > 60) return fail(res, 400, "Enter valid experience in years");
    const salary = num(b.expectedSalary);
    if (salary === undefined || salary < 0) return fail(res, 400, "Enter a valid expected salary");

    const experienced = b.experienceType === "Experienced" || expYears > 0;
    const currentCompany = String(b.currentCompany || "").trim().slice(0, 100);
    if (b.experienceType === "Experienced" && (!currentCompany || num(b.currentSalary) === undefined || !String(b.noticePeriod || "").trim())) {
      return fail(res, 400, "Current company, current salary and notice period are required for experienced candidates");
    }

    const ALLOWED_PUBLIC_SOURCES = ["Walk-in", "Referral", "Naukri", "LinkedIn", "Indeed", "Instagram", "Google", "Meta Ads", "Website", "Other"];
    const source = ALLOWED_PUBLIC_SOURCES.includes(String(b.source || "").trim()) ? String(b.source).trim() : "QR Scan";

    const mobileNorm = normMobile(b.mobile);
    const emailNorm = normEmail(b.email);
    const existing = await findDuplicate(mobileNorm, emailNorm);
    if (existing) {
      // Never overwrite history or reveal profile data: log a re-submission for HR instead
      existing.activities.push({ type: "note", message: "Candidate re-submitted the QR registration form", byName: "Candidate (QR)", at: new Date() });
      existing.applications.push({ designation: existing.designation, department: existing.department, source, outcome: existing.status });
      await existing.save();
      broadcast(req, { kind: "candidate", action: "changed" });
      return res.json({ success: true, message: "Thank you! We already have your details and HR will contact you." });
    }
    const c = new Candidate({
      candidateId: await Candidate.nextCandidateId(),
      fullName: String(b.fullName).trim().slice(0, 100),
      mobile: String(b.mobile).trim().slice(0, 20),
      mobileNorm,
      email: String(b.email).trim().toLowerCase().slice(0, 120),
      emailNorm,
      experienceYears: expYears,
      experienceType: experienced ? "Experienced" : "Fresher",
      currentCompany,
      designation: String(b.designation || "").trim().slice(0, 100),
      location: String(b.location || "").trim().slice(0, 100),
      noticePeriod: String(b.noticePeriod || "").trim().slice(0, 50),
      currentSalary: num(b.currentSalary),
      portfolioLink: safeUrl(b.portfolioLink) || "",
      resumeLink: safeUrl(b.resumeLink) || "",
      expectedSalary: salary,
      source,
      status: "Applied",
    });
    c.applications.push({ designation: c.designation, source, outcome: "Applied" });
    c.activities.push({ type: "created", message: "Registered by candidate via QR scan", byName: "Candidate (QR)", at: new Date() });
    await c.save();
    notifyTeam(req, {
      type: "candidate_new",
      message: `New candidate registered via QR: ${c.fullName}${c.designation ? ` (${c.designation})` : ""}`,
      link: "hr-tasks?tab=candidates",
    });
    broadcast(req, { kind: "candidate", action: "created", id: String(c._id), name: c.fullName, designation: c.designation || "" });
    res.status(201).json({ success: true, message: "Thank you! Your details have been submitted." });
  } catch (e) {
    serverError(res, "publicApply", e);
  }
};
