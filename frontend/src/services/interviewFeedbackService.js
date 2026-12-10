import axiosInstance from "./axiosInstance";

export const getInterviewFeedback = (params = {}) => axiosInstance.get("/interview-feedback", { params }).then((r) => r.data);
export const deleteInterviewFeedback = (id) => axiosInstance.delete(`/interview-feedback/${id}`).then((r) => r.data);

// Public (no login) — used by the QR feedback page
export const submitInterviewFeedback = (body) => axiosInstance.post("/interview-feedback/public", body).then((r) => r.data);
