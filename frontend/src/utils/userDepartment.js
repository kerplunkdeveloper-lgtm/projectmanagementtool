// Full Stack Developer department (admins / operation managers are never matched)
export const isFullStackDeveloper = (user) => {
  if (!user) return false;
  const role = (user.role || "").toLowerCase().replace(/[\s_]+/g, "");
  if (role === "admin" || role === "operationmanager") return false;
  const dept = (user.department || user.profile?.department || "").toLowerCase();
  const desig = (user.designation || "").toLowerCase();
  return [dept, desig].some((v) => /full[\s_-]*stack/.test(v));
};

// Mobile Developer department (admins / operation managers are never matched)
export const isMobileDeveloper = (user) => {
  if (!user) return false;
  const role = (user.role || "").toLowerCase().replace(/[\s_]+/g, "");
  if (role === "admin" || role === "operationmanager") return false;
  const dept = (user.department || user.profile?.department || "").toLowerCase();
  const desig = (user.designation || "").toLowerCase();
  return [dept, desig].some((v) => v.includes("mobile"));
};
