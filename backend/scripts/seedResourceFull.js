// FULL DEMO data for the Assets Request module, to show every screen working end to end.
// It writes to the database in backend/.env, so run it only where demo rows are acceptable.
//   node scripts/seedResourceFull.js            preview, changes nothing
//   node scripts/seedResourceFull.js --yes      adds demo requests, assets, subscriptions, vendors, stock, budgets
//   node scripts/seedResourceFull.js --remove   deletes exactly the rows this script added
// Every row is tagged: ids start DEMO-F / DEMO-AST, names start "[Demo]". No notifications are sent,
// the real REQ- numbering is untouched, and nothing here is a payment record of a real transaction.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const User = require("../models/User");
const Request = require("../models/ResourceRequest");
const Asset = require("../models/ResourceAsset");
const Subscription = require("../models/ResourceSubscription");
const Vendor = require("../models/ResourceVendor");
const Stock = require("../models/ResourceStock");
const Setting = require("../models/ResourceSetting");

const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY);
const ahead = (d) => new Date(Date.now() + d * DAY);
const P = (rupees) => Math.round(rupees * 100);

const VENDORS = [
  ["Croma Business", "Ravi Shankar", "9840011111", "Computer Hardware", "Net 15"],
  ["Vijay Sales", "Meena Iyer", "9840022222", "Photography Equipment", "Advance"],
  ["Amazon Business", "Support Desk", "1800000000", "Office Supplies", "Card / Net 30"],
  ["Sound Wave Audio", "Kamal", "9840033333", "Audio Equipment", "50% advance"],
  ["Adobe India", "Billing", "1800000001", "Software & Subscriptions", "Annual prepaid"],
  ["Urban Ladder Pro", "Divya", "9840044444", "Office Furniture", "Net 30"],
];

// name, category, qty, unit price (Rs), priority, stage, type, days since raised, vendor, days until needed
const ITEMS = [
  ["MacBook Pro 14 inch", "Computer Hardware", 1, 169900, "High", "submitted", "New Requirement", 1, "Croma Business", 14],
  ["Wireless lapel mic kit", "Audio Equipment", 2, 18500, "Urgent", "submitted", "New Requirement", 0, "Sound Wave Audio", 6],
  ["2 TB external SSD", "Storage & Media", 3, 11500, "Normal", "review", "Additional Quantity", 3, "Croma Business", 10],
  ["Gimbal repair", "Repair & Maintenance", 1, 3500, "Urgent", "info", "Repair", 4, "Vijay Sales", 4],
  ["Wireless mouse", "Computer Accessories", 5, 1200, "Low", "costing", "New Requirement", 6, "Amazon Business", 20],
  ["Sony A7 IV camera body", "Photography Equipment", 1, 198000, "Urgent", "awaitingFinance", "Replacement", 7, "Vijay Sales", 8],
  ["LED panel light", "Lighting Equipment", 4, 6500, "Normal", "purchaseApproved", "New Requirement", 9, "Vijay Sales", 15],
  ["Ergonomic office chair", "Office Furniture", 6, 8900, "Low", "scheduled", "Additional Quantity", 11, "Urban Ladder Pro", 18],
  ["Office Wi-Fi access point", "Networking & IT Infrastructure", 2, 7800, "High", "ordered", "Upgrade", 13, "Croma Business", 5],
  ["Wireless mic receiver", "Audio Equipment", 4, 9200, "High", "late", "Replacement", 25, "Sound Wave Audio", -3],
  ["4K monitor", "Computer Hardware", 4, 27500, "Normal", "partial", "New Requirement", 20, "Croma Business", 4],
  ["Prime lens 50mm", "Photography Equipment", 2, 42000, "Normal", "delivered", "New Requirement", 18, "Vijay Sales", -2],
  ["Standing desk", "Office Furniture", 3, 21000, "Low", "acknowledged", "New Requirement", 30, "Urban Ladder Pro", -12],
  ["Laptop for new editor", "Computer Hardware", 1, 82000, "High", "closed", "New Requirement", 45, "Croma Business", -30],
  ["Printer paper and stationery", "Office Supplies", 10, 650, "Low", "closed", "New Requirement", 40, "Amazon Business", -25],
  ["Adobe Creative Cloud licence", "Software & Subscriptions", 2, 4230, "High", "scheduled", "New Subscription", 8, "Adobe India", 4],
  ["AI writing tool subscription", "AI Tools", 3, 1700, "Normal", "rejected", "New Subscription", 12, "Amazon Business", 15],
  ["Studio backdrop stand", "Cinematography Equipment", 2, 5400, "Normal", "onHold", "New Requirement", 14, "Vijay Sales", 25],
  ["Drone for site shoots", "Cinematography Equipment", 1, 96000, "Normal", "deferred", "New Requirement", 16, "Vijay Sales", 40],
  ["Tripod", "Cinematography Equipment", 2, 5400, "Normal", "cancelled", "New Requirement", 22, "Vijay Sales", 30],
];

