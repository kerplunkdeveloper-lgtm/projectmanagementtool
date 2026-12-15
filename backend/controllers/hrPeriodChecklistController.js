const mongoose = require('mongoose');
const HrPeriodChecklist = require('../models/HrPeriodChecklist');
const User = require('../models/User');
const { _internal: smInternal } = require('./smDailyScheduleController');
const { _internal: hrInternal } = require('./hrDailyScheduleController');

const { getTodayStr, isValidDateStr } = smInternal;
const { isLeadershipUser, isHrUser, HR_USER_FILTER } = hrInternal;

// Monthly & Quarterly HR checklist.
// Keep in sync with frontend/src/pages/hrTasks/periodTask/hrPeriodConfig.js (labels only — this is the source of truth).
const CATALOG = {
  monthly: [
    ['payroll-readiness', 'Payroll readiness', 'Submit verified attendance, leave, loss-of-pay, overtime/approved adjustments and employee changes to Finance within the agreed timeline.'],
    ['performance-coordination', 'Employee performance coordination', 'Collect performance-review inputs from department heads, schedule review discussions and track agreed development actions; HR coordinates, department heads assess role performance.'],
    ['asset-reconciliation', 'Physical asset reconciliation', 'Complete a company-wide physical asset verification across all teams; reconcile register with actual assets, serial numbers, condition, location and employee acknowledgement.'],
    ['asset-issue-return', 'Asset issue / return control', 'Review new allocations, transfers, repairs, replacements, missing/damaged items and exit-related returns; maintain signed issue/return records.'],
    ['satisfaction-retention', 'Employee satisfaction and retention', 'Conduct pulse checks or one-to-one conversations; identify concerns, engagement gaps and retention risks; propose corrective actions.'],
    ['learning-review', 'Learning review', "Review course enrolments, progress, completion, certificates, learning impact and next month's training priorities for all six teams."],
    ['recruitment-manpower', 'Recruitment and manpower', 'Review open positions, hiring turnaround, joining status, probation and manpower requirements with department heads.'],
    ['hr-dashboard', 'HR dashboard', 'Prepare monthly report covering headcount, attendance, leave, attrition, recruitment, employee issues, training, audits, assets and improvement actions.'],
    ['engagement-recognition', 'Engagement and recognition', 'Conduct at least one meaningful employee engagement or recognition activity based on team needs and company culture.'],
    ['process-improvement', 'Process improvement proposals', 'Submit at least two practical proposals to improve employee experience, HR systems, retention, learning or workplace effectiveness.'],
  ],
  quarterly: [
    ['policy-handbook', 'Policy and handbook review', 'Review HR policies, employee handbook, leave/attendance rules, disciplinary procedures, onboarding and exit processes; recommend updates for management approval.'],
    ['appraisal-development', 'Appraisal and development review', 'Coordinate formal review cycle, employee feedback, development plans, role progression and training needs.'],
    ['succession-capability', 'Succession and capability planning', 'Identify critical roles, capability gaps, backup requirements and internal development opportunities with department heads.'],
    ['culture-workplace', 'Culture and workplace review', 'Review employee feedback, workplace safety, facilities, communication and engagement trends; present improvement plan to management.'],
  ],
};

const PERIOD_TYPES = Object.keys(CATALOG);
const MAX_SAVE_ATTEMPTS = 5;
const MAX_EVIDENCE_LENGTH = 1000;
const MAX_LINK_LENGTH = 500;
const MAX_REASON_LENGTH = 500;
const MIN_REASON_LENGTH = 3;
const MAX_NOTE_LENGTH = 1000;

const pad = (n) => String(n).padStart(2, '0');
const lastDayOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based

// 2026-12 -> { start, end } ; 2026-Q4 -> { start, end }. null when the key is not valid for the type.
const periodRange = (type, key) => {
  if (typeof key !== 'string') return null;
  if (type === 'monthly') {
    const m = /^(\d{4})-(\d{2})$/.exec(key);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    return { start: `${y}-${pad(mo)}-01`, end: `${y}-${pad(mo)}-${pad(lastDayOfMonth(y, mo))}` };
  }
  if (type === 'quarterly') {
    const m = /^(\d{4})-Q([1-4])$/.exec(key);
    if (!m) return null;
    const y = Number(m[1]);
    const q = Number(m[2]);
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    return { start: `${y}-${pad(startMonth)}-01`, end: `${y}-${pad(endMonth)}-${pad(lastDayOfMonth(y, endMonth))}` };
  }
  return null;
};

