const mongoose = require('mongoose');
const HrDailySchedule = require('../models/HrDailySchedule');
const User = require('../models/User');
const { _internal } = require('./smDailyScheduleController');

const {
  calculateTimingStatus,
  recalculateScheduleStats,
  getTodayStr,
  isValidDateStr,
} = _internal;

// Daily 8-hour HR work split (9:30 – 6:15, lunch 1:45 – 2:30 is excluded from productive hours).
// Keep in sync with frontend/src/pages/hrTasks/dailyTask/hrDailyConfig.js
const HR_SLOTS = [
  {
    slotId: 'slot-1',
    timeRange: '9:30 – 10:30 AM',
    startTime: '09:30',
    endTime: '10:30',
    title: 'Attendance & Workforce Monitoring',
    benchmark: '60 min allotted',
    subtasks: [
      'Review absences, late punches and missed entries',
      'Check field-duty assignments and cinematographer split shifts',
      'Close outstanding attendance corrections',
      'Escalate exceptions to reporting managers',
    ],
  },
  {
    slotId: 'slot-2',
    timeRange: '10:30 – 11:15 AM',
    startTime: '10:30',
    endTime: '11:15',
    title: 'Leave, Permissions & HR Requests',
    benchmark: '45 min allotted',
    subtasks: [
      'Process leave and permission requests',
      'Respond to employee questions',
      'Follow up on unresolved cases and approvals',
    ],
  },
  {
    slotId: 'slot-3',
    timeRange: '11:15 AM – 12:45 PM',
    startTime: '11:15',
    endTime: '12:45',
    title: 'Recruitment & Onboarding',
    benchmark: '90 min allotted',
    subtasks: [
      'Review applications and screen candidates',
      'Coordinate interviews and update hiring stages',
      'Prepare offer or joining paperwork',
      'Workforce planning (when hiring is quiet)',
    ],
  },
  {
    slotId: 'slot-4',
    timeRange: '12:45 – 1:45 PM',
    startTime: '12:45',
    endTime: '13:45',
    title: 'Employee Coordination & Engagement',
    benchmark: '60 min allotted',
    subtasks: [
      'Check with team leads on staffing needs and employee concerns',
      'Support new joiners',
      'Handle engagement matters',
    ],
  },
  {
    slotId: 'slot-5',
    timeRange: '2:30 – 3:30 PM',
    startTime: '14:30',
    endTime: '15:30',
    title: 'Performance & Training Follow-up',
    benchmark: '60 min allotted',
    subtasks: [
      'Track role-specific KPIs and appraisal inputs',
      'Follow up on assigned courses and AI skill development',
      'Collect department-head feedback',
    ],
  },
  {
    slotId: 'slot-6',
    timeRange: '3:30 – 4:30 PM',
    startTime: '15:30',
    endTime: '16:30',
    title: 'Payroll, Records & Compliance',
    benchmark: '60 min allotted',
    subtasks: [
      'Review approved overtime and leave deductions',
      'Review compensatory offs and reimbursements',
      'Verify employee data and payroll input changes',
    ],
  },
  {
    slotId: 'slot-7',
    timeRange: '4:30 – 5:30 PM',
    startTime: '16:30',
    endTime: '17:30',
    title: 'Policies, Processes & HR Projects',
    benchmark: '60 min allotted',
    subtasks: [
      'Maintain SOPs, records and policy acknowledgements',
      'Update onboarding checklists',
      'Work on improvements to the Clocked HRMS',
    ],
  },
  {
    slotId: 'slot-8',
    timeRange: '5:30 – 6:15 PM',
    startTime: '17:30',
    endTime: '18:15',
    title: 'Daily Reporting & Next-day Planning',
    benchmark: '45 min allotted',
    subtasks: [
      'Summarise attendance exceptions and recruitment stages',
      'Summarise employee concerns and pending decisions',
      "Set the next day's three priorities",
    ],
  },
];

const TOTAL_SLOTS = HR_SLOTS.length;
const MAX_SAVE_ATTEMPTS = 5;
const MAX_REASON_LENGTH = 500;
const MIN_REASON_LENGTH = 3;
const MAX_NOTE_LENGTH = 1000;

const normRole = (user) => (user?.role || '').toLowerCase().replace(/[\s_]/g, '');
const normDept = (user) => (user?.department || '').toLowerCase().trim();

// Admin / Operation Manager can view and manage every HR employee's day
const isLeadershipUser = (user) => {
  const role = normRole(user);
  return role === 'admin' || role === 'operationmanager';
};

