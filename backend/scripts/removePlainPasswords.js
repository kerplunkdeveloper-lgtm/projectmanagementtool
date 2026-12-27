// Deletes the old readable passwords from the database in backend/.env. Login is not affected.
//   node scripts/removePlainPasswords.js         shows how many accounts have one, changes nothing
//   node scripts/removePlainPasswords.js --yes   deletes them (cannot be undone)
// Run it only after the new backend is live, or the old code writes them again.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const User = require("../models/User");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const filter = { plainPassword: { $exists: true } };
  console.log(`Accounts with a stored readable password: ${await User.collection.countDocuments(filter)}`);
  if (process.argv.includes("--yes")) {
    const res = await User.collection.updateMany(filter, { $unset: { plainPassword: "" } });
    console.log(`Removed from ${res.modifiedCount} accounts`);
  } else {
    console.log("Nothing changed. Add --yes to remove them.");
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