const currentPeriodKey = (type, todayStr) => {
  const [y, m] = todayStr.split('-').map(Number);
  return type === 'monthly' ? `${y}-${pad(m)}` : `${y}-Q${Math.ceil(m / 3)}`;
};

const buildDefaultItems = (type, endDate) =>
  CATALOG[type].map(([itemId, responsibility, action]) => ({
    itemId,
    responsibility,
    action,
    plannedDate: endDate,
    completed: false,
    completedAt: null,
    completedDate: '',
    completedBy: null,
    completedByName: '',
    timingStatus: 'pending',
    evidence: '',
    evidenceLink: '',
    pendingReason: '',
  }));

const recalcStats = (doc) => {
  const items = doc.items || [];
  const done = items.filter((i) => i.completed);
  doc.totalCount = items.length;
  doc.completedCount = done.length;
  doc.onTimeCount = done.filter((i) => i.timingStatus === 'on-time').length;
  doc.lateCount = done.filter((i) => i.timingStatus === 'late').length;
  doc.completionPercentage = items.length ? Math.round((done.length / items.length) * 100) : 0;
};

// Add catalog items introduced after the period was created, so existing periods never miss a new item
const syncCatalog = (doc) => {
  const have = new Set(doc.items.map((i) => i.itemId));
  let changed = false;
  buildDefaultItems(doc.periodType, doc.endDate).forEach((item) => {
    if (!have.has(item.itemId)) {
      doc.items.push(item);
      changed = true;
    }
  });
  return changed;
};

const emptySubmission = () => ({
  isSubmitted: false,
  submittedAt: null,
  submittedBy: null,
  submittedByName: '',
  submissionNote: '',
  reopenedAt: null,
  reopenedByName: '',
});

const authorize = (req, res, next) => {
  if (isLeadershipUser(req.user) || isHrUser(req.user)) return next();
  return res.status(403).json({ success: false, message: 'Monthly & Quarterly tasks are available for HR, Admin and Operation Manager only' });
};

const resolveTargetUserId = (req, requestedUserId) => {
  const isLead = isLeadershipUser(req.user);
  if (isLead && requestedUserId) {
    if (!mongoose.isValidObjectId(requestedUserId)) return { error: { status: 400, message: 'Invalid userId' } };
    return { isLead, targetUserId: requestedUserId };
  }
  return { isLead, targetUserId: req.user._id };
};

// Reads periodType / periodKey (defaults: the current period) and validates them
const readPeriod = (source) => {
  const periodType = source.periodType || 'monthly';
  if (!PERIOD_TYPES.includes(periodType)) return { error: { status: 400, message: 'periodType must be monthly or quarterly' } };
  const periodKey = source.periodKey || currentPeriodKey(periodType, getTodayStr());
  const range = periodRange(periodType, periodKey);
  if (!range) return { error: { status: 400, message: 'periodKey must look like 2026-12 (monthly) or 2026-Q4 (quarterly)' } };
  return { periodType, periodKey, range };
};

const getOrInitDoc = async (userId, period) => {
  const { periodType, periodKey, range } = period;
  const existing = await HrPeriodChecklist.findOne({ user: userId, periodType, periodKey });
  if (existing) {
    syncCatalog(existing);
    return existing;
  }
  const targetUser = await User.findById(userId).select('name').lean();
  if (!targetUser) return null;
  return new HrPeriodChecklist({
    user: userId,
    userName: targetUser.name || '',
    periodType,
    periodKey,
    startDate: range.start,
    endDate: range.end,
    items: buildDefaultItems(periodType, range.end),
  });
};

// Optimistic-concurrency safe load -> mutate -> save
const mutate = async (userId, period, mutator) => {
  for (let attempt = 1; attempt <= MAX_SAVE_ATTEMPTS; attempt++) {
    const doc = await getOrInitDoc(userId, period);
    if (!doc) return { error: { status: 404, message: 'User not found' } };
    const result = mutator(doc) || {};
    if (result.error) return result;
    recalcStats(doc);
    try {
      await doc.save();
      return { ...result, doc };
    } catch (err) {
      const conflict = err?.name === 'VersionError' || err?.code === 11000;
      if (!conflict || attempt === MAX_SAVE_ATTEMPTS) throw err;
    }
  }
  return { error: { status: 409, message: 'Checklist was updated elsewhere, please retry' } };
};

const SUBMITTED_ERROR = {
  status: 409,
  message: 'This period is already submitted and is read-only. Ask Admin / Operation Manager to reopen it.',
};

const send = (res, result, extra = {}) => {
  if (result.error) {
    return res.status(result.error.status).json({ success: false, message: result.error.message, missingItemIds: result.error.missingItemIds });
  }
  return res.status(200).json({ success: true, checklist: result.doc, ...extra });
};

