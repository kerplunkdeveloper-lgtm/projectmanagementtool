// Pure helpers for SEO keywords, goals, reporting periods and employee KPI scoring.
// No DB access — everything here is deterministic and unit-testable offline.
const cfg = require("../config/seo");

const round1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const numOrNull = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ───────────────────────── Keywords ─────────────────────────
const normText = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

// Identity of "the same keyword being tracked": text + location + device + engine
const keywordFingerprint = ({ keyword, location, device, searchEngine }) =>
  [normText(keyword), normText(location), normText(device || "Desktop"), normText(searchEngine || "Google")].join("|");

// Positive = moved up (e.g. 12 → 8 is +4). null when either side is unknown.
const positionChange = (previous, current) => (isNum(previous) && isNum(current) ? previous - current : null);

// Movement label for the register / reports
const movement = (previous, current, checked = true) => {
  if (!checked) return "Not checked";
  if (!isNum(current)) return isNum(previous) ? "Lost" : "Not ranking";
  if (!isNum(previous)) return "New";
  if (current < previous) return "Up";
  if (current > previous) return "Down";
  return "Same";
};

// RFC-4180-ish CSV parser: quoted fields, escaped quotes, CRLF, embedded newlines
const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
};

const HEADER_ALIASES = {
  keyword: ["keyword", "keywords", "query", "term", "search term"],
  group: ["group", "keyword group", "cluster", "topic"],
  intent: ["intent", "search intent"],
  targetUrl: ["url", "target url", "landing page", "page", "target page"],
  location: ["location", "target location", "geo", "city", "country"],
  device: ["device"],
  searchEngine: ["engine", "search engine"],
  position: ["position", "current position", "rank", "ranking", "pos", "current rank"],
  baselinePosition: ["baseline", "baseline position", "initial position", "start position"],
  searchVolume: ["volume", "search volume", "sv", "monthly volume"],
  priority: ["priority"],
  checkedAt: ["date", "checked", "last checked", "checked on", "check date"],
};

const matchEnum = (value, list) => list.find((x) => x.toLowerCase() === String(value).trim().toLowerCase()) || null;
const NOT_RANKING = new Set(["-", "—", "na", "n/a", "nr", "not ranking", "none", "null", ">100", "100+"]);

