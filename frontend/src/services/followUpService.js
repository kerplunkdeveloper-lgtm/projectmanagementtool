import axiosInstance from "./axiosInstance";

export const getFollowUps = async (params = {}) => {
  const res = await axiosInstance.get("/followups", { params });
  return res.data;
};

export const createFollowUp = async (data) => {
  const res = await axiosInstance.post("/followups", data);
  return res.data;
};

export const updateFollowUp = async (id, data) => {
  const res = await axiosInstance.put(`/followups/${id}`, data);
  return res.data;
};

export const completeFollowUp = async (id, data) => {
  const res = await axiosInstance.post(`/followups/${id}/complete`, data);
  return res.data;
};

export const reopenFollowUp = async (id) => {
  const res = await axiosInstance.post(`/followups/${id}/reopen`);
  return res.data;
};

export const deleteFollowUp = async (id) => {
  const res = await axiosInstance.delete(`/followups/${id}`);
  return res.data;
};
