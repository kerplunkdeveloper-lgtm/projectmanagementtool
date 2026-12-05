/**
 * One-off migration: Lead.service changed from a single string to an array (multi-select).
 *   "SEO"  -> ["SEO"]
 *   ""     -> []
 * The app already reads both shapes, so this is only for clean data.
 *
 * Usage (from backend/):
 *   node scripts/migrateLeadServiceToArray.js [--dry-run]
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Lead = require("../models/Lead");

const dryRun = process.argv.includes("--dry-run");

async function run() {
  await connectDB();
  const coll = Lead.collection;

  const withText = await coll.countDocuments({ service: { $type: "string", $ne: "" } });
  const empty = await coll.countDocuments({ $or: [{ service: "" }, { service: null }] });
  console.log(`Leads with a text service: ${withText}; empty/missing: ${empty}`);

  if (dryRun) {
    console.log("[dry-run] No changes written.");
  } else {
    const a = await coll.updateMany({ service: { $type: "string", $ne: "" } }, [{ $set: { service: ["$service"] } }]);
    const b = await coll.updateMany({ $or: [{ service: "" }, { service: null }] }, { $set: { service: [] } });
    console.log(`Converted ${a.modifiedCount} text value(s); cleared ${b.modifiedCount} empty value(s).`);
  }

  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error(err);
  await mongoose.connection.close();
  process.exit(1);
});