const isHttpUrl = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

// GET /?periodType&periodKey&userId
exports.getChecklist = async (req, res) => {
  try {
    const period = readPeriod(req.query);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const { isLead, targetUserId, error } = resolveTargetUserId(req, req.query.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const { periodType, periodKey, range } = period;
    let checklist = await HrPeriodChecklist.findOne({ user: targetUserId, periodType, periodKey }).lean();
    let targetUser;

    if (checklist) {
      // Show catalog items added after this period was created, without writing on a GET
      const have = new Set(checklist.items.map((i) => i.itemId));
      buildDefaultItems(periodType, checklist.endDate).forEach((i) => {
        if (!have.has(i.itemId)) checklist.items.push(i);
      });
      recalcStats(checklist);
      targetUser = { _id: checklist.user, name: checklist.userName };
    } else {
      targetUser = await User.findById(targetUserId).select('name email role department').lean();
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });
      checklist = {
        user: targetUserId,
        userName: targetUser.name,
        periodType,
        periodKey,
        startDate: range.start,
        endDate: range.end,
        items: buildDefaultItems(periodType, range.end),
        ...emptySubmission(),
      };
      recalcStats(checklist);
    }

    return res.status(200).json({
      success: true,
      checklist,
      user: targetUser,
      today: getTodayStr(),
      currentPeriodKey: currentPeriodKey(periodType, getTodayStr()),
      isLeadership: isLead,
    });
  } catch (error) {
    console.error('Error fetching HR period checklist:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching the checklist' });
  }
};

// PATCH /plan-date { periodType, periodKey, itemId, plannedDate, userId? }
exports.setPlannedDate = async (req, res) => {
  try {
    const period = readPeriod(req.body);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const { itemId, plannedDate } = req.body;
    if (!itemId) return res.status(400).json({ success: false, message: 'itemId is required' });
    if (!isValidDateStr(plannedDate)) return res.status(400).json({ success: false, message: 'plannedDate must be in YYYY-MM-DD format' });
    if (plannedDate < period.range.start || plannedDate > period.range.end) {
      return res.status(400).json({ success: false, message: 'Planned date must fall inside this period' });
    }
    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const result = await mutate(targetUserId, period, (doc) => {
      if (doc.isSubmitted) return { error: SUBMITTED_ERROR };
      const item = doc.items.find((i) => i.itemId === itemId);
      if (!item) return { error: { status: 404, message: 'Checklist item not found' } };
      if (item.completed) return { error: { status: 400, message: 'This item is already completed. Untick it to change the planned date' } };
      item.plannedDate = plannedDate;
      return {};
    });
    return send(res, result);
  } catch (error) {
    console.error('Error setting HR planned date:', error);
    return res.status(500).json({ success: false, message: 'Server error while saving the planned date' });
  }
};

// PATCH /toggle-item { periodType, periodKey, itemId, completed, evidence, evidenceLink, userId? }
// Completing needs evidence (text or link). Sending completed:true again on a done item only edits the evidence.
exports.toggleItem = async (req, res) => {
  try {
    const period = readPeriod(req.body);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const { itemId } = req.body;
    if (!itemId) return res.status(400).json({ success: false, message: 'itemId is required' });

    const { evidence, evidenceLink } = req.body;
    if (evidence !== undefined && (typeof evidence !== 'string' || evidence.length > MAX_EVIDENCE_LENGTH)) {
      return res.status(400).json({ success: false, message: `Evidence must be text up to ${MAX_EVIDENCE_LENGTH} characters` });
    }
    if (evidenceLink !== undefined) {
      const link = typeof evidenceLink === 'string' ? evidenceLink.trim() : null;
      if (link === null || link.length > MAX_LINK_LENGTH || (link && !isHttpUrl(link))) {
        return res.status(400).json({ success: false, message: 'Evidence link must be a valid http(s) URL' });
      }
    }

    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const wantCompleted = req.body.completed === undefined ? undefined : String(req.body.completed).toLowerCase() === 'true';

    const result = await mutate(targetUserId, period, (doc) => {
      if (doc.isSubmitted) return { error: SUBMITTED_ERROR };
      const item = doc.items.find((i) => i.itemId === itemId);
      if (!item) return { error: { status: 404, message: 'Checklist item not found' } };

      const nextCompleted = wantCompleted === undefined ? !item.completed : wantCompleted;
      const today = getTodayStr();

      if (nextCompleted && !item.completed) {
        if (doc.startDate > today) return { error: { status: 400, message: 'This period has not started yet' } };
        const text = (evidence !== undefined ? evidence : item.evidence || '').trim();
        const link = (evidenceLink !== undefined ? evidenceLink : item.evidenceLink || '').trim();
        if (!text && !link) return { error: { status: 400, message: 'Add completion evidence (a note or a link) before marking this done' } };
        item.evidence = text;
        item.evidenceLink = link;
        item.completed = true;
        item.completedAt = new Date();
        item.completedDate = today;
        item.completedBy = req.user._id;
        item.completedByName = req.user.name || '';
        item.timingStatus = today <= (item.plannedDate || doc.endDate) ? 'on-time' : 'late';
        item.pendingReason = '';
      } else if (!nextCompleted && item.completed) {
        item.completed = false;
        item.completedAt = null;
        item.completedDate = '';
        item.completedBy = null;
        item.completedByName = '';
        item.timingStatus = 'pending';
      } else if (nextCompleted && item.completed) {
        // Already done: allow editing the evidence, but it can never be blanked out
        const text = (evidence !== undefined ? evidence : item.evidence || '').trim();
        const link = (evidenceLink !== undefined ? evidenceLink : item.evidenceLink || '').trim();
        if (!text && !link) return { error: { status: 400, message: 'A completed item needs evidence (a note or a link)' } };
        item.evidence = text;
        item.evidenceLink = link;
      } else if (evidence !== undefined || evidenceLink !== undefined) {
        // Not done yet: keep a draft of the evidence
        if (evidence !== undefined) item.evidence = evidence.trim();
        if (evidenceLink !== undefined) item.evidenceLink = evidenceLink.trim();
      }
      return { item };
    });
    return send(res, result);
  } catch (error) {
    console.error('Error toggling HR period item:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating the item' });
  }
};

