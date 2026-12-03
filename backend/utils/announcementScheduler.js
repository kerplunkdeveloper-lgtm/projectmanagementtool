const { dispatchDueAnnouncements } = require("../controllers/announcementController");

// Delivers scheduled announcements when their time arrives
function startAnnouncementScheduler(app) {
  const tick = () =>
    dispatchDueAnnouncements(app.get("io")).catch((err) =>
      console.error("[announcementScheduler]", err.message),
    );
  setTimeout(tick, 5000); // catch up on anything that came due while the server was down
  return setInterval(tick, 15 * 1000);
}

module.exports = { startAnnouncementScheduler };
