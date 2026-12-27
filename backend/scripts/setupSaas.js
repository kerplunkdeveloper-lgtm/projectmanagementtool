// One-time setup after the multi-company backend is deployed. Writes to the database in backend/.env.
//   node scripts/setupSaas.js <superadmin email> <password>
// Creates Kerplunk Media's company record and the super admin, and replaces the old
// "unique across everything" indexes with "unique inside one company". Safe to run again.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const fs = require("fs");
const mongoose = require("mongoose");
const { PLATFORM_ID } = require("../utils/tenant");
const User = require("../models/User");
const { ensureDefaultOrganization } = require("../controllers/organizationController");

const [email, password] = process.argv.slice(2);

(async () => {
  if (!email || !password) throw new Error("Usage: node scripts/setupSaas.js <superadmin email> <password>");
  const models = path.join(__dirname, "..", "models");
  for (const file of fs.readdirSync(models)) if (file.endsWith(".js")) require(path.join(models, file));
  require(path.join(models, "invoicing"));
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

  for (const model of Object.values(mongoose.models)) {
    const wanted = model.schema.indexes().filter(([f, o]) => o.unique && f.organization);
    if (!wanted.length) continue;
    const existing = await model.collection.indexes().catch(() => []);
    for (const [fields] of wanted) {
      const old = Object.keys(fields).filter((f) => f !== "organization").join(",");
      for (const index of existing) {
        if (index.unique && Object.keys(index.key).join(",") === old) {
          await model.collection.dropIndex(index.name);
          console.log(`${model.collection.name}: dropped old index ${index.name}`);
        }
      }
    }
    await model.createIndexes();
  }

  await ensureDefaultOrganization();
  const address = email.trim().toLowerCase();
  const found = await User.findOne({ email: address });
  if (found && found.role !== "superadmin") throw new Error(`${address} already belongs to a ${found.role} account`);
  const user = found || new User({ name: "Super Admin", email: address, role: "superadmin", organization: PLATFORM_ID });
  user.password = password;
  await user.save();
  console.log(`Super admin ${found ? "password updated" : "created"}: ${address}`);
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect();
  process.exit(1);
});
