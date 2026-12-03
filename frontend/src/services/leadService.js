import axiosInstance from "./axiosInstance";

export const getLeads = async (params = {}) => {
  const res = await axiosInstance.get("/leads", { params });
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

export const getLeadClientOptions = async () => {
  const res = await axiosInstance.get("/leads/client-options");
  return res.data;
};
