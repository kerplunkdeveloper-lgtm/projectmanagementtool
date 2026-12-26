import { KPI_DEFS, INACTIVE_STATUSES, COMPLETED_STATUSES, CREW_STATUS_TARGETS, PRIMARY_STATUSES, ALL_STATUSES } from "./shootConfig";

/* Generic ----------------------------------------------------------------- */

export const pad2 = (value) => String(value).padStart(2, "0");

export const idOf = (value) => {
  if (!value) return "";
  if (typeof value === "object") return String(value._id || value.id || "");
  return String(value);
};

export const apiError = (error, fallback = "Something went wrong") =>
  error?.response?.data?.message || error?.message || fallback;

export const fmtNum = (value) => new Intl.NumberFormat("en-IN").format(Number(value) || 0);

export const plural = (count, word, pluralWord) => `${fmtNum(count)} ${count === 1 ? word : pluralWord || `${word}s`}`;

export const isHttpUrl = (value) => /^https?:\/\/\S+$/i.test(String(value || "").trim());

/* Dates (YYYY-MM-DD keys, local calendar days) ---------------------------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_BY_INDEX = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const toKey = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

export const parseKey = (key) => {
  const [y, m, d] = String(key || "").split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
};

export const isKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

export const todayKey = () => toKey(new Date());

export const addDays = (key, days) => {
  const date = parseKey(key);
  date.setDate(date.getDate() + days);
  return toKey(date);
};

export const addMonths = (key, months) => {
  const date = parseKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth() + months, 1));
};

export const diffDays = (from, to) => Math.round((parseKey(to) - parseKey(from)) / 86400000);

export const startOfMonthKey = (key) => {
  const date = parseKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth(), 1));
};

export const endOfMonthKey = (key) => {
  const date = parseKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
};

// Weeks start on Sunday.
export const startOfWeekKey = (key) => {
  const date = parseKey(key);
  date.setDate(date.getDate() - date.getDay());
  return toKey(date);
};

export const weekDays = (key) => {
  const start = startOfWeekKey(key);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
};

export const monthGrid = (key) => {
  const start = startOfWeekKey(startOfMonthKey(key));
  const end = addDays(startOfWeekKey(endOfMonthKey(key)), 6);
  return Array.from({ length: diffDays(start, end) + 1 }, (_, index) => addDays(start, index));
};

export const sameMonth = (a, b) => String(a).slice(0, 7) === String(b).slice(0, 7);

export const dayOfMonth = (key) => Number(String(key).slice(8, 10));

export const weekdayOf = (key) => WEEKDAYS_BY_INDEX[parseKey(key).getDay()];

export const isWeekend = (key) => [0, 6].includes(parseKey(key).getDay());

export const monthLabel = (key) => {
  const date = parseKey(key);
  return `${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
};

export const fmtDate = (key, { weekday = false, year = true } = {}) => {
  if (!isKey(key)) return "";
  const date = parseKey(key);
  const core = `${date.getDate()} ${MONTHS[date.getMonth()]}${year ? ` ${date.getFullYear()}` : ""}`;
  return weekday ? `${WEEKDAYS_BY_INDEX[date.getDay()]}, ${core}` : core;
};

export const rangeLabel = (from, to) => {
  if (!isKey(from) || !isKey(to)) return "";
  if (from === startOfMonthKey(from) && to === endOfMonthKey(from)) return monthLabel(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${fmtDate(from, { year: !sameYear })} – ${fmtDate(to)}`;
};

export const relativeDay = (key, today = todayKey()) => {
  if (!isKey(key)) return "";
  const days = diffDays(today, key);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1 && days < 7) return `In ${days} days`;
  if (days < -1 && days > -7) return `${-days} days ago`;
  return "";
};

const toDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const fmtDateTime = (value) => {
  const date = toDate(value);
  if (!date) return "";
  return `${fmtDate(toKey(date))}, ${fmtMinutes(date.getHours() * 60 + date.getMinutes())}`;
};

export const timeAgo = (value, now = Date.now()) => {
  const date = toDate(value);
  if (!date) return "";
  const seconds = Math.round((now - date.getTime()) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return fmtDate(toKey(date));
};

export const isoToKey = (value) => {
  if (!value) return "";
  const text = String(value);
  return isKey(text.slice(0, 10)) ? text.slice(0, 10) : "";
};

/* Times ("hh:mm AM" from the API, "HH:mm" from inputs) --------------------- */

