import axiosInstance from "./axiosInstance";

const BASE = "/content-calendar-submissions";

export const getMonthStatus = async ({ year, month, branch }) => {
  const res = await axiosInstance.get(`${BASE}/status`, { params: { year, month, branch } });
  return res.data?.data || null;
};

export const getMonthPreview = async ({ year, month, branch }) => {
  const res = await axiosInstance.get(`${BASE}/preview`, { params: { year, month, branch } });
  return res.data?.data;
};

export const submitMonth = async (payload) => {
  const res = await axiosInstance.post(`${BASE}/submit`, payload);
  return res.data?.data;
};

export const reopenMonth = async (payload) => {
  const res = await axiosInstance.post(`${BASE}/reopen`, payload);
  return res.data?.data;
};

export const getYearReport = async ({ year, branch }) => {
  const res = await axiosInstance.get(`${BASE}/report`, { params: { year, branch } });
  return res.data?.data;
};

export const BUCKET_LABELS = { posts: "Posts", reels: "Reels", stories: "Stories" };

export const COMPENSATION_REASONS = new Set([
  "Compensated with extra Posts",
  "Compensated with extra Reels",
  "Compensated with extra Stories",
]);