// Returns { rows: [...valid keyword rows], errors: [{ line, message }] }
const parseKeywordCsv = (text, { maxRows = 2000 } = {}) => {
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], errors: [{ line: 1, message: "The file needs a header row and at least one keyword" }] };

  const header = table[0].map((h) => normText(h));
  const col = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = header.findIndex((h) => aliases.includes(h));
    if (idx >= 0) col[field] = idx;
  }
  if (col.keyword === undefined) return { rows: [], errors: [{ line: 1, message: 'A "keyword" column is required' }] };
  if (table.length - 1 > maxRows) return { rows: [], errors: [{ line: 1, message: `Import is limited to ${maxRows} keywords at a time` }] };

  const rows = [];
  const errors = [];
  const seen = new Map();
  for (let r = 1; r < table.length; r += 1) {
    const line = r + 1;
    const get = (f) => (col[f] === undefined ? "" : String(table[r][col[f]] ?? "").trim());
    const keyword = get("keyword");
    if (!keyword) { errors.push({ line, message: "Keyword is empty" }); continue; }
    if (keyword.length > 200) { errors.push({ line, message: "Keyword is longer than 200 characters" }); continue; }

    const bad = [];
    const rec = { line, keyword, group: get("group"), targetUrl: get("targetUrl"), location: get("location") };

    const intentRaw = get("intent");
    rec.intent = intentRaw ? matchEnum(intentRaw, cfg.KEYWORD_INTENTS) : "";
    if (intentRaw && !rec.intent) bad.push(`Unknown intent "${intentRaw}"`);

    const deviceRaw = get("device");
    rec.device = deviceRaw ? matchEnum(deviceRaw, cfg.KEYWORD_DEVICES) : "Desktop";
    if (deviceRaw && !rec.device) bad.push(`Unknown device "${deviceRaw}"`);

    const engineRaw = get("searchEngine");
    rec.searchEngine = engineRaw ? matchEnum(engineRaw, cfg.KEYWORD_ENGINES) : "Google";
    if (engineRaw && !rec.searchEngine) bad.push(`Unknown search engine "${engineRaw}"`);

    const prioRaw = get("priority");
    rec.priority = prioRaw ? matchEnum(prioRaw, cfg.KEYWORD_PRIORITIES) : "Medium";
    if (prioRaw && !rec.priority) bad.push(`Unknown priority "${prioRaw}"`);

    // Blank = not supplied; "-", "NR", ">100" etc. = checked and not ranking; otherwise 1–1000
    const parsePos = (field) => {
      const raw = get(field);
      if (raw === "") return { value: null, provided: false };
      if (NOT_RANKING.has(raw.toLowerCase())) return { value: null, provided: true };
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 1000) {
        bad.push(`${field === "position" ? "Position" : "Baseline"} "${raw}" must be a whole number from 1 to 1000`);
        return { value: null, provided: false };
      }
      return { value: n, provided: true };
    };
    const pos = parsePos("position");
    rec.position = pos.value;
    rec.hasPosition = pos.provided;
    rec.baselinePosition = parsePos("baselinePosition").value;

    const volRaw = get("searchVolume");
    if (volRaw === "") rec.searchVolume = null;
    else {
      const v = Number(volRaw.replace(/,/g, ""));
      if (!Number.isFinite(v) || v < 0) bad.push(`Search volume "${volRaw}" is not a valid number`);
      else rec.searchVolume = Math.round(v);
    }

    const dateRaw = get("checkedAt");
    if (dateRaw) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw) || Number.isNaN(Date.parse(`${dateRaw}T00:00:00Z`))) bad.push(`Date "${dateRaw}" must be YYYY-MM-DD`);
      else rec.checkedAt = dateRaw;
    }

    if (bad.length) { errors.push({ line, message: bad.join("; ") }); continue; }

    const fp = keywordFingerprint(rec);
    if (seen.has(fp)) { errors.push({ line, message: `Duplicate of line ${seen.get(fp)} in this file` }); continue; }
    seen.set(fp, line);
    rows.push(rec);
  }
  return { rows, errors };
};

// Data-driven prompts from the keyword register (no model, no guesses).
// `list` items: { _id, keyword, currentPosition, previousPosition, searchVolume, targetUrl, priority, lastChecked }
const keywordOpportunities = (list, now = new Date()) => {
  const R = cfg.KEYWORD_RULES;
  const out = [];
  for (const k of list) {
    const base = { keywordId: k._id, keyword: k.keyword, priority: k.priority };
    if (isNum(k.currentPosition) && k.currentPosition >= R.strikingMin && k.currentPosition <= R.strikingMax) {
      out.push({ ...base, type: "Striking distance", detail: `Position ${k.currentPosition}${isNum(k.searchVolume) ? ` · ${k.searchVolume.toLocaleString("en-IN")} searches/mo` : ""}`, weight: (k.searchVolume || 0) + (21 - k.currentPosition) });
    }
    if (!k.targetUrl) out.push({ ...base, type: "No target URL", detail: "Map this keyword to the page that should rank", weight: 1 });
    const drop = positionChange(k.previousPosition, k.currentPosition);
    if (drop !== null && -drop >= R.significantDrop) out.push({ ...base, type: "Declined", detail: `Down ${-drop} positions (${k.previousPosition} → ${k.currentPosition})`, weight: 1000 - drop });
    if (isNum(k.previousPosition) && !isNum(k.currentPosition) && k.lastChecked) out.push({ ...base, type: "Lost ranking", detail: `Was position ${k.previousPosition}, no longer ranking`, weight: 2000 });
    const stale = !k.lastChecked || (now - new Date(k.lastChecked)) / 86400000 > R.staleDays;
    if (stale) out.push({ ...base, type: "Not checked recently", detail: k.lastChecked ? `Last checked more than ${R.staleDays} days ago` : "Never checked", weight: 0 });
  }
  return out.sort((a, b) => b.weight - a.weight);
};

