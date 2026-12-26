import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import http from "../../services/axiosInstance";

const data = (p) => p.then((r) => r.data.data);
export const api = {
  get: (path, params) => data(http.get(`/invoice${path}`, { params })),
  post: (path, body) => data(http.post(`/invoice${path}`, body || {})),
  put: (path, body) => data(http.put(`/invoice${path}`, body)),
  del: (path) => data(http.delete(`/invoice${path}`)),
};

export const errorText = (e) => e?.response?.data?.message || "Something went wrong";
// Runs a change, shows the outcome, and says whether it worked
export const act = async (promise, done) => {
  try {
    const r = await promise;
    if (done) toast.success(done);
    return r ?? true;
  } catch (e) {
    toast.error(errorText(e));
    return null;
  }
};

export const useLoad = (path, params) => {
  const [n, setN] = useState(0);
  const key = `${path}|${JSON.stringify(params || {})}`;
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    api.get(path, params)
      .then((d) => live && setState({ key, data: d }))
      .catch((e) => live && toast.error(errorText(e)));
    return () => { live = false; };
  }, [key, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: state.key === key ? state.data : null, reload: () => setN((x) => x + 1) };
};

export const money = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(n) || 0);
export const today = () => new Date().toLocaleDateString("en-CA");
export const showDate = (d) => (d ? d.split("-").reverse().join("/") : "—");

// 123456.5 -> "Indian Rupee One Lakh Twenty-Three Thousand Four Hundred Fifty-Six and Fifty Paise Only"
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`);
const words = (n) => {
  if (n >= 1e7) return `${words(Math.floor(n / 1e7))} Crore ${words(n % 1e7)}`.trim();
  if (n >= 1e5) return `${two(Math.floor(n / 1e5))} Lakh ${words(n % 1e5)}`.trim();
  if (n >= 1e3) return `${two(Math.floor(n / 1e3))} Thousand ${words(n % 1e3)}`.trim();
  if (n >= 100) return `${ONES[Math.floor(n / 100)]} Hundred ${two(n % 100)}`.trim();
  return two(n);
};
export const amountInWords = (amount) => {
  const paise = Math.round((Number(amount) || 0) * 100);
  return `Indian Rupee ${words(Math.floor(paise / 100)) || "Zero"}${paise % 100 ? ` and ${two(paise % 100)} Paise` : ""} Only`;
};
