import axiosInstance from "../../../services/axiosInstance";

const BASE = "/shoot-calendar";
const data = (response) => response.data?.data;

// Client and user directories are large and rarely change: reuse one copy for a minute
// and share a single request between callers.
const memo = new Map();
const cachedGet = (url) => {
  const hit = memo.get(url);
  if (hit && Date.now() - hit.at < 60000) return hit.promise;
  const promise = axiosInstance.get(url).then(data);
  memo.set(url, { at: Date.now(), promise });
  promise.catch(() => memo.delete(url));
  return promise;
};

export const shootApi = {
  list: (params) => axiosInstance.get(BASE, { params }).then((response) => response.data),
  get: (id) => axiosInstance.get(`${BASE}/${id}`).then(data),
  create: (payload) => axiosInstance.post(BASE, payload).then(data),
  update: (id, payload) => axiosInstance.put(`${BASE}/${id}`, payload).then(data),
  setStatus: (id, status, reason, extra = {}) => axiosInstance.patch(`${BASE}/${id}/status`, { status, reason, ...extra }).then(data),
  reschedule: (id, payload) => axiosInstance.post(`${BASE}/${id}/reschedule`, payload).then((response) => response.data),
  submitReport: (id, payload) =>
    axiosInstance.post(`${BASE}/${id}/completion-report`, payload).then((response) => response.data),
  respond: (id, response, note) =>
    axiosInstance.patch(`${BASE}/${id}/availability-response`, { response, note }).then(data),
  editingTasks: (params) => axiosInstance.get(`${BASE}/editing-tasks`, { params }).then(data),
  setEditingDone: (id, payload) => axiosInstance.post(`${BASE}/${id}/editing-done`, payload).then(data),
  carryForward: (id, payload) => axiosInstance.post(`${BASE}/${id}/carry-forward`, payload).then(data),
  saveTaskLists: (id, payload) => axiosInstance.put(`${BASE}/${id}/task-lists`, payload).then(data),
  publicCommitment: (id) => axiosInstance.get(`${BASE}/public-commitment/${id}`).then(data),
  savePublicCommitment: (id, payload) => axiosInstance.put(`${BASE}/public-commitment/${id}`, payload).then(data),
  publicNonCommitment: (id) => axiosInstance.get(`${BASE}/public-non-commitment/${id}`).then(data),
  savePublicNonCommitment: (id, payload) => axiosInstance.put(`${BASE}/public-non-commitment/${id}`, payload).then(data),
  remove: (id, { series = false } = {}) => axiosInstance.delete(`${BASE}/${id}`, { params: series ? { series: 1 } : undefined }),

  availability: (params) => axiosInstance.get(`${BASE}/availability`, { params }).then(data),
  activity: (id) => axiosInstance.get(`${BASE}/${id}/activity`).then(data),
  addActivity: (id, payload) => axiosInstance.post(`${BASE}/${id}/activity`, payload).then(data),
  deliverables: (id) => axiosInstance.get(`${BASE}/${id}/deliverables`).then(data),

  clients: () => cachedGet("/clients"),
  users: () => cachedGet("/users"),
  freelancers: () => axiosInstance.get("/users/freelancers").then(data),
};
