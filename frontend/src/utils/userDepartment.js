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

// Cinematographer / video / camera department (read-only access to the Shoot Calendar)
export const isCinematographerUser = (user) => {
  if (!user) return false;
  const role = (user.role?.name || user.role || "").toString().toLowerCase().replace(/[\s_]+/g, "");
  if (role === "admin" || role === "operationmanager") return false;
  const dept = (user.department || user.profile?.department || "").toLowerCase();
  const desig = (user.designation || "").toLowerCase();
  return [dept, desig].some((v) => /cinema|video|camera|shoot/.test(v));
};

// Only Graphic Designers and Cinematographers have the "In Review" task stage.
// Keep in step with backend/utils/reviewStage.js.
export const hasReviewStage = (person) => {
  if (!person) return false;
  return [
    person.role?.name || person.role,
    person.department || person.profile?.department,
    person.designation,
  ].some((v) => /graphic|^designer$|cinema|video|camera|shoot/.test(String(v || "").toLowerCase().trim()));
};

// SEO workspace: admins, operation managers and the SEO department
export const canAccessSeo = (user) => {
  if (!user) return false;
  const role = (user.role?.name || user.role || "").toString().toLowerCase().replace(/[\s_]+/g, "");
  if (role === "admin" || role === "operationmanager") return true;
  const dept = (user.department || user.profile?.department || "").toLowerCase();
  return /\bseo\b|search engine/.test(dept);
};
