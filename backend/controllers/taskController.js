const Task = require("../models/Task");
const Notification = require("../models/Notification");
const User = require("../models/User");
const Project = require("../models/Project");
const Client = require("../models/Client");
const { calculateBusinessMs, checkWithinBusinessHours } = require("../utils/businessHours");
// Tasks linked to a Shoot Calendar shoot are that shoot's production deliverables.
const { logDeliverableActivity } = require("../utils/shootActivity");
const { hasReviewStage } = require("../utils/reviewStage");


const hasActiveWork = async (userId, currentTaskId = null, currentSubtaskId = null) => {

  // Parent Task Check
  const activeTask = await Task.findOne({
    assignedTo: userId,
    status: { $in: ["In Progress", "In-Progress"] },
    ...(currentTaskId && { _id: { $ne: currentTaskId } }),
  }).select("_id").lean();


  if (activeTask) return true;

  // Subtask Check
  const activeSubtask = await Task.findOne({
    subtasks: {
      $elemMatch: {
        assignedTo: userId,
        status: { $in: ["In Progress", "In-Progress"] },
        ...(currentSubtaskId && { _id: { $ne: currentSubtaskId } }),
      },
    },
  }).select("_id").lean();

  return !!activeSubtask;
};

const getISTDateStr = (date = new Date()) => {
  try {
    return new Date(date).toLocaleDateString("en-US", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch (e) {
    return new Date(date).toDateString();
  }
};

const getProjectClientInfo = async (projectId) => {
  if (!projectId) return { clientId: null, clientName: "" };
  try {
    const proj = await Project.findById(projectId).populate("client", "companyName").lean();
    if (proj?.client) {
      const companyName = typeof proj.client === "object" ? proj.client.companyName : "";
      const clientId = proj.client._id || proj.client;
      return { clientId, clientName: companyName || "" };
    }
  } catch (e) {
    console.error("Error fetching project client info:", e);
  }
  return { clientId: null, clientName: "" };
};

const calculateSessionWorkingTime = (item, sessionEndTime = Date.now(), startHour = 9, endHour = 19, workingDays = [1, 2, 3, 4, 5, 6]) => {
  if (!item.actualStartTime) return 0;
  const start = new Date(item.actualStartTime).getTime();
  const end = new Date(sessionEndTime).getTime();
  if (isNaN(start) || isNaN(end) || end <= start) return 0;

  const rawBusinessMs = calculateBusinessMs(start, end, startHour, endHour, workingDays);
  return Math.max(0, rawBusinessMs);
};

const handleItemStatusTransition = (item, prevStatus, newStatus, userId, settings = {}, additionalData = {}) => {
  if (!newStatus || newStatus === prevStatus) return;

  const now = new Date();
  const nowMs = now.getTime();
  const todayStr = getISTDateStr(now);
  const currentDateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const startHour = settings.startHour ?? 9;
  const endHour = settings.endHour ?? 19;
  const workingDays = settings.workingDays && settings.workingDays.length > 0 ? settings.workingDays : [1, 2, 3, 4, 5, 6];

  let history = item.statusHistory ? JSON.parse(JSON.stringify(item.statusHistory)) : [];

  // Helper to close the last open status history entry
  const closeOpenHistoryEntry = (statusToClose, closeEndTime, durationMs = 0) => {
    for (let i = history.length - 1; i >= 0; i--) {
      if (!history[i].endTime && (!statusToClose || history[i].status === statusToClose)) {
        history[i].endTime = closeEndTime;
        history[i].duration = Math.max(0, Math.round(durationMs));
        break;
      }
    }
  };

  // 1. Handle LEAVING the previous status
  if (prevStatus === "In Progress") {
    // Designer was actively working; freeze / accrue session working time
    let sessionWorkedMs;

    if (newStatus === "Not Started" && item.actualStartTime) {
      // Calculate strict duration for Not Started to preserve exact time outside business hours
      sessionWorkedMs = Math.max(0, nowMs - new Date(item.actualStartTime).getTime());
    } else {
      sessionWorkedMs = calculateSessionWorkingTime(item, nowMs, startHour, endHour, workingDays);
    }

    item.totalTrackedTime = (item.totalTrackedTime || 0) + sessionWorkedMs;

    const sessionDateStr = item.actualStartTime
      ? new Date(item.actualStartTime).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      : currentDateStr;

    if (sessionDateStr === currentDateStr) {
      item.dailyTrackedTime = (item.dailyTrackedTime || 0) + sessionWorkedMs;
    }

    closeOpenHistoryEntry("In Progress", now, sessionWorkedMs);

    // Clear actualStartTime so frontend optimistic updates don't double count time
    item.actualStartTime = null;

  } else if (prevStatus === "On Hold") {
    // Leaving On Hold: calculate business-hour On Hold duration
    const holdStart = item.holdStartedAt || item.pausedAt || (history.length > 0 ? history[history.length - 1].startTime : now);
    const onHoldBusinessMs = calculateBusinessMs(holdStart, now, startHour, endHour, workingDays);
    item.holdEndedAt = now;

    let wasProductiveHold = false;
    for (let i = history.length - 1; i >= 0; i--) {
      if (!history[i].endTime && history[i].status === "On Hold") {
        if (history[i].reason === "Client Call" || history[i].reason === "Meeting") {
          wasProductiveHold = true;
        }
        break;
      }
    }

    if (wasProductiveHold) {
      item.totalTrackedTime = (item.totalTrackedTime || 0) + onHoldBusinessMs;
      const sessionDateStr = new Date(holdStart).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      if (sessionDateStr === currentDateStr) {
        item.dailyTrackedTime = (item.dailyTrackedTime || 0) + onHoldBusinessMs;
      }
    }

    closeOpenHistoryEntry("On Hold", now, onHoldBusinessMs);
  } else if (prevStatus === "Blocked") {
    // Leaving Blocked: calculate business-hour Blocked duration
    const blockedStart = item.blockedStartedAt || item.pausedAt || (history.length > 0 ? history[history.length - 1].startTime : now);
    const blockedBusinessMs = calculateBusinessMs(blockedStart, now, startHour, endHour, workingDays);
    item.blockedStartedAt = null;

    closeOpenHistoryEntry("Blocked", now, blockedBusinessMs);
  } else if (prevStatus === "In Review") {
    const reviewStart = item.reviewStartedAt || nowMs;
    const reviewBusinessMs = calculateBusinessMs(reviewStart, nowMs, startHour, endHour, workingDays);
    item.approvalWaitingMs = (item.approvalWaitingMs || 0) + reviewBusinessMs;
    const newCycle = {
      startedAt: reviewStart,
      completedAt: nowMs,
      durationMs: reviewBusinessMs,
    };
    item.reviewCycles = [...(item.reviewCycles || []), newCycle];
    item.lastReviewStartedAt = reviewStart;
    item.reviewStartedAt = null;

    closeOpenHistoryEntry("In Review", now, reviewBusinessMs);
  } else if (prevStatus === "Correction") {
    const correctionStart = item.pausedAt || (history.length > 0 ? history[history.length - 1].startTime : now);
    const correctionBusinessMs = calculateBusinessMs(correctionStart, now, startHour, endHour, workingDays);
    closeOpenHistoryEntry("Correction", now, correctionBusinessMs);
  } else if (prevStatus) {
    closeOpenHistoryEntry(prevStatus, now, 0);
  }

  // 2. Handle ENTERING the new status
  switch (newStatus) {
    case "Not Started":
      item.actualStartTime = null; // Reset today's timer to start from 00:00:00 when later placed in progress
      item.actualEndTime = null;
      item.pausedAt = null;
      item.holdStartedAt = null;
      item.holdEndedAt = null;
      item.autoPaused = false;

      history.push({
        status: "Not Started",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;

    case "In Progress": {
      const currentDateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const lastSessionDateStr = item.actualStartTime
        ? new Date(item.actualStartTime).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
        : null;

      let historyTodayWorkedMs = 0;
      let hasInProgressToday = false;
      if (Array.isArray(item.statusHistory)) {
        item.statusHistory.forEach((h) => {
          if (h.status !== "In Progress") return;
          let d = h.date;
          if (d && d.includes(",")) {
            try {
              d = new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
            } catch (e) { }
          }
          if (!d || d.includes(",")) {
            d = h.startTime ? new Date(h.startTime).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : null;
          }
          if (d === currentDateStr) {
            hasInProgressToday = true;
            historyTodayWorkedMs += (h.duration || 0);
          }
        });
      }

      if (!hasInProgressToday && (!lastSessionDateStr || lastSessionDateStr !== currentDateStr)) {
        // New day & no In Progress session today → start fresh daily counter
        item.dailyTrackedTime = 0;
      } else if (hasInProgressToday) {
        // Resuming today → ensure dailyTrackedTime reflects today's worked time
        item.dailyTrackedTime = Math.max(item.dailyTrackedTime || 0, historyTodayWorkedMs);
      }
      // If same day resume (e.g. On Hold -> In Progress), dailyTrackedTime continues accumulating — correct!

      item.actualStartTime = now;
      item.actualEndTime = null;
      item.completedAt = null;
      item.pausedAt = null;
      item.holdStartedAt = null;
      item.holdEndedAt = null;
      item.autoPaused = false;


      history.push({
        status: "In Progress",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;
    }

    case "On Hold":
      item.pausedAt = now;
      item.holdStartedAt = now;
      item.holdEndedAt = null;
      item.autoPaused = false;

      history.push({
        status: "On Hold",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
        reason: additionalData.reason || "",
        relatedTaskId: additionalData.relatedTaskId || null,
      });
      break;

    case "Blocked":
      item.pausedAt = now;
      item.blockedStartedAt = now;
      item.autoPaused = false;

      history.push({
        status: "Blocked",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
        reason: additionalData.reason || "",
        blockerType: additionalData.blockerType || "",
        blockedBy: additionalData.blockedBy || "",
        comment: additionalData.comment || "",
      });
      break;

    case "In Review":
      item.reviewStartedAt = nowMs;
      item.lastReviewStartedAt = nowMs;
      if (!item.actualEndTime) {
        item.actualEndTime = nowMs;
      }
      item.pausedAt = now;

      history.push({
        status: "In Review",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;

    case "Completed":
      item.completedAt = now;
      if (!item.actualEndTime) {
        item.actualEndTime = nowMs;
      }
      item.pausedAt = null;
      item.holdStartedAt = null;

      history.push({
        status: "Completed",
        startTime: now,
        endTime: now,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;

    case "Rejected":
      item.completedAt = now;
      if (!item.actualEndTime) {
        item.actualEndTime = nowMs;
      }
      item.pausedAt = null;
      item.holdStartedAt = null;

      history.push({
        status: "Rejected",
        startTime: now,
        endTime: now,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;

    case "Correction":
      item.pausedAt = now;
      // ✅ FIX Bug 3: Clear stale hold fields so future On Hold → leave doesn't
      // accidentally use an old holdStartedAt from a previous In Review cycle
      item.holdStartedAt = null;
      item.holdEndedAt = null;
      // Reset actualStartTime so next In Progress session starts a clean timer
      item.actualStartTime = null;

      history.push({
        status: "Correction",
        startTime: now,
        endTime: null,
        duration: 0,
        date: todayStr,
        user: userId,
      });
      break;
  }

  item.statusHistory = history;
};

const calculateItemWorkingTime = (item) => {
  // Use session history as the primary source of truth for total productive time.
  let totalTrackedTime = 0;
  let hasOpenSession = false;
  let openSessionStart = null;

  if (item.statusHistory && Array.isArray(item.statusHistory)) {
    item.statusHistory.forEach(h => {
      if (h.status === "In Progress") {
        if (h.endTime) {
          totalTrackedTime += h.duration || 0;
        } else {
          hasOpenSession = true;
          openSessionStart = h.startTime;
        }
      }
    });
  }

  // If there's an open session, calculate the time for the CURRENT session up to now
  // and add it to the historical total.
  if (hasOpenSession && openSessionStart && item.actualStartTime) {
    const start = new Date(item.actualStartTime).getTime();
    let end = Date.now();

    if (item.actualEndTime) {
      end = new Date(item.actualEndTime).getTime();
    } else if (item.status === "In Progress" && item.autoPaused) {
      end = item.pausedAt ? new Date(item.pausedAt).getTime() : Date.now();
    } else if (item.pausedAt && item.status !== "In Progress") {
      end = new Date(item.pausedAt).getTime();
    }

    const elapsed = end - start - totalPauseMs;
    totalTrackedTime += Math.max(0, elapsed);
  }

  return totalTrackedTime;
};





// @desc    Get all tasks
// @route   GET /api/tasks
// @access  Private

// ✅ FIX Bug: Debounce — run auto-pause check at most once every 55 seconds
// Prevents repeated DB writes on every API call when multiple users are active
let _lastSchedulerRunAt = 0;
const SCHEDULER_DEBOUNCE_MS = 55 * 1000; // 55 seconds

// Distinct Task.department values, cached briefly. Lets the department filter use an
// exact `$in` (index-friendly) instead of an unindexed case-insensitive `$regex`,
// which forced the whole `$or` into a full collection scan.
const _taskDeptCaches = new Map(); // one per company
const TASK_DEPT_CACHE_MS = 60 * 1000;
const getTaskDepartments = async () => {
  const company = require("../utils/tenant").key();
  const hit = _taskDeptCaches.get(company);
  if (hit && Date.now() - hit.at < TASK_DEPT_CACHE_MS) return hit.values;
  const values = (await Task.distinct("department")).filter(
    (v) => typeof v === "string" && v.trim()
  );
  _taskDeptCaches.set(company, { at: Date.now(), values });
  return values;
};

exports.getTasks = async (req, res) => {
  try {
    const now = Date.now();
    if (now - _lastSchedulerRunAt >= SCHEDULER_DEBOUNCE_MS) {
      _lastSchedulerRunAt = now;
      const { checkAndAutoPauseTasks } = require("../utils/officeHoursScheduler");
      const io = req.app ? req.app.get("io") : null;
      checkAndAutoPauseTasks(io).catch(err =>
        console.error("[Scheduler] checkAndAutoPauseTasks error:", err)
      );
    }

    const andConditions = [];

    const deptLower = (req.user?.department || "").toLowerCase().trim();
    const roleLower = (req.user?.role || "").toLowerCase().trim();
    const isSocialMediaManager =
      roleLower === "socialmediamanager" ||
      roleLower === "socialmediahead" ||
      roleLower === "socialmediaexecutive" ||
      roleLower.includes("social") ||
      deptLower.includes("social") ||
      deptLower.includes("smm");

    const isPrivileged =
      roleLower === "admin" ||
      roleLower.includes("admin") ||
      roleLower === "operationmanager" ||
      roleLower === "operation manager" ||
      roleLower.includes("operation") ||
      deptLower.includes("operation") ||
      deptLower.includes("managing partner") ||
      deptLower.includes("admin") ||
      isSocialMediaManager ||
      req.query.all === "true" ||
      req.query.status_overview === "true";

    const isSocialMediaHeadUser =
      !deptLower.includes("executive") &&
      !roleLower.includes("executive") &&
      (roleLower === "socialmediahead" ||
        roleLower === "socialmediamanager" ||
        deptLower.includes("social media head") ||
        deptLower.includes("social media manager") ||
        deptLower.includes("smm head"));

    const isSocialMediaExecutiveUser =
      !deptLower.includes("head") &&
      !roleLower.includes("head") &&
      (deptLower.includes("social media executive") ||
        (deptLower.includes("social") && deptLower.includes("executive")) ||
        (roleLower.includes("social") && roleLower.includes("executive")) ||
        (deptLower.includes("smm") && deptLower.includes("executive")));

    // If Social Media Head is querying status overview, restrict strictly to Chennai branch clients
    if (isSocialMediaHeadUser && req.query.status_overview === "true") {
      const chennaiClients = await Client.find({ branch: new RegExp("^chennai$", "i") }).select("_id").lean();
      const chennaiClientIds = chennaiClients.map((c) => c._id);
      const chennaiProjects = await Project.find({ client: { $in: chennaiClientIds } }).select("_id").lean();
      const chennaiProjectIds = chennaiProjects.map((p) => p._id);

      andConditions.push({
        $or: [
          { client: { $in: chennaiClientIds } },
          { project: { $in: chennaiProjectIds } },
        ],
      });
    }

    // If Social Media Executive is querying status overview, restrict strictly to tasks created by them
    if (isSocialMediaExecutiveUser && req.query.status_overview === "true") {
      andConditions.push({ createdBy: req.user._id });
    }

    if (req.query.my_tasks === "true" || req.query.myTasks === "true") {
      andConditions.push({
        $or: [
          { assignedTo: req.user._id },
          { "subtasks.assignedTo": req.user._id }
        ]
      });
      if (req.query.project && req.query.project !== "all") {
        andConditions.push({ project: req.query.project });
      }
    } else if (req.query.assignedTo) {
      andConditions.push({
        $or: [
          { assignedTo: req.query.assignedTo },
          { "subtasks.assignedTo": req.query.assignedTo }
        ]
      });
      if (req.query.project && req.query.project !== "all") {
        andConditions.push({ project: req.query.project });
      }
    } else if (req.query.project && req.query.project !== "all") {
      andConditions.push({ project: req.query.project });
      if (!isPrivileged) {
        andConditions.push({
          $or: [
            { createdBy: req.user._id },
            { assignedTo: req.user._id },
            { "subtasks.assignedTo": req.user._id },
            { project: req.query.project }
          ]
        });
      }
    } else {
      if (!isPrivileged) {
      const Client = require("../models/Client");
      const [assignedClients, usersInSameDept] = await Promise.all([
        Client.find({ assignedTo: req.user._id }).select("_id").lean(),
        req.user.department
          ? User.find({ department: req.user.department }).select("_id").lean()
          : Promise.resolve([])
      ]);

      const clientIds = assignedClients.map(c => c._id);
      const userIds = usersInSameDept.map(u => u._id);

      const [assignedProjects, projectsInDept] = await Promise.all([
        Project.find({ client: { $in: clientIds } }).select("_id").lean(),
        userIds.length > 0
          ? Project.find({ createdBy: { $in: userIds } }).select("_id").lean()
          : Promise.resolve([])
      ]);

      let projectIds = assignedProjects.map(p => p._id);
      const deptProjIds = projectsInDept.map(p => p._id.toString());

      // Merge projectIds avoiding duplicates
      const projectIdsSet = new Set([...projectIds.map(id => id.toString()), ...deptProjIds]);
      projectIds = Array.from(projectIdsSet);

      andConditions.push({
        $or: [
          { createdBy: req.user._id },
          { assignedTo: req.user._id },
          { "subtasks.assignedTo": req.user._id },
          { project: { $in: projectIds } }
        ]
      });
      }
    }

    if (req.query.department) {
      const deptStr = req.query.department.trim();
      const isGraphic = /graphic|design/i.test(deptStr);
      const isCinema = /cinema|video|edit/i.test(deptStr);
      let userDeptQuery;
      if (isGraphic) {
        userDeptQuery = {
          $or: [
            { department: { $regex: /graphic|design|ui|ux/i } },
            { role: { $regex: /graphic|design|ui|ux/i } }
          ]
        };
      } else if (isCinema) {
        userDeptQuery = {
          $or: [
            { department: { $regex: /cinema|video|edit|camera|shoot/i } },
            { role: { $regex: /cinema|video|edit|camera|shoot/i } }
          ]
        };
      } else {
        userDeptQuery = {
          $or: [
            { department: { $regex: deptStr, $options: "i" } },
            { role: { $regex: deptStr, $options: "i" } }
          ]
        };
      }

      let deptRegex;
      if (isGraphic) deptRegex = /graphic|design/i;
      else if (isCinema) deptRegex = /cinema|video|edit/i;
      else {
        try {
          deptRegex = new RegExp(deptStr, "i");
        } catch {
          deptRegex = new RegExp(deptStr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        }
      }

      const [usersInDept, taskDepartments] = await Promise.all([
        User.find(userDeptQuery).select("_id").lean(),
        getTaskDepartments(),
      ]);
      const userIds = usersInDept.map(u => u._id);
      const matchingDepartments = taskDepartments.filter((d) => deptRegex.test(d));

      const deptOr = [
        { assignedTo: { $in: userIds } },
        { "subtasks.assignedTo": { $in: userIds } },
      ];
      if (matchingDepartments.length > 0) {
        deptOr.push({ department: { $in: matchingDepartments } });
      }
      if (req.query.include_unassigned === 'true') {
        deptOr.push({ assignedTo: null }, { assignedTo: { $exists: false } });
      }
      andConditions.push({ $or: deptOr });
    }

    if (req.query.active_only === 'true') {
      const isMinimal = req.query.minimal === 'true';
      const daysBack = isMinimal ? 3 : (req.query.daysBack ? Math.max(1, parseInt(req.query.daysBack, 10)) : 7);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      if (isMinimal) {
        // Workload page: optimized minimal query — just status + recent updatedAt.
        // Avoids scanning completedAt/rejectedAt separate indexes (slow on large collections).
        andConditions.push({
          $or: [
            { status: { $nin: ['Completed', 'Rejected', 'Approved', 'Cancelled'] } },
            { updatedAt: { $gte: cutoffDate } },
          ]
        });
      } else {
        andConditions.push({
          $or: [
            { status: { $nin: ['Completed', 'Rejected', 'Approved', 'Cancelled'] } },
            { updatedAt: { $gte: cutoffDate } },
            { completedAt: { $gte: cutoffDate } },
            { rejectedAt: { $gte: cutoffDate } }
          ]
        });
      }
    }

    // Created-time range filter (used by Status Overview date filter)
    if (req.query.created_from || req.query.created_to) {
      const createdRange = {};
      const from = req.query.created_from ? new Date(req.query.created_from) : null;
      const to = req.query.created_to ? new Date(req.query.created_to) : null;
      if (from && !isNaN(from.getTime())) createdRange.$gte = from;
      if (to && !isNaN(to.getTime())) createdRange.$lte = to;
      if (Object.keys(createdRange).length > 0) {
        andConditions.push({ createdAt: createdRange });
      }
    }

    // Overdue filter: open tasks whose due date is before `due_before`
    if (req.query.overdue === "true") {
      const dueBefore = req.query.due_before ? new Date(req.query.due_before) : new Date();
      if (!isNaN(dueBefore.getTime())) {
        andConditions.push({
          dueDate: { $lt: dueBefore },
          status: { $nin: ["Completed", "Rejected"] },
        });
      }
    }

    const query = andConditions.length > 1
      ? { $and: andConditions }
      : (andConditions[0] || {});

    // Add Cache-Control header for minimal (workload) requests — browsers/CDN cache 30s
    if (req.query.minimal === 'true') {
      res.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
    }

    // Optional `limit` → newest-created tasks first (used for fast first paint on My Tasks;
    // the full list is fetched in the background).
    const limitNum = parseInt(req.query.limit, 10);
    const isStatusOverview = req.query.status_overview === "true";
    let mongooseQuery = Task.find(query).sort(
      limitNum > 0 || isStatusOverview ? { createdAt: -1 } : { updatedAt: -1 }
    );
    if (limitNum > 0) {
      mongooseQuery = mongooseQuery.limit(Math.min(limitNum, 500));
    }

    if (req.query.minimal === "true") {
      // Blazing fast minimal mode for Workload & fast overviews (<30ms)
      mongooseQuery = mongooseQuery
        .populate({
          path: "project",
          select: "name client",
          populate: {
            path: "client",
            select: "companyName color icon assignedTo branch",
          },
        })
        .populate("client", "companyName color icon assignedTo branch")
        .populate({
          path: "createdBy",
          select: "name email department role profile",
          populate: { path: "profile", select: "profileImage" },
        })
        .populate({
          path: "assignedTo",
          select: "name email department role profile",
          populate: { path: "profile", select: "profileImage" },
        })
        .select(
          "-comments -attachments -feedbacks -correctionHistory -rejectionHistory -activities -reviewCycles -subtasks.comments -subtasks.attachments -subtasks.feedbacks -subtasks.correctionHistory -subtasks.rejectionHistory -subtasks.reviewCycles"
        );
    } else {
      // Always populate essential relationships needed for lists and boards
      mongooseQuery = mongooseQuery
        .populate({
          path: "project",
          select: "name client",
          populate: {
            path: "client",
            select: "companyName color icon branch",
          },
        })
        .populate("client", "companyName color icon branch")
        .populate({
          path: "assignedTo",
          select: "name email department role designation profile",
          populate: { path: "profile", select: "profileImage" },
        })
        .populate({
          path: "createdBy",
          select: "name email department role designation profile",
          populate: { path: "profile", select: "profileImage" },
        })
        .populate({
          path: "subtasks.assignedTo",
          select: "name email department role designation",
        });

      if (req.query.full === "true") {
        mongooseQuery = mongooseQuery
          .populate("comments.user", "name email department")
          .populate("attachments.uploadedBy", "name email department")
          .populate("feedbacks.addedBy", "name email department")
          .populate("correctionHistory.requestedBy", "name email department")
          .populate("rejectionHistory.rejectedBy", "name email department");
      } else if (isStatusOverview) {
        // Status Overview: send ONLY the fields the table uses (much smaller payload)
        mongooseQuery = mongooseQuery.select(
          [
            "title status priority workType department contentType type",
            "client project assignedTo createdBy createdByName",
            "startDate dueDate createdAt updatedAt completedAt actualStartTime autoPaused",
            "holdReason reason reviewStartedAt lastReviewStartedAt approvalWaitingMs reviewCycles.startedAt",
            "totalTrackedTime",
            "statusHistory.status statusHistory.reason statusHistory.comment statusHistory.startTime statusHistory.endTime statusHistory.duration statusHistory.relatedTaskId",
            "correctionHistory.reason rejectionHistory.reason",
            "subtasks.assignedTo subtasks.status subtasks.client subtasks.totalTrackedTime subtasks.actualStartTime subtasks.autoPaused subtasks.holdReason subtasks.reason",
            "subtasks.statusHistory.status subtasks.statusHistory.reason subtasks.statusHistory.comment subtasks.statusHistory.startTime subtasks.statusHistory.endTime subtasks.statusHistory.duration subtasks.statusHistory.relatedTaskId",
          ].join(" ")
        )
        // Hold reason "Another Task" → show which task it was paused for
        .populate({ path: "statusHistory.relatedTaskId", select: "title" });
      } else {
        // Omit massive nested arrays (comments, attachments, feedbacks, histories) for blazing fast speed (<50ms)
        mongooseQuery = mongooseQuery.select(
          "-comments -attachments -feedbacks -correctionHistory -rejectionHistory -activities -subtasks.comments -subtasks.attachments -subtasks.feedbacks -subtasks.correctionHistory -subtasks.rejectionHistory -subtasks.reviewCycles -subtasks.activities"
        );
      }
    }

    const tasks = await mongooseQuery.lean();

    // Ensure client is directly available on all tasks
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      if (!t.client && t.project?.client) {
        t.client = t.project.client;
      }
    }

    res.status(200).json({
      success: true,
      count: tasks.length,
      data: tasks,
    });
  } catch (err) {
    console.error("[getTasks Error]:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// Helper for comparing date only — uses IST timezone to avoid UTC midnight offset bug
const isSameDay = (d1, d2) => {
  if (!d1 || !d2) return false;
  try {
    const opts = { timeZone: "Asia/Kolkata" };
    const s1 = new Date(d1).toLocaleDateString("en-CA", opts);
    const s2 = new Date(d2).toLocaleDateString("en-CA", opts);
    return s1 === s2 && s1 !== "1970-01-01";
  } catch (e) {
    return false;
  }
};

// @desc    Create a new task
// @route   POST /api/tasks
// @access  Private/Admin/OperationManager
exports.createTask = async (req, res) => {
  try {
    req.body.createdBy = req.user._id;

    // Shoot deliverables: one task per deliverable name on a shoot.
    if (req.body.shoot) {
      if (!/^[a-f\d]{24}$/i.test(String(req.body.shoot))) {
        return res.status(400).json({ success: false, message: "Invalid shoot" });
      }
      const title = String(req.body.title || "").trim();
      if (title) {
        const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const duplicate = await Task.exists({ shoot: req.body.shoot, title: { $regex: `^${escaped}$`, $options: "i" } });
        if (duplicate) {
          return res.status(409).json({ success: false, message: `"${title}" already exists for this shoot` });
        }
      }
    }

    // Auto-set start date to creation date
    const now = new Date();
    req.body.startDate = now;

    // Auto-resolve project if client is provided without project
    if (!req.body.project && req.body.client) {
      const Client = require("../models/Client");
      let proj = await Project.findOne({ client: req.body.client, isSeo: { $ne: true } });
      if (!proj) {
        const clientDoc = await Client.findById(req.body.client);
        proj = await Project.create({
          name: clientDoc ? `${clientDoc.companyName} Tasks` : "General Tasks",
          client: req.body.client,
          createdBy: req.user._id,
        });
      }
      req.body.project = proj._id;
    }

    // Check business hours when creating task/subtask set to In Progress
    const isTaskInProgress = req.body.status === "In Progress";
    const hasSubtaskInProgress = req.body.subtasks && Array.isArray(req.body.subtasks) && req.body.subtasks.some(s => s.status === "In Progress");

    if (isTaskInProgress || hasSubtaskInProgress) {
      const isBizHours = await checkWithinBusinessHours();
      if (!isBizHours) {
        return res.status(400).json({
          success: false,
          isOfficeHoursEnded: true,
          workingTimeMs: 0,
          pausedAt: null,
          message: "Office working hours have ended. Work can only be set to In Progress during business hours."
        });
      }
    }

    if (isSameDay(req.body.startDate, req.body.dueDate)) {
      req.body.priority = "Top High";
    }
    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      req.body.subtasks.forEach((sub) => {
        if (isSameDay(sub.startDate, sub.dueDate)) {
          sub.priority = "Top High";
        }
      });
    }

    // Validate that assignee is an active employee
    if (req.body.assignedTo) {
      const assignee = await User.findById(req.body.assignedTo);
      if (assignee && (assignee.employmentStatus === 'relieved' || assignee.accountStatus === 'inactive')) {
        return res.status(400).json({
          success: false,
          message: 'Cannot assign tasks to a relieved/inactive employee.',
        });
      }
    }
    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      for (const sub of req.body.subtasks) {
        if (sub.assignedTo) {
          const subAssignee = await User.findById(sub.assignedTo);
          if (subAssignee && (subAssignee.employmentStatus === 'relieved' || subAssignee.accountStatus === 'inactive')) {
            return res.status(400).json({
              success: false,
              message: 'Cannot assign subtasks to a relieved/inactive employee.',
            });
          }
        }
      }
    }

    const initialStatus = req.body.status || "Not Started";
    const todayStr = getISTDateStr(now);
    if (!req.body.statusHistory || req.body.statusHistory.length === 0) {
      req.body.statusHistory = [
        {
          status: initialStatus,
          startTime: now,
          endTime: null,
          duration: 0,
          date: todayStr,
          user: req.user._id,
        }
      ];
    }
    if (initialStatus === "In Progress" && !req.body.actualStartTime) {
      req.body.actualStartTime = now;
    }

    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      req.body.subtasks = req.body.subtasks.map(sub => {
        sub.startDate = now;
        const subStatus = sub.status || "Not Started";
        if (!sub.statusHistory || sub.statusHistory.length === 0) {
          sub.statusHistory = [
            {
              status: subStatus,
              startTime: now,
              endTime: null,
              duration: 0,
              date: todayStr,
              user: sub.assignedTo || req.user._id,
            }
          ];
        }
        if (subStatus === "In Progress" && !sub.actualStartTime) {
          sub.actualStartTime = now;
        }
        return sub;
      });
    }

    const task = await Task.create(req.body);
    if (task.shoot) {
      await logDeliverableActivity(task, req.user._id, { created: true });
      const ioForShoot = req.app.get("io");
      if (ioForShoot) ioForShoot.emit("shoot_activity", { shootId: task.shoot });
    }

    const populatedTask = await Task.findById(task._id)
      .populate({
        path: "project",
        select: "name client",
        populate: {
          path: "client",
          select: "companyName color icon"
        }
      })
      .populate({
        path: "assignedTo",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "createdBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "subtasks.assignedTo",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      });

    // Real-time Notification
    if (task.assignedTo) {
      const { clientId, clientName } = await getProjectClientInfo(task.project);
      const messageText = clientName
        ? `You have been assigned to the task "${task.title}" for client "${clientName}".`
        : `You have been assigned to the task "${task.title}".`;

      const notification = await Notification.create({
        recipient: task.assignedTo,
        sender: req.user._id,
        type: "task_assigned",
        message: messageText,
        task: task._id,
        project: task.project,
        client: clientId,
        clientName: clientName,
      });

      const io = req.app.get("io");
      if (io) {
        const populatedNotification = await Notification.findById(notification._id)
          .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
          .populate({ path: "client", select: "companyName" })
          .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
        io.to(task.assignedTo.toString()).emit("notification", populatedNotification);
      }
    }

    const io = req.app.get("io");
    if (io) {
      io.emit("task_updated", { taskId: task._id, action: "create", task: populatedTask });
      io.emit("task_created", { taskId: task._id, task: populatedTask });
    }

    res.status(201).json({
      success: true,
      data: populatedTask,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// @desc    Update a task (including status or adding subtasks)
// @route   PUT /api/tasks/:id
// @access  Private
exports.updateTask = async (req, res) => {
  try {
    const currentUserId = req.user._id ? req.user._id.toString() : req.user.id;

    // .........................................Prevent overriding read-only fields on update..........................................      
    delete req.body.createdBy;
    delete req.body.project;

    let task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    // SEO tasks: a completion report is needed to go to review, and only verified work counts toward commitments
    if (task.seo && req.body.status === "In Review" && task.status !== "In Review") {
      const submitError = require("./seoController").submissionError(task);
      if (submitError) return res.status(400).json({ success: false, message: submitError });
    }
    if (task.seo && req.body.status === "Completed" && task.status !== "Completed") {
      const verifyError = require("./seoController").verificationError(req.user, task);
      if (verifyError) return res.status(403).json({ success: false, message: verifyError });
    }
    // SEO metadata is only ever changed through the SEO endpoints, never through the generic task update
    delete req.body.seo;
    if (task.seo) {
      // Blocked needs a full blocker record; leaving Blocked archives it
      const blockError = require("./seoTaskExtrasController").beforeStatusChange(task, req);
      if (blockError) return res.status(400).json({ success: false, message: blockError });
    }

    // Validate that new assignee is an active employee
    if (req.body.assignedTo) {
      const assignee = await User.findById(req.body.assignedTo);
      if (assignee && (assignee.employmentStatus === 'relieved' || assignee.accountStatus === 'inactive')) {
        return res.status(400).json({
          success: false,
          message: 'Cannot assign tasks to a relieved/inactive employee.',
        });
      }
    }
    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      for (const sub of req.body.subtasks) {
        if (sub.assignedTo) {
          const subAssignee = await User.findById(sub.assignedTo);
          if (subAssignee && (subAssignee.employmentStatus === 'relieved' || subAssignee.accountStatus === 'inactive')) {
            return res.status(400).json({
              success: false,
              message: 'Cannot assign subtasks to a relieved/inactive employee.',
            });
          }
        }
      }
    }

    // "In Review" is only for Graphic Designer and Cinematographer work (SEO tasks keep their own QC review)
    if (!task.seo) {
      const reviewOwners = [];
      if (req.body.status === "In Review" && task.status !== "In Review") {
        reviewOwners.push(req.body.assignedTo !== undefined ? req.body.assignedTo : task.assignedTo);
      }
      for (const sub of Array.isArray(req.body.subtasks) ? req.body.subtasks : []) {
        if (sub.status !== "In Review") continue;
        const prevSub = task.subtasks?.find((s) => String(s._id) === String(sub._id));
        if (prevSub?.status === "In Review") continue;
        reviewOwners.push(sub.assignedTo || task.assignedTo);
      }
      for (const ownerId of reviewOwners) {
        const owner = ownerId
          ? await User.findById(ownerId).select("role department designation").lean()
          : { department: req.body.department ?? task.department };
        if (!hasReviewStage(owner)) {
          return res.status(400).json({
            success: false,
            message: "In Review is only for Graphic Designer and Cinematographer tasks. Mark this as Completed instead.",
          });
        }
      }
    }

    const previousStatus = task.status;
    const previousAssignee = task.assignedTo;
    const previousSubtasks = task.subtasks ? JSON.parse(JSON.stringify(task.subtasks)) : [];

    // Check business hours when setting task/subtask to In Progress
    let tryingToStartTask = false;
    let targetItem = null;

    if (req.body.status === "In Progress" && (previousStatus !== "In Progress" || (previousStatus === "In Progress" && !task.actualStartTime))) {
      tryingToStartTask = true;
      targetItem = task;
    }

    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      for (const sub of req.body.subtasks) {
        const prevSub = previousSubtasks.find(p => p._id?.toString() === sub._id?.toString());
        if (sub.status === "In Progress" && (!prevSub || prevSub.status !== "In Progress" || (prevSub.status === "In Progress" && !prevSub.actualStartTime))) {
          tryingToStartTask = true;
          targetItem = prevSub || sub;
          break;
        }
      }
    }

    if (tryingToStartTask) {
      const isBizHours = await checkWithinBusinessHours();
      if (!isBizHours) {
        const workingTimeMs = targetItem ? calculateItemWorkingTime(targetItem) : 0;
        const OfficeSettings = require("../models/OfficeSettings");
        const settings = await OfficeSettings.findOne({ key: "global" }) || { endHour: 19 };

        const dateStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const hourStr = String(settings.endHour || 19).padStart(2, "0");
        const pausedAtTime = new Date(`${dateStr}T${hourStr}:00:00+05:30`);

        return res.status(400).json({
          success: false,
          isOfficeHoursEnded: true,
          workingTimeMs,
          pausedAt: pausedAtTime,
          message: "Office working hours have ended. Work can only be set to In Progress during business hours."
        });
      }
    }

    // Reset autoPaused when task is set to In Progress
    if (req.body.status === "In Progress") {
      req.body.autoPaused = false;
    }


    // .........................................Time tracking logic for parent task...........................................
    const OfficeSettings = require("../models/OfficeSettings");
    const officeSettings = (await OfficeSettings.findOne({ key: "global" })) || {
      startHour: 9,
      endHour: 19,
      workingDays: [1, 2, 3, 4, 5, 6],
    };

    if (req.body.status && (req.body.status !== previousStatus || (req.body.status === "In Progress" && !task.actualStartTime))) {
      if (req.body.status === "In Progress") {
        if (task.assignedTo) {
          const hasActive = await hasActiveWork(
            task.assignedTo,
            task._id,
            null
          );

          if (hasActive) {
            return res.status(409).json({
              success: false,
              message: "You already have one active task or subtask.",
            });
          }
        }
      }

      if (req.body.status === "On Hold") {
        if (!task.actualStartTime && !task.totalTrackedTime) {
          return res.status(400).json({
            message: "Please start the task by setting its status to 'In Progress' first before placing it on hold.",
          });
        }
      }

      if (req.body.status === "In Review") {
        if (!task.actualStartTime && !task.totalTrackedTime) {
          return res.status(400).json({
            message: "Please start the task by setting its status to 'In Progress' first before submitting it for review.",
          });
        }
      }

      if (req.body.status === "Correction") {
        const nextRev = (task.revisions || 0) + 1;
        req.body.revisions = nextRev;
        const corrReason = req.body.correctionReason || req.body.reason || "Corrections requested";
        const corrEntry = {
          revision: nextRev,
          reason: corrReason,
          requestedBy: req.user._id,
          requestedAt: new Date(),
        };
        req.body.correctionHistory = [...(task.correctionHistory || []), corrEntry];
        const corrFeedback = {
          type: "Correction",
          text: corrReason,
          addedBy: req.user._id,
          addedAt: new Date(),
        };
        req.body.feedbacks = [...(task.feedbacks || []), corrFeedback];
      }

      if (req.body.status === "Rejected") {
        const rejReason = req.body.rejectionReason || req.body.reason || "Task rejected";
        const rejEntry = {
          reason: rejReason,
          rejectedBy: req.user._id,
          rejectedAt: new Date(),
        };
        if (req.body.rejectionHistory && Array.isArray(req.body.rejectionHistory)) {
          req.body.rejectionHistory = req.body.rejectionHistory.map((item) => ({
            ...item,
            rejectedBy: item.rejectedBy || req.user._id,
            rejectedAt: item.rejectedAt || new Date(),
          }));
        } else {
          req.body.rejectionHistory = [...(task.rejectionHistory || []), rejEntry];
        }
        const rejFeedback = {
          type: "Rejected",
          text: rejReason,
          addedBy: req.user._id,
          addedAt: new Date(),
        };
        req.body.feedbacks = [...(task.feedbacks || []), rejFeedback];
      }

      handleItemStatusTransition(task, previousStatus, req.body.status, req.user._id, officeSettings, req.body);

      req.body.statusHistory = task.statusHistory;
      req.body.totalTrackedTime = task.totalTrackedTime;
      req.body.dailyTrackedTime = task.dailyTrackedTime;
      req.body.actualStartTime = task.actualStartTime;
      req.body.actualEndTime = task.actualEndTime;
      req.body.holdStartedAt = task.holdStartedAt;
      req.body.holdEndedAt = task.holdEndedAt;
      req.body.blockedStartedAt = task.blockedStartedAt;
      req.body.pausedAt = task.pausedAt;
      req.body.autoPaused = task.autoPaused;
      req.body.reviewStartedAt = task.reviewStartedAt;
      req.body.lastReviewStartedAt = task.lastReviewStartedAt;
      req.body.approvalWaitingMs = task.approvalWaitingMs;
      req.body.reviewCycles = task.reviewCycles;
      req.body.completedAt = task.completedAt;
    }

    // .........................................Time tracking logic for subtasks...........................................
    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      for (const sub of req.body.subtasks) {
        const prevSub = previousSubtasks.find(
          (p) => p._id?.toString() === sub._id?.toString()
        );

        if (
          prevSub &&
          sub.status === "In Progress" &&
          prevSub.status !== "In Progress" &&
          sub.assignedTo
        ) {
          const hasActive = await hasActiveWork(
            sub.assignedTo,
            null,
            sub._id
          );

          if (hasActive) {
            return res.status(409).json({
              success: false,
              message: "You already have one active task or subtask.",
            });
          }
        }
      }

      req.body.subtasks = req.body.subtasks.map((sub) => {
        const prevSub = previousSubtasks.find(
          (p) => p._id && sub._id && p._id.toString() === sub._id.toString()
        );

        if (prevSub && sub.status && (sub.status !== prevSub.status || (sub.status === "In Progress" && !prevSub.actualStartTime))) {
          // ✅ FIX Bug 2: Enforce On Hold validation for subtasks (same rule as parent task)
          if (sub.status === "On Hold" && !prevSub.actualStartTime && !prevSub.totalTrackedTime) {
            throw Object.assign(
              new Error("Please start the subtask by setting its status to 'In Progress' first before placing it on hold."),
              { statusCode: 400, isValidationError: true }
            );
          }

          if (sub.status === "Correction") {
            const nextSubRev = (prevSub.revisions || 0) + 1;
            sub.revisions = nextSubRev;
            const subCorrReason = sub.correctionReason || sub.reason || "Corrections requested";
            sub.correctionHistory = [
              ...(prevSub.correctionHistory || []),
              {
                revision: nextSubRev,
                reason: subCorrReason,
                requestedBy: req.user._id,
                requestedAt: new Date(),
              }
            ];
          }

          if (sub.status === "Rejected") {
            const subRejReason = sub.rejectionReason || sub.reason || "Subtask rejected";
            if (!sub.rejectionHistory) {
              sub.rejectionHistory = [
                ...(prevSub.rejectionHistory || []),
                {
                  reason: subRejReason,
                  rejectedBy: req.user._id,
                  rejectedAt: new Date(),
                }
              ];
            }
          }

          handleItemStatusTransition(prevSub, prevSub.status, sub.status, req.user._id, officeSettings, sub);

          sub.statusHistory = prevSub.statusHistory;
          sub.totalTrackedTime = prevSub.totalTrackedTime;
          sub.dailyTrackedTime = prevSub.dailyTrackedTime;
          sub.actualStartTime = prevSub.actualStartTime;
          sub.actualEndTime = prevSub.actualEndTime;
          sub.holdStartedAt = prevSub.holdStartedAt;
          sub.holdEndedAt = prevSub.holdEndedAt;
          sub.blockedStartedAt = prevSub.blockedStartedAt;
          sub.pausedAt = prevSub.pausedAt;
          sub.autoPaused = prevSub.autoPaused;
          sub.reviewStartedAt = prevSub.reviewStartedAt;
          sub.lastReviewStartedAt = prevSub.lastReviewStartedAt;
          sub.approvalWaitingMs = prevSub.approvalWaitingMs;
          sub.reviewCycles = prevSub.reviewCycles;
          sub.completedAt = prevSub.completedAt;
        }

        return sub;
      });
    }

    const effectiveStart = req.body.startDate !== undefined ? req.body.startDate : task.startDate;
    const effectiveEnd = req.body.dueDate !== undefined ? req.body.dueDate : task.dueDate;
    if (effectiveStart && effectiveEnd && isSameDay(effectiveStart, effectiveEnd)) {
      req.body.priority = "Top High";
    }

    if (req.body.subtasks && Array.isArray(req.body.subtasks)) {
      req.body.subtasks = req.body.subtasks.map((sub) => {
        const prevSub = task.subtasks ? task.subtasks.find((s) => s._id && sub._id && s._id.toString() === sub._id.toString()) : null;
        const effSubStart = sub.startDate !== undefined ? sub.startDate : prevSub?.startDate;
        const effSubEnd = sub.dueDate !== undefined ? sub.dueDate : prevSub?.dueDate;
        if (effSubStart && effSubEnd && isSameDay(effSubStart, effSubEnd)) {
          return { ...sub, priority: "Top High" };
        }
        return sub;
      });
    }

    // Apply updates and run save() to trigger pre-save validation/hooks
    Object.assign(task, req.body);
    await task.save();
    if (task.seo && task.status !== previousStatus) {
      // keeps linked technical issues in step; never throws
      require("./seoWorkflowController").onSeoTaskStatusChange(task, previousStatus, req);
      require("./seoTaskExtrasController").afterStatusChange(task, previousStatus, req);
    }
    if (task.shoot && task.status !== previousStatus) {
      await logDeliverableActivity(task, req.user._id, { previousStatus });
      const ioForShoot = req.app.get("io");
      if (ioForShoot) ioForShoot.emit("shoot_activity", { shootId: task.shoot });
    }

    task = await Task.findById(task._id)
      .populate({
        path: "project",
        select: "name client",
        populate: {
          path: "client",
          select: "companyName color icon"
        }
      })
      .populate({
        path: "assignedTo",
        // role + designation too: the client needs them to know if this person has the In Review stage
        select: "name email role department designation profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "createdBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "subtasks.assignedTo",
        select: "name email role department designation profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "comments.user",
        select: "name email profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "attachments.uploadedBy",
        select: "name email profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "feedbacks.addedBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "correctionHistory.requestedBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "rejectionHistory.rejectedBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "subtasks.correctionHistory.requestedBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "subtasks.rejectionHistory.rejectedBy",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "statusHistory.user",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      })
      .populate({
        path: "subtasks.statusHistory.user",
        select: "name email department profile",
        populate: { path: "profile", select: "profileImage" }
      });

    // Fetch client information for task notifications
    const { clientId, clientName } = await getProjectClientInfo(task.project?._id || task.project);

    // Check if task status has been updated (e.g. marked completed)
    if (req.body.status && req.body.status !== previousStatus) {
      const io = req.app.get("io");
      const isAssignee = (task.assignedTo?._id || task.assignedTo)?.toString() === currentUserId;

      if (isAssignee) {
        // A member updated their own task status. Notify all admins, operation managers, and the task creator!
        const managers = await User.find({ role: { $in: ["admin", "operationmanager"] } });
        const recipientIds = new Set(managers.map(m => m._id.toString()));

        const creatorId = task.createdBy?._id || task.createdBy;
        if (creatorId && creatorId.toString() !== currentUserId) {
          recipientIds.add(creatorId.toString());
        }

        const messageText = clientName
          ? `${req.user.name} (${req.user.department || 'Team'}) marked the task "${task.title}" as ${task.status} for client "${clientName}".`
          : `${req.user.name} (${req.user.department || 'Team'}) marked the task "${task.title}" as ${task.status}.`;

        for (const recipientId of recipientIds) {
          const notification = await Notification.create({
            recipient: recipientId,
            sender: req.user._id,
            type: "task_updated",
            message: messageText,
            task: task._id,
            project: task.project?._id || task.project,
            client: clientId,
            clientName: clientName,
          });

          if (io) {
            const populatedNotification = await Notification.findById(notification._id)
              .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
              .populate({ path: "client", select: "companyName" })
              .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
            io.to(recipientId).emit("notification", populatedNotification);
          }
        }
      } else {
        // An admin/manager or creator updated the task status. Notify assignee and creator!
        const recipientIds = new Set();

        const recipient = task.assignedTo?._id || task.assignedTo;
        if (recipient && recipient.toString() !== currentUserId) {
          recipientIds.add(recipient.toString());
        }

        const creatorId = task.createdBy?._id || task.createdBy;
        if (creatorId && creatorId.toString() !== currentUserId) {
          recipientIds.add(creatorId.toString());
        }

        const messageText = clientName
          ? `The status of task "${task.title}" for client "${clientName}" was updated to "${task.status}".`
          : `The status of task "${task.title}" was updated to "${task.status}".`;

        for (const recipientId of recipientIds) {
          const notification = await Notification.create({
            recipient: recipientId,
            sender: req.user._id,
            type: "task_updated",
            message: messageText,
            task: task._id,
            project: task.project?._id || task.project,
            client: clientId,
            clientName: clientName,
          });

          if (io) {
            const populatedNotification = await Notification.findById(notification._id)
              .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
              .populate({ path: "client", select: "companyName" })
              .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
            io.to(recipientId).emit("notification", populatedNotification);
          }
        }
      }
    }

    // Check if task has been assigned to a different user
    if (req.body.assignedTo && req.body.assignedTo.toString() !== previousAssignee?.toString()) {
      const messageText = clientName
        ? `You have been assigned to the task "${task.title}" for client "${clientName}" by ${req.user.name}.`
        : `You have been assigned to the task "${task.title}" by ${req.user.name}.`;

      const notification = await Notification.create({
        recipient: req.body.assignedTo,
        sender: req.user._id,
        type: "task_assigned",
        message: messageText,
        task: task._id,
        project: task.project?._id || task.project,
        client: clientId,
        clientName: clientName,
      });

      const io = req.app.get("io");
      if (io) {
        const populatedNotification = await Notification.findById(notification._id)
          .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
          .populate({ path: "client", select: "companyName" })
          .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
        io.to(req.body.assignedTo.toString()).emit("notification", populatedNotification);
      }
    }

    // Check subtask updates
    if (req.body.subtasks) {
      const io = req.app.get("io");
      for (const sub of (task.subtasks || [])) {
        // Find previous subtask state
        const prevSub = previousSubtasks.find(p => p._id && sub._id && p._id.toString() === sub._id.toString());

        if (!prevSub) {
          // New subtask added! If assigned, send notification
          const subAssignee = sub.assignedTo?._id || sub.assignedTo;
          if (subAssignee) {
            const messageText = clientName
              ? `You have been assigned to a new subtask "${sub.title || 'Untitled'}" under "${task.title}" for client "${clientName}".`
              : `You have been assigned to a new subtask "${sub.title || 'Untitled'}" under "${task.title}".`;

            const notification = await Notification.create({
              recipient: subAssignee,
              sender: req.user._id,
              type: "task_assigned",
              message: messageText,
              task: task._id,
              project: task.project?._id || task.project,
              client: clientId,
              clientName: clientName,
            });

            if (io) {
              const populatedNotification = await Notification.findById(notification._id)
                .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
                .populate({ path: "client", select: "companyName" })
                .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
              io.to(subAssignee.toString()).emit("notification", populatedNotification);
            }
          }
        } else {
          // Existing subtask. Check for assignee change
          const prevSubAssignee = prevSub.assignedTo?._id || prevSub.assignedTo;
          const currSubAssignee = sub.assignedTo?._id || sub.assignedTo;

          if (currSubAssignee && currSubAssignee.toString() !== prevSubAssignee?.toString()) {
            // Assigned to someone else
            const messageText = clientName
              ? `You have been assigned to the subtask "${sub.title}" under "${task.title}" for client "${clientName}".`
              : `You have been assigned to the subtask "${sub.title}" under "${task.title}".`;

            const notification = await Notification.create({
              recipient: currSubAssignee,
              sender: req.user._id,
              type: "task_assigned",
              message: messageText,
              task: task._id,
              project: task.project?._id || task.project,
              client: clientId,
              clientName: clientName,
            });

            if (io) {
              const populatedNotification = await Notification.findById(notification._id)
                .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
                .populate({ path: "client", select: "companyName" })
                .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
              io.to(currSubAssignee.toString()).emit("notification", populatedNotification);
            }
          }

          // Check for status change
          if (sub.status && sub.status !== prevSub.status) {
            const isSubAssignee = currSubAssignee?.toString() === currentUserId || prevSubAssignee?.toString() === currentUserId;
            if (isSubAssignee) {
              // Member updated their own subtask status. Notify all admins, operation managers, and the task creator!
              const managers = await User.find({ role: { $in: ["admin", "operationmanager"] } });
              const recipientIds = new Set(managers.map(m => m._id.toString()));

              const creatorId = task.createdBy?._id || task.createdBy;
              if (creatorId && creatorId.toString() !== currentUserId) {
                recipientIds.add(creatorId.toString());
              }

              const messageText = clientName
                ? `${req.user.name} updated the subtask "${sub.title}" to "${sub.status}" under "${task.title}" for client "${clientName}".`
                : `${req.user.name} updated the subtask "${sub.title}" to "${sub.status}" under "${task.title}".`;

              for (const recipientId of recipientIds) {
                const notification = await Notification.create({
                  recipient: recipientId,
                  sender: req.user._id,
                  type: "task_updated",
                  message: messageText,
                  task: task._id,
                  project: task.project?._id || task.project,
                  client: clientId,
                  clientName: clientName,
                });

                if (io) {
                  const populatedNotification = await Notification.findById(notification._id)
                    .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
                    .populate({ path: "client", select: "companyName" })
                    .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
                  io.to(recipientId).emit("notification", populatedNotification);
                }
              }
            } else {
              // Admin/manager/creator updated the subtask status. Notify assignee and creator!
              const recipientIds = new Set();
              if (currSubAssignee && currSubAssignee.toString() !== currentUserId) {
                recipientIds.add(currSubAssignee.toString());
              }
              const creatorId = task.createdBy?._id || task.createdBy;
              if (creatorId && creatorId.toString() !== currentUserId) {
                recipientIds.add(creatorId.toString());
              }

              const messageText = clientName
                ? `The status of subtask "${sub.title}" under "${task.title}" for client "${clientName}" was updated to "${sub.status}".`
                : `The status of subtask "${sub.title}" under "${task.title}" was updated to "${sub.status}".`;

              for (const recipientId of recipientIds) {
                const notification = await Notification.create({
                  recipient: recipientId,
                  sender: req.user._id,
                  type: "task_updated",
                  message: messageText,
                  task: task._id,
                  project: task.project?._id || task.project,
                  client: clientId,
                  clientName: clientName,
                });

                if (io) {
                  const populatedNotification = await Notification.findById(notification._id)
                    .populate({ path: "sender", select: "name profile department role", populate: { path: "profile", select: "profileImage" } })
                    .populate({ path: "client", select: "companyName" })
                    .populate({ path: "project", select: "name client", populate: { path: "client", select: "companyName" } });
                  io.to(recipientId).emit("notification", populatedNotification);
                }
              }
            }
          }
        }
      }
    }

    const io = req.app.get("io");
    if (io) {
      io.emit("task_updated", { taskId: task._id, action: "update", task });
    }

    res.status(200).json({
      success: true,
      data: task,
    });
  } catch (err) {
    // ✅ Validation errors (e.g. subtask On Hold before starting) → 400
    // Unexpected server errors → 500
    const statusCode = err.isValidationError ? 400 : (err.statusCode || 400);
    res.status(statusCode).json({ success: false, message: err.message });
  }
};

// @desc    Delete a task
// @route   DELETE /api/tasks/:id
// @access  Private/Admin/OperationManager
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    const deletedTaskId = task._id;
    await task.deleteOne();

    const io = req.app.get("io");
    if (io) {
      io.emit("task_updated", { taskId: deletedTaskId, action: "delete" });
      io.emit("task_deleted", { taskId: deletedTaskId });
    }

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
