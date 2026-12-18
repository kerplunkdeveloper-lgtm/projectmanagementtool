const mongoose = require("mongoose");
const Influencer = require("../models/Influencer");
const { CHARGE_OPTIONS, CATEGORY_OPTIONS } = require("../models/Influencer");
const Client = require("../models/Client");
const User = require("../models/User");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FIELDS = ["influencerName", "accountName", "contactNumber", "portfolioLink", "chargeAmount", "category", "links", "followers", "charges", "smInContact", "clientUsed", "remarks", "location", "onboardingDate", "updatedAt", "dataType"];
const SORTABLE = new Set(["createdAt", "updatedAt", ...FIELDS.filter((f) => f !== "charges")]);

// Social media people on a client's team (client.assignedTo). Follows client reassignment automatically.
const SM_DEPT = /social media|smm/i;
const smNamesOf = (client) =>
  (client?.assignedTo || [])
    .filter((u) => u && u.employmentStatus !== "relieved" && u.accountStatus !== "inactive" && (u.role === "socialmediamanager" || SM_DEPT.test(u.department || "")))
    .map((u) => u.name);
const TEAM_FIELDS = "name role department employmentStatus accountStatus";
// admin, operation manager and social media managers / heads see everything
// (legacy department "Social Media Manager" is an executive, so it is not included)
const isAllClientsUser = (u) =>
  !!u &&
  (SM_DEPT.test(u.department || "") ||
    ["admin", "operationmanager", "operation manager", "socialmediamanager", "socialmediahead"].includes(u.role) ||
    /social media head|smm head/i.test(u.department || ""));

// Admin / operation manager / the whole Social Media team (managers + executives) see every influencer.
// Anyone else only sees influencers of the clients on their team, plus the ones they added themselves.
const scopeFor = async (user) => {
  if (isAllClientsUser(user)) return {};
  const mine = await Client.find({ $or: [{ assignedTo: user._id }, { createdBy: user._id }] }).select("companyName").lean();
  return {
    $or: [
      { clientId: { $in: mine.map((c) => c._id) } },
      { clientUsed: { $in: mine.map((c) => c.companyName) } },
      { createdBy: user._id },
    ],
  };
};
const withScope = (q, scope) => (Object.keys(scope).length ? { $and: [q, scope] } : q);

// Indian mobile: 10 digits, "+91" / "91" prefix optional. Stored as "9876543210" or "+91 9876543210".
const normPhone = (v) => {
  const c = String(v ?? "").replace(/[\s\-()]/g, "");
  if (!c) return "";
  const m = c.match(/^(\+?91)?(\d{10})$/);
  if (!m) return null;
  return m[1] ? `+91 ${m[2]}` : m[2];
};

// ---------- Remarks history ----------
// Every remark is kept in Influencer.remarkHistory (oldest first); Influencer.remarks mirrors the newest one.
const remarkEntry = (text, user, at = new Date()) => ({ text, by: user?._id || null, byName: String(user?.name || "").trim(), createdAt: at });
// rows saved before the history existed only have the `remarks` text: keep it as the first entry
const legacyRemarks = (doc) =>
  doc?.remarks && !(doc.remarksCount > 0) && !(doc.remarkHistory?.length)
    ? [{ text: doc.remarks, by: null, byName: "", createdAt: doc.remarksUpdatedAt || doc.updatedAt || doc.createdAt || new Date() }]
    : [];
const firstRemarkFields = (text, user) => {
  const e = remarkEntry(text, user);
  return { remarks: text, remarksUpdatedAt: e.createdAt, remarkHistory: [e], remarksCount: 1 };
};
const REMARK_SELECT = "remarks remarksUpdatedAt remarkHistory remarksCount updatedAt createdAt";
const remarksPayload = (doc) => ({
  notes: doc.remarks || "",
  notesUpdatedAt: doc.remarksUpdatedAt || null,
  remarksCount: doc.remarksCount || 0,
  remarks: [...legacyRemarks(doc).map((r) => ({ ...r, _id: "legacy", legacy: true })), ...(doc.remarkHistory || [])].reverse(),
});
const canDeleteRemark = (user, remark) => {
  const role = String(user?.role || "").toLowerCase();
  return ["admin", "operationmanager", "operation manager"].includes(role) || (remark.by && String(remark.by) === String(user?._id));
};