// ───────────────────────── Periods ─────────────────────────
const pad = (n) => String(n).padStart(2, "0");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// YYYY-MM | YYYY-Qn | YYYY → { key, type, label, start, end } (IST calendar days)
const periodWindow = (key) => {
  let m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(key || "");
  if (m) {
    const y = Number(m[1]); const mo = Number(m[2]);
    return { key, type: "Monthly", label: `${MONTHS[mo - 1]} ${y}`, start: `${y}-${pad(mo)}-01`, end: `${y}-${pad(mo)}-${pad(lastDay(y, mo))}` };
  }
  m = /^(\d{4})-Q([1-4])$/.exec(key || "");
  if (m) {
    const y = Number(m[1]); const q = Number(m[2]); const sm = (q - 1) * 3 + 1;
    return { key, type: "Quarterly", label: `Q${q} ${y}`, start: `${y}-${pad(sm)}-01`, end: `${y}-${pad(sm + 2)}-${pad(lastDay(y, sm + 2))}` };
  }
  m = /^(\d{4})$/.exec(key || "");
  if (m) return { key, type: "Annual", label: m[1], start: `${m[1]}-01-01`, end: `${m[1]}-12-31` };
  return null;
};

// "Previous equivalent period": the month before, the quarter before, the year before
const previousPeriodKey = (key) => {
  let m = /^(\d{4})-(\d{2})$/.exec(key || "");
  if (m) {
    let y = Number(m[1]); let mo = Number(m[2]) - 1;
    if (mo === 0) { mo = 12; y -= 1; }
    return `${y}-${pad(mo)}`;
  }
  m = /^(\d{4})-Q([1-4])$/.exec(key || "");
  if (m) return Number(m[2]) === 1 ? `${Number(m[1]) - 1}-Q4` : `${m[1]}-Q${Number(m[2]) - 1}`;
  m = /^(\d{4})$/.exec(key || "");
  if (m) return String(Number(m[1]) - 1);
  return null;
};

// The period key of a given type that contains a date
const periodKeyFor = (type, ymd) => {
  if (type === "Monthly") return ymd.slice(0, 7);
  if (type === "Quarterly") return `${ymd.slice(0, 4)}-Q${Math.floor((Number(ymd.slice(5, 7)) - 1) / 3) + 1}`;
  return ymd.slice(0, 4);
};

const overlaps = (a, b) => a.start <= b.end && b.start <= a.end;

const pctChange = (current, previous) => {
  if (!isNum(current) || !isNum(previous) || previous === 0) return null;
  return round1(((current - previous) / Math.abs(previous)) * 100);
};

// ───────────────────────── Goals ─────────────────────────
// Progress from baseline toward target, 0–100. Works for increase AND decrease goals
// (e.g. position 20 → 10) because the sign of (target − baseline) carries the direction.
const goalProgress = ({ baselineValue, targetValue, actualValue }) => {
  if (!isNum(targetValue) || !isNum(actualValue)) return null;
  const base = isNum(baselineValue) ? baselineValue : 0;
  const span = targetValue - base;
  if (span === 0) return actualValue === targetValue ? 100 : 0;
  return round1(clamp(((actualValue - base) / span) * 100, 0, 100));
};

// ───────────────────────── CSV export ─────────────────────────
const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

// ───────────────────────── Employee KPI ─────────────────────────
const firstSubmittedAt = (t) => {
  const first = (t.seo?.review || []).find((r) => r.action === "submitted");
  return first?.at || t.seo?.completion?.submittedAt || t.completedAt || null;
};

