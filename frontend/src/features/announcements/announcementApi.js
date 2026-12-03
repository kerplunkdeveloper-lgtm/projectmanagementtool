import axiosInstance from "../../services/axiosInstance.js";

export const getAnnouncementsAPI = async (params = {}) =>
  (await axiosInstance.get("/announcements", { params })).data;

export const createAnnouncementAPI = async (payload) =>
  (await axiosInstance.post("/announcements", payload)).data;

export const acknowledgeAnnouncementAPI = async (id) =>
  (await axiosInstance.post(`/announcements/${id}/ack`)).data;

export const deleteAnnouncementAPI = async (id) =>
  (await axiosInstance.delete(`/announcements/${id}`)).data;

export const getAnnouncementStatusAPI = async (id) =>
  (await axiosInstance.get(`/announcements/${id}/status`)).data;