// list helpers: older rows store a single string, newer ones an array
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).trim()).filter(Boolean);
const uniqList = (v) => [...new Set(asList(v))];

const pickBody = (body) => {
  const out = {};
  if (body.clientId !== undefined) {
    out.clientId = (Array.isArray(body.clientId) ? body.clientId : [body.clientId]).filter((x) => x && mongoose.isValidObjectId(x));
  }
  FIELDS.forEach((f) => {
    if (body[f] === undefined) return;
    if (f === "smInContact" || f === "clientUsed") out[f] = uniqList(body[f]);
    else if (f === "followers") out[f] = Number(body[f]) || 0;
    else if (f === "chargeAmount") {
      const raw = String(body[f] ?? "").replace(/[,\s₹]/g, "");
      const n = Number(raw);
      out[f] = raw === "" ? null : Number.isFinite(n) && n >= 0 && n <= 1e10 ? Math.round(n * 100) / 100 : "__invalid__";
    }
    else if (f === "contactNumber") out[f] = normPhone(body[f]) ?? "__invalid__";
    else if (f === "dataType") out[f] = body[f] === "model" ? "model" : "influencer";
    else if (f === "updatedAt") { if (body[f]) out[f] = new Date(body[f]); }
    else if (f === "onboardingDate") out[f] = body[f] ? new Date(body[f]) : null;
    else if (f === "links") out[f] = (Array.isArray(body[f]) ? body[f] : []).map((l) => String(l).trim()).filter(Boolean).slice(0, 10);
    else out[f] = body[f];
  });
  return out;
};

