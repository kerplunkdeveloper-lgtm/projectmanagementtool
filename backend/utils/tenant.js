// Company (organization) separation. Requiring this file installs a global mongoose plugin,
// so it must be required BEFORE any model.
//
// Inside a tenant context every query, update, delete and aggregate only sees that company's
// documents, and everything created is stamped with it. Kerplunk Media (the default company)
// also owns every document that has no `organization` yet, so old data needs no migration.
// Outside a context (login, startup, scripts) nothing is filtered.
const { AsyncLocalStorage, AsyncResource } = require("async_hooks");
const mongoose = require("mongoose");
const multer = require("multer");

const DEFAULT_ORG_ID = "0000000000000000000000a1"; // Kerplunk Media
const PLATFORM_ID = "0000000000000000000000ff"; // super admin: belongs to no company

const context = new AsyncLocalStorage();
const current = () => context.getStore() || null;
const run = (orgId, fn) => context.run(String(orgId || DEFAULT_ORG_ID), fn);
// The callback must await its query, otherwise the query runs later, back in the old context
const unscoped = (fn) => context.exit(fn);
// For in-memory caches, which would otherwise hand one company's data to another
const key = () => current() || "-";

const oid = (id) => new mongoose.Types.ObjectId(id);
const condition = (orgId) =>
  orgId === DEFAULT_ORG_ID ? { $in: [oid(DEFAULT_ORG_ID), null] } : oid(orgId);

// Unique values that only have to be unique inside one company
const PER_COMPANY_PATHS = ["key", "nameKey", "candidateId", "assetId", "requestId"];
const PER_COMPANY_INDEXES = ["year,month,branch", "recipient,key"];

const makeUniquePerCompany = (schema) => {
  for (const name of PER_COMPANY_PATHS) {
    const path = schema.path(name);
    if (!path?.options?.unique) continue;
    delete path.options.unique;
    delete path.options.index;
    delete path._index;
    schema.index({ organization: 1, [name]: 1 }, { unique: true });
  }
  schema._indexes = schema._indexes.map(([fields, options]) =>
    options?.unique && PER_COMPANY_INDEXES.includes(Object.keys(fields).join(","))
      ? [{ organization: 1, ...fields }, options]
      : [fields, options]);
};

const forbidSuperAdmin = (modelName, role) => {
  if (modelName === "User" && role === "superadmin") throw new Error("That role cannot be assigned");
};

const QUERIES = [
  "find", "findOne", "countDocuments", "distinct", "findOneAndUpdate", "findOneAndDelete",
  "findOneAndReplace", "updateOne", "updateMany", "deleteOne", "deleteMany", "replaceOne",
];

const plugin = (schema) => {
  if (schema.options.tenant === false) return;
  makeUniquePerCompany(schema);
  schema.add({ organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", index: true } });

  schema.pre(QUERIES, function () {
    const orgId = current();
    if (!orgId) return;
    this.and([{ organization: condition(orgId) }]);

    const update = this.getUpdate?.();
    if (!update || Array.isArray(update)) return;
    // A request body must never move a document to another company
    delete update.organization;
    if (update.$set) delete update.$set.organization;
    if (update.$unset) delete update.$unset.organization;
    forbidSuperAdmin(this.model.modelName, update.role ?? update.$set?.role);
    if (this.getOptions().upsert) update.$setOnInsert = { ...update.$setOnInsert, organization: oid(orgId) };
  });

  schema.pre("aggregate", function () {
    const orgId = current();
    if (orgId) this.pipeline().unshift({ $match: { organization: condition(orgId) } });
  });

  schema.pre("save", function () {
    const orgId = current();
    if (!orgId) return;
    forbidSuperAdmin(this.constructor.modelName, this.role);
    if (this.isNew) this.organization = oid(orgId);
    else if (this.isModified("organization")) this.unmarkModified("organization");
  });

  schema.pre("insertMany", function (docs) {
    const orgId = current();
    if (!orgId) return;
    for (const doc of [].concat(docs)) {
      forbidSuperAdmin(this.modelName, doc.role);
      doc.organization = oid(orgId);
    }
  });
};

mongoose.set("applyPluginsToChildSchemas", false);
mongoose.plugin(plugin);

// multer calls next() from a stream event, which drops the context: bind it back
const Multer = Object.getPrototypeOf(multer());
const makeMiddleware = Multer._makeMiddleware;
Multer._makeMiddleware = function (...args) {
  const middleware = makeMiddleware.apply(this, args);
  return (req, res, next) => middleware(req, res, AsyncResource.bind(next));
};

// Live updates: io.emit() and the shared "group_chat" room stay inside the company
const scopeSocket = (io) => {
  const to = io.to.bind(io);
  const emit = io.emit.bind(io);
  io.to = (room) => to(room === "group_chat" && current() ? `group_chat:${current()}` : room);
  io.emit = (...args) => (current() ? to(`org:${current()}`).emit(...args) : emit(...args));
};

// Background jobs: run the job once per active company, inside that company's context
const forEachOrg = async (job) => {
  const Organization = require("../models/Organization");
  const others = await Organization.find({ _id: { $ne: DEFAULT_ORG_ID }, status: "active" }).select("_id").lean();
  for (const id of [DEFAULT_ORG_ID, ...others.map((o) => String(o._id))]) {
    try {
      await run(id, async () => await job());
    } catch (err) {
      console.error(`[tenant ${id}] background job failed:`, err.message);
    }
  }
};

module.exports = { DEFAULT_ORG_ID, PLATFORM_ID, current, run, unscoped, key, scopeSocket, forEachOrg };