const ASSETS = [
  // name, category, brand, model, value (Rs), months owned, warranty months left, status, condition, assigned (index in users), repair
  ["MacBook Air M2", "Computer Hardware", "Apple", "A2681", 114900, 10, 2, "Assigned", "Good", 0, null],
  ["Dell 27 inch monitor", "Computer Hardware", "Dell", "U2723QE", 48000, 14, 10, "Assigned", "Good", 1, null],
  ["Canon R6 camera", "Photography Equipment", "Canon", "EOS R6", 215000, 20, 4, "Assigned", "Fair", 1, null],
  ["Sennheiser wireless mic", "Audio Equipment", "Sennheiser", "EW 112P", 56000, 8, 16, "Available", "Good", null, null],
  ["Godox LED light", "Lighting Equipment", "Godox", "SL60W", 9500, 22, -2, "Under Repair", "Poor", null, ["Lamp flickers and turns off", "Shoot delayed", "High", "Godox service centre", 2500]],
  ["Epson laser printer", "Office Supplies", "Epson", "L3250", 16500, 30, -6, "In Storage", "Fair", null, null],
  ["iPad Pro 11", "Mobile Devices", "Apple", "A2761", 89900, 6, 18, "Assigned", "New", 0, null],
  ["Ergonomic chair", "Office Furniture", "Featherlite", "Ergo-X", 8900, 12, 24, "Assigned", "Good", 0, null],
];

const SUBS = [
  ["Adobe Creative Cloud", "Adobe", "Teams", "Annual", 4230 * 12, 3, 20, true],
  ["Canva Pro", "Canva", "Pro", "Monthly", 4999, 5, 4, true],
  ["ChatGPT Team", "OpenAI", "Team", "Monthly", 6200, 3, 2, true],
  ["Google Workspace", "Google", "Business Standard", "Monthly", 11800, 10, 9, true],
  ["Figma Professional", "Figma", "Pro", "Monthly", 3600, 2, 12, false],
  ["Frame.io", "Adobe", "Team", "Annual", 36000, 5, 45, false],
];

const STOCK = [
  ["[Demo] A4 printer paper", "Pack", "Head Office", 14, 5],
  ["[Demo] AA batteries", "Pack", "Head Office", 2, 6],
  ["[Demo] HDMI cables", "Nos", "Studio", 9, 4],
  ["[Demo] Gaffer tape", "Nos", "Studio", 1, 3],
  ["[Demo] Whiteboard markers", "Box", "Head Office", 8, 3],
];