// GET /team-summary?periodType&periodKey  (leadership only)
exports.getTeamSummary = async (req, res) => {
  try {
    if (!isLeadershipUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view the HR team summary' });
    }
    const period = readPeriod(req.query);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const { periodType, periodKey } = period;

    const members = await User.find(HR_USER_FILTER)
      .select('_id name email role department profile')
      .populate({ path: 'profile', select: 'profileImage' })
      .lean();

    const docs = await HrPeriodChecklist.find({ periodType, periodKey, user: { $in: members.map((m) => m._id) } })
      .select('user completedCount totalCount completionPercentage onTimeCount lateCount isSubmitted submittedAt')
      .lean();
    const map = new Map(docs.map((d) => [String(d.user), d]));
    const defaultTotal = CATALOG[periodType].length;

    const summary = members.map((m) => {
      const d = map.get(String(m._id));
      return {
        user: m,
        completedCount: d?.completedCount || 0,
        totalCount: d?.totalCount || defaultTotal,
        completionPercentage: d?.completionPercentage || 0,
        onTimeCount: d?.onTimeCount || 0,
        lateCount: d?.lateCount || 0,
        isSubmitted: Boolean(d?.isSubmitted),
        submittedAt: d?.submittedAt || null,
      };
    });
    return res.status(200).json({ success: true, periodType, periodKey, summary });
  } catch (error) {
    console.error('Error fetching HR period team summary:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching summary' });
  }
};

// POST /submit { periodType, periodKey, pendingReasons: {itemId: reason}, note, userId? }
exports.submitChecklist = async (req, res) => {
  try {
    const period = readPeriod(req.body);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const pendingReasons = req.body.pendingReasons || {};
    const note = req.body.note ?? '';
    if (typeof pendingReasons !== 'object' || Array.isArray(pendingReasons)) {
      return res.status(400).json({ success: false, message: 'pendingReasons must be an object of itemId to reason' });
    }
    if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) {
      return res.status(400).json({ success: false, message: `note must be text up to ${MAX_NOTE_LENGTH} characters` });
    }
    if (period.range.start > getTodayStr()) {
      return res.status(400).json({ success: false, message: 'You cannot submit a period that has not started' });
    }
    const { targetUserId, error } = resolveTargetUserId(req, req.body.userId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const result = await mutate(targetUserId, period, (doc) => {
      if (doc.isSubmitted) return { error: { status: 409, message: 'This period has already been submitted' } };

      const missingItemIds = [];
      doc.items.forEach((item) => {
        if (item.completed) {
          item.pendingReason = '';
          return;
        }
        const provided = pendingReasons[item.itemId];
        const reason = (typeof provided === 'string' ? provided : item.pendingReason || '').trim();
        if (reason.length < MIN_REASON_LENGTH) {
          missingItemIds.push(item.itemId);
          return;
        }
        item.pendingReason = reason.slice(0, MAX_REASON_LENGTH);
      });
      if (missingItemIds.length > 0) {
        const n = missingItemIds.length;
        return { error: { status: 400, message: `Add a reason for ${n} pending item${n > 1 ? 's' : ''} before submitting`, missingItemIds } };
      }

      doc.isSubmitted = true;
      doc.submittedAt = new Date();
      doc.submittedBy = req.user._id;
      doc.submittedByName = req.user.name || '';
      doc.submissionNote = note.trim();
      return {};
    });
    return send(res, result, { message: 'Submitted to the report' });
  } catch (error) {
    console.error('Error submitting HR period checklist:', error);
    return res.status(500).json({ success: false, message: 'Server error while submitting' });
  }
};

