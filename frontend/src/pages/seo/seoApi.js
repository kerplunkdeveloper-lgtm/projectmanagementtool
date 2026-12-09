import axiosInstance from "../../services/axiosInstance";

const unwrap = (p) => p.then((r) => r.data);

export const seoApi = {
  meta: () => unwrap(axiosInstance.get("/seo/meta")),
  overview: () => unwrap(axiosInstance.get("/seo/overview")),
  eligibleClients: (all = false) => unwrap(axiosInstance.get("/seo/eligible-clients", { params: all ? { all: true } : {} })),

  projects: (params) => unwrap(axiosInstance.get("/seo/projects", { params })),
  project: (id) => unwrap(axiosInstance.get(`/seo/projects/${id}`)),
  createProject: (data) => unwrap(axiosInstance.post("/seo/projects", data)),
  updateProject: (id, data) => unwrap(axiosInstance.put(`/seo/projects/${id}`, data)),
  deleteProject: (id) => unwrap(axiosInstance.delete(`/seo/projects/${id}`)),
  setChecklist: (id, itemId, status) => unwrap(axiosInstance.patch(`/seo/projects/${id}/checklist/${itemId}`, { status })),

  commitments: (projectId, cycle) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/commitments`, { params: cycle ? { cycle } : {} })),
  createCommitment: (projectId, data) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/commitments`, data)),
  updateCommitment: (id, data) => unwrap(axiosInstance.put(`/seo/commitments/${id}`, data)),
  setCommitmentStatus: (id, status) => unwrap(axiosInstance.post(`/seo/commitments/${id}/status`, { status })),
  importCommitments: (projectId) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/commitments/from-template`)),
  previewPlan: (projectId, cycle) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/plan`, { params: { cycle } })),
  generatePlan: (projectId, cycle, exclude) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/plan/generate`, { cycle, exclude })),
  carryForward: (taskId, dueDate, reason) => unwrap(axiosInstance.post(`/seo/tasks/${taskId}/carry-forward`, { dueDate, reason })),

  tasks: (params) => unwrap(axiosInstance.get("/seo/tasks", { params })),
  createTask: (data) => unwrap(axiosInstance.post("/seo/tasks", data)),
  updateTask: (id, data) => unwrap(axiosInstance.put(`/seo/tasks/${id}`, data)),
  deleteTask: (id) => unwrap(axiosInstance.delete(`/seo/tasks/${id}`)),
  claimTask: (id) => unwrap(axiosInstance.post(`/seo/tasks/${id}/claim`)),
  assignTask: (id, assignedTo) => unwrap(axiosInstance.put(`/seo/tasks/${id}/assign`, { assignedTo })),
  // Status changes reuse the existing task engine (time tracking, review history, notifications)
  setTaskStatus: (id, status) => unwrap(axiosInstance.put(`/tasks/${id}`, { status })),
  submitTask: (id, report) => unwrap(axiosInstance.post(`/seo/tasks/${id}/submit`, report)),
  reviewTask: (id, decision, comment, qty) => unwrap(axiosInstance.post(`/seo/tasks/${id}/review`, { decision, comment, qty })),

  issues: (params) => unwrap(axiosInstance.get("/seo/issues", { params })),
  createIssue: (data) => unwrap(axiosInstance.post("/seo/issues", data)),
  updateIssue: (id, data) => unwrap(axiosInstance.put(`/seo/issues/${id}`, data)),
  setIssueStatus: (id, status, note) => unwrap(axiosInstance.post(`/seo/issues/${id}/status`, { status, note })),
  createIssueTask: (id, data) => unwrap(axiosInstance.post(`/seo/issues/${id}/task`, data)),

  schedule: (params) => unwrap(axiosInstance.get("/seo/schedule", { params })),
  toggleScheduleItem: (date, key, done) => unwrap(axiosInstance.post("/seo/schedule/toggle", { date, key, done })),
  scheduleTemplate: () => unwrap(axiosInstance.get("/seo/schedule/template")),
  saveScheduleTemplate: (sections) => unwrap(axiosInstance.put("/seo/schedule/template", { sections })),
  teamSchedule: (days = 7) => unwrap(axiosInstance.get("/seo/schedule/team", { params: { days } })),

  // Keyword tracking
  keywords: (projectId, archived) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/keywords`, { params: archived ? { archived: 1 } : {} })),
  createKeyword: (projectId, data) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/keywords`, data)),
  updateKeyword: (id, data) => unwrap(axiosInstance.put(`/seo/keywords/${id}`, data)),
  recordCheck: (id, data) => unwrap(axiosInstance.post(`/seo/keywords/${id}/check`, data)),
  keywordHistory: (id) => unwrap(axiosInstance.get(`/seo/keywords/${id}/history`)),
  archiveKeyword: (id) => unwrap(axiosInstance.post(`/seo/keywords/${id}/archive`)),
  restoreKeyword: (id) => unwrap(axiosInstance.post(`/seo/keywords/${id}/restore`)),
  importKeywords: (projectId, csv, apply) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/keywords/import`, { csv, apply })),

  // Goals & targets
  goals: (projectId, params) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/goals`, { params })),
  createGoal: (projectId, data) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/goals`, data)),
  updateGoal: (id, data) => unwrap(axiosInstance.put(`/seo/goals/${id}`, data)),
  deleteGoal: (id) => unwrap(axiosInstance.delete(`/seo/goals/${id}`)),
  recordGoalActual: (id, data) => unwrap(axiosInstance.post(`/seo/goals/${id}/actual`, data)),

  // Integrations & performance figures
  integrations: (projectId) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/integrations`)),
  mapIntegration: (projectId, provider, data) => unwrap(axiosInstance.put(`/seo/projects/${projectId}/integrations/${provider}`, data)),
  syncPageSpeed: (projectId) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/integrations/pagespeed/sync`, {}, { timeout: 150000 })),
  metrics: (projectId) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/metrics`)),
  saveMetrics: (projectId, periodKey, data) => unwrap(axiosInstance.put(`/seo/projects/${projectId}/metrics/${periodKey}`, data)),

  // Monthly reports
  reports: (params) => unwrap(axiosInstance.get("/seo/reports", { params })),
  report: (projectId, periodKey) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/reports/${periodKey}`)),
  saveReport: (projectId, periodKey, data) => unwrap(axiosInstance.put(`/seo/projects/${projectId}/reports/${periodKey}`, data)),
  submitReport: (projectId, periodKey) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/reports/${periodKey}/submit`)),
  reviewReport: (projectId, periodKey, action, comment) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/reports/${periodKey}/review`, { action, comment })),
  exportReport: (projectId, periodKey) => axiosInstance.get(`/seo/projects/${projectId}/reports/${periodKey}/export`, { responseType: "blob" }),

  // KPI, exemptions, overview
  kpi: (month) => unwrap(axiosInstance.get("/seo/kpi", { params: month ? { month } : {} })),
  saveKpiConfig: (data) => unwrap(axiosInstance.put("/seo/kpi/config", data)),
  setExemption: (taskId, data) => unwrap(axiosInstance.post(`/seo/tasks/${taskId}/exemption`, data)),
  performanceOverview: () => unwrap(axiosInstance.get("/seo/performance-overview")),

  // Blockers, dependencies, bulk creation (Slice 6). Blocking / resuming goes through the shared task engine.
  blockTask: (id, blocker) => unwrap(axiosInstance.put(`/tasks/${id}`, { status: "Blocked", seoBlocker: blocker })),
  resumeTask: (id) => unwrap(axiosInstance.put(`/tasks/${id}`, { status: "In Progress" })),
  setDependencies: (id, taskIds) => unwrap(axiosInstance.put(`/seo/tasks/${id}/dependencies`, { taskIds })),
  bulkCreateTasks: (data) => unwrap(axiosInstance.post("/seo/tasks/bulk", data)),
  createRecurringTasks: (data) => unwrap(axiosInstance.post("/seo/tasks/recurring", data)),
  setQcReviewer: (id, reviewer) => unwrap(axiosInstance.put(`/seo/tasks/${id}/qc-reviewer`, { reviewer })),
  uploadTaskFile: (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return unwrap(axiosInstance.post(`/seo/tasks/${id}/attachments`, fd, { headers: { "Content-Type": "multipart/form-data" } }));
  },
  deleteTaskFile: (id, attId) => unwrap(axiosInstance.delete(`/seo/tasks/${id}/attachments/${attId}`)),

  // Saved views + task categories
  views: (scope) => unwrap(axiosInstance.get("/seo/views", { params: { scope } })),
  saveView: (data) => unwrap(axiosInstance.post("/seo/views", data)),
  deleteView: (id) => unwrap(axiosInstance.delete(`/seo/views/${id}`)),
  categories: () => unwrap(axiosInstance.get("/seo/categories")),
  saveCategories: (custom) => unwrap(axiosInstance.put("/seo/categories", { custom })),

  // Templates
  templates: () => unwrap(axiosInstance.get("/seo/templates")),
  createTemplate: (data) => unwrap(axiosInstance.post("/seo/templates", data)),
  updateTemplate: (key, data) => unwrap(axiosInstance.put(`/seo/templates/${key}`, data)),
  duplicateTemplate: (key, name) => unwrap(axiosInstance.post(`/seo/templates/${key}/duplicate`, { name })),
  setTemplateActive: (key, active) => unwrap(axiosInstance.post(`/seo/templates/${key}/active`, { active })),

  // Project milestones
  milestones: (projectId) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/milestones`)),
  addMilestone: (projectId, data) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/milestones`, data)),
  updateMilestone: (projectId, mid, data) => unwrap(axiosInstance.put(`/seo/projects/${projectId}/milestones/${mid}`, data)),
  deleteMilestone: (projectId, mid) => unwrap(axiosInstance.delete(`/seo/projects/${projectId}/milestones/${mid}`)),

  // Project workspace + notification settings
  workspace: (projectId) => unwrap(axiosInstance.get(`/seo/projects/${projectId}/workspace`)),
  postUpdate: (projectId, text) => unwrap(axiosInstance.post(`/seo/projects/${projectId}/updates`, { text })),
  notificationSettings: () => unwrap(axiosInstance.get("/seo/notification-settings")),
  saveNotificationSettings: (data) => unwrap(axiosInstance.put("/seo/notification-settings", data)),
  runNotifications: (dryRun = true) => unwrap(axiosInstance.post("/seo/notification-settings/run", { dryRun })),

  setTaskStatusWith: (id, body) => unwrap(axiosInstance.put(`/tasks/${id}`, body)),
};

export const apiError = (err, fallback = "Something went wrong") => err?.response?.data?.message || err?.message || fallback;
