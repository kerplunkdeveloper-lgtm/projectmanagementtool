// Helpers for the lead remarks history (see LeadRemarks.jsx)

export const toDate = (d) => {
  const dt = d ? new Date(d) : null;
  return dt && !Number.isNaN(dt.getTime()) ? dt : null;
};

// "07 Dec 2026, 3:45 PM"
export const formatDateTime = (d) => {
  const dt = toDate(d);
  if (!dt) return "";
  const date = dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const time = dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${date}, ${time}`;
};

// Remarks on a lead; older leads only have `notes` (counts as one)
export const remarkCount = (lead) => Number(lead?.remarksCount) || (lead?.notes ? 1 : 0);
