// Sends automatic payment reminders. Checks every 30 minutes; each account only sends after its chosen hour (Indian time)
// and every reminder is claimed in the database first, so none goes out twice, even with several servers.
const mongoose = require("mongoose");

const HALF_HOUR = 30 * 60 * 1000;
let busy = false;

const tick = async () => {
  if (busy || mongoose.connection.readyState !== 1) return;
  busy = true;
  try {
    const t = await require("../controllers/invoiceReminderController").runAll();
    if (t.sent || t.failed) console.log(`[Invoice reminders] ${t.accounts} account(s): ${t.sent} sent, ${t.failed} failed, ${t.skipped} skipped`);
  } catch (e) {
    console.error("[Invoice reminders] check failed:", e.message);
  } finally {
    busy = false;
  }
};

exports.tick = tick;
exports.start = () => {
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, HALF_HOUR).unref();
};