export const minutesOf = (value) => {
  const text = String(value || "").trim().toUpperCase();
  if (!text) return null;
  const match = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  if (match[3]) {
    if (hours < 1 || hours > 12) return null;
    hours = match[3] === "AM" ? hours % 12 : (hours % 12) + 12;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
};

export const fmtMinutes = (total) => {
  if (total === null || total === undefined || Number.isNaN(total)) return "";
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  return `${hours % 12 || 12}:${pad2(minutes)} ${hours >= 12 ? "PM" : "AM"}`;
};

export const fmtTime = (value) => fmtMinutes(minutesOf(value));

export const to24 = (value) => {
  const total = minutesOf(value);
  return total === null ? "" : `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
};

export const timeRange = (schedule) => {
  const start = fmtTime(schedule?.startTime);
  const end = fmtTime(schedule?.endTime);
  return start && end ? `${start} – ${end}` : start;
};

export const shootWindow = (schedule) => {
  const start = minutesOf(schedule?.startTime);
  if (start === null) return null;
  const call = minutesOf(schedule?.callTime);
  const end = minutesOf(schedule?.endTime);
  return { from: call ?? start, start, to: end ?? start + 120 };
};

export const durationLabel = (schedule) => {
  const start = minutesOf(schedule?.startTime);
  const end = minutesOf(schedule?.endTime);
  if (start === null || end === null || end <= start) return "";
  const total = end - start;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours ? `${hours}h` : "", minutes ? `${minutes}m` : ""].filter(Boolean).join(" ");
};

/* People ------------------------------------------------------------------ */

const roleKey = (user) => String(user?.role?.name || user?.role || "").toLowerCase().replace(/[\s_]+/g, "");

export const avatarUrl = (user) => {
  if (!user || typeof user !== "object") return null;
  const image = user.profile?.profileImage ?? user.profileImage;
  return (typeof image === "object" ? image?.url : image) || user.profilePic || user.avatar || null;
};

export const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";

export const isActiveUser = (user) =>
  Boolean(user) && user.accountStatus !== "inactive" && user.employmentStatus !== "relieved";

export const isSmmCandidate = (user) => {
  const role = roleKey(user);
  if (role === "socialmediamanager" || role === "socialmediahead") return true;
  return /social/.test(`${user?.department || ""} ${user?.designation || ""}`.toLowerCase());
};

export const isSmmUser = (user) => {
  const role = roleKey(user);
  return (
    role === "socialmediamanager" ||
    role === "socialmediahead" ||
    String(user?.department || "").toLowerCase().includes("social media head")
  );
};

export const isCinematographer = (user) => {
  const role = roleKey(user);
  if (role === "admin" || role === "operationmanager") return false;
  return /cinema|video|camera|shoot/.test(`${user?.department || ""} ${user?.designation || ""}`.toLowerCase());
};

export const isProductionUser = (user) =>
  isCinematographer(user) ||
  /photo|edit|design|creative|production|motion|graphic/.test(
    `${user?.department || ""} ${user?.designation || ""}`.toLowerCase(),
  );

export const personSubtitle = (user) => user?.designation || user?.department || "";

// The SMM the backend would pick for a client (Client Master assignment).
export const smmForClient = (client, users) => {
  const assigned = (client?.assignedTo || []).map(idOf).filter(Boolean);
  if (!assigned.length) return "";
  const pool = users.filter((user) => assigned.includes(idOf(user)) && isActiveUser(user));
  const pick =
    pool.find((user) => isSmmUser(user)) ||
    pool.find((user) => /social/i.test(`${user.role?.name || user.role || ""} ${user.department || ""}`));
  return pick ? idOf(pick) : "";
};

/* Shoots ------------------------------------------------------------------ */

export const shootKey = (shoot) => isoToKey(shoot?.schedule?.shootDate || shoot?.date);

// "Day 2/3" for multi-day shoots ("" for single-day ones)
export const dayLabel = (shoot) =>
  Number(shoot?.dayNumber) > 0 ? `Day ${shoot.dayNumber}${shoot.seriesTotal ? `/${shoot.seriesTotal}` : ""}` : "";

// First and last date of a continuous (multi-day) shoot: { start, end } day keys, or null for a single day
export const seriesRange = (shoot) => {
  const start = isoToKey(shoot?.seriesStart);
  const end = isoToKey(shoot?.seriesEnd);
  return start && end && start !== end ? { start, end } : null;
};

// "1 Dec → 3 Dec" for continuous shoots, "" otherwise
export const seriesRangeText = (shoot) => {
  const range = seriesRange(shoot);
  return range ? `${fmtDate(range.start, { year: false })} → ${fmtDate(range.end, { year: false })}` : "";
};

export const shootCode = (shoot) => `SH-${idOf(shoot).slice(-6).toUpperCase()}`;

export const shootTitle = (shoot) => String(shoot?.title || "").trim() || `${shoot?.shootType || "Client"} shoot`;

export const clientOf = (shoot) => (shoot?.client && typeof shoot.client === "object" ? shoot.client : null);

export const clientName = (shoot) => clientOf(shoot)?.companyName || "Unknown client";

export const teamOf = (shoot) => {
  const list = [];
  if (shoot?.smm) list.push({ key: "smm", user: shoot.smm, role: "Social Media Manager", response: null });
  if (shoot?.assignedTo) {
    list.push({
      key: "lead",
      user: shoot.assignedTo,
      role: "Lead Cinematographer",
      // freelancers have no login, so there is no availability reply to wait for
      response: shoot.assignedTo.isFreelancer ? null : shoot.leadResponse || "Pending",
    });
  }
  (shoot?.crew || []).forEach((entry) => {
    if (!entry?.user) return;
    list.push({
      key: `crew-${idOf(entry.user)}`,
      user: entry.user,
      role: entry.role || "Supporting Crew",
      response: entry.response || "Pending",
    });
  });
  return list;
};

export const memberIds = (shoot) => [...new Set(teamOf(shoot).map((member) => idOf(member.user)).filter(Boolean))];

export const isMember = (shoot, userId) =>
  Boolean(userId) && (memberIds(shoot).includes(String(userId)) || idOf(shoot?.createdBy) === String(userId));

export const myResponse = (shoot, userId) => {
  if (!userId) return null;
  if (idOf(shoot?.assignedTo) === userId) return shoot.leadResponse || "Pending";
  const entry = (shoot?.crew || []).find((item) => idOf(item.user) === userId);
  return entry ? entry.response || "Pending" : null;
};

export const hasReport = (shoot) => Boolean(shoot?.completionReport?.submittedAt);

export const isCompleted = (shoot) => COMPLETED_STATUSES.includes(shoot?.status);

export const canRescheduleShoot = (shoot) =>
  Boolean(shoot?._can?.edit) && !["Shoot Completed", "Post Production", "Delivered", "Closed", "Cancelled"].includes(shoot?.status);

// Status options the current user can move a shoot to (the API re-checks every move).
export const statusTargets = (shoot, accessInfo) => {
  const access = accessInfo || {};
  const can = shoot?._can || {};
  const current = shoot?.status;
  if (!can.production) return [];
  if (current === "Closed" && !access.management) return [];
  const from = PRIMARY_STATUSES.indexOf(current);
  const completedIndex = PRIMARY_STATUSES.indexOf("Shoot Completed");
  return ALL_STATUSES.filter((target) => {
    if (target === current) return false;
    const to = PRIMARY_STATUSES.indexOf(target);
    if (["Post Production", "Delivered", "Closed"].includes(target) && from >= 0 && from < completedIndex) return false;
    if (target === "Shoot Completed" && !can.edit && hasReport(shoot)) return false;
    if (!can.edit) {
      if (!CREW_STATUS_TARGETS.includes(target) && target !== "Shoot Completed") return false;
      if (INACTIVE_STATUSES.includes(current)) return false;
      if (from >= 0 && to >= 0 && to < from) return false;
      return true;
    }
    if (from >= 0 && to >= 0 && to < from && !access.updateAll) return false;
    return true;
  });
};

/* Filters, sorting, grouping --------------------------------------------- */

export const activeFilterCount = (filters) =>
  ["q", "client", "smm", "cinematographer", "member", "shootType", "pubShoot", "location"].filter((key) => filters[key]).length +
  (filters.statuses?.length ? 1 : 0);

export const applyFilters = (shoots, filters) => {
  const query = String(filters.q || "").trim().toLowerCase();
  const location = String(filters.location || "").trim().toLowerCase();
  return shoots.filter((shoot) => {
    if (filters.client && idOf(shoot.client) !== filters.client) return false;
    if (filters.smm && idOf(shoot.smm) !== filters.smm) return false;
    if (filters.cinematographer && idOf(shoot.assignedTo) !== filters.cinematographer) return false;
    if (filters.member && !memberIds(shoot).includes(filters.member)) return false;
    if (filters.shootType && (shoot.shootType || "DSLR") !== filters.shootType) return false;
    if (filters.pubShoot === "pub" && !shoot.pubShoot) return false;
    if (filters.pubShoot === "normal" && shoot.pubShoot) return false;
    if (filters.statuses?.length && !filters.statuses.includes(shoot.status)) return false;
    if (location && !String(shoot.location || "").toLowerCase().includes(location)) return false;
    if (query) {
      const haystack = [
        shootTitle(shoot),
        clientName(shoot),
        shoot.location,
        shoot.shootType,
        shootCode(shoot),
        shoot.status,
        ...teamOf(shoot).map((member) => member.user?.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
};

// Mirrors the server's deliverable-driven status (autoAdvanceStatus) so the UI can update instantly.
export const predictStatus = (shoot) => {
  const items = [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])];
  if (!items.length) return shoot.status;
  const current = shoot.status;
  const notStarted = ["Planning", "Confirmed", "Ready to Shoot"];
  const allSettled = items.every((item) => item.done || item.carriedTo);
  const anyDone = items.some((item) => item.done);
  const origin = shoot.autoStatusFrom || "";
  if (anyDone && allSettled && [...notStarted, "In Progress"].includes(current)) return "Shoot Completed";
  if (anyDone && notStarted.includes(current)) return "In Progress";
  if (current === "Shoot Completed" && !allSettled && !shoot.completionReport?.submittedAt) return anyDone ? "In Progress" : origin || "In Progress";
  if (current === "In Progress" && !anyDone && origin) return origin;
  return current;
};

/* Quick filters + attention list ----------------------------------------- */

const isOpenShoot = (shoot) => !INACTIVE_STATUSES.includes(shoot.status) && !COMPLETED_STATUSES.includes(shoot.status) && shoot.status !== "In Progress";

export const isUpcoming = (shoot, today) => shootKey(shoot) >= today && isOpenShoot(shoot);
export const isUnassigned = (shoot) => !shoot.assignedTo;
// Date has passed but the shoot never moved past planning / confirmed / ready.
export const isOverdue = (shoot, today) => shootKey(shoot) < today && isOpenShoot(shoot);

export const QUICK_FILTERS = ["today", "next7", "awaiting", "unassigned", "overdue"];

export const matchesQuick = (shoot, quick, today) => {
  const day = shootKey(shoot);
  switch (quick) {
    case "today":
      return day === today;
    case "next7":
      return day >= today && day <= addDays(today, 7) && !INACTIVE_STATUSES.includes(shoot.status);
    case "awaiting":
      return isUpcoming(shoot, today) && shoot.status === "Planning";
    case "unassigned":
      return isUpcoming(shoot, today) && isUnassigned(shoot);
    case "overdue":
      return isOverdue(shoot, today);
    default:
      return true;
  }
};

export const quickCounts = (shoots, today) => {
  const counted = uniqueShoots(shoots);
  const result = {};
  QUICK_FILTERS.forEach((quick) => {
    result[quick] = counted.filter((shoot) => matchesQuick(shoot, quick, today)).length;
  });
  return result;
};

// Shoots that need a decision: overdue, still unconfirmed, or without a cinematographer.
export const attentionItems = (shoots, today, limit = 6) =>
  uniqueShoots(shoots)
    .map((shoot) => {
      if (isOverdue(shoot, today)) return { shoot, action: "Check status", flag: true };
      if (!isUpcoming(shoot, today)) return null;
      if (shoot.status === "Planning") return { shoot, action: "Confirm date", flag: true };
      if (isUnassigned(shoot)) return { shoot, action: "View shoot", flag: false };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => shootKey(a.shoot).localeCompare(shootKey(b.shoot)))
    .slice(0, limit);

export const compareShoots = (a, b) => {
  const day = shootKey(a).localeCompare(shootKey(b));
  if (day) return day;
  return (minutesOf(a.schedule?.startTime) ?? 0) - (minutesOf(b.schedule?.startTime) ?? 0);
};

export const groupByDay = (shoots) => {
  const map = new Map();
  shoots.forEach((shoot) => {
    const key = shootKey(shoot);
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(shoot);
  });
  map.forEach((list) => list.sort(compareShoots));
  return map;
};

// Same person booked on overlapping shoots that day (cancelled / postponed ignored).
export const detectConflicts = (shoots) => {
  const result = new Map();
  const byDay = new Map();
  shoots.forEach((shoot) => {
    if (INACTIVE_STATUSES.includes(shoot.status)) return;
    const key = shootKey(shoot);
    if (!key) return;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(shoot);
  });
  const note = (shoot, other, names) => {
    const id = idOf(shoot);
    if (!result.has(id)) result.set(id, []);
    result.get(id).push({ shoot: other, names });
  };
  byDay.forEach((list) => {
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      const windowA = shootWindow(a.schedule);
      if (!windowA) continue;
      // The social media manager is not a crew booking, so only the shoot crew can clash
      const teamA = new Map(
        teamOf(a)
          .filter((member) => member.key !== "smm")
          .map((member) => [idOf(member.user), member.user?.name || "Team member"]),
      );
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        const windowB = shootWindow(b.schedule);
        if (!windowB || windowA.from >= windowB.to || windowB.from >= windowA.to) continue;
        const shared = teamOf(b)
          .filter((member) => member.key !== "smm")
          .map((member) => idOf(member.user))
          .filter((id, index, all) => teamA.has(id) && all.indexOf(id) === index)
          .map((id) => teamA.get(id));
        if (!shared.length) continue;
        note(a, b, shared);
        note(b, a, shared);
      }
    }
  });
  return result;
};

// A continuous (multi-day) shoot counts as ONE shoot: keep one representative per series —
// the first day that is still open, otherwise the last day.
export const uniqueShoots = (shoots) => {
  const groups = new Map();
  const out = [];
  shoots.forEach((shoot) => {
    if (!shoot.seriesId) {
      out.push(shoot);
      return;
    }
    const id = String(shoot.seriesId);
    if (!groups.has(id)) {
      groups.set(id, []);
      out.push(id);
    }
    groups.get(id).push(shoot);
  });
  return out.map((item) => {
    if (typeof item !== "string") return item;
    const days = groups.get(item).slice().sort((x, y) => (shootKey(x) < shootKey(y) ? -1 : shootKey(x) > shootKey(y) ? 1 : 0));
    return days.find((day) => !INACTIVE_STATUSES.includes(day.status) && !COMPLETED_STATUSES.includes(day.status)) || days[days.length - 1];
  });
};

export const computeKpis = (allShoots) => {
  const shoots = uniqueShoots(allShoots);
  const counts = { total: shoots.length };
  const byStatus = {};
  shoots.forEach((shoot) => {
    byStatus[shoot.status] = (byStatus[shoot.status] || 0) + 1;
  });
  counts.awaiting = byStatus.Planning || 0;
  counts.confirmed = byStatus.Confirmed || 0;
  counts.ready = byStatus["Ready to Shoot"] || 0;
  counts.inProgress = byStatus["In Progress"] || 0;
  counts.completed = byStatus["Shoot Completed"] || 0;
  counts.post = byStatus["Post Production"] || 0;
  counts.delivered = byStatus.Delivered || 0;
  counts.reshoot = byStatus["Reshoot Required"] || 0;
  counts.cancelled = byStatus.Cancelled || 0;
  counts.closed = byStatus.Closed || 0;
  // DSLR vs phone split for every summary card.
  counts.split = {};
  KPI_DEFS.forEach((def) => {
    const rows = def.statuses ? shoots.filter((shoot) => def.statuses.includes(shoot.status)) : shoots;
    const phone = rows.filter((shoot) => shoot.shootType === "Phone Shoot").length;
    counts.split[def.key] = { dslr: rows.length - phone, phone };
  });
  return counts;
};

/* Date-range presets for list views --------------------------------------- */

export const RANGE_PRESETS = [
  { key: "month", label: "This month" },
  { key: "next30", label: "Next 30 days" },
  { key: "last30", label: "Last 30 days" },
  { key: "quarter", label: "This quarter" },
];

export const presetRange = (key, today = todayKey()) => {
  if (key === "next30") return { from: today, to: addDays(today, 29) };
  if (key === "last30") return { from: addDays(today, -29), to: today };
  if (key === "quarter") {
    const date = parseKey(today);
    const quarterStart = Math.floor(date.getMonth() / 3) * 3;
    return {
      from: toKey(new Date(date.getFullYear(), quarterStart, 1)),
      to: toKey(new Date(date.getFullYear(), quarterStart + 3, 0)),
    };
  }
  return { from: startOfMonthKey(today), to: endOfMonthKey(today) };
};

export const shiftRange = (range, direction) => {
  const isMonth = range.from === startOfMonthKey(range.from) && range.to === endOfMonthKey(range.from);
  if (isMonth) {
    const from = addMonths(range.from, direction);
    return { from, to: endOfMonthKey(from) };
  }
  const length = diffDays(range.from, range.to) + 1;
  return { from: addDays(range.from, direction * length), to: addDays(range.to, direction * length) };
};

