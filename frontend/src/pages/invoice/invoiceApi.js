import { useEffect, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";

const u = (p) => p.then((r) => r.data);

// Small short-lived cache for data that every page asks for again (business info, active customers and items).
// Identical requests made together share one call. Any change made in the invoicing workspace clears it, and each caller gets its own copy.
const cache = new Map();
const cached = (key, ttl, fn) => {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at >= ttl) {
    const p = fn();
    cache.set(key, { at: Date.now(), p });
    p.catch(() => { if (cache.get(key)?.p === p) cache.delete(key); });
  }
  return cache.get(key).p.then((r) => structuredClone(r));
};
export const clearInvoiceCache = () => cache.clear();
if (!window.__invoiceCacheHook) {
  window.__invoiceCacheHook = true;
  axiosInstance.interceptors.response.use((r) => {
    if (r.config?.method && r.config.method !== "get" && String(r.config.url || "").startsWith("/invoice/")) cache.clear();
    return r;
  });
}
const lists = (path, params) => (params && !params.search ? cached(`${path}?${JSON.stringify(params)}`, 20000, () => u(axiosInstance.get(path, { params }))) : u(axiosInstance.get(path, { params })));

export const invoiceApi = {
  meta: () => cached("meta", 5 * 60000, () => u(axiosInstance.get("/invoice/meta"))),
  settings: () => cached("settings", 30000, () => u(axiosInstance.get("/invoice/settings"))),
  saveSettings: (d) => u(axiosInstance.put("/invoice/settings", d)),
  dashboard: () => u(axiosInstance.get("/invoice/dashboard")),

  customers: (params) => lists("/invoice/customers", params),
  customer: (id) => u(axiosInstance.get(`/invoice/customers/${id}`)),
  saveCustomer: (id, d) => u(id ? axiosInstance.put(`/invoice/customers/${id}`, d) : axiosInstance.post("/invoice/customers", d)),
  deleteCustomer: (id) => u(axiosInstance.delete(`/invoice/customers/${id}`)),

  items: (params) => lists("/invoice/items", params),
  saveItem: (id, d) => u(id ? axiosInstance.put(`/invoice/items/${id}`, d) : axiosInstance.post("/invoice/items", d)),
  deleteItem: (id) => u(axiosInstance.delete(`/invoice/items/${id}`)),

  calculate: (d) => u(axiosInstance.post("/invoice/invoices/calculate", d)),
  invoices: (params) => u(axiosInstance.get("/invoice/invoices", { params })),
  invoice: (id) => u(axiosInstance.get(`/invoice/invoices/${id}`)),
  saveInvoice: (id, d) => u(id ? axiosInstance.put(`/invoice/invoices/${id}`, d) : axiosInstance.post("/invoice/invoices", d)),
  deleteInvoice: (id) => u(axiosInstance.delete(`/invoice/invoices/${id}`)),
  issue: (id) => u(axiosInstance.post(`/invoice/invoices/${id}/issue`)),
  shared: (id, via) => u(axiosInstance.post(`/invoice/invoices/${id}/shared`, { via })),
  voidInvoice: (id, reason) => u(axiosInstance.post(`/invoice/invoices/${id}/void`, { reason })),
  writeOff: (id, reason) => u(axiosInstance.post(`/invoice/invoices/${id}/write-off`, { reason })),
  duplicate: (id) => u(axiosInstance.post(`/invoice/invoices/${id}/duplicate`)),

  recordPayment: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/payments`, d)),
  deletePayment: (paymentId) => u(axiosInstance.delete(`/invoice/payments/${paymentId}`)),
  payments: (params) => u(axiosInstance.get("/invoice/payments", { params })),

  quotes: (params) => u(axiosInstance.get("/invoice/quotes", { params })),
  quote: (id) => u(axiosInstance.get(`/invoice/quotes/${id}`)),
  saveQuote: (id, d) => u(id ? axiosInstance.put(`/invoice/quotes/${id}`, d) : axiosInstance.post("/invoice/quotes", d)),
  deleteQuote: (id) => u(axiosInstance.delete(`/invoice/quotes/${id}`)),
  quoteAction: (id, name, d) => u(axiosInstance.post(`/invoice/quotes/${id}/${name}`, d)),

  creditNotes: (params) => u(axiosInstance.get("/invoice/credit-notes", { params })),
  creditNote: (id) => u(axiosInstance.get(`/invoice/credit-notes/${id}`)),
  saveCreditNote: (id, d) => u(id ? axiosInstance.put(`/invoice/credit-notes/${id}`, d) : axiosInstance.post("/invoice/credit-notes", d)),
  deleteCreditNote: (id) => u(axiosInstance.delete(`/invoice/credit-notes/${id}`)),
  creditAction: (id, name, d) => u(axiosInstance.post(`/invoice/credit-notes/${id}/${name}`, d)),

  recurringList: (params) => u(axiosInstance.get("/invoice/recurring", { params })),
  recurring: (id) => u(axiosInstance.get(`/invoice/recurring/${id}`)),
  saveRecurring: (id, d) => u(id ? axiosInstance.put(`/invoice/recurring/${id}`, d) : axiosInstance.post("/invoice/recurring", d)),
  deleteRecurring: (id) => u(axiosInstance.delete(`/invoice/recurring/${id}`)),
  recurringAction: (id, name, d) => u(axiosInstance.post(`/invoice/recurring/${id}/${name}`, d)),

  expenses: (params) => u(axiosInstance.get("/invoice/expenses", { params })),
  saveExpense: (id, d) => u(id ? axiosInstance.put(`/invoice/expenses/${id}`, d) : axiosInstance.post("/invoice/expenses", d)),
  deleteExpense: (id) => u(axiosInstance.delete(`/invoice/expenses/${id}`)),
  billExpenses: (d) => u(axiosInstance.post("/invoice/expenses/bill", d)),
  projects: (params) => u(axiosInstance.get("/invoice/projects", { params })),
  project: (id) => u(axiosInstance.get(`/invoice/projects/${id}`)),
  saveProject: (id, d) => u(id ? axiosInstance.put(`/invoice/projects/${id}`, d) : axiosInstance.post("/invoice/projects", d)),
  deleteProject: (id) => u(axiosInstance.delete(`/invoice/projects/${id}`)),
  timeEntries: (params) => u(axiosInstance.get("/invoice/time-entries", { params })),
  saveEntry: (id, d) => u(id ? axiosInstance.put(`/invoice/time-entries/${id}`, d) : axiosInstance.post("/invoice/time-entries", d)),
  deleteEntry: (id) => u(axiosInstance.delete(`/invoice/time-entries/${id}`)),
  billTime: (d) => u(axiosInstance.post("/invoice/time-entries/bill", d)),
  gstReturns: (params) => u(axiosInstance.get("/invoice/gst/returns", { params })),
  report: (name, params) => u(axiosInstance.get(`/invoice/reports/${name}`, { params })),

  retainers: (params) => u(axiosInstance.get("/invoice/retainers", { params })),
  retainer: (id) => u(axiosInstance.get(`/invoice/retainers/${id}`)),
  saveRetainer: (d) => u(axiosInstance.post("/invoice/retainers", d)),
  retainerAction: (id, name, d) => u(axiosInstance.post(`/invoice/retainers/${id}/${name}`, d)),
  customerAdvances: (customer) => u(axiosInstance.get(`/invoice/retainers/customer/${customer}`)),

  challans: (params) => u(axiosInstance.get("/invoice/challans", { params })),
  challan: (id) => u(axiosInstance.get(`/invoice/challans/${id}`)),
  saveChallan: (id, d) => u(id ? axiosInstance.put(`/invoice/challans/${id}`, d) : axiosInstance.post("/invoice/challans", d)),
  deleteChallan: (id) => u(axiosInstance.delete(`/invoice/challans/${id}`)),
  challanAction: (id, name, d) => u(axiosInstance.post(`/invoice/challans/${id}/${name}`, d)),

  integrations: () => u(axiosInstance.get("/invoice/integrations")),
  saveIntegrations: (d) => u(axiosInstance.put("/invoice/integrations", d)),
  testEmail: (to) => u(axiosInstance.post("/invoice/integrations/test-email", { to })),
  gatewayEvents: () => u(axiosInstance.get("/invoice/gateway-events")),

  portalLink: (kind, id, d) => u(axiosInstance.post(`/invoice/${kind}/${id}/portal-link`, d || {})),
  sendInvoice: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/send`, d)),
  sendQuote: (id, d) => u(axiosInstance.post(`/invoice/quotes/${id}/send-message`, d)),
  einvoice: (id) => u(axiosInstance.get(`/invoice/invoices/${id}/einvoice`)),
  recordEinvoice: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/einvoice`, d)),
  cancelEinvoice: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/einvoice/cancel`, d)),
  eway: (id, params) => u(axiosInstance.get(`/invoice/invoices/${id}/eway`, { params })),
  recordEway: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/eway`, d)),
  cancelEway: (id, d) => u(axiosInstance.post(`/invoice/invoices/${id}/eway/cancel`, d)),

  reminders: () => u(axiosInstance.get("/invoice/reminders")),
  saveReminders: (d) => u(axiosInstance.put("/invoice/reminders", d)),
  runReminders: () => u(axiosInstance.post("/invoice/reminders/run")),
  pauseReminders: (id, paused) => u(axiosInstance.post(`/invoice/invoices/${id}/reminders`, { paused })),

  staffRoles: () => u(axiosInstance.get("/invoice/staff/roles")),
  staff: () => u(axiosInstance.get("/invoice/staff")),
  addStaff: (d) => u(axiosInstance.post("/invoice/staff", d)),
  updateStaff: (id, d) => u(axiosInstance.put(`/invoice/staff/${id}`, d)),
  staffPassword: (id, password) => u(axiosInstance.post(`/invoice/staff/${id}/password`, { password })),
  removeStaff: (id) => u(axiosInstance.delete(`/invoice/staff/${id}`)),
};

// Downloads a PDF made by the server. kind: invoices | quotes | credit-notes
export const downloadPdf = async (kind, id, fallbackName = "document") => {
  const r = await axiosInstance.get(`/invoice/${kind}/${id}/pdf`, { responseType: "blob" });
  saveBlob(r.data, fileNameOf(r, fallbackName));
};
// Same, from the customer portal (private link, no sign-in)
export const downloadPortalPdf = async (path, fallbackName = "invoice") => {
  const r = await portalClient.get(`/portal${path}`, { responseType: "blob" });
  saveBlob(r.data, fileNameOf(r, fallbackName));
};
const fileNameOf = (r, fallback) => /filename="([^"]+)"/.exec(r.headers?.["content-disposition"] || "")?.[1] || `${fallback}.pdf`;
const saveBlob = (blob, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// What the signed-in person may do (owner or a staff role). Loaded once and shared by every page.
let accessCache = null;
export const useAccess = () => {
  const [acc, setAcc] = useState(accessCache);
  useEffect(() => {
    if (accessCache) return undefined;
    let live = true;
    invoiceApi.meta().then((r) => { accessCache = r?.data?.access || null; if (live) setAcc(accessCache); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const can = (area, need = "r") => !acc || acc.role === "owner" || (need === "r" ? !!acc.levels?.[area] : acc.levels?.[area] === "rw");
  return { access: acc, can, isOwner: !acc || acc.role === "owner" };
};

// Public customer-portal calls: no sign-in, so a plain client without the app's auth handling
const portalClient = axios.create({ baseURL: axiosInstance.defaults.baseURL });
export const portalApi = {
  get: (path) => u(portalClient.get(`/portal${path}`)),
  post: (path, d) => u(portalClient.post(`/portal${path}`, d || {})),
};

export const apiError = (e) => e?.response?.data?.message || "Something went wrong";

export const money = (n, dp = 2) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: dp, maximumFractionDigits: dp }).format(Number(n) || 0);

// yyyy-mm-dd in the browser's own time zone, for <input type="date">
export const dayStr = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
export const addDays = (str, days) => {
  const [y, m, d] = str.split("-").map(Number);
  return dayStr(new Date(y, m - 1, d + (Number(days) || 0)));
};
export const daysBetween = (a, b) => {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
};

export const STATUS_TONE = {
  Draft: "slate", Sent: "blue", Overdue: "red", "Partially Paid": "amber", Paid: "green", "Written Off": "slate", Void: "slate", Unpaid: "blue",
  Accepted: "green", Declined: "red", Expired: "amber", Invoiced: "violet", Open: "blue", Closed: "slate", Unbilled: "amber", "Non-billable": "slate", Active: "green", Paused: "amber", Ended: "slate", "On Hold": "amber",
};

export const TERMS = [[0, "Due on receipt"], [7, "Net 7"], [15, "Net 15"], [30, "Net 30"], [45, "Net 45"], [60, "Net 60"]];

// Last answer per screen is kept until the new one arrives, so lists do not flash empty while filtering
export const useLoad = (fn, deps = []) => {
  const [n, setN] = useState(0);
  const key = `${JSON.stringify(deps)}:${n}`;
  const [st, setSt] = useState({ key: "", data: null });
  const call = useRef(fn);
  useEffect(() => { call.current = fn; });
  useEffect(() => {
    let live = true;
    call.current()
      .then((data) => live && setSt({ key, data }))
      .catch((e) => { if (live) { toast.error(apiError(e)); setSt((s) => ({ ...s, key })); } });
    return () => { live = false; };
  }, [key]);
  return { data: st.data, loading: st.key !== key, reload: () => setN((x) => x + 1) };
};

export const useDebounced = (value, ms = 300) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

// 1,23,456.50 -> "One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees and Fifty Paise Only"
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const below1000 = (n) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${below100(n % 100)}` : ""}` : below100(n));
const words = (n) => {
  if (n === 0) return "Zero";
  const parts = [];
  for (const [size, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"]]) {
    if (n >= size) { parts.push(`${words(Math.floor(n / size))} ${name}`); n %= size; }
  }
  if (n > 0) parts.push(below1000(n));
  return parts.join(" ");
};
export const amountInWords = (amount) => {
  const total = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  return `${words(rupees)} Rupees${paise ? ` and ${below100(paise)} Paise` : ""} Only`;
};
