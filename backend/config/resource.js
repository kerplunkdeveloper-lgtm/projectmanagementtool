// Fixed values of the Resource Management module (spec §4, §7).
const CATEGORIES = [
  "Computer Hardware", "Storage & Media", "Mobile Devices", "Computer Accessories",
  "Photography Equipment", "Cinematography Equipment", "Audio Equipment", "Lighting Equipment",
  "Software & Subscriptions", "AI Tools", "Office Furniture", "Office Supplies",
  "Repair & Maintenance", "Networking & IT Infrastructure", "Other Requirements",
];

const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const REQUEST_TYPES = [
  "New Requirement", "Replacement", "Repair", "Upgrade",
  "Additional Quantity", "Subscription Renewal", "New Subscription",
];
const UNITS = ["Nos", "Set", "Pack", "Box", "Licence", "Metre", "Service"];

const STATUSES = [
  "Submitted", "Under Review", "Additional Information Required", "Requirement Approved",
  "Costing Pending", "Awaiting Financial Approval", "Purchase Approved", "Purchase Scheduled",
  "Ordered", "Partially Delivered", "Delivered", "Acknowledged", "Closed",
  "On Hold", "Deferred", "Rejected", "Cancelled",
];

// The summary cards of My Requests (spec §5)
const SUMMARY_GROUPS = {
  awaiting: ["Submitted", "Under Review", "Additional Information Required", "On Hold", "Awaiting Financial Approval"],
  approved: ["Requirement Approved", "Costing Pending", "Purchase Approved", "Deferred"],
  scheduled: ["Purchase Scheduled"],
  ordered: ["Ordered", "Partially Delivered"],
  delivered: ["Delivered", "Acknowledged", "Closed"],
  rejected: ["Rejected"],
};

// Filters behind the All Requests screen
const WAITING = ["Submitted", "Under Review", "Additional Information Required", "On Hold"];
const CLOSED = ["Delivered", "Acknowledged", "Closed", "Rejected", "Cancelled"];

module.exports = { WAITING, CLOSED, CATEGORIES, PRIORITIES, REQUEST_TYPES, UNITS, STATUSES, SUMMARY_GROUPS };