const isHrUser = (user) => {
  const role = normRole(user);
  const dept = normDept(user);
  return role === 'humanresource' || role === 'hr' || dept === 'hr' || dept.includes('human resource');
};

const parseBoolean = (value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value.toLowerCase() === 'true';
  return Boolean(value);
};

// Only HR employees (own day) and leadership (any HR employee) may use this module
const authorize = (req, res, next) => {
  if (isLeadershipUser(req.user) || isHrUser(req.user)) return next();
  return res.status(403).json({ success: false, message: 'Daily Task is available for HR, Admin and Operation Manager only' });
};

const resolveTargetUserId = (req, requestedUserId) => {
  const isLead = isLeadershipUser(req.user);
  if (isLead && requestedUserId) {
    if (!mongoose.isValidObjectId(requestedUserId)) {
      return { error: { status: 400, message: 'Invalid userId' } };
    }
    return { isLead, targetUserId: requestedUserId };
  }
  return { isLead, targetUserId: req.user._id };
};

const buildDefaultSlots = () =>
  HR_SLOTS.map((slot) => ({
    slotId: slot.slotId,
    timeRange: slot.timeRange,
    startTime: slot.startTime,
    endTime: slot.endTime,
    title: slot.title,
    points: [],
    benchmark: slot.benchmark,
    completed: false,
    completedAt: null,
    completedBy: null,
    completedByName: '',
    isOnTime: false,
    timingStatus: 'pending',
    notes: '',
    pendingReason: '',
    subtasks: slot.subtasks.map((text, i) => ({
      id: `${slot.slotId}-sub-${i + 1}`,
      text,
      completed: false,
      completedAt: null,
    })),
  }));

const buildEmptyStats = () => ({
  completedSlotsCount: 0,
  totalSlotsCount: TOTAL_SLOTS,
  completionPercentage: 0,
  onTimeSlotsCount: 0,
  earlySlotsCount: 0,
  delayedSlotsCount: 0,
});

const buildEmptySubmission = () => ({
  isSubmitted: false,
  submittedAt: null,
  submittedBy: null,
  submittedByName: '',
  submissionNote: '',
  reopenedAt: null,
  reopenedByName: '',
});

const SUBMITTED_ERROR = {
  status: 409,
  message: 'This day is already submitted and is read-only. Ask Admin / Operation Manager to reopen it.',
};

const markSlotCompleted = (slot, dateStr, user, now) => {
  slot.completed = true;
  slot.completedAt = now;
  slot.completedBy = user._id;
  slot.completedByName = user.name || '';
  slot.pendingReason = '';
  const { isOnTime, timingStatus } = calculateTimingStatus(dateStr, slot.startTime, slot.endTime, now);
  slot.isOnTime = isOnTime;
  slot.timingStatus = timingStatus;
};

const markSlotPending = (slot) => {
  slot.completed = false;
  slot.completedAt = null;
  slot.completedBy = null;
  slot.completedByName = '';
  slot.isOnTime = false;
  slot.timingStatus = 'pending';
};

const getOrInitScheduleDoc = async (userId, date) => {
  const schedule = await HrDailySchedule.findOne({ user: userId, date });
  if (schedule) return schedule;

  const targetUser = await User.findById(userId).select('name department').lean();
  if (!targetUser) return null;

  return new HrDailySchedule({
    user: userId,
    userName: targetUser.name || '',
    userDepartment: targetUser.department || 'HR',
    date,
    slots: buildDefaultSlots(),
    ...buildEmptyStats(),
  });
};

// Optimistic-concurrency safe load → mutate → save (retries on VersionError / duplicate insert)
const mutateSchedule = async (userId, date, mutator) => {
  for (let attempt = 1; attempt <= MAX_SAVE_ATTEMPTS; attempt++) {
    const schedule = await getOrInitScheduleDoc(userId, date);
    if (!schedule) return { error: { status: 404, message: 'User not found' } };

    const result = mutator(schedule) || {};
    if (result.error) return result;

    recalculateScheduleStats(schedule);
    try {
      await schedule.save();
      return { ...result, schedule };
    } catch (err) {
      const isConflict = err?.name === 'VersionError' || err?.code === 11000;
      if (!isConflict || attempt === MAX_SAVE_ATTEMPTS) throw err;
    }
  }
  return { error: { status: 409, message: 'Schedule was updated elsewhere, please retry' } };
};

const isSunday = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
};

const futureBlock = (dateStr) => {
  if (isSunday(dateStr)) return 'Sunday is a holiday. There are no HR tasks to complete';
  return dateStr > getTodayStr() ? 'You cannot complete tasks for a future date' : null;
};

