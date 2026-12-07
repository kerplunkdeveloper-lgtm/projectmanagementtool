import axiosInstance from "./axiosInstance";

export const getLeads = async (params = {}) => {
  const res = await axiosInstance.get("/leads", { params });
  return res.data;
};

export const getPipeline = async (params = {}) => {
  const res = await axiosInstance.get("/leads/pipeline", { params });
  return res.data;
};

export const getContacts = async (params = {}) => {
  const res = await axiosInstance.get("/leads/contacts", { params });
  return res.data;
};

export const createLead = async (data) => {
  const res = await axiosInstance.post("/leads", data);
  return res.data;
};

export const updateLead = async (id, data) => {
  const res = await axiosInstance.put(`/leads/${id}`, data);
  return res.data;
};

export const deleteLead = async (id) => {
  const res = await axiosInstance.delete(`/leads/${id}`);
  return res.data;
};

export const bulkDeleteLeads = async (ids) => {
  const res = await axiosInstance.post("/leads/bulk-delete", { ids });
  return res.data;
};

export const importLeads = async (leads) => {
  const res = await axiosInstance.post("/leads/import", { leads });
  return res.data;
};

// Estimate / Proposal documents (field: "estimate" | "proposal")
export const uploadLeadFile = async (id, field, file, onProgress) => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await axiosInstance.post(`/leads/${id}/files/${field}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: onProgress
      ? (e) => e.total && onProgress(Math.round((e.loaded / e.total) * 100))
      : undefined,
  });
  return res.data;
};

export const deleteLeadFile = async (id, field) => {
  const res = await axiosInstance.delete(`/leads/${id}/files/${field}`);
  return res.data;
};

// Same-origin copy of the file (via the API) so it can be saved or printed without S3 CORS.
export const fetchLeadFileBlob = async (id, field) => {
  const res = await axiosInstance.get(`/leads/${id}/files/${field}`, { responseType: "blob" });
  return res.data;
};

export const getLeadFilterOptions = async () => {
  const res = await axiosInstance.get("/leads/filter-options");
  return res.data;
};

export const getLeadClientOptions = async () => {
  const res = await axiosInstance.get("/leads/client-options");
  return res.data;
};

// Remarks history (newest first): { notes, notesUpdatedAt, remarksCount, remarks: [{ _id, text, byName, by, createdAt }] }
export const getLeadRemarks = async (id) => {
  const res = await axiosInstance.get(`/leads/${id}/remarks`);
  return res.data;
};

export const addLeadRemark = async (id, text) => {
  const res = await axiosInstance.post(`/leads/${id}/remarks`, { text });
  return res.data;
};

export const deleteLeadRemark = async (id, remarkId) => {
  const res = await axiosInstance.delete(`/leads/${id}/remarks/${remarkId}`);
  return res.data;
};
