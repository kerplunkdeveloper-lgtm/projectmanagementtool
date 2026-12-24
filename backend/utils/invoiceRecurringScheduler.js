// Creates the invoices that recurring profiles have become due for. Checks every hour (and shortly after start-up).
// Safe to run on more than one server: each run is claimed in the database before it is created.
const mongoose = require("mongoose");

const HOUR = 60 * 60 * 1000;
let busy = false;

const tick = async () => {
  if (busy || mongoose.connection.readyState !== 1) return;
  busy = true;
  try {
    const { runDue } = require("../controllers/invoiceDocsController");
    const s = await runDue();
    if (s.profiles) console.log(`[Invoice recurring] ${s.profiles} profile(s) due, ${s.created} invoice(s) created, ${s.failed} failed`);
  } catch (e) {
    console.error("[Invoice recurring] check failed:", e.message);
  } finally {
    busy = false;
  }
};

exports.tick = tick;
exports.start = () => {
  setTimeout(tick, 30 * 1000).unref();
  setInterval(tick, HOUR).unref();
};
