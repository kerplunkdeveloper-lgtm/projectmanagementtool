// The key that signs and checks sign-in tokens.
//
// JWT_SECRET was once committed to this public repository, so on its own it proves nothing.
// It is combined with a random key that is created on the server the first time it is needed,
// kept in backend/.session-key and never committed. Deleting that file and restarting
// signs everybody out.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const randomKey = () => crypto.randomBytes(48).toString("hex");

const readServerKey = () => {
  const file = process.env.SESSION_KEY_FILE || path.join(__dirname, "..", ".session-key");
  try {
    fs.writeFileSync(file, randomKey(), { flag: "wx", mode: 0o600 });
  } catch (err) {
    if (err.code !== "EEXIST") {
      console.warn(`Cannot write ${file} (${err.code}): everyone will be signed out at each restart`);
      return randomKey();
    }
  }
  const key = fs.readFileSync(file, "utf8").trim();
  if (key.length < 64) throw new Error(`${file} is damaged: delete it and restart`);
  return key;
};

let cached;
module.exports = () => {
  cached = cached || crypto.createHmac("sha256", readServerKey()).update(process.env.JWT_SECRET || "").digest("hex");
  return cached;
};
