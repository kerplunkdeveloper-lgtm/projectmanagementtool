const mongoose = require('mongoose');
const Shoot = require('../models/Shoot');
require('../models/Freelancer'); // for populate('leadFreelancer')
const Client = require('../models/Client');
const User = require('../models/User');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const ShootActivity = require('../models/ShootActivity');
const ShootSetting = require('../models/ShootSetting');
const {
  getShootAccess,
  canOnShoot,
  shootRoles,
  memberShootFilter,
  idOf,
  isSmmUser,
} = require('../utils/shootAccess');
const {
  normaliseTime,
  parseTimeToMinutes,
  parseDateKey,
  dateKey,
  dayRangeFilter,
  shootWindow,
  compareWindows,
  normaliseLocation,
  isHttpUrl,
  formatDateKey,
} = require('../utils/shootTime');
const { logShootActivity } = require('../utils/shootActivity');

const {
  SHOOT_PRIMARY_STATUSES,
  SHOOT_STATUSES,
  CREW_ROLES,
  RESCHEDULE_REASONS,
  CLIENT_CONFIRMATION_STATUSES,
} = Shoot;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const LEGACY_STATUS_MAP = { Completed: 'Shoot Completed', Reshoot: 'Reshoot Required' };
const canonicalStatus = (status) => LEGACY_STATUS_MAP[status] || status || 'Planning';
const LEGACY_EQUIVALENTS = { 'Shoot Completed': ['Completed'], 'Reshoot Required': ['Reshoot'] };

const COMPLETED_STATUSES = ['Shoot Completed', 'Post Production', 'Delivered', 'Closed'];
const CREW_STATUS_TARGETS = ['Ready to Shoot', 'In Progress', 'Post Production'];

const isValidId = (value) => Boolean(value) && mongoose.Types.ObjectId.isValid(String(value));

const PERSON_POPULATE = {
  select: 'name role department designation profile',
  populate: { path: 'profile', select: 'profileImage' },
};

const populateShoot = (query) =>
  query
    .populate('client', 'companyName color icon reels posts story')
    .populate({ path: 'smm', ...PERSON_POPULATE })
    .populate({ path: 'assignedTo', ...PERSON_POPULATE })
    .populate('leadFreelancer', 'name department')
    .populate({ path: 'shootTeam', ...PERSON_POPULATE })
    .populate({ path: 'crew.user', ...PERSON_POPULATE })
    .populate('createdBy', 'name')
    .populate('updatedBy', 'name')
    .populate('completionReport.submittedBy', 'name')
    .populate('rescheduleHistory.updatedBy', 'name')
    .populate('reshootOf', 'title schedule.shootDate');

// List loader: the generic populate above runs ~14 sub-queries per request (each
// person field is a user query plus a nested profile query). Here every person
// referenced by the shoots is fetched once, then attached in memory.
// Clients assigned to / created by the user (same rule as the Clients page).
const assignedClientIds = (userId) => Client.find({ $or: [{ assignedTo: userId }, { createdBy: userId }] }).distinct('_id');

// Social media executives may only open shoots of their own clients.
const blockedForExecutive = async (access, user, shoot) => {
  if (!access.smExecutive) return false;
  const clientIds = (await assignedClientIds(user._id)).map(String);
  return !clientIds.includes(String(shoot?.client?._id || shoot?.client));
};

// Only what the deliverables table needs (plus the fields permissions are computed from)
const LITE_FIELDS =
  'title shootType pubShoot status schedule client assignedTo leadFreelancer smm shootTeam crew createdBy seriesId dayNumber commitmentTasks nonCommitmentTasks';

const loadShootList = async (filter, { lite = false } = {}) => {
  const query = Shoot.find(filter);
  if (lite) query.select(LITE_FIELDS);
  const shoots = await query
    .populate('client', 'companyName branch color icon reels posts story')
    .populate('reshootOf', 'title schedule.shootDate')
    .populate('leadFreelancer', 'name department')
    .sort({ 'schedule.shootDate': 1, createdAt: 1 })
    .lean();

  const ids = new Set();
  const collect = (ref) => {
    const id = idOf(ref);
    if (id) ids.add(String(id));
  };
  shoots.forEach((shoot) => {
    [shoot.smm, shoot.assignedTo, shoot.createdBy, shoot.updatedBy, shoot.completionReport?.submittedBy].forEach(collect);
    (shoot.shootTeam || []).forEach(collect);
    (shoot.crew || []).forEach((entry) => collect(entry?.user));
    (shoot.rescheduleHistory || []).forEach((entry) => collect(entry?.updatedBy));
  });

  const people = ids.size
    ? await User.find({ _id: { $in: [...ids] } })
        .select(PERSON_POPULATE.select)
        .populate(PERSON_POPULATE.populate)
        .lean()
    : [];
  const byId = new Map(people.map((person) => [String(person._id), person]));
  const person = (ref) => (ref ? byId.get(String(idOf(ref))) || null : ref);

  shoots.forEach((shoot) => {
    shoot.smm = person(shoot.smm);
    shoot.assignedTo = person(shoot.assignedTo);
    shoot.createdBy = person(shoot.createdBy);
    shoot.updatedBy = person(shoot.updatedBy);
    if (shoot.shootTeam) shoot.shootTeam = shoot.shootTeam.map(person).filter(Boolean);
    if (shoot.crew) shoot.crew = shoot.crew.map((entry) => ({ ...entry, user: person(entry.user) }));
    if (shoot.completionReport?.submittedBy) shoot.completionReport.submittedBy = person(shoot.completionReport.submittedBy);
    if (shoot.rescheduleHistory) {
      shoot.rescheduleHistory = shoot.rescheduleHistory.map((entry) => ({ ...entry, updatedBy: person(entry.updatedBy) }));
    }
  });
  // Day N of M for multi-day shoots
  const seriesIds = [...new Set(shoots.map((shoot) => shoot.seriesId && String(shoot.seriesId)).filter(Boolean))];
  if (seriesIds.length) {
    const totals = await Shoot.aggregate([
      { $match: { seriesId: { $in: seriesIds.map((value) => new mongoose.Types.ObjectId(value)) } } },
      { $group: { _id: '$seriesId', total: { $sum: 1 }, start: { $min: '$schedule.shootDate' }, end: { $max: '$schedule.shootDate' } } },
    ]);
    const rowById = new Map(totals.map((row) => [String(row._id), row]));
    shoots.forEach((shoot) => {
      if (!shoot.seriesId) return;
      const row = rowById.get(String(shoot.seriesId));
      shoot.seriesTotal = row?.total || 1;
      shoot.seriesStart = row?.start || null;
      shoot.seriesEnd = row?.end || null;
    });
  }
  return shoots;
};

const sendError = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

const handleError = (res, error, fallback = 'Something went wrong') => {
  if (error?.kind === 'ObjectId' || error?.name === 'CastError') {
    return sendError(res, 400, 'Invalid Shoot ID format');
  }
  if (error?.name === 'ValidationError') {
    const message = Object.values(error.errors || {})
      .map((item) => item.message)
      .join(', ');
    return sendError(res, 400, message || 'Validation failed');
  }
  console.error('[ShootCalendar]', error);
  return sendError(res, 500, error?.message || fallback);
};

// Non-negative whole number; '' / null count as 0. Returns NaN when invalid.
const toCount = (value, max = 100000) => {
  if (value === '' || value === null || value === undefined) return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > max) return NaN;
  return Math.round(number);
};

const cleanText = (value, max = 4000) => String(value ?? '').trim().slice(0, max);

const describeSchedule = (schedule) => {
  if (!schedule) return '';
  const date = formatDateKey(dateKey(schedule.shootDate));
  const range = [schedule.startTime, schedule.endTime].filter(Boolean).join(' - ');
  return [date, range].filter(Boolean).join(', ');
};

const shootLabel = (shoot) => {
  const client = shoot.client?.companyName || '';
  const name = shoot.title ? `"${shoot.title}"${client ? ` (${client})` : ''}` : `the ${client ? `${client} ` : ''}shoot`;
  const when = describeSchedule(shoot.schedule);
  return `${name}${when ? ` on ${when}` : ''}`;
};

// userId -> role label for everyone attached to the shoot.
const memberRoleMap = (shoot) => {
  const map = new Map();
  if (shoot.smm) map.set(idOf(shoot.smm), 'Social Media Manager');
  if (shoot.assignedTo) map.set(idOf(shoot.assignedTo), 'Lead Cinematographer');
  (shoot.crew || []).forEach((entry) => {
    const id = idOf(entry.user);
    if (id && !map.has(id)) map.set(id, entry.role || 'Supporting Crew');
  });
  (shoot.shootTeam || []).forEach((member) => {
    const id = idOf(member);
    if (id && !map.has(id)) map.set(id, 'Supporting Crew');
  });
  return map;
};

const teamMemberIds = (shoot) => [...memberRoleMap(shoot).keys()].filter(Boolean);

const inferConfirmation = (shoot) => {
  if (shoot.clientConfirmation?.status) return shoot.clientConfirmation;
  const status = canonicalStatus(shoot.status);
  return { status: ['Planning', 'Cancelled'].includes(status) ? 'Pending' : 'Confirmed' };
};

// Shape returned to the client: canonical status, crew always filled, and the
// caller's permissions so the UI and the API agree on what is allowed.
const serializeShoot = (shoot, access) => {
  const data = shoot.toObject ? shoot.toObject() : { ...shoot };
  const status = canonicalStatus(data.status);
  if (status !== data.status) data.legacyStatus = data.status;
  data.status = status;

  if ((!data.crew || data.crew.length === 0) && Array.isArray(data.shootTeam) && data.shootTeam.length) {
    data.crew = data.shootTeam
      .filter((member) => idOf(member) && idOf(member) !== idOf(data.assignedTo))
      .map((member) => ({ user: member, role: 'Supporting Crew', response: 'Pending' }));
  }
  // The UI reads the lead from assignedTo, so a freelancer lead is shown there too
  if (data.leadFreelancer?.name) {
    data.assignedTo = { _id: data.leadFreelancer._id, name: data.leadFreelancer.name, department: data.leadFreelancer.department, isFreelancer: true };
  }
  data.clientConfirmation = inferConfirmation(data);
  data.rescheduleCount = data.rescheduleCount || (data.rescheduleHistory || []).length || 0;

  if (access) {
    const roles = shootRoles(data, access.userId);
    data._can = {
      edit: canOnShoot(access, data, 'edit'),
      production: canOnShoot(access, data, 'production'),
      delete: canOnShoot(access, data, 'delete'),
      respond: roles.lead || roles.crew,
    };
  }
  return data;
};

const notifyUsers = async (req, { recipients, message, shootId }) => {
  const senderId = idOf(req.user);
  const unique = [...new Set((recipients || []).map(idOf).filter((id) => id && id !== senderId))];
  if (unique.length === 0) return;

  try {
    const created = await Notification.insertMany(
      unique.map((recipient) => ({
        recipient,
        sender: senderId,
        type: 'shoot_assigned',
        message,
        shoot: shootId,
      })),
    );
    const io = req.app.get('io');
    if (!io) return;
    const populated = await Notification.find({ _id: { $in: created.map((item) => item._id) } })
      .populate({ path: 'sender', select: 'name profile', populate: { path: 'profile', select: 'profileImage' } })
      .lean();
    populated.forEach((notification) => {
      io.to(String(notification.recipient)).emit('notification', notification);
    });
  } catch (err) {
    console.error('[ShootCalendar] Failed to send notifications:', err.message);
  }
};

