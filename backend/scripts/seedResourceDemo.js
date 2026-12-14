// DEMO data for Resource Management. Writes to the database in backend/.env.
//   node scripts/seedResourceDemo.js            shows what would happen, changes nothing
//   node scripts/seedResourceDemo.js --yes      adds the demo requests (safe to repeat)
//   node scripts/seedResourceDemo.js --remove   deletes the demo requests
// Demo rows have ids "DEMO-0001"... and names starting "[Demo]". No notifications are sent and
// the real REQ- numbering is not touched.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const User = require("../models/User");
const ResourceRequest = require("../models/ResourceRequest");

// [name, category, quantity, unit price in rupees (null = unknown), priority, status, days until needed]
const ITEMS = [
  ["MacBook Pro 14 inch", "Computer Hardware", 1, 169900, "High", "Submitted", 12],
  ["2 TB external SSD", "Storage & Media", 3, 11500, "Normal", "Under Review", 9],
  ["Wireless mouse", "Computer Accessories", 5, 1200, "Low", "Costing Pending", 20],
  ["Sony A7 IV camera body", "Photography Equipment", 1, 198000, "Urgent", "Costing Pending", 5],
  ["Wireless lapel mic kit", "Audio Equipment", 2, 18500, "High", "Submitted", 7],
  ["LED panel light", "Lighting Equipment", 4, 6500, "Normal", "On Hold", 25],
  ["Adobe Creative Cloud licence", "Software & Subscriptions", 2, 4230, "High", "Purchase Scheduled", 4],
  ["AI writing tool subscription", "AI Tools", 3, 1700, "Normal", "Rejected", 15],
  ["Ergonomic office chair", "Office Furniture", 6, 8900, "Low", "Ordered", 18],
  ["Printer paper and stationery", "Office Supplies", 10, null, "Low", "Delivered", -3],
  ["Gimbal repair", "Repair & Maintenance", 1, 3500, "Urgent", "Additional Information Required", -2],
  ["Office Wi-Fi access point", "Networking & IT Infrastructure", 2, 7800, "High", "Ordered", 6],
  ["4K monitor", "Computer Hardware", 2, 27500, "Normal", "Delivered", -10],
  ["Tripod", "Cinematography Equipment", 2, 5400, "Normal", "Cancelled", 30],
];

const APPROVED = ["Costing Pending", "Purchase Scheduled", "Ordered", "Delivered"];
const PROCUREMENT = { "Purchase Scheduled": "Scheduled", Ordered: "Ordered", Delivered: "Delivered" };

async function run() {
  const mode = process.argv.includes("--remove") ? "remove" : process.argv.includes("--yes") ? "add" : "preview";
  await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
  console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);

  if (mode === "remove") {
    const r = await ResourceRequest.deleteMany({ requestId: /^DEMO-/ });
    console.log(`Removed ${r.deletedCount} demo request(s).`);
    return;
  }

  const users = await User.find({ accountStatus: "active", employmentStatus: { $ne: "relieved" } })
    .select("name department designation location").sort({ _id: 1 }).lean();
  const PER_USER = 2;
  const total = users.length * PER_USER;
  if (!users.length) throw new Error("No active users to raise demo requests for");
  if (mode === "preview") {
    console.log(`Would add ${total} demo requests, ${PER_USER} each for ${users.length} users: ${users.map((u) => u.name).join(", ")}`);
    console.log("Nothing was changed. Run again with --yes to add them.");
    return;
  }

  let added = 0;
  for (let i = 0; i < total; i++) {
    const [name, category, quantity, price, priority, status, baseDays] = ITEMS[i % ITEMS.length];
    const user = users[Math.floor(i / PER_USER)];
    // Spread over the coming months and the past fortnight, so the monthly table and dates vary
    const days = baseDays < 0 ? baseDays : baseDays + (i % 6) * 30;
    const raised = new Date(Date.now() - (i % 14) * 86400000);
    const fixed = price !== null && (PROCUREMENT[status] || (status === "Costing Pending" && i % 2 === 0));
    const requestId = `DEMO-${String(i + 1).padStart(4, "0")}`;
    if (await ResourceRequest.exists({ requestId })) continue;
    const approved = APPROVED.includes(status);
    await new ResourceRequest({
      createdAt: raised,
      updatedAt: raised,
      requestId,
      requester: user._id,
      requesterName: user.name,
      department: user.department || "",
      designation: user.designation || "",
      location: user.location || "",
      category,
      name: `[Demo] ${name}`,
      quantity,
      approvedQuantity: approved ? quantity : null,
      requiredBy: new Date(Date.now() + days * 86400000),
      priority,
      justification: "Demo record for previewing the screens.",
      estimatedUnitPrice: price === null ? null : price * 100,
      estimatedTotal: price === null ? null : price * 100 * quantity,
      status,
      approvalStatus: approved ? "Requirement Approved" : status === "Rejected" ? "Rejected" : status === "Cancelled" ? "Cancelled" : "Pending Manager Review",
      procurementStatus: PROCUREMENT[status] || "Not Started",
      expectedDeliveryDate: fixed ? new Date(Date.now() + days * 86400000) : null,
      rejectionReason: status === "Rejected" ? "Demo: an existing licence can be shared" : "",
      history: [{ byName: user.name, action: "Demo data added", from: "", to: status, at: raised }],
    }).save({ timestamps: false }); // keeps the back-dated entry date
    added++;
  }
  console.log(`Added ${added} demo request(s). Remove them with --remove.`);
}

run()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
