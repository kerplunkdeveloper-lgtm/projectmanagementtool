// PageSpeed Insights connector. Google's public API needs no OAuth; an optional PAGESPEED_API_KEY
// (server env only, never sent to the browser) raises the rate limit. Only real Lighthouse scores
// are returned — any failure throws, so nothing is ever fabricated.
const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const STRATEGIES = ["mobile", "desktop"];
const TIMEOUT_MS = 90000;

// Accepts "example.com/page" or a full URL; only http(s) is allowed. Returns null when unusable.
const normalizeUrl = (raw) => {
  const s = String(raw || "").trim();
  if (!s || /\s/.test(s)) return null;
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
  let u;
  try { u = new URL(withProto); } catch { return null; }
  if (!["http:", "https:"].includes(u.protocol)) return null;
  if (!u.hostname.includes(".") || u.username || u.password) return null;
  return u.toString();
};

const friendlyError = (status, body) => {
  const msg = body?.error?.message || "";
  if (status === 429) return "PageSpeed API quota reached — try again later (or set PAGESPEED_API_KEY on the server).";
  if (status === 400 && /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|Lighthouse returned error/i.test(msg)) return `Google could not load the page: ${msg.slice(0, 160)}`;
  return `PageSpeed API error ${status}${msg ? `: ${msg.slice(0, 160)}` : ""}`;
};

// One Lighthouse run → performance score 0-100.
const runOne = async (url, strategy, { fetchImpl = fetch, apiKey = process.env.PAGESPEED_API_KEY, timeoutMs = TIMEOUT_MS } = {}) => {
  const qs = new URLSearchParams({ url, strategy, category: "performance" });
  if (apiKey) qs.set("key", apiKey);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(`${ENDPOINT}?${qs}`, { signal: ctl.signal });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(friendlyError(r.status, body));
    const raw = body?.lighthouseResult?.categories?.performance?.score;
    if (typeof raw !== "number" || !Number.isFinite(raw)) throw new Error("PageSpeed returned no performance score for this page.");
    return Math.round(raw * 100);
  } catch (e) {
    if (e.name === "AbortError") throw new Error("PageSpeed test timed out.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
};

// Runs mobile + desktop. Partial success is kept: a strategy that failed is reported, not zeroed.
const runPageSpeed = async (rawUrl, opts = {}) => {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error("Tested URL is missing or not a valid http(s) address.");
  const settled = await Promise.allSettled(STRATEGIES.map((s) => runOne(url, s, opts)));
  const scores = {};
  const errors = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") scores[STRATEGIES[i]] = r.value;
    else errors.push(`${STRATEGIES[i]}: ${r.reason?.message || "failed"}`);
  });
  return { url, scores, errors };
};

module.exports = { normalizeUrl, runOne, runPageSpeed, STRATEGIES };