// Notify people who were newly added (or given a new role) on a shoot.
const notifyTeamAdditions = async (req, shoot, previousRoles = new Map()) => {
  const current = memberRoleMap(shoot);
  const label = shootLabel(shoot);
  const byRole = new Map();
  current.forEach((role, userId) => {
    if (previousRoles.get(userId) === role) return;
    if (!byRole.has(role)) byRole.set(role, []);
    byRole.get(role).push(userId);
  });
  for (const [role, userIds] of byRole.entries()) {
    const message =
      role === 'Social Media Manager'
        ? `You are the Social Media Manager for ${label}.`
        : role === 'Lead Cinematographer'
          ? `You have been assigned as Lead Cinematographer for ${label}.`
          : `You have been added as ${role} for ${label}.`;
    await notifyUsers(req, { recipients: userIds, message, shootId: shoot._id });
  }
};

const emitShootEvent = (req, event, shootId, extra = {}) => {
  const io = req.app.get('io');
  if (io) io.emit(event, { shootId, ...extra });
};

// Summary sent with the live event when the public QR form saves, so the calendar can toast + flash.
const qrTaskSummary = (shoot, list, tasks, doneBefore = [], final = false) => {
  const items = Array.isArray(tasks) ? tasks : [];
  const done = items.filter((item) => item.done).length;
  const newlyDone = items.filter((item, i) => item.done && !doneBefore[i]).length;
  return {
    source: 'qr',
    final: Boolean(final),
    list,
    title: shoot.title || '',
    by: shoot.assignedTo?.name || '',
    newlyDone,
    done,
    total: items.length,
  };
};

const resolveClientSmm = async (clientDoc) => {
  const ids = (clientDoc?.assignedTo || []).map(idOf).filter(isValidId);
  if (ids.length === 0) return null;
  const users = await User.find({
    _id: { $in: ids },
    accountStatus: { $ne: 'inactive' },
    employmentStatus: { $ne: 'relieved' },
  })
    .select('role department')
    .lean();
  const smm =
    users.find((user) => isSmmUser(user)) ||
    users.find((user) => /social/i.test(`${user.role || ''} ${user.department || ''}`));
  return smm ? smm._id : null;
};

// Builds crew + flat shootTeam, dropping duplicates and the lead cinematographer.
const normaliseCrew = (input, { leadId = '', previousCrew = [] } = {}) => {
  const previous = new Map((previousCrew || []).map((entry) => [idOf(entry.user), entry]));
  const seen = new Set();
  const crew = [];
  (Array.isArray(input) ? input : []).forEach((item) => {
    const userId = idOf(item && typeof item === 'object' && 'user' in item ? item.user : item);
    if (!isValidId(userId) || seen.has(userId) || userId === leadId) return;
    seen.add(userId);
    const role = CREW_ROLES.includes(item?.role) ? item.role : 'Supporting Crew';
    const prior = previous.get(userId);
    crew.push({
      user: userId,
      role,
      response: prior?.response || 'Pending',
      respondedAt: prior?.respondedAt,
    });
  });
  return { crew, shootTeam: crew.map((entry) => entry.user) };
};

const readConfirmation = (value) => {
  const status = typeof value === 'object' && value !== null ? value.status : value;
  return CLIENT_CONFIRMATION_STATUSES.includes(status) ? status : null;
};

// Validates the editable (non-schedule) fields. `partial` skips missing keys.
const buildShootFields = (body, { partial }) => {
  const errors = [];
  const out = {};
  const has = (key) => body[key] !== undefined;

  if (!partial || has('client')) {
    if (!isValidId(body.client)) errors.push('Select a client for this shoot');
    else out.client = String(body.client);
  }
  if (has('title')) out.title = cleanText(body.title, 140);
  if (!partial || has('shootType')) {
    const type = cleanText(body.shootType, 60);
    if (!type) errors.push('Choose a shoot type');
    else out.shootType = type;
  }
  if (!partial || has('pubShoot')) out.pubShoot = body.pubShoot === true || body.pubShoot === 'true';
  if (!partial || has('priority')) out.priority = body.priority === 'High' ? 'High' : 'Low';
  if (has('location')) out.location = cleanText(body.location, 240);

  [
    ['mapsLink', 'Google Maps link'],
    ['briefLink', 'Shoot brief link'],
  ].forEach(([key, label]) => {
    if (!has(key)) return;
    const value = cleanText(body[key], 1000);
    if (value && !isHttpUrl(value)) errors.push(`${label} must be a valid link starting with https://`);
    else out[key] = value;
  });

  [
    ['plannedReels', 'Planned reel count'],
    ['plannedPhotos', 'Planned photo count'],
  ].forEach(([key, label]) => {
    if (!has(key)) return;
    const value = toCount(body[key], 5000);
    if (Number.isNaN(value)) errors.push(`${label} must be a whole number`);
    else out[key] = value;
  });

  if (has('notes')) out.notes = cleanText(body.notes, 4000);

  ['smm', 'assignedTo', 'leadFreelancer'].forEach((key) => {
    if (!has(key)) return;
    if (!body[key]) out[key] = null;
    else if (!isValidId(idOf(body[key]))) errors.push('Invalid team member selected');
    else out[key] = idOf(body[key]);
  });

  // A shoot has one lead: choosing one kind clears the other
  if (out.leadFreelancer) out.assignedTo = null;
  else if (out.assignedTo) out.leadFreelancer = null;

  return { out, errors };
};

const buildSchedule = (input = {}) => {
  const errors = [];
  const shootDate = parseDateKey(input.shootDate);
  if (!shootDate) errors.push('Select a shoot date');

  const startTime = normaliseTime(input.startTime);
  const callTime = normaliseTime(input.callTime);
  const endTime = normaliseTime(input.endTime);
  if (!startTime) errors.push(startTime === null ? 'Start time is not valid' : 'Select a start time');
  if (callTime === null) errors.push('Call time is not valid');
  if (endTime === null) errors.push('End time is not valid');

  if (startTime && endTime && parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
    errors.push('End time must be after the start time');
  }
  if (startTime && callTime && parseTimeToMinutes(callTime) > parseTimeToMinutes(startTime)) {
    errors.push('Call time must be on or before the start time');
  }

  return {
    schedule: {
      shootDate,
      callTime: callTime || '',
      startTime: startTime || '',
      endTime: endTime || '',
    },
    errors,
  };
};

const sameSchedule = (a, b) =>
  dateKey(a?.shootDate) === dateKey(b?.shootDate) &&
  (a?.callTime || '') === (b?.callTime || '') &&
  (a?.startTime || '') === (b?.startTime || '') &&
  (a?.endTime || '') === (b?.endTime || '');

const getTravelBuffer = async () => {
  const doc = await ShootSetting.findOne({ scope: 'global' }).select('travelBufferMinutes').lean();
  return doc?.travelBufferMinutes ?? ShootSetting.SHOOT_SETTING_DEFAULTS.travelBufferMinutes;
};

const STATUS_RANK = { free: 0, busy: 1, tight: 2, conflict: 3 };
const KIND_TO_STATUS = { overlap: 'conflict', buffer: 'tight', same_day: 'busy' };

// Who is already booked on that day, and how close the bookings are.
const computeAvailability = async ({ day, schedule, location, excludeId, userIds }) => {
  const travelBufferMinutes = await getTravelBuffer();
  const window = shootWindow(schedule);
  const filter = {
    'schedule.shootDate': dayRangeFilter(day),
    status: { $nin: ['Cancelled', 'Postponed'] },
  };
  if (isValidId(excludeId)) filter._id = { $ne: excludeId };
  const ids = (userIds || []).filter(isValidId);
  if (ids.length) {
    filter.$or = [
      { assignedTo: { $in: ids } },
      { smm: { $in: ids } },
      { shootTeam: { $in: ids } },
      { 'crew.user': { $in: ids } },
    ];
  }

  const shoots = await Shoot.find(filter)
    .select('title client schedule location assignedTo smm shootTeam crew status')
    .populate('client', 'companyName')
    .lean();

  const baseLocation = normaliseLocation(location);
  const users = {};
  shoots.forEach((other) => {
    const otherWindow = shootWindow(other.schedule);
    const sameLocation = Boolean(baseLocation) && baseLocation === normaliseLocation(other.location);
    const kind = (window && compareWindows(window, otherWindow, travelBufferMinutes, sameLocation)) || 'same_day';
    const roles = memberRoleMap(other);
    roles.forEach((role, userId) => {
      // Overlap checks are for the shoot crew only — the social media manager / executive is not a booking
      if (role === 'Social Media Manager') return;
      if (ids.length && !ids.includes(userId)) return;
      if (!users[userId]) users[userId] = { status: 'free', conflicts: [] };
      const entry = users[userId];
      entry.conflicts.push({
        shootId: other._id,
        title: other.title || '',
        client: other.client?.companyName || '',
        callTime: other.schedule?.callTime || '',
        startTime: other.schedule?.startTime || '',
        endTime: other.schedule?.endTime || '',
        location: other.location || '',
        role,
        kind,
      });
      const status = KIND_TO_STATUS[kind];
      if (STATUS_RANK[status] > STATUS_RANK[entry.status]) entry.status = status;
    });
  });

  return { date: day, travelBufferMinutes, users };
};

// Workflow guard shared by the status endpoint and the edit endpoint.
// "Delivered" needs every completed photo / carousel / reel (all days of a continuous shoot) to be edited.
const editingGate = async (shoot, target) => {
  if (target !== 'Delivered') return '';
  const days = shoot.seriesId
    ? await Shoot.find({ seriesId: shoot.seriesId, status: { $ne: 'Cancelled' } }).select('commitmentTasks nonCommitmentTasks').lean()
    : [shoot];
  let total = 0;
  let pending = 0;
  days.forEach((day) =>
    [...(day.commitmentTasks || []), ...(day.nonCommitmentTasks || [])].forEach((item) => {
      if (!item.done) return;
      total += 1;
      if (!item.editDone) pending += 1;
    }),
  );
  return pending
    ? `Editing is not finished — ${pending} of ${total} completed deliverable${total === 1 ? '' : 's'} still need to be marked as edited (Editing Tasks tab)`
    : '';
};

