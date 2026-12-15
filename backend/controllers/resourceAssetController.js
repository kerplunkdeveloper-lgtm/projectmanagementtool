// Asset Register, allocation, repairs and fulfilment from stock (spec §14, §15, §18).
const Asset = require("../models/ResourceAsset");
const ResourceRequest = require("../models/ResourceRequest");
const ResourceSetting = require("../models/ResourceSetting");
const Notification = require("../models/Notification");
const User = require("../models/User");
const rules = require("../utils/resourceRules");
const { handle, fail, getSettings, notify, present, transition, loadVisible, historyRow } = require("./resourceController").shared;

const { STATUSES, CONDITIONS } = Asset;
const { idOf } = rules;
const text = (b, k, max = 200) => String(b[k] || "").trim().slice(0, max);
const dateOf = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const FREE = ["Available", "In Storage", "Returned"];
const GONE = ["Retired", "Disposed"];

const canViewAsset = (settings, user, asset) =>
  rules.seesEverything(settings, user) || idOf(asset.assignedTo) === idOf(user) || rules.managerFor(settings, asset.department, asset.location) === idOf(user);

const assetNotify = async (req, recipients, asset, message) => {
  for (const recipient of new Set(recipients.map(idOf).filter((r) => r && r !== idOf(req.user)))) {
    try {
      const n = await Notification.create({ recipient, sender: req.user._id, type: "resource_alert", message, link: `resources?tab=assets&asset=${asset._id}` });
      req.app.get("io")?.to(recipient).emit("notification", n);
      req.app.get("io")?.to(recipient).emit("new_notification", n);
    } catch (_) { /* relieved user */ }
  }
};