// GET /daily-schedule?date&userId
exports.getDailySchedule = async (req, res) => {
  try {
    const { isLead, targetUserId, error } = resolveTargetUserId(req, req.query.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const targetDate = isValidDateStr(req.query.date) ? req.query.date : getTodayStr();

    let schedule = await HrDailySchedule.findOne({ user: targetUserId, date: targetDate }).lean();
    let targetUser;

    if (schedule) {
      recalculateScheduleStats(schedule);
      targetUser = { _id: schedule.user, name: schedule.userName, department: schedule.userDepartment };
    } else {
      targetUser = await User.findById(targetUserId).select('name email role department').lean();
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });
      schedule = {
        user: targetUserId,
        userName: targetUser.name,
        userDepartment: targetUser.department || 'HR',
        date: targetDate,
        slots: buildDefaultSlots(),
        ...buildEmptyStats(),
        ...buildEmptySubmission(),
      };
    }

    return res.status(200).json({
      success: true,
      schedule,
      user: targetUser,
      date: targetDate,
      today: getTodayStr(),
      isLeadership: isLead,
    });
  } catch (error) {
    console.error('Error fetching HR daily schedule:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching daily task' });
  }
};

// PATCH /daily-schedule/toggle-slot
exports.toggleSlotCompletion = async (req, res) => {
  try {
    const { date, slotId, notes } = req.body;
    if (!date || !slotId) return res.status(400).json({ success: false, message: 'date and slotId are required' });
    if (!isValidDateStr(date)) return res.status(400).json({ success: false, message: 'date must be in YYYY-MM-DD format' });
    if (notes !== undefined && (typeof notes !== 'string' || notes.length > 2000)) {
      return res.status(400).json({ success: false, message: 'notes must be text up to 2000 characters' });
    }

    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const requestedCompleted = parseBoolean(req.body.completed);

    const result = await mutateSchedule(targetUserId, date, (schedule) => {
      if (schedule.isSubmitted) return { error: SUBMITTED_ERROR };
      const slot = schedule.slots.find((s) => s.slotId === slotId);
      if (!slot) return { error: { status: 404, message: 'Task block not found' } };

      const newCompleted = requestedCompleted !== undefined ? requestedCompleted : !slot.completed;
      if (newCompleted && !slot.completed) {
        const block = futureBlock(date);
        if (block) return { error: { status: 400, message: block } };
      }

      const now = new Date();
      if (newCompleted) {
        if (!slot.completed) markSlotCompleted(slot, date, req.user, now);
        (slot.subtasks || []).forEach((st) => {
          if (!st.completed) {
            st.completed = true;
            st.completedAt = now;
          }
        });
      } else {
        markSlotPending(slot);
        (slot.subtasks || []).forEach((st) => {
          st.completed = false;
          st.completedAt = null;
        });
      }
      if (notes !== undefined) slot.notes = notes;
      return { slot, newCompleted };
    });

    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });

    return res.status(200).json({
      success: true,
      message: `"${result.slot.title}" ${result.newCompleted ? 'marked completed' : 'marked incomplete'}`,
      schedule: result.schedule,
      updatedSlot: result.slot,
    });
  } catch (error) {
    console.error('Error toggling HR task block:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating task' });
  }
};

// PATCH /daily-schedule/toggle-subtask
exports.toggleSubtaskCompletion = async (req, res) => {
  try {
    const { date, slotId, subtaskId } = req.body;
    if (!date || !slotId || !subtaskId) {
      return res.status(400).json({ success: false, message: 'date, slotId and subtaskId are required' });
    }
    if (!isValidDateStr(date)) return res.status(400).json({ success: false, message: 'date must be in YYYY-MM-DD format' });

    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const requestedCompleted = parseBoolean(req.body.completed);

    const result = await mutateSchedule(targetUserId, date, (schedule) => {
      if (schedule.isSubmitted) return { error: SUBMITTED_ERROR };
      const slot = schedule.slots.find((s) => s.slotId === slotId);
      if (!slot) return { error: { status: 404, message: 'Task block not found' } };
      const subtask = (slot.subtasks || []).find((st) => st.id === subtaskId);
      if (!subtask) return { error: { status: 404, message: 'Checklist item not found' } };

      const newCompleted = requestedCompleted !== undefined ? requestedCompleted : !subtask.completed;
      if (newCompleted && !subtask.completed) {
        const block = futureBlock(date);
        if (block) return { error: { status: 400, message: block } };
      }

      const now = new Date();
      if (newCompleted !== Boolean(subtask.completed)) {
        subtask.completed = newCompleted;
        subtask.completedAt = newCompleted ? now : null;
      }

      const allDone = slot.subtasks.length > 0 && slot.subtasks.every((st) => st.completed);
      if (allDone && !slot.completed) markSlotCompleted(slot, date, req.user, now);
      else if (!allDone && slot.completed) markSlotPending(slot);
      return { slot };
    });

    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });
    return res.status(200).json({ success: true, schedule: result.schedule, updatedSlot: result.slot });
  } catch (error) {
    console.error('Error toggling HR checklist item:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating checklist item' });
  }
};