const checkTransition = ({ access, shoot, current, target }) => {
  const canEdit = canOnShoot(access, shoot, 'edit');
  const canProduce = canOnShoot(access, shoot, 'production');
  const from = SHOOT_PRIMARY_STATUSES.indexOf(current);
  const to = SHOOT_PRIMARY_STATUSES.indexOf(target);
  const completedIndex = SHOOT_PRIMARY_STATUSES.indexOf('Shoot Completed');

  if (!canProduce) {
    return { ok: false, code: 403, message: 'You do not have permission to update this shoot' };
  }
  if (current === 'Closed' && !access.management) {
    return { ok: false, code: 403, message: 'Only operations can reopen a closed shoot' };
  }
  if (['Post Production', 'Delivered', 'Closed'].includes(target) && from >= 0 && from < completedIndex) {
    return { ok: false, code: 400, message: 'The shoot has to be completed first' };
  }
  if (target === 'Ready to Shoot' && !String(shoot?.briefLink || '').trim()) {
    return { ok: false, code: 400, message: 'Please add Shoot Brief before Ready to Shoot' };
  }
  const hasDeliverables = (shoot?.commitmentTasks?.length || 0) > 0 || (shoot?.nonCommitmentTasks?.length || 0) > 0;
  if (target === 'In Progress' && !hasDeliverables) {
    return {
      ok: false,
      code: 400,
      message: 'Please enter Deliverables first — assign Posts, Reels and shoot tasks before moving to In Progress',
    };
  }
  if (target === 'Shoot Completed') {
    const comm = Array.isArray(shoot?.commitmentTasks) ? shoot.commitmentTasks : [];
    const nonComm = Array.isArray(shoot?.nonCommitmentTasks) ? shoot.nonCommitmentTasks : [];
    const hasCompleted = comm.some((t) => t.done) || nonComm.some((t) => t.done);
    if (!hasCompleted) {
      return {
        ok: false,
        code: 400,
        message: 'First do Deliverables',
      };
    }
  }
  if (!canEdit) {
    if (!CREW_STATUS_TARGETS.includes(target)) {
      return {
        ok: false,
        code: 403,
        message: 'Production team can move a shoot to Ready to Shoot, In Progress or Post Production',
      };
    }
    if (['Cancelled', 'Postponed'].includes(current)) {
      return { ok: false, code: 403, message: 'Ask the SMM or operations to reopen this shoot' };
    }
    if (from >= 0 && to >= 0 && to < from) {
      return { ok: false, code: 403, message: 'Only managers can move a shoot back in the workflow' };
    }
  }
  if (from >= 0 && to >= 0 && to < from && !access.updateAll) {
    return { ok: false, code: 403, message: 'Only managers can move a shoot back in the workflow' };
  }
  return { ok: true };
};

const statusActivityType = (target) => {
  if (target === 'In Progress') return 'shoot_started';
  if (target === 'Closed') return 'shoot_closed';
  return 'status_changed';
};

const sendShoot = async (res, id, access, statusCode = 200, extra = {}) => {
  const shoot = await populateShoot(Shoot.findById(id)).lean();
  return res.status(statusCode).json({ success: true, data: serializeShoot(shoot, access), ...extra });
};

/* -------------------------------------------------------------------------- */
/* Shoots                                                                     */
/* -------------------------------------------------------------------------- */

// @desc    Get shoots (filters: startDate, endDate, status, shootType, client, smm, cinematographer, member)
// @route   GET /api/shoot-calendar
// @access  Private
exports.getShoots = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const { startDate, endDate, status, shootType, client, smm, cinematographer, member } = req.query;
    const query = {};

    // Shoots (any date) that carried deliverables into the given months (YYYY-MM, comma separated)
    const carriedMonths = String(req.query.carriedTo || '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => /^\d{4}-\d{2}$/.test(item));
    const start = carriedMonths.length ? null : parseDateKey(startDate);
    const end = carriedMonths.length ? null : parseDateKey(endDate);
    if (carriedMonths.length) {
      query.$or = [{ 'commitmentTasks.carriedTo': { $in: carriedMonths } }, { 'nonCommitmentTasks.carriedTo': { $in: carriedMonths } }];
    }
    if (start || end) {
      query['schedule.shootDate'] = {};
      if (start) query['schedule.shootDate'].$gte = start;
      if (end) query['schedule.shootDate'].$lte = new Date(end.getTime() + 86399999);
    }
    if (status) {
      const list = String(status)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      const expanded = list.flatMap((item) => [item, ...(LEGACY_EQUIVALENTS[item] || [])]);
      query.status = { $in: expanded };
    }
    if (shootType) query.shootType = String(shootType);
    if (isValidId(client)) query.client = client;
    if (isValidId(smm)) query.smm = smm;
    if (isValidId(cinematographer)) query.assignedTo = cinematographer;

    const conditions = [query];
    if (access.smExecutive) {
      conditions.push({ client: { $in: await assignedClientIds(req.user._id) } });
    } else if (!access.readAll) {
      conditions.push(memberShootFilter(req.user._id));
    }
    if (isValidId(member)) conditions.push(memberShootFilter(member));
    const finalQuery = conditions.length > 1 ? { $and: conditions } : query;

    const startedAt = Date.now();
    const shoots = await loadShootList(finalQuery, { lite: req.query.lite === '1' });
    const elapsed = Date.now() - startedAt;
    if (elapsed > 1000) console.warn(`[ShootCalendar] slow list: ${shoots.length} shoots in ${elapsed}ms`);

    const data = shoots.map((shoot) => serializeShoot(shoot, access));
    res.status(200).json({
      success: true,
      count: data.length,
      data,
      access: {
        create: access.create,
        manager: access.manager,
        management: access.management,
        readAll: access.readAll,
        updateAll: access.updateAll,
        cinematographer: access.cinematographer,
        userId: access.userId,
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load shoots');
  }
};

// @desc    Get single shoot
// @route   GET /api/shoot-calendar/:id
// @access  Private
exports.getShoot = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await populateShoot(Shoot.findById(req.params.id)).lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'view')) {
      return sendError(res, 403, 'Not authorized to view this shoot');
    }
    if (await blockedForExecutive(access, req.user, shoot)) {
      return sendError(res, 403, 'Not authorized to view this shoot');
    }
    const data = serializeShoot(shoot, access);
    if (shoot.seriesId) {
      data.series = await Shoot.find({ seriesId: shoot.seriesId })
        .select('dayNumber status schedule.shootDate title')
        .sort({ dayNumber: 1 })
        .lean();
      data.seriesTotal = data.series.length;
      const dates = data.series.map((day) => day.schedule?.shootDate).filter(Boolean).sort((x, y) => new Date(x) - new Date(y));
      data.seriesStart = dates[0] || null;
      data.seriesEnd = dates[dates.length - 1] || null;
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleError(res, error);
  }
};

// @desc    Create new shoot
// @route   POST /api/shoot-calendar
// @access  Private (Admin, Operations, SMM, write permission)
exports.createShoot = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    if (!access.create) {
      return sendError(res, 403, 'Permission denied: You do not have permission to schedule shoots');
    }

    const { out, errors } = buildShootFields(req.body, { partial: false });
    const { schedule, errors: scheduleErrors } = buildSchedule(req.body.schedule || req.body);
    errors.push(...scheduleErrors);
    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const clientDoc = await Client.findById(out.client).select('companyName assignedTo').lean();
    if (!clientDoc) return sendError(res, 400, 'The selected client was not found');

    const leadId = out.assignedTo || '';
    if (!leadId && !out.leadFreelancer) return sendError(res, 400, 'Lead cinematographer is required');
    const crewInput =
      req.body.crew !== undefined
        ? req.body.crew
        : (req.body.shootTeam || []).map((user) => ({ user, role: 'Supporting Crew' }));
    const { crew, shootTeam } = normaliseCrew(crewInput, { leadId });

    let smmId = out.smm || null;
    if (!smmId) smmId = (await resolveClientSmm(clientDoc)) || (access.smm ? req.user._id : null);

    const confirmation = readConfirmation(req.body.clientConfirmation) || 'Pending';
    const now = new Date();
    const reshootOfId = isValidId(req.body.reshootOf) ? req.body.reshootOf : null;

    // "Continue shoot": link this shoot to the series of an existing one as the next day
    let seriesFields = {};
    let carriedTasks = {};
    let carriedFromId = null;
    if (isValidId(req.body.continueOf)) {
      const previous = await Shoot.findById(req.body.continueOf).select(
        'seriesId dayNumber client commitmentTasks nonCommitmentTasks',
      );
      if (!previous) return sendError(res, 404, 'The shoot to continue was not found');
      if (String(previous.client) !== String(clientDoc._id)) {
        return sendError(res, 400, 'A continued shoot must belong to the same client');
      }
      let seriesId = previous.seriesId;
      if (!seriesId) {
        seriesId = previous._id;
        await Shoot.updateOne({ _id: previous._id }, { $set: { seriesId, dayNumber: 1 } });
      }
      const last = await Shoot.findOne({ seriesId }).sort({ dayNumber: -1 }).select('dayNumber').lean();
      seriesFields = { seriesId, dayNumber: (last?.dayNumber || 1) + 1 };
      // Carry only the still-pending deliverables of the previous day
      const carry = (list) =>
        (Array.isArray(list) ? list : [])
          .filter((item) => !item.done)
          .map((item) => ({
            category: item.category || '',
            text: item.text,
            done: false,
            doneAt: null,
            doneBy: '',
            pendingReason: item.pendingReason || '',
            extra: Boolean(item.extra),
          }));
      const carriedCommitment = carry(previous.commitmentTasks);
      const carriedNonCommitment = carry(previous.nonCommitmentTasks);
      carriedFromId = previous._id;
      carriedTasks = {
        commitmentTasks: carriedCommitment,
        nonCommitmentTasks: carriedNonCommitment,
        commitmentUpdatedAt: carriedCommitment.length ? now : null,
        nonCommitmentUpdatedAt: carriedNonCommitment.length ? now : null,
      };
    }
    const sourceShoot = reshootOfId
      ? await Shoot.findById(reshootOfId)
          .select('commitmentTasks nonCommitmentTasks commitmentUpdatedAt nonCommitmentUpdatedAt')
          .lean()
      : null;

    const shoot = await Shoot.create({
      ...out,
      schedule,
      smm: smmId,
      assignedTo: leadId || null,
      crew,
      shootTeam,
      clientConfirmation: { status: confirmation, updatedAt: now, updatedBy: req.user._id },
      status: 'Planning',
      statusChangedAt: now,
      reshootOf: reshootOfId,
      ...seriesFields,
      ...carriedTasks,
      ...(sourceShoot
        ? {
            commitmentTasks: Array.isArray(sourceShoot.commitmentTasks) ? sourceShoot.commitmentTasks : [],
            nonCommitmentTasks: Array.isArray(sourceShoot.nonCommitmentTasks) ? sourceShoot.nonCommitmentTasks : [],
            commitmentUpdatedAt: sourceShoot.commitmentUpdatedAt || null,
            nonCommitmentUpdatedAt: sourceShoot.nonCommitmentUpdatedAt || null,
          }
        : {}),
      createdBy: req.user._id,
    });

    // Pending deliverables moved to the new day: remove them from the previous day
    if (carriedFromId && (carriedTasks.commitmentTasks?.length || carriedTasks.nonCommitmentTasks?.length)) {
      const pull = {};
      const set = {};
      if (carriedTasks.commitmentTasks.length) {
        pull.commitmentTasks = { done: { $ne: true } };
        set.commitmentUpdatedAt = now;
      }
      if (carriedTasks.nonCommitmentTasks.length) {
        pull.nonCommitmentTasks = { done: { $ne: true } };
        set.nonCommitmentUpdatedAt = now;
      }
      await Shoot.updateOne({ _id: carriedFromId }, { $pull: pull, $set: set });
      emitShootEvent(req, 'shoot_updated', carriedFromId);
    }

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    const entries = [
      {
        shoot: populated,
        type: 'created',
        actor: req.user._id,
        message: `Shoot scheduled for ${describeSchedule(schedule)}`,
      },
    ];
    if (confirmation === 'Confirmed') {
      entries.push({ shoot: populated, type: 'client_confirmed', actor: req.user._id, message: 'Client confirmed the shoot' });
    }
    if (out.briefLink) {
      entries.push({
        shoot: populated,
        type: 'brief_added',
        actor: req.user._id,
        message: 'Shoot brief linked',
        link: { url: out.briefLink, label: 'Shoot brief' },
      });
    }
    const team = [...memberRoleMap(populated).entries()]
      .map(([userId, role]) => {
        const person = [populated.smm, populated.assignedTo, ...(populated.crew || []).map((entry) => entry.user)].find(
          (candidate) => idOf(candidate) === userId,
        );
        return person?.name ? `${person.name} (${role})` : null;
      })
      .filter(Boolean);
    if (team.length) {
      entries.push({ shoot: populated, type: 'team_assigned', actor: req.user._id, message: `Team assigned: ${team.join(', ')}` });
    }
    await logShootActivity(entries);

    if (populated.reshootOf) {
      await logShootActivity({
        shoot: populated.reshootOf,
        client: populated.client,
        type: 'updated',
        actor: req.user._id,
        message: `Reshoot scheduled for ${describeSchedule(schedule)}`,
        meta: { reshoot: populated._id },
      });
    }

    await notifyTeamAdditions(req, populated);
    emitShootEvent(req, 'shoot_created', shoot._id);

    res.status(201).json({ success: true, data: serializeShoot(populated, access) });
  } catch (error) {
    handleError(res, error, 'Failed to create shoot');
  }
};