// POST /reopen { periodType, periodKey, userId }  (leadership only)
exports.reopenChecklist = async (req, res) => {
  try {
    if (!isLeadershipUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admin / Operation Manager can reopen a submitted period' });
    }
    const period = readPeriod(req.body);
    if (period.error) return res.status(period.error.status).json({ success: false, message: period.error.message });
    const { userId } = req.body;
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });

    const exists = await HrPeriodChecklist.exists({ user: userId, periodType: period.periodType, periodKey: period.periodKey });
    if (!exists) return res.status(404).json({ success: false, message: 'No checklist found for this period' });

    const result = await mutate(userId, period, (doc) => {
      if (!doc.isSubmitted) return { error: { status: 400, message: 'This period is not submitted' } };
      doc.isSubmitted = false;
      doc.reopenedAt = new Date();
      doc.reopenedByName = req.user.name || '';
      return {};
    });
    return send(res, result, { message: 'Period reopened for editing' });
  } catch (error) {
    console.error('Error reopening HR period checklist:', error);
    return res.status(500).json({ success: false, message: 'Server error while reopening' });
  }
};

// GET /report?periodType&year&userId — submitted-period reports.
// Leadership sees every HR member; an HR member sees their own.
exports.getReport = async (req, res) => {
  try {
    const periodType = req.query.periodType || 'monthly';
    if (!PERIOD_TYPES.includes(periodType)) {
      return res.status(400).json({ success: false, message: 'periodType must be monthly or quarterly' });
    }
    const today = getTodayStr();
    const year = /^\d{4}$/.test(String(req.query.year || '')) ? String(req.query.year) : today.slice(0, 4);

    const query = { periodType, periodKey: { $regex: `^${year}-` } };
    if (isLeadershipUser(req.user)) {
      if (req.query.userId) {
        if (!mongoose.isValidObjectId(req.query.userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });
        query.user = req.query.userId;
      }
    } else {
      query.user = req.user._id;
    }

    const docs = await HrPeriodChecklist.find(query).sort({ periodKey: -1, userName: 1 }).limit(500).lean();

    const reports = docs.map((d) => {
      recalcStats(d);
      const pendingItems = d.items
        .filter((i) => !i.completed)
        .map((i) => ({
          itemId: i.itemId,
          responsibility: i.responsibility,
          plannedDate: i.plannedDate,
          overdue: Boolean(i.plannedDate && i.plannedDate < today),
          reason: i.pendingReason || '',
        }));
      const lateItems = d.items
        .filter((i) => i.completed && i.timingStatus === 'late')
        .map((i) => ({ itemId: i.itemId, responsibility: i.responsibility, plannedDate: i.plannedDate, completedDate: i.completedDate }));
      const completedItems = d.items
        .filter((i) => i.completed)
        .map((i) => ({
          itemId: i.itemId,
          responsibility: i.responsibility,
          timingStatus: i.timingStatus,
          completedDate: i.completedDate,
          evidence: i.evidence || '',
          evidenceLink: i.evidenceLink || '',
        }));
      return {
        _id: d._id,
        user: d.user,
        userName: d.userName,
        periodType: d.periodType,
        periodKey: d.periodKey,
        startDate: d.startDate,
        endDate: d.endDate,
        isSubmitted: Boolean(d.isSubmitted),
        submittedAt: d.submittedAt || null,
        submissionNote: d.submissionNote || '',
        completedCount: d.completedCount,
        totalCount: d.totalCount,
        completionPercentage: d.completionPercentage,
        onTimeCount: d.onTimeCount,
        lateCount: d.lateCount,
        pendingItems,
        lateItems,
        completedItems,
      };
    });

    return res.status(200).json({ success: true, periodType, year, reports });
  } catch (error) {
    console.error('Error fetching HR period report:', error);
    return res.status(500).json({ success: false, message: 'Server error while fetching report' });
  }
};

exports.authorize = authorize;