// GET /api/influencers?search=&location=&page=&limit=&sortBy=&order=
exports.getInfluencers = async (req, res) => {
  try {
    const { search, location, charges, category, sm, client, type, sortBy = "createdAt", order = "desc" } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 200);

    const query = {};
    // rows saved before the tabs existed have no dataType: they are influencers
    const typeCond = type === "model" ? { dataType: "model" } : { dataType: { $ne: "model" } };
    Object.assign(query, typeCond);
    if (location && location !== "All") query.location = location;
    if (charges && charges !== "All") query.charges = charges;
    if (category && category !== "All") query.category = category;
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      query.$or = ["influencerName", "accountName", "contactNumber", "portfolioLink", "links", "smInContact", "clientUsed", "remarks", "location"].map((f) => ({ [f]: rx }));
    }

    const and = [];
    if (client && client !== "All") {
      const cs = await Client.find({ companyName: client }).select("_id").lean();
      and.push({ $or: [{ clientUsed: client }, { clientId: { $in: cs.map((c) => c._id) } }] });
    }
    if (sm && sm !== "All") {
      and.push({ smInContact: sm }); // "SM in contact" is a manual choice per row
    }
    const scope = await scopeFor(req.user);
    const scoped = withScope(and.length ? { $and: [query, ...and] } : query, scope);

    const sortField = SORTABLE.has(sortBy) ? sortBy : "createdAt";
    const sort = { [sortField]: order === "asc" ? 1 : -1, _id: -1 };

    // one aggregate gives the total count + stats (instead of a separate countDocuments)
    const [data, locations, agg] = await Promise.all([
      Influencer.find(scoped).select("-__v -remarkHistory").sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      Influencer.distinct("location", withScope({ location: { $ne: "" }, ...typeCond }, scope)),
      Influencer.aggregate([
        { $match: scoped },
        { $group: { _id: null, count: { $sum: 1 }, followers: { $sum: "$followers" }, barter: { $sum: { $cond: [{ $regexMatch: { input: "$charges", regex: /^Barter/ } }, 1, 0] } } } },
      ]),
    ]);

    const total = agg[0]?.count || 0;

    // Resolve each row's client (by id, else by name) so a renamed client shows its current name
    const idsOf = (r) => (Array.isArray(r.clientId) ? r.clientId : r.clientId ? [r.clientId] : []).map(String);
    data.forEach((r) => {
      r.smInContact = asList(r.smInContact);
      r.clientUsed = asList(r.clientUsed);
      r.clientId = idsOf(r);
    });
    const ids = [...new Set(data.flatMap((r) => r.clientId))];
    if (ids.length) {
      const clients = await Client.find({ _id: { $in: ids } })
        .select("companyName")
        .lean();
      const byId = new Map(clients.map((c) => [String(c._id), c]));
      data.forEach((r) => {
        if (!r.clientId.length) return;
        const resolved = r.clientId.map((id) => byId.get(id)?.companyName).filter(Boolean);
        if (resolved.length === r.clientId.length) r.clientUsed = resolved; // stays correct if a client was renamed
      });
    }

    res.json({
      success: true,
      data,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      locations: locations.sort((a, b) => a.localeCompare(b)),
      stats: {
        totalFollowers: agg[0]?.followers || 0,
        barterCount: agg[0]?.barter || 0,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/influencers/clients  -> client names for the "Client used" dropdown
exports.getClientNames = async (req, res) => {
  try {
    const q = { companyName: { $nin: [null, ""] } };
    // admin / operation manager see every client; everyone else only their own
    if (!isAllClientsUser(req.user)) q.$or = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
    const list = await Client.find(q).select("companyName color icon assignedTo").populate("assignedTo", TEAM_FIELDS).lean();
    const seen = new Set();
    const data = list
      .filter((c) => !seen.has(c.companyName) && seen.add(c.companyName))
      .map((c) => ({ _id: c._id, name: c.companyName, color: c.color || "#3b82f6", icon: c.icon || "FaRegBuilding", sm: smNamesOf(c) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/influencers/sm-users -> social media managers & executives for "SM in contact"
exports.getSmUsers = async (req, res) => {
  try {
    const users = await User.find({
      employmentStatus: { $ne: "relieved" },
      accountStatus: { $ne: "inactive" },
      $or: [{ role: "socialmediamanager" }, { department: /social media|smm/i }],
    })
      .select("name role department")
      .sort({ name: 1 })
      .lean();
    // NB: legacy department "Social Media Manager" is treated as Executive across the app; only role/Head = manager
    const isManager = (u) => u.role === "socialmediamanager" || /social media head|smm head/i.test(u.department || "");
    res.json({
      success: true,
      data: {
        managers: users.filter(isManager).map((u) => u.name),
        executives: users.filter((u) => !isManager(u)).map((u) => u.name),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const parseCount = (v) => {
  if (typeof v === "number") return Math.max(0, Math.round(v));
  const m = String(v ?? "").trim().toLowerCase().replace(/,/g, "").match(/^(\d*\.?\d+)\s*(k|m|l|lac|lakh|lakhs|cr|crore)?$/);
  if (!m) return 0;
  const mult = { k: 1e3, m: 1e6, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7 }[m[2]] || 1;
  return Math.round(parseFloat(m[1]) * mult);
};
const parseAmount = (v) => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const normCharge = (v) => {
  const key = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9&]/g, "");
  const k = key(v);
  return CHARGE_OPTIONS.find((o) => key(o) === k) || "";
};

const normCategory = (v) => {
  const key = (x) => String(x || "").toLowerCase().replace(/influencers?/g, "").replace(/[^a-z0-9]/g, "");
  const k = key(v);
  if (!k) return "";
  return CATEGORY_OPTIONS.find((o) => key(o) === k) || CATEGORY_OPTIONS.find((o) => key(o).startsWith(k)) || "";
};

// POST /api/influencers/import  { rows: [...] }  -> skips rows without a name and duplicates (name + account)
exports.importInfluencers = async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 2000) : [];
    if (!rows.length) return res.status(400).json({ success: false, message: "No rows provided" });

    const dataType = req.body?.type === "model" ? "model" : "influencer";
    const existing = await Influencer.find(dataType === "model" ? { dataType: "model" } : { dataType: { $ne: "model" } }).select("influencerName accountName").lean();
    const keyOf = (n, a) => `${String(n || "").trim().toLowerCase()}|${String(a || "").trim().toLowerCase()}`;
    const seen = new Set(existing.map((e) => keyOf(e.influencerName, e.accountName)));

    const docs = [];
    let skipped = 0;
    let duplicates = 0;
    rows.forEach((r) => {
      const name = String(r.influencerName || "").trim();
      if (!name) { skipped += 1; return; }
      const key = keyOf(name, r.accountName);
      if (seen.has(key)) { duplicates += 1; return; }
      seen.add(key);
      const links = (Array.isArray(r.links) ? r.links : String(r.links || "").split(/[\s;,|]+/))
        .map((l) => String(l).trim()).filter(Boolean).slice(0, 10);
      const remarkText = String(r.remarks || "").trim();
      docs.push({
        ...(remarkText ? firstRemarkFields(remarkText, req.user) : {}),
        dataType,
        influencerName: name,
        accountName: String(r.accountName || "").trim(),
        contactNumber: normPhone(r.contactNumber) || "",
        portfolioLink: String(r.portfolioLink || "").trim(),
        links,
        followers: parseCount(r.followers),
        ...(dataType === "model" ? { chargeAmount: parseAmount(r.charges) } : { charges: normCharge(r.charges) }),
        category: normCategory(r.category),
        smInContact: uniqList(String(r.smInContact || "").split(/[;|\n,]+/)),
        clientUsed: uniqList(String(r.clientUsed || "").split(/[;|\n]+/)),
        location: String(r.location || "").trim(),
        createdBy: req.user._id,
        updatedBy: req.user._id,
      });
    });

    if (docs.length) await Influencer.insertMany(docs, { ordered: false });
    res.json({ success: true, created: docs.length, skipped, duplicates });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// POST /api/influencers
exports.createInfluencer = async (req, res) => {
  try {
    const body = pickBody(req.body);
    if (body.contactNumber === "__invalid__") return res.status(400).json({ success: false, message: "Contact number must be 10 digits (+91 optional)" });
    if (body.chargeAmount === "__invalid__") return res.status(400).json({ success: false, message: "Charges must be a valid amount in INR" });
    if (!body.influencerName || !String(body.influencerName).trim()) {
      return res.status(400).json({ success: false, message: "Influencer name is required" });
    }
    const text = String(body.remarks || "").trim();
    delete body.remarks;
    const doc = await Influencer.create({ ...body, ...(text ? firstRemarkFields(text, req.user) : {}), createdBy: req.user._id, updatedBy: req.user._id });
    res.status(201).json({ success: true, data: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/influencers/:id
exports.updateInfluencer = async (req, res) => {
  try {
    const body = pickBody(req.body);
    if (body.contactNumber === "__invalid__") return res.status(400).json({ success: false, message: "Contact number must be 10 digits (+91 optional)" });
    if (body.chargeAmount === "__invalid__") return res.status(400).json({ success: false, message: "Charges must be a valid amount in INR" });
    if (body.influencerName !== undefined && !String(body.influencerName).trim()) {
      return res.status(400).json({ success: false, message: "Influencer name is required" });
    }
    // remarks are appended to the history (POST /:id/remarks or `newRemark`), never overwritten here
    delete body.remarks;
    delete body.dataType; // a row never moves between tabs
    const filter = withScope({ _id: req.params.id }, await scopeFor(req.user));
    const update = { $set: { ...body, updatedBy: req.user._id } };
    const newRemark = String(req.body.newRemark || "").trim();
    if (newRemark) {
      const cur = await Influencer.findOne(filter).select("remarks remarksUpdatedAt remarksCount remarkHistory updatedAt createdAt").lean();
      if (!cur) return res.status(404).json({ success: false, message: "Influencer not found" });
      const entry = remarkEntry(newRemark, req.user);
      const legacy = legacyRemarks(cur);
      update.$push = { remarkHistory: { $each: [...legacy, entry] } };
      update.$inc = { remarksCount: legacy.length + 1 };
      update.$set.remarks = newRemark;
      update.$set.remarksUpdatedAt = entry.createdAt;
    }
    const doc = await Influencer.findOneAndUpdate(
      filter,
      update,
      // a manually chosen "last updated" date must not be overwritten by the automatic timestamp
      { new: true, runValidators: true, ...(body.updatedAt ? { timestamps: false } : {}) }
    ).select("-remarkHistory");
    if (!doc) return res.status(404).json({ success: false, message: "Influencer not found" });
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// DELETE /api/influencers/:id
exports.deleteInfluencer = async (req, res) => {
  try {
    const doc = await Influencer.findOneAndDelete(withScope({ _id: req.params.id }, await scopeFor(req.user)));
    if (!doc) return res.status(404).json({ success: false, message: "Influencer not found" });
    res.json({ success: true, data: {} });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/influencers/:id/remarks  -> history, newest first
exports.getRemarks = async (req, res) => {
  try {
    const doc = await Influencer.findOne(withScope({ _id: req.params.id }, await scopeFor(req.user))).select(REMARK_SELECT).lean();
    if (!doc) return res.status(404).json({ success: false, message: "Influencer not found" });
    res.json({ success: true, data: remarksPayload(doc) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// POST /api/influencers/:id/remarks  { text }
exports.addRemark = async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (!text) return res.status(400).json({ success: false, message: "Remark cannot be empty" });
    if (text.length > 2000) return res.status(400).json({ success: false, message: "Remark is too long (max 2000 characters)" });
    const filter = withScope({ _id: req.params.id }, await scopeFor(req.user));
    const cur = await Influencer.findOne(filter).select("remarks remarksUpdatedAt remarksCount remarkHistory updatedAt createdAt").lean();
    if (!cur) return res.status(404).json({ success: false, message: "Influencer not found" });
    const entry = remarkEntry(text, req.user);
    const legacy = legacyRemarks(cur);
    const doc = await Influencer.findOneAndUpdate(
      filter,
      {
        $push: { remarkHistory: { $each: [...legacy, entry] } },
        $set: { remarks: text, remarksUpdatedAt: entry.createdAt, updatedBy: req.user._id },
        $inc: { remarksCount: legacy.length + 1 },
      },
      { new: true, runValidators: true }
    ).select(REMARK_SELECT).lean();
    res.status(201).json({ success: true, data: remarksPayload(doc) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// DELETE /api/influencers/:id/remarks/:remarkId  (author, admin or operation manager)
exports.deleteRemark = async (req, res) => {
  try {
    const { id, remarkId } = req.params;
    const filter = withScope({ _id: id }, await scopeFor(req.user));
    const cur = await Influencer.findOne(filter).select(REMARK_SELECT).lean();
    if (!cur) return res.status(404).json({ success: false, message: "Influencer not found" });
    let update;
    if (remarkId === "legacy") {
      if (!legacyRemarks(cur).length) return res.status(404).json({ success: false, message: "Remark not found" });
      if (!canDeleteRemark(req.user, { by: null })) return res.status(403).json({ success: false, message: "Only an admin can delete this remark" });
      update = { $set: { remarks: "", remarksUpdatedAt: null } };
    } else {
      const remark = (cur.remarkHistory || []).find((r) => String(r._id) === String(remarkId));
      if (!remark) return res.status(404).json({ success: false, message: "Remark not found" });
      if (!canDeleteRemark(req.user, remark)) return res.status(403).json({ success: false, message: "You can only delete your own remarks" });
      const remaining = cur.remarkHistory.filter((r) => r !== remark);
      const last = remaining[remaining.length - 1];
      update = {
        $pull: { remarkHistory: { _id: remark._id } },
        $set: { remarks: last?.text || "", remarksUpdatedAt: last?.createdAt || null, remarksCount: remaining.length },
      };
    }
    const doc = await Influencer.findOneAndUpdate(filter, update, { new: true }).select(REMARK_SELECT).lean();
    res.json({ success: true, data: remarksPayload(doc) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/influencers/counts  -> rows per tab (unfiltered, within the user's scope)
exports.getCounts = async (req, res) => {
  try {
    const scope = await scopeFor(req.user);
    const [model, influencer] = await Promise.all([
      Influencer.countDocuments(withScope({ dataType: "model" }, scope)),
      Influencer.countDocuments(withScope({ dataType: { $ne: "model" } }, scope)),
    ]);
    res.json({ success: true, data: { influencer, model } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