// @desc    Update shoot details, team and confirmation (date/time changes use reschedule)
// @route   PUT /api/shoot-calendar/:id
// @access  Private
// Continuous (multi-day) shoots behave as one shoot: a pre-completion status / client-confirmation change
// moves every other open day that was in the same state. Completion stays per day.
const syncSeriesState = async (req, shoot, { fromStatus, toStatus, confirmation, fromConfirmation }) => {
  if (!shoot.seriesId) return;
  const set = {};
  const filter = { seriesId: shoot.seriesId, _id: { $ne: shoot._id }, status: { $nin: [...COMPLETED_STATUSES, 'Cancelled'] } };
  const statusMoves = toStatus && toStatus !== fromStatus && !COMPLETED_STATUSES.includes(toStatus);
  if (statusMoves) {
    filter.status = fromStatus;
    set.status = toStatus;
    set.statusChangedAt = new Date();
  }
  if (confirmation && confirmation !== fromConfirmation) {
    set.clientConfirmation = { status: confirmation, updatedAt: new Date(), updatedBy: req.user._id };
    if (!statusMoves) filter['clientConfirmation.status'] = fromConfirmation;
  }
  if (!Object.keys(set).length) return;
  set.updatedBy = req.user._id;
  const siblings = await Shoot.find(filter).select('_id').lean();
  if (!siblings.length) return;
  await Shoot.updateMany({ _id: { $in: siblings.map((item) => item._id) } }, { $set: set });
  siblings.forEach((item) => emitShootEvent(req, 'shoot_updated', item._id));
};

exports.updateShoot = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'edit')) {
      return sendError(res, 403, 'Permission denied: You do not have permission to edit this shoot');
    }

    if (req.body.schedule) {
      const { schedule: requested } = buildSchedule({ ...shoot.schedule.toObject(), ...req.body.schedule });
      if (!sameSchedule(requested, shoot.schedule)) {
        return sendError(res, 400, 'Use Reschedule to change the date or time of a shoot', {
          code: 'RESCHEDULE_REQUIRED',
        });
      }
    }

    const { out, errors } = buildShootFields(req.body, { partial: true });
    if (errors.length) return sendError(res, 400, errors[0], { errors });
    if (out.assignedTo !== undefined && !out.assignedTo && !out.leadFreelancer) {
      return sendError(res, 400, 'Lead cinematographer is required');
    }
    if (out.client && String(out.client) !== String(shoot.client)) {
      const exists = await Client.exists({ _id: out.client });
      if (!exists) return sendError(res, 400, 'The selected client was not found');
    }

    const before = {
      title: shoot.title,
      shootType: shoot.shootType,
      pubShoot: !!shoot.pubShoot,
      priority: shoot.priority || 'Low',
      location: shoot.location || '',
      mapsLink: shoot.mapsLink || '',
      briefLink: shoot.briefLink || '',
      plannedReels: shoot.plannedReels || 0,
      plannedPhotos: shoot.plannedPhotos || 0,
      notes: shoot.notes || '',
      client: String(shoot.client),
      confirmation: shoot.clientConfirmation?.status || 'Pending',
      status: canonicalStatus(shoot.status),
      roles: memberRoleMap(shoot),
    };

    Object.entries(out).forEach(([key, value]) => {
      if (key === 'assignedTo' || key === 'smm') return;
      shoot[key] = value;
    });
    if (out.smm !== undefined) shoot.smm = out.smm;

    const teamTouched = req.body.crew !== undefined || req.body.shootTeam !== undefined || out.assignedTo !== undefined;
    if (teamTouched) {
      const leadId = out.assignedTo !== undefined ? out.assignedTo || '' : idOf(shoot.assignedTo);
      if (out.assignedTo !== undefined && leadId !== idOf(shoot.assignedTo)) {
        shoot.assignedTo = leadId || null;
        shoot.leadResponse = 'Pending';
      }
      const crewInput =
        req.body.crew !== undefined
          ? req.body.crew
          : req.body.shootTeam !== undefined
            ? req.body.shootTeam.map((user) => ({ user, role: 'Supporting Crew' }))
            : (shoot.crew || []).map((entry) => ({ user: entry.user, role: entry.role }));
      const { crew, shootTeam } = normaliseCrew(crewInput, { leadId, previousCrew: shoot.crew });
      shoot.crew = crew;
      shoot.shootTeam = shootTeam;
    }

    const confirmation = readConfirmation(req.body.clientConfirmation);
    const now = new Date();
    let nextStatus = before.status;
    if (confirmation && confirmation !== before.confirmation) {
      shoot.clientConfirmation = { status: confirmation, updatedAt: now, updatedBy: req.user._id };
      if (confirmation === 'Confirmed' && nextStatus === 'Planning') nextStatus = 'Confirmed';
      if (confirmation !== 'Confirmed' && nextStatus === 'Confirmed') nextStatus = 'Planning';
    }
    if (nextStatus === 'Confirmed' && !String((out.briefLink !== undefined ? out.briefLink : shoot.briefLink) || '').trim()) {
      return sendError(res, 400, 'Please add Shoot Brief before Confirmed');
    }

    if (req.body.status !== undefined) {
      const target = canonicalStatus(req.body.status);
      if (!SHOOT_STATUSES.includes(target)) return sendError(res, 400, 'Invalid status value');
      if (target !== before.status) {
        const check = checkTransition({ access, shoot, current: before.status, target });
        if (!check.ok) return sendError(res, check.code, check.message, { requiresReport: check.requiresReport });
        const editingMessage = await editingGate(shoot, target);
        if (editingMessage) return sendError(res, 400, editingMessage);
        nextStatus = target;
      }
    }
    if (nextStatus !== before.status) {
      shoot.status = nextStatus;
      shoot.statusChangedAt = now;
    }

    shoot.updatedBy = req.user._id;
    await shoot.save();

    // Continuous (multi-day) shoot: common details stay the same on every open day of the series.
    // Date/time, status and client confirmation remain per day.
    if (shoot.seriesId) {
      const shared = {};
      ['title', 'shootType', 'pubShoot', 'priority', 'location', 'mapsLink', 'briefLink', 'plannedReels', 'plannedPhotos', 'notes', 'leadFreelancer'].forEach((key) => {
        if (out[key] !== undefined) shared[key] = shoot[key];
      });
      if (out.smm !== undefined) shared.smm = shoot.smm;
      if (teamTouched) {
        shared.assignedTo = shoot.assignedTo || null;
        shared.crew = shoot.crew;
        shared.shootTeam = shoot.shootTeam;
      }
      if (Object.keys(shared).length) {
        const closed = [...COMPLETED_STATUSES, 'Cancelled'];
        const siblings = await Shoot.find({ seriesId: shoot.seriesId, _id: { $ne: shoot._id }, status: { $nin: closed } })
          .select('_id assignedTo')
          .lean();
        if (siblings.length) {
          await Shoot.updateMany({ _id: { $in: siblings.map((item) => item._id) } }, { $set: { ...shared, updatedBy: req.user._id } });
          siblings.forEach((item) => emitShootEvent(req, 'shoot_updated', item._id));
        }
      }
    }

    await syncSeriesState(req, shoot, {
      fromStatus: before.status,
      toStatus: nextStatus,
      confirmation,
      fromConfirmation: before.confirmation,
    });

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    const entries = [];
    const fieldLabels = {
      title: 'Title',
      shootType: 'Shoot type',
      pubShoot: 'Pub shoot',
      priority: 'Priority',
      location: 'Location',
      mapsLink: 'Google Maps link',
      plannedReels: 'Planned reels',
      plannedPhotos: 'Planned photos',
      notes: 'Notes',
    };
    const changes = Object.entries(fieldLabels)
      .filter(([key]) => out[key] !== undefined && String(out[key] ?? '') !== String(before[key] ?? ''))
      .map(([key, label]) => ({ field: key, label, from: before[key], to: out[key] }));
    if (out.client && out.client !== before.client) {
      changes.push({ field: 'client', label: 'Client', from: before.client, to: populated.client?.companyName || out.client });
    }
    if (changes.length) {
      entries.push({
        shoot: populated,
        type: 'updated',
        actor: req.user._id,
        message: `Updated ${changes.map((change) => change.label.toLowerCase()).join(', ')}`,
        changes,
      });
    }
    if (out.briefLink !== undefined && out.briefLink && out.briefLink !== before.briefLink) {
      entries.push({
        shoot: populated,
        type: 'brief_added',
        actor: req.user._id,
        message: before.briefLink ? 'Shoot brief link updated' : 'Shoot brief linked',
        link: { url: out.briefLink, label: 'Shoot brief' },
      });
    }
    if (confirmation && confirmation !== before.confirmation) {
      entries.push({
        shoot: populated,
        type: 'client_confirmed',
        actor: req.user._id,
        message:
          confirmation === 'Confirmed'
            ? 'Client confirmed the shoot'
            : confirmation === 'Declined'
              ? 'Client declined the shoot'
              : 'Client confirmation set to pending',
        changes: [{ field: 'clientConfirmation', label: 'Client confirmation', from: before.confirmation, to: confirmation }],
      });
    }

    const afterRoles = memberRoleMap(populated);
    const roleChanges = [];
    const nameOf = new Map();
    [populated.smm, populated.assignedTo, ...(populated.crew || []).map((entry) => entry.user)].forEach((person) => {
      if (person?.name) nameOf.set(idOf(person), person.name);
    });
    const removedIds = [...before.roles.keys()].filter((id) => !afterRoles.has(id));
    if (removedIds.length) {
      const removedUsers = await User.find({ _id: { $in: removedIds } }).select('name').lean();
      removedUsers.forEach((user) => nameOf.set(String(user._id), user.name));
    }
    afterRoles.forEach((role, id) => {
      const previousRole = before.roles.get(id);
      if (!previousRole) roleChanges.push(`added ${nameOf.get(id) || 'member'} (${role})`);
      else if (previousRole !== role) roleChanges.push(`${nameOf.get(id) || 'member'} is now ${role}`);
    });
    removedIds.forEach((id) => roleChanges.push(`removed ${nameOf.get(id) || 'member'} (${before.roles.get(id)})`));
    if (roleChanges.length) {
      entries.push({
        shoot: populated,
        type: 'team_assigned',
        actor: req.user._id,
        message: `Team updated: ${roleChanges.join(', ')}`,
      });
    }

    if (nextStatus !== before.status) {
      entries.push({
        shoot: populated,
        type: statusActivityType(nextStatus),
        actor: req.user._id,
        message: `Status changed to ${nextStatus}`,
        changes: [{ field: 'status', label: 'Status', from: before.status, to: nextStatus }],
      });
    }
    await logShootActivity(entries);
    await notifyTeamAdditions(req, populated, before.roles);
    emitShootEvent(req, 'shoot_updated', shoot._id);

    res.status(200).json({ success: true, data: serializeShoot(populated, access) });
  } catch (error) {
    handleError(res, error, 'Failed to update shoot');
  }
};

