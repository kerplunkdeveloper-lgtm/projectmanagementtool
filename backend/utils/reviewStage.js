// Only Graphic Designers and Cinematographers have the "In Review" task stage.
// Keep in step with hasReviewStage in frontend/src/utils/userDepartment.js.
const hasReviewStage = (person) => {
  if (!person) return false;
  return [person.role, person.department, person.designation].some((v) =>
    /graphic|^designer$|cinema|video|camera|shoot/.test(String(v || "").toLowerCase().trim()),
  );
};

module.exports = { hasReviewStage };
