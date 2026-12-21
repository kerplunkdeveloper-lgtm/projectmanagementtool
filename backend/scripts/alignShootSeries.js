/**
 * Aligns existing continuous (multi-day) shoots so every OPEN day of a series matches
 * the series' lead day (the first day that is not completed / cancelled):
 *   status, clientConfirmation, and the common details
 *   (title, type, location, links, notes, planned counts, SMM, lead, crew).
 * Completed / cancelled days are never touched. Date and time stay per day.
 *
 * Usage (from backend/):
 *   node scripts/alignShootSeries.js --dry-run
 *   node scripts/alignShootSeries.js
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Shoot = require("../models/Shoot");

const CLOSED = ["Shoot Completed", "Post Production", "Delivered", "Closed", "Cancelled"];
const SHARED = ["title", "shootType", "pubShoot", "location", "mapsLink", "briefLink", "notes", "plannedReels", "plannedPhotos", "smm", "assignedTo", "crew", "shootTeam"];
const dryRun = process.argv.includes("--dry-run");
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

async function run() {
  await connectDB();
  const series = await Shoot.find({ seriesId: { $ne: null } }).sort({ seriesId: 1, dayNumber: 1 });
  const groups = new Map();
  series.forEach((shoot) => {
    const key = String(shoot.seriesId);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(shoot);
  });

  let changed = 0;
  for (const days of groups.values()) {
    const open = days.filter((day) => !CLOSED.includes(day.status));
    if (open.length < 2) continue;
    const lead = open[0];
    for (const day of open.slice(1)) {
      const set = {};
      if (day.status !== lead.status) set.status = lead.status;
      if (day.clientConfirmation?.status !== lead.clientConfirmation?.status) set.clientConfirmation = lead.clientConfirmation;
      SHARED.forEach((field) => {
        if (!same(day.get(field), lead.get(field))) set[field] = lead.get(field);
      });
      if (!Object.keys(set).length) continue;
      changed += 1;
      console.log(`Series ${lead.seriesId} · Day ${day.dayNumber} (${day._id}) <- Day ${lead.dayNumber}: ${Object.keys(set).join(", ")}`);
      if (!dryRun) {
        if (set.status) set.statusChangedAt = new Date();
        await Shoot.updateOne({ _id: day._id }, { $set: set });
      }
    }
  }
  console.log(`${groups.size} series checked, ${changed} day(s) ${dryRun ? "would be " : ""}aligned.`);
  if (dryRun) console.log("[dry-run] No changes were written.");
  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error("Align failed:", err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
