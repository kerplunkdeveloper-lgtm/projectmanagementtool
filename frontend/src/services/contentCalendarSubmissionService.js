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

export const saveDraft = async (payload) => {
  const res = await axiosInstance.post(`${BASE}/draft`, payload);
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

// Totals pending = committed − delivered (also fixes submissions saved before this rule)
export const normalizeTotal = (t = {}) => {
  const committed = t.committed || 0;
  const delivered = t.delivered || 0;
  const pending = Math.max(0, committed - delivered);
  const compensated = Math.min(t.compensated || 0, pending);
  return {
    ...t,
    committed,
    delivered,
    pending,
    extra: Math.max(0, delivered - committed),
    compensated,
    netPending: pending - compensated,
  };
};

export const normalizeTotals = (totals) => {
  if (!totals) return totals;
  const out = {};
  ["posts", "reels", "stories", "overall"].forEach((k) => {
    out[k] = normalizeTotal(totals[k]);
  });
  return out;
};

export const BUCKET_LABELS = { posts: "Posts", reels: "Reels", stories: "Stories" };

export const COMPENSATION_REASONS = new Set([
  "Compensated with extra Posts",
  "Compensated with extra Reels",
  "Compensated with extra Stories",
]);