// @desc    Move a shoot through the production workflow
// @route   PATCH /api/shoot-calendar/:id/status
// @access  Private
exports.updateShootStatus = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const target = canonicalStatus(req.body.status);
    if (!req.body.status || !SHOOT_STATUSES.includes(target)) {
      return sendError(res, 400, 'Invalid status value');
    }

    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');

    const current = canonicalStatus(shoot.status);
    if (target === current) return sendShoot(res, shoot._id, access);

    const check = checkTransition({ access, shoot, current, target });
    if (!check.ok) return sendError(res, check.code, check.message, { requiresReport: check.requiresReport });
    const editingMessage = await editingGate(shoot, target);
    if (editingMessage) return sendError(res, 400, editingMessage);

    const reason = cleanText(req.body.reason, 500);
    if (target === 'Ready to Shoot' && req.body.readyToShootChecklist) {
      const cl = req.body.readyToShootChecklist;
      shoot.readyToShootChecklist = {
        allEquipment: Boolean(cl.allEquipment),
        allAssets: Boolean(cl.allAssets),
        shootRequirement: Boolean(cl.shootRequirement),
        confirmedAt: new Date(),
      };
    }
    shoot.status = target;
    shoot.autoStatusFrom = '';
    shoot.statusChangedAt = new Date();
    shoot.updatedBy = req.user._id;
    await shoot.save();
    await syncSeriesState(req, shoot, { fromStatus: current, toStatus: target });

    // Continuous shoot: moving one day forward from "Shoot Completed" onwards moves every other day
    // of the series that is still behind in the workflow together.
    const targetIndex = SHOOT_PRIMARY_STATUSES.indexOf(target);
    if (targetIndex >= SHOOT_PRIMARY_STATUSES.indexOf('Shoot Completed') && shoot.seriesId) {
      const behind = SHOOT_PRIMARY_STATUSES.slice(0, targetIndex);
      const siblings = await Shoot.find({
        seriesId: shoot.seriesId,
        _id: { $ne: shoot._id },
        status: { $in: behind },
      })
        .select('_id')
        .lean();
      if (siblings.length) {
        const doneAt = new Date();
        await Shoot.updateMany(
          { _id: { $in: siblings.map((item) => item._id) } },
          { $set: { status: target, statusChangedAt: doneAt, updatedBy: req.user._id } },
        );
        await logShootActivity(
          siblings.map((item) => ({
            shoot: item._id,
            client: shoot.client,
            type: statusActivityType(target),
            actor: req.user._id,
            message: `Status changed to ${target} - continuous shoot moved together`,
            changes: [{ field: 'status', label: 'Status', to: target }],
          })),
        );
        siblings.forEach((item) => emitShootEvent(req, 'shoot_updated', item._id));
      }
    }

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    await logShootActivity({
      shoot: populated,
      type: statusActivityType(target),
      actor: req.user._id,
      message: `Status changed to ${target}${reason ? ` - ${reason}` : ''}`,
      changes: [{ field: 'status', label: 'Status', from: current, to: target }],
    });

    if (['Cancelled', 'Postponed'].includes(target)) {
      await notifyUsers(req, {
        recipients: teamMemberIds(populated),
        message: `${shootLabel(populated)} has been ${target.toLowerCase()}${reason ? `: ${reason}` : '.'}`,
        shootId: shoot._id,
      });
    } else if (target === 'Delivered') {
      await notifyUsers(req, {
        recipients: [populated.smm, populated.createdBy],
        message: `Deliverables for ${shootLabel(populated)} have been delivered.`,
        shootId: shoot._id,
      });
    }

    emitShootEvent(req, 'shoot_updated', shoot._id);
    res.status(200).json({ success: true, data: serializeShoot(populated, access) });
  } catch (error) {
    handleError(res, error, 'Failed to update status');
  }
};

// @desc    Reschedule a shoot (same shoot ID, history kept)
// @route   POST /api/shoot-calendar/:id/reschedule
// @access  Private
exports.rescheduleShoot = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'edit')) {
      return sendError(res, 403, 'Permission denied: You do not have permission to reschedule this shoot');
    }

    const current = canonicalStatus(shoot.status);
    if (COMPLETED_STATUSES.includes(current)) {
      return sendError(res, 400, 'This shoot is already completed. Schedule a reshoot instead.');
    }
    if (current === 'Cancelled') {
      return sendError(res, 400, 'Reopen the cancelled shoot before rescheduling it');
    }

    const { schedule, errors } = buildSchedule(req.body.schedule || req.body);
    const reason = cleanText(req.body.reason, 1000);
    if (reason.length < 3) errors.push('Add a reason for rescheduling');
    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const previous = {
      shootDate: shoot.schedule.shootDate,
      callTime: shoot.schedule.callTime || '',
      startTime: shoot.schedule.startTime || '',
      endTime: shoot.schedule.endTime || '',
    };
    if (sameSchedule(previous, schedule)) {
      return sendError(res, 400, 'The new date and time are the same as the current schedule');
    }

    const reasonCategory = RESCHEDULE_REASONS.includes(req.body.reasonCategory) ? req.body.reasonCategory : 'Other';
    const requestedBy = req.body.requestedBy === 'Client' ? 'Client' : 'Internal';
    const clientReconfirmation = req.body.clientReconfirmation === 'Confirmed' ? 'Confirmed' : 'Pending';
    const now = new Date();

    shoot.rescheduleHistory.push({
      previous,
      revised: schedule,
      reason,
      reasonCategory,
      requestedBy,
      clientReconfirmation,
      updatedBy: req.user._id,
      at: now,
    });
    shoot.rescheduleCount = (shoot.rescheduleCount || 0) + 1;
    shoot.schedule = schedule;
    shoot.clientConfirmation = { status: clientReconfirmation, updatedAt: now, updatedBy: req.user._id };
    // Everyone has to confirm the new slot again.
    shoot.leadResponse = 'Pending';
    (shoot.crew || []).forEach((entry) => {
      entry.response = 'Pending';
      entry.respondedAt = undefined;
    });

    let nextStatus = current;
    if (['Confirmed', 'Ready to Shoot', 'In Progress', 'Postponed', 'Reshoot Required'].includes(current)) {
      nextStatus = clientReconfirmation === 'Confirmed' ? 'Confirmed' : 'Planning';
    } else if (current === 'Planning' && clientReconfirmation === 'Confirmed') {
      nextStatus = 'Confirmed';
    }
    if (nextStatus === 'Confirmed' && !String(shoot.briefLink || '').trim()) {
      return sendError(res, 400, 'Please add Shoot Brief before Confirmed');
    }
    if (nextStatus !== current) {
      shoot.status = nextStatus;
      shoot.statusChangedAt = now;
    }
    shoot.updatedBy = req.user._id;
    await shoot.save();

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    const availability = await computeAvailability({
      day: dateKey(schedule.shootDate),
      schedule,
      location: populated.location,
      excludeId: shoot._id,
      userIds: teamMemberIds(populated),
    });

    const entries = [
      {
        shoot: populated,
        type: 'date_changed',
        actor: req.user._id,
        message: `Rescheduled - ${reasonCategory}${requestedBy === 'Client' ? ' (client request)' : ''}: ${reason}`,
        changes: [
          { field: 'schedule', label: 'Date & time', from: describeSchedule(previous), to: describeSchedule(schedule) },
          { field: 'clientConfirmation', label: 'Client reconfirmation', from: null, to: clientReconfirmation },
        ],
        meta: { reasonCategory, requestedBy },
      },
    ];
    if (nextStatus !== current) {
      entries.push({
        shoot: populated,
        type: 'status_changed',
        actor: req.user._id,
        message: `Status changed to ${nextStatus} after rescheduling`,
        changes: [{ field: 'status', label: 'Status', from: current, to: nextStatus }],
      });
    }
    await logShootActivity(entries);

    await notifyUsers(req, {
      recipients: teamMemberIds(populated),
      message: `${populated.title ? `"${populated.title}"` : `The ${populated.client?.companyName || ''} shoot`} has been rescheduled from ${describeSchedule(previous)} to ${describeSchedule(schedule)}. Reason: ${reason}`,
      shootId: shoot._id,
    });
    emitShootEvent(req, 'shoot_updated', shoot._id);

    res.status(200).json({ success: true, data: serializeShoot(populated, access), availability });
  } catch (error) {
    handleError(res, error, 'Failed to reschedule shoot');
  }
};

const normalizeCommitmentDeliverables = (incoming = {}, existing = {}) => {
  const existingPosts = Array.isArray(existing?.posts) ? existing.posts : [];
  const toCount = (value) => Math.max(0, Math.min(999, Math.floor(Number(value) || 0)));

  const posts = (Array.isArray(incoming.posts) ? incoming.posts : [])
    .slice(0, 50)
    .map((item, idx) => {
      const postType = item?.postType === 'Carousel' ? 'Carousel' : 'Photos';
      const done = Boolean(item?.done);
      const prev = existingPosts[idx];
      const doneAt = done ? (prev?.done && prev?.doneAt ? prev.doneAt : item?.doneAt ? new Date(item.doneAt) : new Date()) : null;
      const carouselPhotos = (Array.isArray(item?.carouselPhotos) ? item.carouselPhotos : [])
        .slice(0, 50)
        .map((photo) => ({ label: cleanText(photo?.label, 200) }));
      return {
        title: cleanText(item?.title, 200),
        postType,
        count: toCount(item?.count),
        carouselPhotos,
        done,
        doneAt,
      };
    });

  const incomingReels = incoming.reels || {};
  const reelsDone = Boolean(incomingReels.done);
  const prevReels = existing?.reels || {};
  const reelsDoneAt = reelsDone
    ? (prevReels.done && prevReels.doneAt ? prevReels.doneAt : incomingReels.doneAt ? new Date(incomingReels.doneAt) : new Date())
    : null;

  return {
    posts,
    reels: {
      title: cleanText(incomingReels.title, 200),
      count: toCount(incomingReels.count),
      done: reelsDone,
      doneAt: reelsDoneAt,
    },
    updatedAt: new Date(),
  };
};

