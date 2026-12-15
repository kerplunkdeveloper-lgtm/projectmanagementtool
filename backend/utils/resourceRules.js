// Pure rules of the Resource Management module: who may see or act on a request, and which
// status each action leads to. No database access here, so it is testable offline.
const idOf = (v) => (v ? String(v._id || v) : "");
const norm = (v) => String(v || "").trim().toLowerCase();
const roleOf = (u) => norm(u?.role).replace(/[\s_]+/g, "");

const isAdmin = (u) => roleOf(u) === "admin";
const isOps = (u) => roleOf(u) === "operationmanager";

// HR and Finance / Accounts follow every request in the company. Viewing only: it gives no approval right.
// Anchored so that roles such as "Key Account Manager" do not count as Accounts.
const isHr = (u) => roleOf(u) === "humanresource" || /^(hr|human resources?)\b/.test(norm(u?.department));
const isFinance = (u) => /^(finance|accounts?|accounting)( (department|team|& finance|and finance))?$/.test(norm(u?.department));
const seesAll = (u) => isAdmin(u) || isOps(u) || isHr(u) || isFinance(u);

// Finance approvers are named in settings; admins (Managing Partner) always may, without a limit
const approverRow = (settings, user) => (settings?.financeApprovers || []).find((a) => idOf(a.user) === idOf(user));
const seesEverything = (settings, user) => seesAll(user) || !!approverRow(settings, user);

const FINANCE_FROM = ["Awaiting Financial Approval", "Deferred"];
const FINANCE_ACTIONS = {
  approve: { from: FINANCE_FROM, to: "Purchase Approved", decision: "Purchase approved", approvalStatus: "Purchase Approved" },
  reject: { from: FINANCE_FROM, to: "Rejected", decision: "Purchase rejected", approvalStatus: "Rejected", needsRemarks: true },
  revise: { from: FINANCE_FROM, to: "Costing Pending", decision: "Revised quotation requested", approvalStatus: "Requirement Approved", needsRemarks: true },
  defer: { from: ["Awaiting Financial Approval"], to: "Deferred", decision: "Purchase deferred", approvalStatus: "Deferred", needsRemarks: true },
};

const canDecideSpend = (settings, user, doc) => {
  if (idOf(doc.requester) === idOf(user) && !settings?.allowSelfApproval) return false;
  if (isAdmin(user)) return true;
  const row = approverRow(settings, user);
  return !!row && (row.limit === null || row.limit === undefined || row.limit >= doc.estimatedTotal);
};

// The manager of a department: an exact location mapping beats the "all locations" one
const managerFor = (settings, department, location) => {
  const rows = (settings?.departmentManagers || []).filter((r) => norm(r.department) === norm(department));
  const row = rows.find((r) => r.location && norm(r.location) === norm(location)) || rows.find((r) => !r.location);
  return row ? idOf(row.manager) : "";
};

