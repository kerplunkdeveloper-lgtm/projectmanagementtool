const User = require("../models/User");
const Notification = require("../models/Notification");

// Everyone who can open the HR page: HR team + Admin + Operation Manager (active only)
const getRecipients = async () =>
  User.find({
    $or: [{ role: "humanresource" }, { role: "admin" }, { role: "operationmanager" }, { department: /^hr$/i }],
    employmentStatus: { $ne: "relieved" },
  }).select("_id");

// Live data event: open Candidate Database / Interview Feedback tabs refresh themselves.
// payload: { kind: "candidate" | "feedback", action: "created" | "changed", id?, name?, actor? }
const broadcast = async (req, payload) => {
  try {
    const io = req.app.get("io");
    if (!io) return;
    const users = await getRecipients();
    users.forEach((u) => io.to(String(u._id)).emit("hr_realtime", payload));
  } catch (e) {
    console.error("[hrRealtime] broadcast error:", e.message);
  }
};

// Bell + sidebar + navbar notification for the whole HR team
const notifyTeam = async (req, { type, message, link }) => {
  try {
    const io = req.app.get("io");
    const users = await getRecipients();
    for (const u of users) {
      // Public submissions have no logged-in sender, so the recipient is used as sender (field is required)
      const n = await Notification.create({ recipient: u._id, sender: u._id, type, message, link });
      if (io) {
        const populated = await Notification.findById(n._id).populate("sender", "name email role department profileImage profile");
        io.to(String(u._id)).emit("notification", populated || n);
        io.to(String(u._id)).emit("new_notification", populated || n);
      }
    }
  } catch (e) {
    console.error("[hrRealtime] notify error:", e.message);
  }
};

// Router middleware: any successful non-GET request tells other HR users to refresh
const broadcastOnWrite = (kind) => (req, res, next) => {
  if (req.method !== "GET") {
    res.on("finish", () => {
      if (res.statusCode < 400) broadcast(req, { kind, action: "changed", actor: String(req.user?._id || "") });
    });
  }
  next();
};

module.exports = { broadcast, notifyTeam, broadcastOnWrite };