const HR_USER_FILTER = {
  employmentStatus: { $ne: 'relieved' },
  $or: [
    { role: { $in: ['humanresource', 'hr'] } },
    { department: { $regex: /^\s*hr\s*$/i } },
    { department: { $regex: /human resource/i } },
  ],
};

// GET /daily-schedule/team-summary?date  (leadership only)
exports.getTeamSummary = async (req, res) => {
  try {
    if (!isLeadershipUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view the HR team summary' });
    }
    const targetDate = isValidDateStr(req.query.date) ? req.query.date : getTodayStr();

    const members = await User.find(HR_USER_FILTER)
      .select('_id name email role department profile')
      .populate({ path: 'profile', select: 'profileImage' })
      .lean();

    const schedules = await HrDailySchedule.find({ date: targetDate, user: { $in: members.map((m) => m._id) } })
      .select('user completedSlotsCount totalSlotsCount completionPercentage onTimeSlotsCount earlySlotsCount delayedSlotsCount isSubmitted submittedAt slots.completedAt')
      .lean();
    const map = new Map(schedules.map((s) => [String(s.user), s]));

    const summary = members.map((m) => {
      const s = map.get(String(m._id));
      const total = s?.totalSlotsCount || TOTAL_SLOTS;
      return {
        user: m,
        hasStarted: Boolean(s && s.completedSlotsCount > 0),
        completedSlotsCount: s?.completedSlotsCount || 0,
        totalSlotsCount: total,
        completionPercentage: s?.completionPercentage || 0,
        onTimeSlotsCount: s?.onTimeSlotsCount || 0,
        earlySlotsCount: s?.earlySlotsCount || 0,
        delayedSlotsCount: s?.delayedSlotsCount || 0,
        isSubmitted: Boolean(s?.isSubmitted),
        submittedAt: s?.submittedAt || null,
        isAllDone: Boolean(s && s.completedSlotsCount >= total),
        lastCompletedAt:
          s?.slots?.reduce((latest, sl) => {
            if (sl.completedAt && (!latest || new Date(sl.completedAt) > new Date(latest))) return sl.completedAt;
            return latest;
          }, null) || null,
      };
    });

    return res.status(200).json({ success: true, date: targetDate, totalExecutives: members.length, summary });
  } catch (error) {
    console.error('Error fetching HR team summary:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching summary' });
  }
};

// POST /daily-schedule/submit  { date, userId?, pendingReasons, note }
exports.submitDailySchedule = async (req, res) => {
  try {
    const { date } = req.body;
    const pendingReasons = req.body.pendingReasons || {};
    const note = req.body.note ?? '';

    if (!isValidDateStr(date)) return res.status(400).json({ success: false, message: 'date must be in YYYY-MM-DD format' });
    if (date > getTodayStr()) return res.status(400).json({ success: false, message: 'You cannot submit a future date' });
    if (isSunday(date)) return res.status(400).json({ success: false, message: 'Sunday is a holiday. Nothing to submit' });
    if (typeof pendingReasons !== 'object' || Array.isArray(pendingReasons)) {
      return res.status(400).json({ success: false, message: 'pendingReasons must be an object of slotId to reason' });
    }
    if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) {
      return res.status(400).json({ success: false, message: `note must be text up to ${MAX_NOTE_LENGTH} characters` });
    }

    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const result = await mutateSchedule(targetUserId, date, (schedule) => {
      if (schedule.isSubmitted) return { error: { status: 409, message: 'This day has already been submitted' } };

      const missingSlotIds = [];
      schedule.slots.forEach((slot) => {
        if (slot.completed) {
          slot.pendingReason = '';
          return;
        }
        const provided = pendingReasons[slot.slotId];
        const reason = (typeof provided === 'string' ? provided : slot.pendingReason || '').trim();
        if (reason.length < MIN_REASON_LENGTH) {
          missingSlotIds.push(slot.slotId);
          return;
        }
        slot.pendingReason = reason.slice(0, MAX_REASON_LENGTH);
      });

      if (missingSlotIds.length > 0) {
        const n = missingSlotIds.length;
        return {
          error: {
            status: 400,
            message: `Add a reason for ${n} pending task${n > 1 ? 's' : ''} before submitting`,
            missingSlotIds,
          },
        };
      }

      schedule.isSubmitted = true;
      schedule.submittedAt = new Date();
      schedule.submittedBy = req.user._id;
      schedule.submittedByName = req.user.name || '';
      schedule.submissionNote = note.trim();
      return {};
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
        missingSlotIds: result.error.missingSlotIds,
      });
    }
    return res.status(200).json({ success: true, message: 'Day submitted successfully', schedule: result.schedule });
  } catch (error) {
    console.error('Error submitting HR daily schedule:', error);
    return res.status(500).json({ success: false, message: 'Server error while submitting the day' });
  }
};

