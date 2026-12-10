import axiosInstance from "../../../services/axiosInstance";

const BASE = "/shoot-calendar";
const data = (response) => response.data?.data;

export const shootApi = {
  list: (params) => axiosInstance.get(BASE, { params }).then((response) => response.data),
  get: (id) => axiosInstance.get(`${BASE}/${id}`).then(data),
  create: (payload) => axiosInstance.post(BASE, payload).then(data),
  update: (id, payload) => axiosInstance.put(`${BASE}/${id}`, payload).then(data),
  setStatus: (id, status, reason) => axiosInstance.patch(`${BASE}/${id}/status`, { status, reason }).then(data),
  reschedule: (id, payload) => axiosInstance.post(`${BASE}/${id}/reschedule`, payload).then((response) => response.data),
  submitReport: (id, payload) =>
    axiosInstance.post(`${BASE}/${id}/completion-report`, payload).then((response) => response.data),
  respond: (id, response, note) =>
    axiosInstance.patch(`${BASE}/${id}/availability-response`, { response, note }).then(data),
  remove: (id) => axiosInstance.delete(`${BASE}/${id}`),

  availability: (params) => axiosInstance.get(`${BASE}/availability`, { params }).then(data),
  activity: (id) => axiosInstance.get(`${BASE}/${id}/activity`).then(data),
  addActivity: (id, payload) => axiosInstance.post(`${BASE}/${id}/activity`, payload).then(data),
  deliverables: (id) => axiosInstance.get(`${BASE}/${id}/deliverables`).then(data),

  clients: () => axiosInstance.get("/clients").then(data),
  users: () => axiosInstance.get("/users").then(data),
};
