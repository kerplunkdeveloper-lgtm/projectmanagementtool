import axiosInstance from "./axiosInstance";

// type: "errors" | "escalations" | "qc-reviews"
export const listQualityRecords = async (type, params = {}) => {
  const res = await axiosInstance.get(`/quality/${type}`, { params });
  return res.data;
};

export const createQualityRecord = async (type, data) => {
  const res = await axiosInstance.post(`/quality/${type}`, data);
  return res.data;
};

export const updateQualityRecord = async (type, id, data) => {
  const res = await axiosInstance.put(`/quality/${type}/${id}`, data);
  return res.data;
};

export const deleteQualityRecord = async (type, id) => {
  const res = await axiosInstance.delete(`/quality/${type}/${id}`);
  return res.data;
};

let metaCache = null;
let metaCacheTime = 0;

export const getQualityMeta = async ({ force = false } = {}) => {
  if (!force && metaCache && Date.now() - metaCacheTime < 5 * 60 * 1000) return metaCache;
  const res = await axiosInstance.get("/quality/meta");
  metaCache = res.data;
  metaCacheTime = Date.now();
  return metaCache;
};

export const getQualityReports = async (params = {}) => {
  const res = await axiosInstance.get("/quality/reports", { params });
  return res.data;
};