const nextAssetId = async () => {
  const c = await ResourceSetting.findOneAndUpdate({ key: "counter:asset" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return `AST-${String(c.seq).padStart(4, "0")}`;
};

const row = (user, action, remarks = "") => ({ action, byName: user.name, remarks, at: new Date() });
const present_ = (user, asset) => ({
  ...(asset.toObject ? asset.toObject() : asset),
  can: {
    manage: rules.isAdmin(user),
    acknowledge: idOf(asset.assignedTo) === idOf(user) && asset.awaitingAcknowledgement,
    report: (idOf(asset.assignedTo) === idOf(user) || rules.isAdmin(user)) && !GONE.includes(asset.status),
  },
});

// Loads an asset the user may see; the same answer for missing and hidden ones
const load = async (req, res) => {
  const settings = await getSettings();
  const asset = await Asset.findById(req.params.id);
  if (!asset || !canViewAsset(settings, req.user, asset)) {
    fail(res, 404, "Asset not found");
    return {};
  }
  return { settings, asset };
};

// optimisticConcurrency makes a save fail if someone else saved in between
const save = async (res, user, asset) => {
  try {
    await asset.save();
  } catch (e) {
    if (e.name !== "VersionError") throw e;
    fail(res, 409, "This asset was just updated by someone else. Reload and try again.");
    return false;
  }
  res.json({ success: true, data: present_(user, asset) });
  return true;
};

exports.list = handle(async (req, res) => {
  const settings = await getSettings();
  let scope = {};
  if (!rules.seesEverything(settings, req.user)) {
    scope = { $or: [{ assignedTo: req.user._id }, ...rules.managedConditions(settings, req.user._id)] };
  }
  const filter = [scope];
  const { status, category, search, mine, available } = req.query;
  if (status) filter.push({ status: String(status) });
  if (category) filter.push({ category: String(category) });
  if (mine) filter.push({ assignedTo: req.user._id });
  // Stock that could serve a request instead of a new purchase (spec §14)
  if (available) filter.push({ $or: [{ status: { $in: [...FREE, "Under Repair"] } }, { assignedTo: null, status: { $nin: [...GONE, "Damaged"] } }] });
  if (search) {
    const rx = new RegExp(String(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.push({ $or: [{ assetId: rx }, { name: rx }, { serialNumber: rx }, { assignedName: rx }, { brand: rx }] });
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const where = { $and: filter };
  const [rows, total] = await Promise.all([
    Asset.find(where).select("-history -repairs").sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean(),
    Asset.countDocuments(where),
  ]);
  // Totals over everything this person may see, whatever the filters on screen
  const soon = new Date(Date.now() + 30 * 86400000);
  const [sum] = await Asset.aggregate([
    { $match: scope },
    { $group: {
      _id: null, count: { $sum: 1 }, value: { $sum: { $ifNull: ["$purchaseValue", 0] } },
      assigned: { $sum: { $cond: [{ $eq: ["$status", "Assigned"] }, 1, 0] } },
      available: { $sum: { $cond: [{ $in: ["$status", ["Available", "In Storage", "Returned"]] }, 1, 0] } },
      repair: { $sum: { $cond: [{ $in: ["$status", ["Under Repair", "Damaged"]] }, 1, 0] } },
      warrantySoon: { $sum: { $cond: [{ $and: [{ $gte: ["$warrantyExpiry", new Date()] }, { $lte: ["$warrantyExpiry", soon] }, { $not: [{ $in: ["$status", GONE] }] }] }, 1, 0] } },
      warrantyEnded: { $sum: { $cond: [{ $and: [{ $lt: ["$warrantyExpiry", new Date()] }, { $not: [{ $in: ["$status", GONE] }] }] }, 1, 0] } },
    } },
  ]);
  const summary = { count: 0, value: 0, assigned: 0, available: 0, repair: 0, warrantySoon: 0, warrantyEnded: 0, ...(sum || {}) };
  delete summary._id;
  if (!rules.canSeeFunds(settings, req.user)) summary.value = null;
  const admin = rules.isAdmin(req.user);
  const people = admin ? await User.find({ accountStatus: "active", employmentStatus: { $ne: "relieved" } }).select("name department location").sort({ name: 1 }).lean() : [];
  res.json({ success: true, data: rows, page, pages: Math.max(1, Math.ceil(total / 20)), total, summary, canManage: admin, people, statuses: STATUSES, conditions: CONDITIONS });
});

exports.get = handle(async (req, res) => {
  const { asset } = await load(req, res);
  if (asset) res.json({ success: true, data: present_(req.user, asset) });
});

const details = (b) => {
  const value = rules.toPaise(b.purchaseValue);
  if (Number.isNaN(value)) return { error: "Purchase value must be a positive amount" };
  if (!text(b, "name") || !text(b, "category")) return { error: "Name and category are required" };
  return {
    fields: {
      name: text(b, "name"), category: text(b, "category"), brand: text(b, "brand"), model: text(b, "model"),
      serialNumber: text(b, "serialNumber"), vendor: text(b, "vendor"), invoiceRef: text(b, "invoiceRef"),
      purchaseDate: dateOf(b.purchaseDate), purchaseValue: value, warrantyExpiry: dateOf(b.warrantyExpiry),
      location: text(b, "location"), condition: CONDITIONS.includes(b.condition) ? b.condition : "Good",
    },
  };
};

const serialTaken = async (serial, except) => serial && (await Asset.exists({ serialNumber: serial, ...(except ? { _id: { $ne: except } } : {}) }));

exports.create = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can add assets");
  const { fields, error } = details(req.body || {});
  if (error) return fail(res, 400, error);
  if (await serialTaken(fields.serialNumber)) return fail(res, 400, "An asset with this serial number already exists");
  const asset = await Asset.create({ ...fields, assetId: await nextAssetId(), history: [row(req.user, "Added to register")] });
  res.status(201).json({ success: true, data: present_(req.user, asset) });
});

exports.update = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can edit assets");
  const { asset } = await load(req, res);
  if (!asset) return;
  const { fields, error } = details(req.body || {});
  if (error) return fail(res, 400, error);
  if (await serialTaken(fields.serialNumber, asset._id)) return fail(res, 400, "An asset with this serial number already exists");
  if (String(fields.warrantyExpiry) !== String(asset.warrantyExpiry)) asset.warrantyNotified = false;
  Object.assign(asset, fields);
  asset.history.push(row(req.user, "Details updated"));
  await save(res, req.user, asset);
});

// Puts an asset with a person (assign / transfer), or takes it back into a status (return, retire ...)
const move = (asset, person, status, user, remarks) => {
  const from = asset.assignedName || "stock";
  if (person) {
    Object.assign(asset, {
      assignedTo: person._id, assignedName: person.name, department: person.department || "", location: person.location || asset.location,
      allocationDate: new Date(), status: "Assigned", awaitingAcknowledgement: true,
    });
    asset.history.push(row(user, `Allocated: ${from} -> ${person.name}`, remarks));
  } else {
    Object.assign(asset, { assignedTo: null, assignedName: "", department: "", status, awaitingAcknowledgement: false });
    asset.history.push(row(user, `${status}: from ${from}`, remarks));
  }
};

exports.move = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can allocate assets");
  const { asset } = await load(req, res);
  if (!asset) return;
  const b = req.body || {};
  if (GONE.includes(asset.status)) return fail(res, 409, `This asset is ${asset.status.toLowerCase()}`);
  let person = null;
  if (b.userId) {
    person = await User.findById(b.userId).select("name department location accountStatus").lean();
    if (!person || person.accountStatus === "inactive") return fail(res, 400, "Choose an active employee");
  } else if (!STATUSES.includes(b.status) || b.status === "Assigned") return fail(res, 400, "Choose a person or a status");

  const previous = asset.assignedTo;
  if (CONDITIONS.includes(b.condition)) asset.condition = b.condition;
  if (b.location) asset.location = text(b, "location");
  move(asset, person, b.status, req.user, text(b, "remarks", 1000));
  if (!(await save(res, req.user, asset))) return;
  if (person) await assetNotify(req, [person._id], asset, `${asset.assetId} (${asset.name}) has been allocated to you. Please acknowledge.`);
  else if (previous) await assetNotify(req, [previous], asset, `${asset.assetId} (${asset.name}) is no longer allocated to you.`);
});

