import axiosInstance from "../../services/axiosInstance";

const unwrap = (p) => p.then((r) => r.data);

export const resourceApi = {
  meta: () => unwrap(axiosInstance.get("/resources/meta")),
  list: (params) => unwrap(axiosInstance.get("/resources/requests", { params })),
  get: (id) => unwrap(axiosInstance.get(`/resources/requests/${id}`)),
  create: (formData) => unwrap(axiosInstance.post("/resources/requests", formData)),
  update: (id, data) => unwrap(axiosInstance.put(`/resources/requests/${id}`, data)),
  remove: (id) => unwrap(axiosInstance.delete(`/resources/requests/${id}`)),
  review: (id, data) => unwrap(axiosInstance.post(`/resources/requests/${id}/review`, data)),
  respond: (id, message) => unwrap(axiosInstance.post(`/resources/requests/${id}/respond`, { message })),
  cancel: (id, reason) => unwrap(axiosInstance.post(`/resources/requests/${id}/cancel`, { reason })),
  attachment: (id, attachmentId) => unwrap(axiosInstance.get(`/resources/requests/${id}/attachments/${attachmentId}`)),
  exportCsv: (params) => unwrap(axiosInstance.get("/resources/requests/export", { params, responseType: "blob" })),
  importCsv: (csv, importKey) => unwrap(axiosInstance.post("/resources/requests/import", { csv, importKey })),
  overview: (params) => unwrap(axiosInstance.get("/resources/requests/overview", { params })),
  addQuotation: (id, data) => unwrap(axiosInstance.post(`/resources/requests/${id}/quotations`, data)),
  submitSpend: (id, data) => unwrap(axiosInstance.post(`/resources/requests/${id}/submit-spend`, data)),
  decideSpend: (id, data) => unwrap(axiosInstance.post(`/resources/requests/${id}/decide-spend`, data)),
  pending: () => unwrap(axiosInstance.get("/resources/requests/pending")),
  settings: () => unwrap(axiosInstance.get("/resources/settings")),
  saveSettings: (data) => unwrap(axiosInstance.put("/resources/settings", data)),
};

export const apiError = (e) => e?.response?.data?.message || "Something went wrong";

export const money = (paise) =>
  paise === null || paise === undefined ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export const STATUS_TONE = {
  Submitted: "slate", "Under Review": "violet", "Additional Information Required": "amber",
  "Requirement Approved": "green", "Costing Pending": "amber", "Awaiting Financial Approval": "amber",
  "Purchase Approved": "green", "Purchase Scheduled": "blue", Ordered: "violet", "Partially Delivered": "blue",
  Delivered: "green", Acknowledged: "green", Closed: "slate", "On Hold": "amber", Deferred: "amber",
  Rejected: "red", Cancelled: "slate",
};
