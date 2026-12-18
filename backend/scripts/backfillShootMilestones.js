/**
 * Backfills milestone timestamps + a first status-history entry for shoots
 * created before milestones existed. Only empty fields are filled; nothing is
 * overwritten or deleted. Stages up to the current status are assumed reached
 * at statusChangedAt (or updatedAt).
 *
 * Usage (from backend/):
 *   node scripts/backfillShootMilestones.js --dry-run
 *   node scripts/backfillShootMilestones.js
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Shoot = require("../models/Shoot");
const { MILESTONE_FIELD, PRIMARY } = require("../utils/shootWorkflow");

const dryRun = process.argv.includes("--dry-run");
const LEGACY = { Completed: "Shoot Completed", Reshoot: "Reshoot Required" };

async function run() {
  await connectDB();
  let touched = 0;
  const cursor = Shoot.find({ "statusHistory.0": { $exists: false } }).cursor();
  for await (const shoot of cursor) {
    const status = LEGACY[shoot.status] || shoot.status || "Planning";
    const at = shoot.statusChangedAt || shoot.updatedAt || shoot.createdAt || new Date();
    if (!shoot.planning_at) shoot.planning_at = shoot.createdAt || at;
    const idx = PRIMARY.indexOf(status);
    for (let i = 1; i <= idx; i += 1) {
      const field = MILESTONE_FIELD[PRIMARY[i]];
      if (!shoot[field]) shoot[field] = at;
    }
    if (status === "Cancelled" && !shoot.cancelled_at) shoot.cancelled_at = at;
    shoot.statusHistory = [{ from: "", to: status, changedBy: null, changedAt: at, remarks: "Backfilled" }];
    touched += 1;
    if (!dryRun) await shoot.save({ timestamps: false, validateBeforeSave: false });
  }
  console.log(`${dryRun ? "[dry-run] would update" : "updated"} ${touched} shoots`);
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