function build(item, i, users, admin) {
  const [name, category, quantity, price, priority, stage, requestType, raisedDays, vendor, dueDays] = item;
  const user = users[i % users.length];
  const raised = ago(raisedDays);
  const unit = P(price);
  const total = unit * quantity;
  const at = (d) => ago(raisedDays - d); // d days after raising
  const who = (n) => n;
  const history = [{ by: user._id, byName: user.name, action: "Request submitted", from: "", to: "Submitted", at: raised }];
  const approvals = [];
  const doc = {
    requestId: `DEMO-F${String(i + 1).padStart(3, "0")}`,
    requester: user._id, requesterName: user.name, department: user.department || "", designation: user.designation || "", location: user.location || "",
    category, name: `[Demo] ${name}`, quantity, requiredBy: ahead(dueDays), priority, requestType,
    specifications: "Demo record for previewing the screens.", justification: "Needed for upcoming client work (demo data).",
    estimatedUnitPrice: unit, estimatedTotal: total, status: "Submitted", approvalStatus: "Pending Manager Review",
    procurementStatus: "Not Started", paymentStatus: "Not Applicable", createdAt: raised, updatedAt: raised,
  };
  const step = (action, from, to, d, remarks) => history.push({ by: admin._id, byName: admin.name, action, from, to, remarks, at: at(d) });
  const set = (o) => Object.assign(doc, o);
  const stages = ["submitted", "review", "info", "costing", "awaitingFinance", "purchaseApproved", "scheduled", "ordered", "late", "partial", "delivered", "acknowledged", "closed"];
  const reach = (s) => stages.indexOf(stage) >= stages.indexOf(s) && stages.includes(stage);

  if (stage === "review" || reach("costing")) { set({ status: "Under Review" }); step("Review started", "Submitted", "Under Review", 0.5); }
  if (stage === "info") { set({ status: "Additional Information Required" }); step("Asked for more information", "Under Review", "Additional Information Required", 1, "Please share the model you need."); }
  const vendorRow = { vendorName: vendor, contact: "Sales desk", product: name, unitPrice: unit, quantity, tax: Math.round(total * 0.18), deliveryCharges: 0, discount: 0, total: Math.round(total * 1.18), deliveryDate: ahead(Math.max(dueDays - 2, 2)), warranty: "1 year", paymentTerms: "Net 15", addedBy: admin._id, addedByName: admin.name, at: at(2) };
  if (reach("costing")) {
    set({ status: "Costing Pending", approvalStatus: "Requirement Approved", approvedQuantity: quantity });
    approvals.push({ stage: "Manager", decision: "Approved", by: admin._id, byName: admin.name, remarks: "Needed for work.", quantity, at: at(1) });
    step("Requirement approved", "Under Review", "Costing Pending", 1);
  }
  if (reach("awaitingFinance")) {
    set({ status: "Awaiting Financial Approval", approvalStatus: "Awaiting Financial Approval", quotations: [vendorRow, { ...vendorRow, vendorName: "Amazon Business", unitPrice: Math.round(unit * 1.06), total: Math.round(total * 1.25), warranty: "6 months", at: at(2.5) }] });
    step("Sent for financial approval", "Costing Pending", "Awaiting Financial Approval", 3);
  }
  if (reach("purchaseApproved")) {
    set({ status: "Purchase Approved", approvalStatus: "Purchase Approved", approvedCost: vendorRow.total, expectedDeliveryDate: vendorRow.deliveryDate, expectedPaymentDate: ahead(10), vendorName: vendor, costedBy: admin._id });
    approvals.push({ stage: "Finance", decision: "Approved", by: admin._id, byName: admin.name, remarks: "Within budget.", at: at(4) });
    step("Purchase approved", "Awaiting Financial Approval", "Purchase Approved", 4);
  }
  if (reach("scheduled")) {
    set({ status: "Purchase Scheduled", procurementStatus: "Scheduled", plannedPurchaseDate: ahead(2), procurementOwner: admin.name });
    step("Purchase scheduled", "Purchase Approved", "Purchase Scheduled", 5);
  }
  if (reach("ordered")) {
    set({ status: "Ordered", procurementStatus: "Ordered", orderDate: at(6), orderRef: `PO-${1000 + i}`, orderAmount: vendorRow.total, trackingRef: `TRK${50000 + i}`, paymentStatus: "Unpaid" });
    step("Order placed", "Purchase Scheduled", "Ordered", 6, `${vendor}: Rs ${vendorRow.total / 100}`);
  }
  if (stage === "late") set({ expectedDeliveryDate: ago(3) });
  const paid = (share, d, mode) => ({ amount: Math.round(vendorRow.total * share), date: at(d), mode, reference: `UTR${700000 + i}`, byName: admin.name });
  if (stage === "ordered") set({ payments: [paid(0.5, 7, "Bank transfer")], paymentStatus: "Partially Paid" });
  if (stage === "late") set({ payments: [paid(0.3, 8, "UPI")], paymentStatus: "Partially Paid", expectedPaymentDate: ago(2) });
  if (reach("partial") && stage !== "delivered" && !reach("delivered")) {
    set({ status: "Partially Delivered", procurementStatus: "Partially Delivered", deliveries: [{ date: at(12), quantity: Math.max(1, Math.floor(quantity / 2)), condition: "Good", receivedBy: user.name, byName: admin.name }], payments: [paid(0.5, 9, "Bank transfer")], paymentStatus: "Partially Paid" });
    step("Partial delivery", "Ordered", "Partially Delivered", 12);
  }
  if (reach("delivered")) {
    set({
      status: "Delivered", procurementStatus: "Delivered", deliveries: [{ date: at(12), quantity, condition: "Good", serialNumbers: `SN${i}A, SN${i}B`, warranty: "1 year", receivedBy: user.name, byName: admin.name }],
      invoiceNumber: `INV-${2000 + i}`, invoiceAmount: vendorRow.total, payments: [paid(0.5, 9, "Bank transfer"), paid(0.5, 13, "Bank transfer")], paymentStatus: "Paid",
    });
    step("Delivery recorded", "Ordered", "Delivered", 12);
    if (stage === "delivered") set({ payments: [paid(0.5, 9, "Bank transfer")], paymentStatus: "Partially Paid" });
  }
  if (reach("acknowledged")) { set({ status: "Acknowledged", acknowledgement: { specsOk: true, comments: "All good", at: at(14) }, invoiceVerified: { at: at(15), byName: admin.name } }); step("Receipt acknowledged", "Delivered", "Acknowledged", 14); }
  if (reach("closed")) { set({ status: "Closed" }); step("Request closed", "Acknowledged", "Closed", 16); }

  if (stage === "rejected") { set({ status: "Rejected", approvalStatus: "Rejected", rejectionReason: "An existing licence can be shared." }); step("Rejected", "Under Review", "Rejected", 1, "An existing licence can be shared."); }
  if (stage === "onHold") { set({ status: "On Hold" }); step("Put on hold", "Under Review", "On Hold", 1, "Waiting for the studio plan."); }
  if (stage === "deferred") { set({ status: "Deferred", approvalStatus: "Requirement Approved", approvedQuantity: quantity, estimatedTotal: total, expectedDeliveryDate: ahead(60) }); step("Deferred to next quarter", "Costing Pending", "Deferred", 2, "Budget is tight this month."); }
  if (stage === "cancelled") { set({ status: "Cancelled", approvalStatus: "Cancelled" }); step("Cancelled by requester", "Submitted", "Cancelled", 1); }
  void who;
  doc.approvals = approvals;
  doc.history = history;
  return doc;
}