const formatPublicCommitmentShoot = (shoot) => ({
  _id: shoot._id,
  title: shoot.title || '',
  shootType: shoot.shootType || '',
  pubShoot: Boolean(shoot.pubShoot),
  status: shoot.status,
  schedule: shoot.schedule || {},
  location: shoot.location || '',
  mapsLink: shoot.mapsLink || '',
  briefLink: shoot.briefLink || '',
  client: shoot.client || null,
  assignedTo: shoot.assignedTo || shoot.leadFreelancer ? { _id: (shoot.assignedTo || shoot.leadFreelancer)._id, name: (shoot.assignedTo || shoot.leadFreelancer).name } : null,
  commitmentTasks: Array.isArray(shoot.commitmentTasks) ? shoot.commitmentTasks : [],
  commitmentUpdatedAt: shoot.commitmentUpdatedAt || null,
});

// Deliverable-driven workflow: the first captured deliverable moves a shoot that has not started to
// "In Progress"; once nothing is pending (items carried to next month don't block) it becomes "Shoot Completed".
const autoAdvanceStatus = async (req, shoot) => {
  try {
    const items = [...(shoot.commitmentTasks || []), ...(shoot.nonCommitmentTasks || [])];
    if (!items.length) return;
    const current = canonicalStatus(shoot.status);
    const notStarted = ['Planning', 'Confirmed', 'Ready to Shoot'];
    const allSettled = items.every((item) => item.done || item.carriedTo);
    const anyDone = items.some((item) => item.done);
    const origin = shoot.autoStatusFrom || '';
    let target = null;
    if (anyDone && allSettled && [...notStarted, 'In Progress'].includes(current)) target = 'Shoot Completed';
    else if (anyDone && notStarted.includes(current)) target = 'In Progress';
    // Un-ticking steps the status back: Completed -> In Progress -> where it started.
    else if (current === 'Shoot Completed' && !allSettled && !shoot.completionReport?.submittedAt) target = anyDone ? 'In Progress' : origin || 'In Progress';
    else if (current === 'In Progress' && !anyDone && origin) target = origin;
    if (!target) return;
    if (notStarted.includes(current)) shoot.autoStatusFrom = current;
    if (target === origin) shoot.autoStatusFrom = '';
    shoot.status = target;
    shoot.statusChangedAt = new Date();
    if (req.user?._id) shoot.updatedBy = req.user._id;
    await shoot.save();
    await logShootActivity({
      shoot,
      type: statusActivityType(target),
      actor: req.user?._id,
      message: `Status changed to ${target} - automatically, from deliverables`,
      changes: [{ field: 'status', label: 'Status', from: current, to: target }],
    });
  } catch (error) {
    console.error('[ShootCalendar] auto status failed:', error.message);
  }
};

// @desc    Get commitment details for a shoot (QR / mobile form)
// @route   GET /api/shoot-calendar/public-commitment/:id
// @access  Public (via shoot QR/link)
exports.getPublicCommitment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return sendError(res, 404, 'Shoot not found');
    }
    const shoot = await Shoot.findById(req.params.id)
      .select('title shootType pubShoot status schedule location mapsLink briefLink client assignedTo leadFreelancer commitmentTasks commitmentUpdatedAt')
      .populate('client', 'companyName color icon posts reels')
      .populate('assignedTo', 'name')
      .populate('leadFreelancer', 'name')
      .lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    return res.json({ success: true, data: formatPublicCommitmentShoot(shoot) });
  } catch (error) {
    handleError(res, error, 'Failed to load commitment details');
  }
};

// @desc    Submit commitment details for a shoot (QR / mobile form)
// @route   PUT /api/shoot-calendar/public-commitment/:id
// @access  Public (via shoot QR/link)
exports.updatePublicCommitment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return sendError(res, 404, 'Shoot not found');
    }
    const shoot = await Shoot.findById(req.params.id).populate('assignedTo', 'name').populate('leadFreelancer', 'name');
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    const beforeCommitment = (shoot.commitmentTasks || []).map((item) => Boolean(item.done));
    if (req.body?.commitmentTasks !== undefined) {
      shoot.commitmentTasks = keepRemovedItems(
        shoot.commitmentTasks,
        cleanTaskItems(req.body.commitmentTasks, shoot.commitmentTasks, shoot.assignedTo?.name || shoot.leadFreelancer?.name),
      );
    } else if (req.body?.commitmentDeliverables !== undefined) {
      shoot.commitmentDeliverables = normalizeCommitmentDeliverables(
        req.body.commitmentDeliverables,
        shoot.commitmentDeliverables,
      );
    }
    shoot.commitmentUpdatedAt = new Date();
    await shoot.save();
    await autoAdvanceStatus(req, shoot);
    emitShootEvent(req, 'shoot_updated', shoot._id, qrTaskSummary(shoot, 'commitment', shoot.commitmentTasks, beforeCommitment, req.body?.finalSubmit));
    const updated = await Shoot.findById(shoot._id)
      .select('title shootType pubShoot status schedule location mapsLink briefLink client assignedTo leadFreelancer commitmentTasks commitmentUpdatedAt')
      .populate('client', 'companyName color icon posts reels')
      .populate('assignedTo', 'name')
      .populate('leadFreelancer', 'name')
      .lean();
    return res.json({ success: true, data: formatPublicCommitmentShoot(updated) });
  } catch (error) {
    handleError(res, error, 'Failed to update commitment details');
  }
};

// Keep the original completion time of items that were already done; stamp new completions with "now".
const TASK_CATEGORIES = ['Photos', 'Carousel', 'Reels'];
const cleanTaskItems = (list, existing = [], doneByName = '') => {
  const doneBefore = new Map();
  existing.forEach((item) => {
    if (item.done && item.doneAt) {
      const prev = { at: item.doneAt, by: item.doneBy || '' };
      doneBefore.set(`${item.category || ''}::${item.text}`, prev);
      if (!doneBefore.has(item.text)) doneBefore.set(item.text, prev);
    }
  });
  const editedBefore = new Map();
  existing.forEach((item) => {
    if (item.editDone) editedBefore.set(`${item.category || ''}::${item.text}`, { at: item.editDoneAt, by: item.editDoneBy || '' });
  });
  const carriedBefore = new Map();
  existing.forEach((item) => {
    if (item.carriedTo) carriedBefore.set(`${item.category || ''}::${item.text}`, item.carriedTo);
  });
  return (Array.isArray(list) ? list : [])
    .map((item) => {
      const category = TASK_CATEGORIES.includes(item?.category) ? item.category : '';
      const text = cleanText(item?.text, 500);
      const done = Boolean(item?.done);
      const pendingReason = done ? '' : cleanText(item?.pendingReason, 300);
      const prev = doneBefore.get(`${category}::${text}`) || doneBefore.get(text);
      return {
        category,
        text,
        done,
        doneAt: done ? prev?.at || new Date() : null,
        doneBy: done ? (prev ? prev.by : cleanText(doneByName, 120)) : '',
        pendingReason,
        extra: Boolean(item?.extra),
        // Editing state is only changed through the editing tracker; un-doing a deliverable resets it
        editDone: done && editedBefore.has(`${category}::${text}`),
        editDoneAt: done ? editedBefore.get(`${category}::${text}`)?.at || null : null,
        editDoneBy: done ? editedBefore.get(`${category}::${text}`)?.by || '' : '',
        carriedTo: done
          ? ''
          : /^\d{4}-\d{2}$/.test(item?.carriedTo || '')
            ? item.carriedTo
            : carriedBefore.get(`${category}::${text}`) || '',
      };
    })
    .filter((item) => item.text)
    .slice(0, 200);
};

// Public QR forms may tick, add pending reasons and add extra points, but never delete:
// any existing item missing from the submitted list is put back (at its old position).
const keepRemovedItems = (existing = [], cleaned = []) => {
  const keyOf = (item) => `${item.category || ''}::${item.text}`;
  const counts = new Map();
  cleaned.forEach((item) => counts.set(keyOf(item), (counts.get(keyOf(item)) || 0) + 1));
  const result = [...cleaned];
  (Array.isArray(existing) ? existing : []).forEach((raw, index) => {
    const item = typeof raw?.toObject === 'function' ? raw.toObject() : raw;
    if (!item || !item.text) return;
    const key = keyOf(item);
    const left = counts.get(key) || 0;
    if (left > 0) {
      counts.set(key, left - 1);
      return;
    }
    result.splice(Math.min(index, result.length), 0, {
      category: item.category || '',
      text: item.text,
      done: Boolean(item.done),
      doneAt: item.doneAt || null,
      doneBy: item.doneBy || '',
      pendingReason: item.pendingReason || '',
      extra: Boolean(item.extra),
    });
  });
  return result.slice(0, 200);
};

const formatPublicNonCommitmentShoot = (shoot) => ({
  _id: shoot._id,
  title: shoot.title || '',
  shootType: shoot.shootType || '',
  pubShoot: Boolean(shoot.pubShoot),
  status: shoot.status,
  schedule: shoot.schedule || {},
  location: shoot.location || '',
  mapsLink: shoot.mapsLink || '',
  briefLink: shoot.briefLink || '',
  client: shoot.client || null,
  assignedTo: shoot.assignedTo || shoot.leadFreelancer ? { _id: (shoot.assignedTo || shoot.leadFreelancer)._id, name: (shoot.assignedTo || shoot.leadFreelancer).name } : null,
  nonCommitmentTasks: Array.isArray(shoot.nonCommitmentTasks) ? shoot.nonCommitmentTasks : [],
  nonCommitmentUpdatedAt: shoot.nonCommitmentUpdatedAt || null,
});

// @desc    Get non-commitment tasks for a shoot (QR / mobile form)
// @route   GET /api/shoot-calendar/public-non-commitment/:id
// @access  Public (via shoot QR/link)
exports.getPublicNonCommitment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return sendError(res, 404, 'Shoot not found');
    }
    const shoot = await Shoot.findById(req.params.id)
      .select('title shootType pubShoot status schedule location mapsLink briefLink client assignedTo leadFreelancer nonCommitmentTasks nonCommitmentUpdatedAt')
      .populate('client', 'companyName color icon')
      .populate('assignedTo', 'name')
      .populate('leadFreelancer', 'name')
      .lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    return res.json({ success: true, data: formatPublicNonCommitmentShoot(shoot) });
  } catch (error) {
    handleError(res, error, 'Failed to load non-commitment tasks');
  }
};

// @desc    Update non-commitment tasks for a shoot (QR / mobile form)
// @route   PUT /api/shoot-calendar/public-non-commitment/:id
// @access  Public (via shoot QR/link)
exports.updatePublicNonCommitment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return sendError(res, 404, 'Shoot not found');
    }
    const shoot = await Shoot.findById(req.params.id).populate('assignedTo', 'name').populate('leadFreelancer', 'name');
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    const beforeNonCommitment = (shoot.nonCommitmentTasks || []).map((item) => Boolean(item.done));
    if (req.body?.nonCommitmentTasks !== undefined) {
      shoot.nonCommitmentTasks = keepRemovedItems(
        shoot.nonCommitmentTasks,
        cleanTaskItems(req.body.nonCommitmentTasks, shoot.nonCommitmentTasks, shoot.assignedTo?.name || shoot.leadFreelancer?.name),
      );
    }
    shoot.nonCommitmentUpdatedAt = new Date();
    await shoot.save();
    await autoAdvanceStatus(req, shoot);
    emitShootEvent(
      req,
      'shoot_updated',
      shoot._id,
      qrTaskSummary(shoot, 'nonCommitment', shoot.nonCommitmentTasks, beforeNonCommitment, req.body?.finalSubmit),
    );
    const updated = await Shoot.findById(shoot._id)
      .select('title shootType pubShoot status schedule location mapsLink briefLink client assignedTo leadFreelancer nonCommitmentTasks nonCommitmentUpdatedAt')
      .populate('client', 'companyName color icon')
      .populate('assignedTo', 'name')
      .populate('leadFreelancer', 'name')
      .lean();
    return res.json({ success: true, data: formatPublicNonCommitmentShoot(updated) });
  } catch (error) {
    handleError(res, error, 'Failed to update non-commitment tasks');
  }
};

