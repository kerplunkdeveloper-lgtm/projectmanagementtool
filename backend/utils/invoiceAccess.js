// Invoice SaaS module (slice 7): who may do what inside one invoicing account.
// The account owner (the "invoiceuser" login) can do everything. Staff are extra logins linked to the owner
// (User.invoiceOrg) with one of the roles below. Every request is checked here, so hiding buttons in the browser
// is only a convenience.
const AREAS = {
  sales: "customers, items, quotes, invoices and challans",
  money: "payments, credit notes, advances and expenses",
  time: "projects and timesheets",
  reports: "reports and GST returns",
  share: "sending and sharing documents",
  admin: "business settings and connections",
  team: "the team list",
};
const ROLES = {
  owner: { label: "Owner", sales: "rw", money: "rw", time: "rw", reports: "rw", share: "rw", admin: "rw", team: "rw", about: "Everything, including team and connections." },
  manager: { label: "Manager", sales: "rw", money: "rw", time: "rw", reports: "r", share: "rw", admin: "r", team: "", about: "Works on all documents and money. Can view settings and reports, not change them." },
  sales: { label: "Sales", sales: "rw", money: "r", time: "rw", reports: "", share: "rw", admin: "", team: "", about: "Customers, quotes, invoices, challans and timesheets. Can view payments, not record them." },
  accountant: { label: "Accountant", sales: "r", money: "rw", time: "r", reports: "r", share: "rw", admin: "", team: "", about: "Records payments, credit notes, expenses and e-invoices. Views reports and GST returns." },
  viewer: { label: "Viewer", sales: "r", money: "r", time: "r", reports: "r", share: "", admin: "", team: "", about: "Can look at everything except settings. Cannot change anything." },
};
const STAFF_ROLES = ["manager", "sales", "accountant", "viewer"];

// Maps a request (method + path inside /api/invoice) to the area it touches and the access it needs.
// Anything not listed is for the owner only.
const areaOf = (method, path) => {
  const read = method === "GET" || method === "HEAD";
  const need = read ? "r" : "rw";
  const seg = String(path || "").split("?")[0].split("/").filter(Boolean);
  const [a, , c] = seg;
  if (a === "meta" || a === "dashboard") return { area: "open", need: "r" };
  if (a === "settings") return read ? { area: "open", need: "r" } : { area: "admin", need };
  if (a === "integrations" || a === "gateway-events" || a === "reminders") return { area: "admin", need };
  if (a === "staff") return { area: "team", need };
  if (a === "reports" || a === "gst") return { area: "reports", need };
  if (["customers", "items", "quotes", "recurring", "challans"].includes(a)) {
    if (!read && ["send-message", "portal-link", "shared"].includes(c)) return { area: "share", need };
    return { area: "sales", need };
  }
  if (a === "invoices") {
    if (c === "calculate" || seg[1] === "calculate") return { area: "sales", need: "r" };
    if (["payments", "write-off", "einvoice", "eway"].includes(c)) return { area: "money", need };
    if (!read && ["send", "portal-link", "shared"].includes(c)) return { area: "share", need };
    return { area: "sales", need };
  }
  if (["payments", "credit-notes", "retainers", "expenses"].includes(a)) return { area: "money", need };
  if (["projects", "time-entries"].includes(a)) return { area: "time", need };
  return { area: "owner-only", need };
};

const levelOf = (role, area) => (ROLES[role] ? ROLES[role][area] || "" : "");
const allows = (role, area, need) => {
  if (role === "owner") return true;
  if (area === "open") return !!ROLES[role];
  if (area === "owner-only") return false;
  const have = levelOf(role, area);
  return need === "r" ? have === "r" || have === "rw" : have === "rw";
};

// What the browser needs to hide menu items and buttons
const summary = (role) => ({
  role, label: ROLES[role]?.label || role,
  levels: Object.fromEntries(Object.keys(AREAS).map((a) => [a, levelOf(role, a)])),
});

const denyMessage = (role, area, need) => {
  const what = AREAS[area] || "this";
  if (area === "owner-only") return "Only the account owner can do this";
  return `Your role (${ROLES[role]?.label || role}) cannot ${need === "r" ? "view" : "change"} ${what}. Ask the account owner.`;
};

exports.AREAS = AREAS;
exports.ROLES = ROLES;
exports.STAFF_ROLES = STAFF_ROLES;
exports.areaOf = areaOf;
exports.allows = allows;
exports.summary = summary;
exports.denyMessage = denyMessage;
