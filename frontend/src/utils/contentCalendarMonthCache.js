// frontend/src/utils/contentCalendarMonthCache.js
//
// Shared month cache for the dashboard's Content Calendar cards
// (ContentCalendarOverview + PendingCommitmentChart).
// - Stale-while-revalidate: cached data paints instantly, a fresh fetch follows.
// - In-memory + sessionStorage, keyed by user so different logins never share data.
// - In-flight de-duplication: both cards asking for the same month share ONE request.
import axiosInstance from "../services/axiosInstance";

const MONTH_CACHE_PREFIX = "cco-month-v1:";
const monthMemoryCache = new Map();
const inFlight = new Map();

export const monthCacheKey = (date, userId) =>
  `${MONTH_CACHE_PREFIX}${userId}:${date.getFullYear()}-${date.getMonth() + 1}`;

export const readCachedMonth = (key) => {
  if (monthMemoryCache.has(key)) return monthMemoryCache.get(key);
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    monthMemoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
};

export const writeCachedMonth = (key, list) => {
  monthMemoryCache.set(key, list);
  try {
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch {
    // quota exceeded / storage blocked — memory cache still works
  }
};

/**
 * Fetch commitment tasks for a month (lite mode), writing the result to the cache.
 * Concurrent calls for the same key reuse the same request.
 */
export const fetchContentCalendarMonth = (date, userId) => {
  const key = monthCacheKey(date, userId);
  if (inFlight.has(key)) return inFlight.get(key);
  const m = date.getMonth() + 1;
  const y = date.getFullYear();
  const promise = axiosInstance
    .get(`/socialmedia-task-calendar?commitment=true&month=${m}&year=${y}&lite=true`)
    .then(({ data }) => {
      const list = data?.data || [];
      writeCachedMonth(key, list);
      return list;
    })
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, promise);
  return promise;
};