// @desc    Save the manual Commitment / Non-commitment checklists of a shoot
// @route   PUT /api/shoot-calendar/:id/task-lists
// @access  Private (production team, SMM, managers)
exports.updateTaskLists = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'production')) {
      return sendError(res, 403, 'You do not have permission to update this shoot');
    }
    const body = req.body || {};
    if (body.commitmentTasks !== undefined) {
      shoot.commitmentTasks = cleanTaskItems(body.commitmentTasks, shoot.commitmentTasks, req.user?.name);
      shoot.commitmentUpdatedAt = new Date();
    }
    if (body.nonCommitmentTasks !== undefined) {
      shoot.nonCommitmentTasks = cleanTaskItems(body.nonCommitmentTasks, shoot.nonCommitmentTasks, req.user?.name);
      shoot.nonCommitmentUpdatedAt = new Date();
    }
    if (body.commitmentDeliverables !== undefined) {
      shoot.commitmentDeliverables = normalizeCommitmentDeliverables(body.commitmentDeliverables, shoot.commitmentDeliverables);
    }
    await shoot.save();
    await autoAdvanceStatus(req, shoot);
    emitShootEvent(req, 'shoot_updated', shoot._id);
    return sendShoot(res, shoot._id, access);
  } catch (error) {
    handleError(res, error, 'Failed to save the task list');
  }
};

// @desc    Carry pending deliverables (photo / carousel / reel) to next month (no calendar entry is created)
// @route   POST /api/shoot-calendar/:id/carry-forward
// @access  Private (production team, SMM, managers)
// body: { items: [{ list: 'commitmentTasks'|'nonCommitmentTasks', index }], clear?: boolean }
exports.carryForwardTasks = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'production')) {
      return sendError(res, 403, 'You do not have permission to update this shoot');
    }
    const day = dateKey(shoot.schedule?.shootDate);
    if (!day) return sendError(res, 400, 'This shoot has no date');
    const [year, month] = day.split('-').map(Number);
    const next = new Date(Date.UTC(year, month, 1));
    const nextMonth = req.body?.clear ? '' : `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`;

    const now = new Date();
    let changed = 0;
    ['commitmentTasks', 'nonCommitmentTasks'].forEach((list) => {
      const indexes = new Set(
        (Array.isArray(req.body?.items) ? req.body.items : [])
          .filter((entry) => entry?.list === list)
          .map((entry) => Number(entry.index))
          .filter((index) => Number.isInteger(index) && index >= 0),
      );
      if (!indexes.size) return;
      (shoot[list] || []).forEach((item, index) => {
        if (indexes.has(index) && !item.done) {
          item.carriedTo = nextMonth;
          changed += 1;
        }
      });
      shoot[list === 'commitmentTasks' ? 'commitmentUpdatedAt' : 'nonCommitmentUpdatedAt'] = now;
    });
    if (!changed) return sendError(res, 400, 'Select at least one pending deliverable');
    await shoot.save();
    await autoAdvanceStatus(req, shoot);
    emitShootEvent(req, 'shoot_updated', shoot._id);
    return sendShoot(res, shoot._id, access);
  } catch (error) {
    handleError(res, error, 'Failed to carry the deliverables forward');
  }
};

// @desc    Cinematographer completion report (mandatory before "Shoot Completed")
// @route   POST /api/shoot-calendar/:id/completion-report
// @access  Private (assigned production team, SMM, managers)
exports.submitCompletionReport = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'production')) {
      return sendError(res, 403, 'Only the assigned production team can submit the completion report');
    }

    const current = canonicalStatus(shoot.status);
    if (['Cancelled', 'Closed'].includes(current)) {
      return sendError(res, 400, `A ${current.toLowerCase()} shoot cannot be completed`);
    }

    const body = req.body || {};
    const errors = [];
    const counts = {};
    [
      ['plannedReelConcepts', 'Planned reel concepts'],
      ['capturedReelConcepts', 'Captured reel concepts'],
      ['usableReelConcepts', 'Usable reel concepts'],
      ['totalPhotos', 'Total photographs'],
      ['usablePhotos', 'Usable photographs'],
      ['rawClips', 'Raw / B-roll clips'],
    ].forEach(([key, label]) => {
      const value = toCount(body[key], 100000);
      if (Number.isNaN(value)) errors.push(`${label} must be a whole number`);
      counts[key] = Number.isNaN(value) ? 0 : value;
    });
    if (body.plannedReelConcepts === undefined || body.plannedReelConcepts === '') {
      counts.plannedReelConcepts = shoot.plannedReels || 0;
    }
    if (counts.usableReelConcepts > counts.capturedReelConcepts) {
      errors.push('Usable reel concepts cannot be more than captured reel concepts');
    }
    if (counts.usablePhotos > counts.totalPhotos) {
      errors.push('Usable photographs cannot be more than total photographs');
    }

    const actualStart = normaliseTime(body.actualStart);
    const actualEnd = normaliseTime(body.actualEnd);
    if (!actualStart) errors.push(actualStart === null ? 'Actual start time is not valid' : 'Add the actual start time');
    if (!actualEnd) errors.push(actualEnd === null ? 'Actual end time is not valid' : 'Add the actual end time');
    if (actualStart && actualEnd && parseTimeToMinutes(actualEnd) <= parseTimeToMinutes(actualStart)) {
      errors.push('Actual end time must be after the start time');
    }

    const rawFootageLink = cleanText(body.rawFootageLink, 1000);
    const photoFolderLink = cleanText(body.photoFolderLink, 1000);
    if (rawFootageLink && !isHttpUrl(rawFootageLink)) errors.push('Raw footage folder link must start with https://');
    if (photoFolderLink && !isHttpUrl(photoFolderLink)) errors.push('Photography folder link must start with https://');
    if ((counts.capturedReelConcepts > 0 || counts.rawClips > 0) && !rawFootageLink) {
      errors.push('Add the raw footage folder link');
    }
    if (counts.totalPhotos > 0 && !photoFolderLink) errors.push('Add the photography folder link');
    if (body.backupConfirmed !== true) errors.push('Confirm that all footage has been backed up');

    const reshootRequired = body.reshootRequired === true;
    const reshootReason = cleanText(body.reshootReason, 1000);
    const missingShots = cleanText(body.missingShots, 2000);
    if (reshootRequired && !reshootReason && !missingShots) {
      errors.push('Describe what has to be reshot');
    }

    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const isResubmission = Boolean(shoot.completionReport?.submittedAt);
    const previousLinks = {
      raw: shoot.completionReport?.rawFootageLink || '',
      photo: shoot.completionReport?.photoFolderLink || '',
    };
    const now = new Date();

    shoot.completionReport = {
      ...counts,
      actualStart,
      actualEnd,
      rawFootageLink,
      photoFolderLink,
      backupConfirmed: true,
      missingShots,
      reshootRequired,
      reshootReason,
      notes: cleanText(body.notes, 2000),
      submittedBy: isResubmission ? shoot.completionReport.submittedBy : req.user._id,
      submittedAt: isResubmission ? shoot.completionReport.submittedAt : now,
    };
    if ((rawFootageLink || photoFolderLink) && !shoot.mediaHandoverAt) shoot.mediaHandoverAt = now;

    let nextStatus = current;
    if (reshootRequired) nextStatus = 'Reshoot Required';
    else if (!['Post Production', 'Delivered'].includes(current)) nextStatus = 'Shoot Completed';
    if (nextStatus !== current) {
      shoot.status = nextStatus;
      shoot.statusChangedAt = now;
    }
    shoot.updatedBy = req.user._id;

    await shoot.save();

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    const summary = `${counts.usableReelConcepts}/${counts.capturedReelConcepts} usable reel concepts, ${counts.usablePhotos}/${counts.totalPhotos} usable photos${counts.rawClips ? `, ${counts.rawClips} raw clips` : ''}`;
    const entries = [
      {
        shoot: populated,
        type: isResubmission ? 'report_updated' : 'shoot_completed',
        actor: req.user._id,
        message: `${isResubmission ? 'Completion report updated' : 'Completion report submitted'} - ${summary}`,
      },
    ];
    if (rawFootageLink && rawFootageLink !== previousLinks.raw) {
      entries.push({
        shoot: populated,
        type: 'footage_added',
        actor: req.user._id,
        message: 'Raw footage folder linked',
        link: { url: rawFootageLink, label: 'Raw footage' },
      });
    }
    if (photoFolderLink && photoFolderLink !== previousLinks.photo) {
      entries.push({
        shoot: populated,
        type: 'footage_added',
        actor: req.user._id,
        message: 'Photography folder linked',
        link: { url: photoFolderLink, label: 'Photos' },
      });
    }
    if (nextStatus !== current) {
      entries.push({
        shoot: populated,
        type: 'status_changed',
        actor: req.user._id,
        message: `Status changed to ${nextStatus}`,
        changes: [{ field: 'status', label: 'Status', from: current, to: nextStatus }],
      });
    }
    await logShootActivity(entries);

    if (!isResubmission || reshootRequired) {
      await notifyUsers(req, {
        recipients: [populated.smm, populated.createdBy],
        message: reshootRequired
          ? `Reshoot required for ${shootLabel(populated)}: ${reshootReason || missingShots}`
          : `Shoot completed: ${shootLabel(populated)} - ${summary}.`,
        shootId: shoot._id,
      });
    }
    emitShootEvent(req, 'shoot_updated', shoot._id);

    res.status(200).json({ success: true, data: serializeShoot(populated, access) });
  } catch (error) {
    handleError(res, error, 'Failed to submit completion report');
  }
};

// @desc    Assigned crew member confirms availability for a shoot
// @route   PATCH /api/shoot-calendar/:id/availability-response
// @access  Private (assigned lead / crew)
exports.respondAvailability = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const response = req.body.response;
    if (!['Available', 'Unavailable'].includes(response)) {
      return sendError(res, 400, 'Response must be Available or Unavailable');
    }
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');

    const userId = access.userId;
    const now = new Date();
    let matched = false;
    if (idOf(shoot.assignedTo) === userId) {
      shoot.leadResponse = response;
      matched = true;
    }
    (shoot.crew || []).forEach((entry) => {
      if (idOf(entry.user) === userId) {
        entry.response = response;
        entry.respondedAt = now;
        matched = true;
      }
    });
    if (!matched && (shoot.shootTeam || []).some((member) => idOf(member) === userId)) {
      shoot.crew.push({ user: userId, role: 'Supporting Crew', response, respondedAt: now });
      matched = true;
    }
    if (!matched) return sendError(res, 403, 'You are not assigned to this shoot');

    const note = cleanText(req.body.note, 500);
    await shoot.save();

    const populated = await populateShoot(Shoot.findById(shoot._id)).lean();
    await logShootActivity({
      shoot: populated,
      type: 'availability',
      actor: req.user._id,
      message: `${req.user.name || 'Team member'} marked ${response === 'Available' ? 'available' : 'unavailable'}${note ? ` - ${note}` : ''}`,
    });
    if (response === 'Unavailable') {
      await notifyUsers(req, {
        recipients: [populated.smm, populated.createdBy],
        message: `${req.user.name || 'A team member'} is unavailable for ${shootLabel(populated)}${note ? `: ${note}` : '.'}`,
        shootId: shoot._id,
      });
    }
    emitShootEvent(req, 'shoot_updated', shoot._id);
    res.status(200).json({ success: true, data: serializeShoot(populated, access) });
  } catch (error) {
    handleError(res, error, 'Failed to save availability');
  }
};