async function run() {
  const mode = process.argv.includes("--remove") ? "remove" : process.argv.includes("--yes") ? "add" : "preview";
  await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
  console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);

  if (mode === "remove") {
    const r = await Request.deleteMany({ requestId: /^DEMO-F/ });
    const a = await Asset.deleteMany({ assetId: /^DEMO-AST/ });
    const s = await Subscription.deleteMany({ name: /^\[Demo\]/ });
    const v = await Vendor.deleteMany({ nameKey: /^demo-/ });
    const k = await Stock.deleteMany({ name: /^\[Demo\]/ });
    await Setting.updateOne({ key: "global" }, { $pull: { budgets: { userName: "[Demo]" } } });
    console.log(`Removed ${r.deletedCount} requests, ${a.deletedCount} assets, ${s.deletedCount} subscriptions, ${v.deletedCount} vendors, ${k.deletedCount} stock items and the demo budgets.`);
    return;
  }

  const users = await User.find({ accountStatus: "active", employmentStatus: { $ne: "relieved" } }).select("name role department designation location").sort({ _id: 1 }).lean();
  if (!users.length) throw new Error("No active users");
  const admin = users.find((u) => u.role === "admin") || users[0];
  const requesters = users.filter((u) => u.role !== "admin");
  const people = requesters.length ? requesters : users;
  if (mode === "preview") {
    console.log(`Would add ${ITEMS.length} requests (every stage), ${ASSETS.length} assets, ${SUBS.length} subscriptions, ${VENDORS.length} vendors, ${STOCK.length} stock items and budgets for the departments of: ${people.map((u) => u.name).join(", ")}.`);
    console.log("Nothing was changed. Run again with --yes to add them.");
    return;
  }

  let n = 0;
  for (let i = 0; i < ITEMS.length; i++) {
    const d = build(ITEMS[i], i, people, admin);
    if (await Request.exists({ requestId: d.requestId })) continue;
    await new Request(d).save({ timestamps: false });
    n++;
  }
  let assets = 0;
  for (let i = 0; i < ASSETS.length; i++) {
    const [name, category, brand, model, value, months, warranty, status, condition, who, repair] = ASSETS[i];
    const assetId = `DEMO-AST-${String(i + 1).padStart(3, "0")}`;
    if (await Asset.exists({ assetId })) continue;
    const holder = who === null ? null : people[who % people.length];
    await new Asset({
      assetId, name: `[Demo] ${name}`, category, brand, model, serialNumber: `DEMOSN${1000 + i}`, purchaseDate: ago(months * 30), purchaseValue: P(value),
      vendor: VENDORS[i % VENDORS.length][0], invoiceRef: `INV-D${i}`, warrantyExpiry: ahead(warranty * 30), location: holder?.location || "Head Office", department: holder?.department || "",
      assignedTo: holder?._id || null, assignedName: holder?.name || "", allocationDate: holder ? ago(months * 30 - 3) : undefined, condition, status,
      lastVerifiedAt: i % 2 ? ago(40) : undefined, lastVerifiedBy: i % 2 ? admin.name : undefined,
      history: [{ action: "Registered", byName: admin.name, remarks: "Demo data", at: ago(months * 30) }, ...(holder ? [{ action: "Allocated", byName: admin.name, remarks: `To ${holder.name}`, at: ago(months * 30 - 3) }] : [])],
      repairs: repair ? [{ issue: repair[0], impact: repair[1], priority: repair[2], reportedByName: admin.name, reportedAt: ago(5), provider: repair[3], estimatedCost: P(repair[4]), expectedDate: ahead(4) }] : [],
    }).save();
    assets++;
  }
  let subs = 0;
  for (const [name, provider, plan, cycle, amount, licences, renewIn, autoRenew] of SUBS) {
    if (await Subscription.exists({ name: `[Demo] ${name}` })) continue;
    await new Subscription({
      name: `[Demo] ${name}`, provider, plan, cycle, amount: P(amount), licences, department: people[0].department || "", assignedName: admin.name, assignedTo: admin._id,
      startDate: ago(200), nextRenewal: ahead(renewIn), billingDay: ahead(renewIn).getDate(), autoRenew, paymentOwner: admin._id, paymentOwnerName: admin.name, status: "Active",
      payments: [{ amount: P(amount), date: ago(cycle === "Monthly" ? 28 : 330), dueDate: ago(cycle === "Monthly" ? 30 : 335), reference: "Demo", byName: admin.name }],
    }).save();
    subs++;
  }
  let vendors = 0;
  for (const [name, contact, phone, category, terms] of VENDORS) {
    const nameKey = `demo-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    if (await Vendor.exists({ nameKey })) continue;
    await new Vendor({ name: `[Demo] ${name}`, nameKey, contactPerson: contact, phone, email: `${nameKey}@example.com`, category, paymentTerms: terms, gst: "33AAAAA0000A1Z5", remarks: "Demo vendor" }).save();
    vendors++;
  }
  let stock = 0;
  for (const [name, unit, location, quantity, minimum] of STOCK) {
    if (await Stock.exists({ name })) continue;
    await new Stock({ name, unit, location, quantity, minimum, history: [{ change: quantity, note: "Opening stock (demo)", byName: admin.name }] }).save();
    stock++;
  }
  // Budgets: one monthly budget per department that has people, so Fund Planning shows used / left
  const depts = [...new Set(people.map((u) => u.department).filter(Boolean))];
  const setting = (await Setting.findOne({ key: "global" })) || new Setting({ key: "global" });
  const month = new Date().toISOString().slice(0, 7);
  let budgets = 0;
  depts.forEach((department, i) => {
    if ((setting.budgets || []).some((b) => b.userName === "[Demo]" && b.department === department)) return;
    setting.budgets.push({ department, location: "", user: null, userName: "[Demo]", period: "Monthly", amount: [150000, 90000, 60000, 120000][i % 4], from: month, to: "" });
    budgets++;
  });
  if (budgets) await setting.save();

  console.log(`Added ${n} requests, ${assets} assets, ${subs} subscriptions, ${vendors} vendors, ${stock} stock items, ${budgets} budgets.`);
  console.log("Remove everything again with: node scripts/seedResourceFull.js --remove");
}

run()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