// Raw task-based KPI inputs for ONE employee. Only verified work counts as delivered;
// tasks with an approved exemption (client delay / blocker) are excluded from the denominators.
// `tasks`: SEO (non-developer) tasks due inside the KPI month.
const kpiTaskMetrics = (tasks, nowMs = Date.now()) => {
  const live = tasks.filter((t) => t.status !== "Rejected");
  const due = live.filter((t) => t.dueDate && new Date(t.dueDate).getTime() <= nowMs); // not due yet ≠ missed
  const counted = due.filter((t) => !t.seo?.exemption?.type);
  const exempt = due.length - counted.length;

  const linked = counted.filter((t) => t.seo?.commitment);
  const planned = linked.reduce((a, t) => a + Math.max(Number(t.seo?.plannedQty) || 0, 0), 0);
  const verified = linked.reduce((a, t) => {
    if (t.status !== "Completed") return a;
    const p = Math.max(Number(t.seo?.plannedQty) || 0, 0);
    const v = t.seo?.actualQty != null ? Math.max(Number(t.seo.actualQty), 0) : p;
    return a + Math.min(p, v); // over-delivery on one item never hides a miss on another
  }, 0);

  const onTime = counted.filter((t) => {
    if (t.status !== "Completed") return false;
    const at = firstSubmittedAt(t);
    return at && new Date(at).getTime() <= new Date(t.dueDate).getTime();
  }).length;

  const done = live.filter((t) => t.status === "Completed");
  const firstPass = done.filter((t) => !(t.seo?.review || []).some((r) => r.action === "changes_requested")).length;

  return {
    commitment: { value: planned > 0 ? round1((verified / planned) * 100) : null, planned, verified },
    onTime: { value: counted.length ? round1((onTime / counted.length) * 100) : null, onTime, counted: counted.length, exempt },
    quality: { rawValue: done.length ? round1((firstPass / done.length) * 100) : null, firstPass, reviewed: done.length },
  };
};

// Combine component values into weighted scores. A component with no data is "not applicable"
// and its weight is redistributed — nobody is scored zero for something that never applied to them.
const scoreKpi = (values, profile) => {
  const weights = profile.weights;
  const targets = profile.targets;
  const components = cfg.KPI_COMPONENTS.map(({ key, label }) => {
    const value = values[key]?.value;
    const applicable = isNum(value);
    const target = Number(targets[key]) || 100;
    return {
      key, label,
      weight: Number(weights[key]) || 0,
      target,
      value: applicable ? round1(value) : null,
      score: applicable ? round1(Math.min(100, (value / target) * 100)) : null,
      applicable,
      detail: values[key]?.detail || null,
    };
  });
  const live = components.filter((c) => c.applicable && c.weight > 0);
  const totalWeight = live.reduce((a, c) => a + c.weight, 0);
  const total = totalWeight > 0 ? round1(live.reduce((a, c) => a + c.score * c.weight, 0) / totalWeight) : null;
  const allWeight = components.reduce((a, c) => a + c.weight, 0);
  return { components, total, coverage: allWeight > 0 ? round1((totalWeight / allWeight) * 100) : 0 };
};

// Validate an admin-supplied KPI profile. Returns an error string or null.
const kpiProfileError = (p) => {
  if (!p || typeof p !== "object") return "Profile is missing";
  let sum = 0;
  for (const { key, label } of cfg.KPI_COMPONENTS) {
    const w = Number(p.weights?.[key]);
    const t = Number(p.targets?.[key]);
    if (!Number.isFinite(w) || w < 0 || w > 100) return `Weight for "${label}" must be between 0 and 100`;
    if (!Number.isFinite(t) || t < 1 || t > 100) return `Target for "${label}" must be between 1 and 100`;
    sum += w;
  }
  if (Math.abs(sum - 100) > 0.01) return `Weights must add up to 100 (currently ${round1(sum)})`;
  return null;
};

module.exports = {
  normText, keywordFingerprint, positionChange, movement, parseCsv, parseKeywordCsv, keywordOpportunities,
  periodWindow, previousPeriodKey, periodKeyFor, overlaps, pctChange, goalProgress,
  csvCell, toCsv, firstSubmittedAt, kpiTaskMetrics, scoreKpi, kpiProfileError, numOrNull, round1, isNum,
};
