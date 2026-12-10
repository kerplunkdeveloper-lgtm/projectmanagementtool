import axiosInstance from "./axiosInstance";

const unwrap = (r) => r.data;

export const getCandidates = (params = {}) => axiosInstance.get("/candidates", { params }).then(unwrap);
export const getCandidateSummary = () => axiosInstance.get("/candidates/summary").then(unwrap);
export const getCandidate = (id) => axiosInstance.get(`/candidates/${id}`).then(unwrap);
export const checkDuplicate = (params) => axiosInstance.get("/candidates/check-duplicate", { params }).then(unwrap);
export const createCandidate = (body) => axiosInstance.post("/candidates", body).then(unwrap);
export const updateCandidate = (id, body) => axiosInstance.put(`/candidates/${id}`, body).then(unwrap);
export const deleteCandidate = (id) => axiosInstance.delete(`/candidates/${id}`).then(unwrap);
export const updateCandidateStatus = (id, status, reason = "") =>
  axiosInstance.patch(`/candidates/${id}/status`, { status, reason }).then(unwrap);
export const addInterview = (id, body) => axiosInstance.post(`/candidates/${id}/interviews`, body).then(unwrap);
export const addNote = (id, message) => axiosInstance.post(`/candidates/${id}/notes`, { message }).then(unwrap);
export const addApplication = (id, body) => axiosInstance.post(`/candidates/${id}/applications`, body).then(unwrap);
export const uploadDocument = (id, file, kind = "Resume") => {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  return axiosInstance.post(`/candidates/${id}/documents`, fd, { headers: { "Content-Type": "multipart/form-data" } }).then(unwrap);
};
export const deleteDocument = (id, docId) => axiosInstance.delete(`/candidates/${id}/documents/${docId}`).then(unwrap);
export const convertToEmployee = (id, body) => axiosInstance.post(`/candidates/${id}/convert`, body).then(unwrap);
export const importCandidates = (rows) => axiosInstance.post("/candidates/import", { rows }).then(unwrap);
export const exportCandidates = (params = {}) =>
  axiosInstance.get("/candidates/export", { params, responseType: "blob" }).then((r) => r.data);

// Public (no login) — used by the QR registration page
export const publicApply = (body) => axiosInstance.post("/candidates/public/apply", body).then(unwrap);