exports.acknowledge = handle(async (req, res) => {
  const { asset } = await load(req, res);
  if (!asset) return;
  if (!present_(req.user, asset).can.acknowledge) return fail(res, 403, "There is nothing for you to acknowledge");
  asset.awaitingAcknowledgement = false;
  asset.history.push(row(req.user, "Receipt acknowledged"));
  await save(res, req.user, asset);
});

exports.reportIssue = handle(async (req, res) => {
  const { asset } = await load(req, res);
  if (!asset) return;
  if (!present_(req.user, asset).can.report) return fail(res, 403, "You cannot report an issue on this asset");
  const issue = text(req.body, "issue", 1000);
  if (!issue) return fail(res, 400, "Describe the issue");
  asset.repairs.push({ issue, impact: text(req.body, "impact", 500), priority: text(req.body, "priority") || "Normal", reportedByName: req.user.name, reportedAt: new Date() });
  asset.history.push(row(req.user, "Issue reported", issue));
  if (!(await save(res, req.user, asset))) return;
  const admins = await User.find({ role: "admin", accountStatus: "active" }).select("_id").lean();
  await assetNotify(req, admins.map((a) => a._id), asset, `${req.user.name} reported an issue on ${asset.assetId} (${asset.name}): ${issue}`);
});

exports.updateRepair = handle(async (req, res) => {
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can update repairs");
  const { asset } = await load(req, res);
  if (!asset) return;
  const b = req.body || {};
  const repair = asset.repairs.id(b.repairId);
  if (!repair || repair.completedAt) return fail(res, 409, "This repair is already closed or missing");
  const estimated = rules.toPaise(b.estimatedCost);
  const actual = rules.toPaise(b.actualCost);
  if (Number.isNaN(estimated) || Number.isNaN(actual)) return fail(res, 400, "Enter valid amounts");
  Object.assign(repair, { provider: text(b, "provider"), estimatedCost: estimated, expectedDate: dateOf(b.expectedDate) });
  if (b.complete === true) {
    if (!text(b, "outcome")) return fail(res, 400, "Record the repair outcome");
    Object.assign(repair, { actualCost: actual, outcome: text(b, "outcome", 500), completedAt: new Date() });
    asset.status = asset.assignedTo ? "Assigned" : "Available";
    asset.history.push(row(req.user, "Repair completed", repair.outcome));
  } else {
    asset.status = "Under Repair";
    asset.history.push(row(req.user, "Repair updated", repair.issue));
  }
  if (!(await save(res, req.user, asset))) return;
  if (asset.assignedTo) await assetNotify(req, [asset.assignedTo], asset, `${asset.assetId}: ${b.complete === true ? "repair completed" : "repair in progress"}.`);
});

