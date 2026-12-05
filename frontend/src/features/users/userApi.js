import axiosInstance from "../../services/axiosInstance.js";







// GET ALL USERS
export const getUsersAPI = async () => {

  const response = await axiosInstance.get('/users');

  return response.data;
};


// GET USERS PAGE (server-side filter / sort / pagination)
export const getUsersPageAPI = async (params = {}, signal) => {

  const response = await axiosInstance.get('/users/paginated', { params, signal });

  return response.data;
};


// GET SINGLE USER
export const getUserAPI = async (id) => {

  const response = await axiosInstance.get(`/users/${id}`);

  return response.data;
};


// CREATE USER
export const createUserAPI = async (userData) => {

  const response = await axiosInstance.post('/users', userData);

  return response.data;
};


// UPDATE USER
export const updateUserAPI = async (id, userData) => {

  const response = await axiosInstance.put(`/users/${id}`, userData);

  return response.data;
};


// DELETE USER
export const deleteUserAPI = async (id) => {

  const response = await axiosInstance.delete(`/users/${id}`);

  return response.data;
};

// RELIEVE USER
export const relieveUserAPI = async (id, reason = "") => {

  const response = await axiosInstance.put(`/users/${id}/relieve`, { reason });

  return response.data;
};

// REACTIVATE USER
export const reactivateUserAPI = async (id) => {

  const response = await axiosInstance.put(`/users/${id}/reactivate`);

  return response.data;
};

// GET MY WATER REMINDER (fresh settings + logs)
export const getWaterReminderAPI = async () => {
  const response = await axiosInstance.get('/users/water-reminder');
  return response.data;
};

// LOG WATER BREAK
export const logWaterBreakAPI = async () => {
  // Send the user's local date so "today" matches their timezone
  const response = await axiosInstance.post('/users/water-log', {
    date: new Date().toLocaleDateString('en-CA'),
  });
  return response.data;
};