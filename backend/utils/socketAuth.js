// io.use(): only signed-in company users get a socket. Who they are comes from the token they
// signed in with, never from event data.
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");
const tenant = require("./tenant");
const tokenKey = require("./tokenKey");

module.exports = async (socket, next) => {
  try {
    const { id } = jwt.verify(socket.handshake.auth?.token, tokenKey());
    const user = await tenant.unscoped(async () =>
      await User.findById(id).select("name role organization employmentStatus accountStatus").lean());
    // The same people `protect` lets into the API
    if (!user || user.role === "superadmin" || user.employmentStatus === "relieved" || user.accountStatus === "inactive") {
      return next(new Error("unauthorized"));
    }
    const orgId = String(user.organization || tenant.DEFAULT_ORG_ID);
    if (orgId !== tenant.DEFAULT_ORG_ID && !(await Organization.exists({ _id: orgId, status: "active" }))) {
      return next(new Error("unauthorized"));
    }
    socket.data.userId = String(user._id);
    socket.data.userName = user.name;
    socket.data.orgId = orgId;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
};