// An approved requirement served from stock: no purchase, no expense
exports.allocateToRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can allocate assets");
  if (doc.status !== "Costing Pending") return fail(res, 409, "Allocate from stock after the requirement is approved");
  if ((doc.approvedQuantity || doc.quantity) !== 1) return fail(res, 409, "Only a single-quantity request can be served by one asset");
  const person = await User.findById(doc.requester).select("name department location").lean();
  if (!person) return fail(res, 409, "The requester no longer exists");

  // Claimed in one step, so two requests cannot take the same asset
  const asset = await Asset.findOneAndUpdate(
    { _id: req.body.assetId, assignedTo: null, status: { $in: FREE } },
    { $set: { status: "Assigned", assignedTo: person._id } }, { returnDocument: "after" }
  );
  if (!asset) return fail(res, 409, "That asset is no longer available");

  const updated = await transition(res, doc,
    { status: "Delivered", procurementStatus: "Fulfilled from stock", paymentStatus: "Not Applicable", linkedAsset: asset._id, estimatedTotal: null, estimatedUnitPrice: null },
    { history: historyRow(req.user, "Fulfilled from existing stock", doc.status, "Delivered", `${asset.assetId} ${asset.name}`) });
  if (!updated) {
    await Asset.updateOne({ _id: asset._id }, { $set: { status: "Available", assignedTo: null } });
    return;
  }
  move(asset, person, "", req.user, `For ${doc.requestId}`);
  asset.request = doc._id;
  await asset.save();
  await notify(req, [doc.requester], doc, `${doc.requestId}: ${asset.name} (${asset.assetId}) from stock is ready for you. Please confirm once received.`);
  res.json({ success: true, data: present(settings, req.user, updated) });
});

// Creates one asset record per delivered unit of a purchase (not for consumables: the admin decides)
exports.registerFromRequest = handle(async (req, res) => {
  const { settings, doc } = await loadVisible(req, res);
  if (!doc) return;
  if (!rules.isAdmin(req.user)) return fail(res, 403, "Only an admin can add assets");
  if (doc.approvedCost == null || !["Delivered", "Acknowledged", "Closed"].includes(doc.status)) return fail(res, 409, "Assets are registered after a purchase is delivered");

  const quantity = doc.approvedQuantity || doc.quantity;
  if (quantity > 100) return fail(res, 400, "Add assets for more than 100 units by hand");
  // Claimed first so a double click cannot register the units twice
  const claim = await ResourceRequest.updateOne({ _id: doc._id, assetsRegistered: { $ne: true } }, { $set: { assetsRegistered: true } });
  if (!claim.modifiedCount) return fail(res, 409, "These assets are already in the register");

  const person = await User.findById(doc.requester).select("name department location").lean();
  const serials = String(req.body.serialNumbers || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  const unitValue = Math.round((doc.invoiceAmount ?? doc.orderAmount ?? doc.approvedCost) / quantity);
  const last = (doc.deliveries || [])[doc.deliveries?.length - 1];
  for (let i = 0; i < quantity; i++) {
    const asset = new Asset({
      assetId: await nextAssetId(), name: doc.name, category: doc.category, serialNumber: serials[i] || "",
      purchaseDate: doc.orderDate, purchaseValue: unitValue, vendor: doc.vendorName, invoiceRef: doc.invoiceNumber,
      location: doc.location, condition: "New", request: doc._id,
      history: [row(req.user, "Added from purchase", `${doc.requestId}${last?.warranty ? `, warranty ${last.warranty}` : ""}`)],
    });
    if (person) move(asset, person, "", req.user, `For ${doc.requestId}`);
    await asset.save();
  }
  const updated = await transition(res, doc, { assetsRegistered: true },
    { history: historyRow(req.user, "Added to Asset Register", doc.status, doc.status, `${quantity} asset(s)`) });
  if (updated) res.json({ success: true, data: present(settings, req.user, updated) });
});