// Mongo conditions for the requests this person manages (empty when they manage none)
const managedConditions = (settings, userId) => {
  const exact = (v) => new RegExp(`^\\s*${String(v).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i");
  return (settings?.departmentManagers || [])
    .filter((r) => idOf(r.manager) === idOf(userId))
    .map((r) => {
      if (r.location) return { department: exact(r.department), location: exact(r.location) };
      // Locations of this department that someone else is specifically mapped to are not ours
      const taken = settings.departmentManagers
        .filter((o) => o.location && norm(o.department) === norm(r.department) && idOf(o.manager) !== idOf(userId))
        .map((o) => exact(o.location));
      return { department: exact(r.department), ...(taken.length ? { location: { $nin: taken } } : {}) };
    });
};

const isManagerOf = (settings, user, doc) => managerFor(settings, doc.department, doc.location) === idOf(user);

const canView = (settings, user, doc) =>
  seesEverything(settings, user) || idOf(doc.requester) === idOf(user) || isManagerOf(settings, user, doc);

// Department review: the mapped manager, or an admin. Never your own request unless settings allow it.
const canReview = (settings, user, doc) => {
  if (idOf(doc.requester) === idOf(user) && !settings?.allowSelfApproval) return false;
  return isAdmin(user) || isManagerOf(settings, user, doc);
};

const REVIEWABLE = ["Submitted", "Under Review", "On Hold"];
const REVIEW_ACTIONS = {
  start: { from: ["Submitted"], to: "Under Review", decision: "Review started" },
  approve: { from: REVIEWABLE, to: "Costing Pending", decision: "Requirement approved", approvalStatus: "Requirement Approved" },
  reject: { from: [...REVIEWABLE, "Additional Information Required"], to: "Rejected", decision: "Rejected", approvalStatus: "Rejected", needsRemarks: true },
  info: { from: REVIEWABLE, to: "Additional Information Required", decision: "Information requested", needsRemarks: true },
  hold: { from: ["Submitted", "Under Review", "Additional Information Required"], to: "On Hold", decision: "Placed on hold", needsRemarks: true },
  alternative: { from: REVIEWABLE, to: "Additional Information Required", decision: "Alternative suggested", needsRemarks: true },
};

// Company money: management, the finance approvers and Accounts
const canSeeFunds = (settings, user) => isAdmin(user) || isFinance(user) || !!approverRow(settings, user);

// Which purchase steps this person may take now. Admin does procurement; Finance / Accounts records money.
const procurementActions = (user, doc) => {
  const admin = isAdmin(user);
  const approved = doc.approvedCost !== null && doc.approvedCost !== undefined && !["Rejected", "Cancelled"].includes(doc.status);
  return {
    schedule: admin && ["Purchase Approved", "Purchase Scheduled"].includes(doc.status),
    order: admin && ["Purchase Approved", "Purchase Scheduled"].includes(doc.status),
    estimate: admin && (doc.approvedCost === null || doc.approvedCost === undefined) && ["Submitted", "Under Review", "Additional Information Required", "Requirement Approved", "Costing Pending", "Awaiting Financial Approval", "On Hold", "Deferred"].includes(doc.status),
    deliveryDate: admin && ["Purchase Approved", "Purchase Scheduled", "Ordered", "Partially Delivered"].includes(doc.status),
    deliver: admin && ["Ordered", "Partially Delivered"].includes(doc.status),
    pay: approved && (admin || isFinance(user)),
    acknowledge: idOf(doc.requester) === idOf(user) && doc.status === "Delivered",
    close: admin && doc.status === "Acknowledged",
  };
};

// Cancellation is allowed until procurement begins (spec §5)
const canCancel = (user, doc) =>
  (idOf(doc.requester) === idOf(user) || isAdmin(user)) &&
  doc.procurementStatus === "Not Started" &&
  !(doc.payments || []).length &&
  !["Rejected", "Cancelled", "Closed"].includes(doc.status);

// The requester may correct a request until a decision is made on it
const EDITABLE = ["Submitted", "Additional Information Required"];
const canEdit = (user, doc) => idOf(doc.requester) === idOf(user) && EDITABLE.includes(doc.status);
// Deleting is only for a request nobody has acted on; anything later is cancelled, keeping its history
const canDelete = (user, doc) => idOf(doc.requester) === idOf(user) && doc.status === "Submitted";

// What happens next to a request, and whether this person is the one who has to do it.
// The status itself is never picked by hand: each step's own button moves it on.
const nextStep = (settings, user, doc) => {
  const admin = isAdmin(user);
  const mine = (label) => ({ label, mine: true });
  const wait = (label) => ({ label, mine: false });
  switch (doc.status) {
    case "Submitted": case "Under Review": case "On Hold":
      return canReview(settings, user, doc) ? mine("Review request") : wait("Waiting for manager");
    case "Additional Information Required":
      return idOf(doc.requester) === idOf(user) ? mine("Reply to the question") : wait("Waiting for requester");
    case "Costing Pending": return admin ? mine("Add quotation") : wait("Waiting for price");
    case "Awaiting Financial Approval": case "Deferred":
      return canDecideSpend(settings, user, doc) ? mine("Approve spending") : wait("Waiting for spending approval");
    case "Purchase Approved": return admin ? mine("Schedule or place order") : wait("Waiting for purchase");
    case "Purchase Scheduled": return admin ? mine("Place order") : wait("Waiting for order");
    case "Ordered": case "Partially Delivered": return admin ? mine("Record delivery") : wait("Waiting for delivery");
    case "Delivered": return idOf(doc.requester) === idOf(user) ? mine("Confirm you received it") : wait("Waiting for the employee to confirm");
    case "Acknowledged": return admin ? mine("Close request") : wait("Ready to close");
    default: return null;
  }
};

// Rupees typed by a person -> integer paise, or null when left blank
const toPaise = (v) => {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) return NaN;
  return Math.round(n * 100);
};

module.exports = { nextStep, idOf, norm, isAdmin, isOps, isHr, isFinance, seesAll, managerFor, managedConditions, isManagerOf, canView, canReview, canCancel, canSeeFunds, procurementActions, canEdit, canDelete, REVIEW_ACTIONS, FINANCE_ACTIONS, canDecideSpend, seesEverything, toPaise };