// POST /daily-schedule/reopen  { date, userId }  (leadership only)
exports.reopenDailySchedule = async (req, res) => {
  try {
    if (!isLeadershipUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admin / Operation Manager can reopen a submitted day' });
    }
    const { date, userId } = req.body;
    if (!isValidDateStr(date)) return res.status(400).json({ success: false, message: 'date must be in YYYY-MM-DD format' });
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });

    const existing = await HrDailySchedule.exists({ user: userId, date });
    if (!existing) return res.status(404).json({ success: false, message: 'No schedule found for this day' });

    const result = await mutateSchedule(userId, date, (schedule) => {
      if (!schedule.isSubmitted) return { error: { status: 400, message: 'This day is not submitted' } };
      schedule.isSubmitted = false;
      schedule.reopenedAt = new Date();
      schedule.reopenedByName = req.user.name || '';
      return {};
    });

    if (result.error) return res.status(result.error.status).json({ success: false, message: result.error.message });
    return res.status(200).json({ success: true, message: 'Day reopened for editing', schedule: result.schedule });
  } catch (error) {
    console.error('Error reopening HR daily schedule:', error);
    return res.status(500).json({ success: false, message: 'Server error while reopening the day' });
  }
};

// GET /daily-schedule/report?from&to&userId  — submitted-day reports.
// Leadership sees every HR employee; an HR employee sees only their own.
exports.getReport = async (req, res) => {
  try {
    const today = getTodayStr();
    const to = isValidDateStr(req.query.to) ? req.query.to : today;
    let from = isValidDateStr(req.query.from) ? req.query.from : null;
    if (!from) {
      const d = new Date(`${to}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 29);
      from = d.toISOString().slice(0, 10);
    }
    if (from > to) return res.status(400).json({ success: false, message: 'from must be before to' });

    const query = { date: { $gte: from, $lte: to } };
    if (isLeadershipUser(req.user)) {
      if (req.query.userId) {
        if (!mongoose.isValidObjectId(req.query.userId)) {
          return res.status(400).json({ success: false, message: 'Invalid userId' });
        }
        query.user = req.query.userId;
      }
    } else {
      query.user = req.user._id;
    }

    const docs = await HrDailySchedule.find(query).sort({ date: -1, userName: 1 }).limit(1000).lean();

    const reports = docs.map((d) => {
      recalculateScheduleStats(d);
      const pendingSlots = (d.slots || [])
        .filter((s) => !s.completed)
        .map((s) => ({ slotId: s.slotId, title: s.title, timeRange: s.timeRange, reason: s.pendingReason || '' }));
      const lateSlots = (d.slots || [])
        .filter((s) => s.completed && s.timingStatus === 'delayed')
        .map((s) => ({ slotId: s.slotId, title: s.title, timeRange: s.timeRange, completedAt: s.completedAt }));
      return {
        _id: d._id,
        user: d.user,
        userName: d.userName,
        date: d.date,
        isSubmitted: Boolean(d.isSubmitted),
        submittedAt: d.submittedAt || null,
        submissionNote: d.submissionNote || '',
        completedSlotsCount: d.completedSlotsCount,
        totalSlotsCount: d.totalSlotsCount,
        completionPercentage: d.completionPercentage,
        onTimeSlotsCount: d.onTimeSlotsCount,
        earlySlotsCount: d.earlySlotsCount || 0,
        delayedSlotsCount: d.delayedSlotsCount,
        pendingSlots,
        lateSlots,
      };
    });

    return res.status(200).json({ success: true, from, to, reports });
  } catch (error) {
    console.error('Error fetching HR daily report:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching report' });
  }
};

exports.authorize = authorize;
// Shared with the Monthly & Quarterly checklist controller so both modules use one HR access rule
exports._internal = { isLeadershipUser, isHrUser, HR_USER_FILTER };
