/**
 * One-off migration: rename lead statuses:
 *   "Need to followup" -> "New lead"
 *   "Converted"        -> "Won"
 *
 * Usage (from backend/):
 *   node scripts/migrateLeadStatusToNewLead.js [--dry-run]
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Lead = require("../models/Lead");

const STATUS_RENAMES = [
  { from: "Need to followup", to: "New lead" },
  { from: "Converted", to: "Won" },
];
const dryRun = process.argv.includes("--dry-run");

async function run() {
  await connectDB();

  for (const { from, to } of STATUS_RENAMES) {
    const matchCount = await Lead.countDocuments({ status: from });
    console.log(`Found ${matchCount} lead(s) with status "${from}".`);

    if (dryRun) {
      console.log(`[dry-run] Would update ${matchCount} lead(s) to "${to}".`);
    } else if (matchCount > 0) {
      const result = await Lead.updateMany({ status: from }, { $set: { status: to } });
      console.log(
        `Updated ${result.modifiedCount ?? result.nModified ?? 0} lead(s) from "${from}" to "${to}".`
      );
    }
  }

  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error(err);
  await mongoose.connection.close();
  process.exit(1);
});