// @desc    Delete shoot (only when nothing has been captured against it)
// @route   DELETE /api/shoot-calendar/:id
// @access  Private (Admin, Operations, SMM, delete permission)
exports.deleteShoot = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');

    if (!canOnShoot(access, shoot, 'delete')) {
      return sendError(res, 403, 'Permission denied: You do not have permission to delete this shoot');
    }

    // Continuous (multi-day) shoot: ?series=1 removes every day, start date to end date.
    let targets = [shoot];
    if (shoot.seriesId && req.query.series === '1') {
      targets = await Shoot.find({ seriesId: shoot.seriesId });
      if (targets.some((day) => !canOnShoot(access, day, 'delete'))) {
        return sendError(res, 403, 'Permission denied: You cannot delete every day of this continuous shoot');
      }
    }
    const ids = targets.map((day) => day._id);
    await Shoot.deleteMany({ _id: { $in: ids } });
    await Promise.all([
      ShootActivity.deleteMany({ shoot: { $in: ids } }),
      Task.updateMany({ shoot: { $in: ids } }, { $unset: { shoot: 1 } }),
    ]);
    ids.forEach((id) => emitShootEvent(req, 'shoot_updated', id, { deleted: true }));

    res.status(200).json({ success: true, data: {}, message: ids.length > 1 ? `${ids.length} days removed` : 'Shoot removed' });
  } catch (error) {
    handleError(res, error, 'Failed to delete shoot');
  }
};

/* -------------------------------------------------------------------------- */
/* Availability, activity and deliverables                                    */
/* -------------------------------------------------------------------------- */

// @desc    Team availability for a date / time window
// @route   GET /api/shoot-calendar/availability?date=&startTime=&endTime=&callTime=&location=&exclude=&users=
// @access  Private
exports.getAvailability = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    if (!access.readAll && !access.create && !access.updateAll) {
      return sendError(res, 403, 'Not authorized to view team availability');
    }
    const day = dateKey(parseDateKey(req.query.date));
    if (!day) return sendError(res, 400, 'A valid date is required');

    const userIds = req.query.users
      ? String(req.query.users)
          .split(',')
          .map((id) => id.trim())
          .filter(isValidId)
      : null;
    const data = await computeAvailability({
      day,
      schedule: {
        callTime: req.query.callTime,
        startTime: req.query.startTime,
        endTime: req.query.endTime,
      },
      location: req.query.location,
      excludeId: req.query.exclude,
      userIds,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleError(res, error, 'Failed to check availability');
  }
};

// @desc    Activity timeline (newest first)
// @route   GET /api/shoot-calendar/:id/activity
// @access  Private
exports.getActivity = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id)
      .select('client assignedTo smm shootTeam crew createdBy createdAt')
      .populate('createdBy', 'name')
      .lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'view')) return sendError(res, 403, 'Not authorized to view this shoot');
    if (await blockedForExecutive(access, req.user, shoot)) return sendError(res, 403, 'Not authorized to view this shoot');

    const activity = await ShootActivity.find({ shoot: shoot._id })
      .sort({ createdAt: -1 })
      .limit(300)
      .populate({ path: 'actor', select: 'name profile', populate: { path: 'profile', select: 'profileImage' } })
      .lean();

    // Shoots created before the audit trail existed still show their creation.
    if (!activity.some((entry) => entry.type === 'created')) {
      activity.push({
        _id: `created-${shoot._id}`,
        type: 'created',
        message: 'Shoot scheduled',
        actor: shoot.createdBy,
        createdAt: shoot.createdAt,
        synthetic: true,
      });
    }

    res.status(200).json({ success: true, data: activity });
  } catch (error) {
    handleError(res, error, 'Failed to load activity');
  }
};

// @desc    Add a manual update / note / link
// @route   POST /api/shoot-calendar/:id/activity
// @access  Private
exports.addActivityNote = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id).select('client assignedTo smm shootTeam crew createdBy').lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'view')) return sendError(res, 403, 'Not authorized to update this shoot');
    if (await blockedForExecutive(access, req.user, shoot)) return sendError(res, 403, 'Not authorized to view this shoot');

    const message = cleanText(req.body.message, 2000);
    const url = cleanText(req.body.link?.url ?? req.body.linkUrl, 1000);
    const label = cleanText(req.body.link?.label ?? req.body.linkLabel, 120);
    if (!message && !url) return sendError(res, 400, 'Write an update or add a link');
    if (url && !isHttpUrl(url)) return sendError(res, 400, 'Links must start with https://');

    const entry = await ShootActivity.create({
      shoot: shoot._id,
      client: shoot.client,
      type: url && !message ? 'link' : 'note',
      message,
      link: url ? { url, label: label || 'Link' } : undefined,
      actor: req.user._id,
    });
    const populated = await ShootActivity.findById(entry._id)
      .populate({ path: 'actor', select: 'name profile', populate: { path: 'profile', select: 'profileImage' } })
      .lean();

    emitShootEvent(req, 'shoot_activity', shoot._id);
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    handleError(res, error, 'Failed to add update');
  }
};

// @desc    Editing tracker: every completed photo / carousel / reel of all clients, with its "edited" tick
// @route   GET /api/shoot-calendar/editing-tasks?startDate=&endDate=
// @access  Private
exports.getEditingTasks = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const query = { status: { $ne: 'Cancelled' } };
    const start = parseDateKey(req.query.startDate);
    const end = parseDateKey(req.query.endDate);
    if (start || end) {
      query['schedule.shootDate'] = {};
      if (start) query['schedule.shootDate'].$gte = start;
      if (end) query['schedule.shootDate'].$lte = new Date(end.getTime() + 86399999);
    }
    const conditions = [query];
    if (access.smExecutive) conditions.push({ client: { $in: await assignedClientIds(req.user._id) } });
    else if (!access.readAll) conditions.push(memberShootFilter(req.user._id));

    const shoots = await Shoot.find({ $and: conditions })
      .select('title client status seriesId dayNumber schedule.shootDate commitmentTasks nonCommitmentTasks')
      .populate('client', 'companyName')
      .sort({ 'schedule.shootDate': 1 })
      .lean();

    const data = [];
    shoots.forEach((shoot) => {
      [['commitmentTasks', shoot.commitmentTasks], ['nonCommitmentTasks', shoot.nonCommitmentTasks]].forEach(([list, items]) =>
        (items || []).forEach((item, index) => {
          if (!item.done) return;
          data.push({
            shoot: String(shoot._id),
            series: shoot.seriesId ? String(shoot.seriesId) : '',
            dayNumber: shoot.dayNumber || 0,
            shootTitle: shoot.title || '',
            shootStatus: shoot.status,
            shootDate: shoot.schedule?.shootDate || null,
            client: shoot.client ? { _id: shoot.client._id, companyName: shoot.client.companyName } : null,
            list,
            index,
            category: item.category || '',
            text: item.text,
            editDone: Boolean(item.editDone),
            editDoneAt: item.editDoneAt || null,
            editDoneBy: item.editDoneBy || '',
          });
        }),
      );
    });
    res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    handleError(res, error, 'Failed to load editing tasks');
  }
};

// @desc    Tick / untick a completed deliverable as "edited"
// @route   POST /api/shoot-calendar/:id/editing-done
// @access  Private
// body: { list, index, text, done }
exports.setEditingDone = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id);
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'view')) return sendError(res, 403, 'You do not have permission to update this shoot');
    const list = ['commitmentTasks', 'nonCommitmentTasks'].includes(req.body?.list) ? req.body.list : null;
    if (!list) return sendError(res, 400, 'Invalid list');
    const items = shoot[list] || [];
    const text = String(req.body?.text || '');
    let item = items[Number(req.body?.index)];
    if (!item || item.text !== text) item = items.find((entry) => entry.text === text && entry.done);
    if (!item) return sendError(res, 404, 'Deliverable not found');
    if (!item.done) return sendError(res, 400, 'Only completed deliverables can be marked as edited');
    const value = Boolean(req.body?.done);
    item.editDone = value;
    item.editDoneAt = value ? new Date() : null;
    item.editDoneBy = value ? cleanText(req.user?.name, 120) : '';
    shoot.markModified(list);
    await shoot.save();
    emitShootEvent(req, 'shoot_updated', shoot._id);
    res.status(200).json({ success: true, data: { editDone: item.editDone, editDoneAt: item.editDoneAt, editDoneBy: item.editDoneBy } });
  } catch (error) {
    handleError(res, error, 'Failed to update editing status');
  }
};

// @desc    Production deliverables (existing tasks linked to the shoot)
// @route   GET /api/shoot-calendar/:id/deliverables
// @access  Private
exports.getDeliverables = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const shoot = await Shoot.findById(req.params.id).select('client assignedTo smm shootTeam crew createdBy').lean();
    if (!shoot) return sendError(res, 404, 'Shoot not found');
    if (!canOnShoot(access, shoot, 'view')) return sendError(res, 403, 'Not authorized to view this shoot');
    if (await blockedForExecutive(access, req.user, shoot)) return sendError(res, 403, 'Not authorized to view this shoot');

    const tasks = await Task.find({ shoot: shoot._id })
      .select('title status dueDate assignedTo priority completedAt workType createdAt subtasks.status attachments.url attachments.filename')
      .populate({ path: 'assignedTo', ...PERSON_POPULATE })
      .sort({ createdAt: 1 })
      .lean();

    const data = tasks.map((task) => {
      const subtasks = task.subtasks || [];
      const doneSubtasks = subtasks.filter((sub) => sub.status === 'Completed').length;
      const progress =
        task.status === 'Completed'
          ? 100
          : subtasks.length
            ? Math.round((doneSubtasks / subtasks.length) * 100)
            : task.status === 'In Review'
              ? 80
              : task.status === 'In Progress'
                ? 40
                : 0;
      return {
        _id: task._id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
        completedAt: task.completedAt,
        assignedTo: task.assignedTo,
        workType: task.workType,
        progress,
        assetLink: task.attachments?.[0]?.url || '',
        approval:
          task.status === 'Completed'
            ? 'Approved'
            : task.status === 'In Review'
              ? 'In review'
              : ['Rejected', 'Correction'].includes(task.status)
                ? 'Changes requested'
                : 'Not submitted',
        createdAt: task.createdAt,
      };
    });

    res.status(200).json({ success: true, data });
  } catch (error) {
    handleError(res, error, 'Failed to load deliverables');
  }
};
