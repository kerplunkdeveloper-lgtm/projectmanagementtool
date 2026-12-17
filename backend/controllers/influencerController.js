const Influencer = require("../models/Influencer");
const { CHARGE_OPTIONS, CATEGORY_OPTIONS } = require("../models/Influencer");
const Client = require("../models/Client");
const User = require("../models/User");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FIELDS = ["influencerName", "accountName", "category", "links", "followers", "charges", "smInContact", "clientUsed", "remarks", "location"];
const SORTABLE = new Set(["createdAt", ...FIELDS.filter((f) => f !== "charges")]);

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
  (["admin", "operationmanager", "operation manager", "socialmediamanager", "socialmediahead"].includes(u.role) ||
    /social media head|smm head/i.test(u.department || ""));

// Admin / operation manager / SM managers see every influencer. Everyone else (e.g. Social Media Executives)
// only sees influencers of the clients on their team, plus the ones they added themselves.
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

const pickBody = (body) => {
  const out = {};
  if (body.clientId !== undefined) out.clientId = body.clientId || null;
  FIELDS.forEach((f) => {
    if (body[f] === undefined) return;
    if (f === "followers") out[f] = Number(body[f]) || 0;
    else if (f === "links") out[f] = (Array.isArray(body[f]) ? body[f] : []).map((l) => String(l).trim()).filter(Boolean).slice(0, 10);
    else out[f] = body[f];
  });
  return out;
};

// GET /api/influencers?search=&location=&page=&limit=&sortBy=&order=
exports.getInfluencers = async (req, res) => {
  try {
    const { search, location, charges, category, sortBy = "createdAt", order = "desc" } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 200);

    const query = {};
    if (location && location !== "All") query.location = location;
    if (charges && charges !== "All") query.charges = charges;
    if (category && category !== "All") query.category = category;
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      query.$or = ["influencerName", "accountName", "links", "smInContact", "clientUsed", "remarks", "location"].map((f) => ({ [f]: rx }));
    }

    const scope = await scopeFor(req.user);
    const scoped = withScope(query, scope);

    const sortField = SORTABLE.has(sortBy) ? sortBy : "createdAt";
    const sort = { [sortField]: order === "asc" ? 1 : -1, _id: -1 };

    const [data, total, locations, agg] = await Promise.all([
      Influencer.find(scoped).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      Influencer.countDocuments(scoped),
      Influencer.distinct("location", withScope({ location: { $ne: "" } }, scope)),
      Influencer.aggregate([
        { $match: scoped },
        { $group: { _id: null, followers: { $sum: "$followers" }, barter: { $sum: { $cond: [{ $regexMatch: { input: "$charges", regex: /^Barter/ } }, 1, 0] } } } },
      ]),
    ]);

    // Resolve each row's client (by id, else by name) and derive "SM in contact" from the client's current team
    const ids = [...new Set(data.filter((r) => r.clientId).map((r) => String(r.clientId)))];
    const names = [...new Set(data.filter((r) => !r.clientId && r.clientUsed).map((r) => r.clientUsed))];
    if (ids.length || names.length) {
      const clients = await Client.find({ $or: [{ _id: { $in: ids } }, { companyName: { $in: names } }] })
        .select("companyName assignedTo")
        .populate("assignedTo", TEAM_FIELDS)
        .lean();
      const byId = new Map(clients.map((c) => [String(c._id), c]));
      const byName = new Map(clients.map((c) => [c.companyName, c]));
      data.forEach((r) => {
        const c = (r.clientId && byId.get(String(r.clientId))) || byName.get(r.clientUsed);
        if (c) {
          r.clientUsed = c.companyName; // stays correct if the client was renamed
          r.smAuto = smNamesOf(c);
        }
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

    const existing = await Influencer.find({}).select("influencerName accountName").lean();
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
      docs.push({
        influencerName: name,
        accountName: String(r.accountName || "").trim(),
        links,
        followers: parseCount(r.followers),
        charges: normCharge(r.charges),
        category: normCategory(r.category),
        smInContact: String(r.smInContact || "").trim(),
        clientUsed: String(r.clientUsed || "").trim(),
        remarks: String(r.remarks || "").trim(),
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
    if (!body.influencerName || !String(body.influencerName).trim()) {
      return res.status(400).json({ success: false, message: "Influencer name is required" });
    }
    const doc = await Influencer.create({ ...body, createdBy: req.user._id, updatedBy: req.user._id });
    res.status(201).json({ success: true, data: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/influencers/:id
exports.updateInfluencer = async (req, res) => {
  try {
    const body = pickBody(req.body);
    if (body.influencerName !== undefined && !String(body.influencerName).trim()) {
      return res.status(400).json({ success: false, message: "Influencer name is required" });
    }
    const doc = await Influencer.findOneAndUpdate(
      withScope({ _id: req.params.id }, await scopeFor(req.user)),
      { ...body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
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
