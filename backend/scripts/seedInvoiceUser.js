// Creates (or resets) the sign-in for the Invoice workspace. Writes to the database in backend/.env.
//   node scripts/seedInvoiceUser.js <email> <password>
// The password is taken from the command line so it is never stored in the repository.
// An existing account with a different role is left alone (nothing is changed).
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const User = require("../models/User");
const Profile = require("../models/Profile");

(async () => {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) {
    console.log("Usage: node scripts/seedInvoiceUser.js <email> <password>");
    process.exit(1);
  }
  if (password.length < 6) {
    console.log("Password must be at least 6 characters.");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });

  let user = await User.findOne({ email: email.toLowerCase() }).select("+password");
  if (user && user.role !== "invoiceuser") {
    console.log(`An account with this email already exists with role "${user.role}". Not changed.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  if (!user) {
    user = new User({ name: "Invoice User", email: email.toLowerCase(), password, role: "invoiceuser", department: "Accounts" });
    await user.save();
    const profile = await Profile.create({ user: user._id });
    user.profile = profile._id;
    await user.save();
    console.log(`Created Invoice user ${user.email} (role invoiceuser).`);
  } else {
    user.password = password;
    user.accountStatus = "active";
    user.employmentStatus = "active";
    await user.save();
    console.log(`Password reset for existing Invoice user ${user.email}.`);
  }
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
