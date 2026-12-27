export const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value || 0);

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";

// month is "2026-07"
export const formatMonth = (month, style = "short") =>
  new Date(`${month}-15T00:00:00Z`).toLocaleDateString("en-IN", {
    month: style,
    year: style === "long" ? "numeric" : undefined,
    timeZone: "UTC",
  });

export const formatUptime = (seconds) => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days && `${days}d`, (days || hours) && `${hours}h`, `${minutes}m`].filter(Boolean).join(" ");
};

export const ROLES = {
  admin: "Admin",
  operationmanager: "Operation manager",
  humanresource: "HR",
  socialmediamanager: "Social media manager",
  team: "Team member",
};

export const userState = (user) => {
  if (user.employmentStatus === "relieved") return "Relieved";
  return user.accountStatus === "inactive" ? "Inactive" : "Active";
};

// Spreadsheet apps run a cell that starts like a formula, and company names come from a public form
const safeCell = (value) => {
  const text = String(value ?? "");
  const formula = /^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-]?[\d\s()-]+$/.test(text));
  return `"${(formula ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const downloadCsv = (filename, rows) => {
  const content = "\ufeff" + rows.map((row) => row.map(safeCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
