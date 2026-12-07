/**
 * One-off migration for the expanded Shoot Calendar workflow.
 *
 *   status "Completed" -> "Shoot Completed"
 *   status "Reshoot"   -> "Reshoot Required"
 *   clientConfirmation  -> inferred for shoots created before it existed
 *   crew                -> built from shootTeam (role: Supporting Crew)
 *
 * Nothing is deleted; legacy fields stay on the documents.
 * The API already reads old values correctly, so running this is optional.
 *
 * Usage (from backend/):
 *   node scripts/migrateShootWorkflow.js --dry-run
 *   node scripts/migrateShootWorkflow.js
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Shoot = require("../models/Shoot");

const STATUS_RENAMES = [
  { from: "Completed", to: "Shoot Completed" },
  { from: "Reshoot", to: "Reshoot Required" },
];
const dryRun = process.argv.includes("--dry-run");

async function run() {
  await connectDB();

  for (const { from, to } of STATUS_RENAMES) {
    const count = await Shoot.countDocuments({ status: from });
    console.log(`Found ${count} shoot(s) with status "${from}".`);
    if (!dryRun && count > 0) {
      const result = await Shoot.updateMany({ status: from }, { $set: { status: to } });
      console.log(`  -> updated ${result.modifiedCount} to "${to}".`);
    }
  }

  const noConfirmation = { "clientConfirmation.status": { $exists: false } };
  const pendingFilter = { ...noConfirmation, status: { $in: ["Planning", "Cancelled"] } };
  const pendingCount = await Shoot.countDocuments(pendingFilter);
  const confirmedCount = (await Shoot.countDocuments(noConfirmation)) - pendingCount;
  console.log(`Client confirmation missing: ${pendingCount} -> Pending, ${confirmedCount} -> Confirmed.`);
  if (!dryRun) {
    await Shoot.updateMany(pendingFilter, { $set: { "clientConfirmation.status": "Pending" } });
    await Shoot.updateMany(noConfirmation, { $set: { "clientConfirmation.status": "Confirmed" } });
  }

  const withoutCrew = await Shoot.find({
    "shootTeam.0": { $exists: true },
    $or: [{ crew: { $exists: false } }, { crew: { $size: 0 } }],
  })
    .select("shootTeam assignedTo")
    .lean();
  console.log(`Shoots needing a crew list built from shootTeam: ${withoutCrew.length}.`);
  if (!dryRun && withoutCrew.length) {
    const operations = withoutCrew.map((shoot) => {
      const lead = shoot.assignedTo ? String(shoot.assignedTo) : "";
      const seen = new Set();
      const crew = (shoot.shootTeam || [])
        .map(String)
        .filter((id) => id && id !== lead && !seen.has(id) && seen.add(id))
        .map((id) => ({ user: id, role: "Supporting Crew", response: "Pending" }));
      return { updateOne: { filter: { _id: shoot._id }, update: { $set: { crew } } } };
    });
    const result = await Shoot.bulkWrite(operations);
    console.log(`  -> crew built for ${result.modifiedCount} shoot(s).`);
  }

  if (dryRun) console.log("[dry-run] No changes were written.");
  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error("Migration failed:", err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
