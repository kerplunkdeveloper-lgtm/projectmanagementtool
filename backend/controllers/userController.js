const User = require('../models/User');
const tenant = require('../utils/tenant');
const Task = require('../models/Task');
const UserDailyActivity = require('../models/UserDailyActivity');
const { getTodayDateStr } = require('../utils/presenceService');
const bcrypt = require('bcryptjs');

// Water reminder limits
const WATER_ALLOWED_INTERVALS = [30, 60, 90];
const WATER_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const WATER_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const WATER_MAX_LOGS_PER_DAY = 20;
const WATER_MIN_LOG_GAP_MS = 60 * 1000; // prevents double-click / multi-tab duplicate logs
const WATER_MAX_STORED_LOGS = 200;



// Fold the legacy "Social Media Manager" department into "Social Media Executive".
const sanitizeUsersForViewer = (users) =>
  users.map((u) => {
    const legacy = typeof u.department === 'string' && u.department.toLowerCase() === 'social media manager';
    return legacy ? { ...u, department: 'Social Media Executive' } : u;
  });

// Filter dropdown options (distinct department/location) barely change — cache them briefly
// instead of running two collection-wide distinct() scans on every page flip.
const FILTER_OPTIONS_TTL_MS = 60 * 1000;
const filterOptionsCaches = new Map(); // one per company
// Invoice workspace accounts (and their staff) are not team members: they never show up in the people lists
const NOT_INVOICE = { role: { $ne: 'invoiceuser' } };

const getFilterOptions = async () => {
  const now = Date.now();
  const company = tenant.key();
  if (!filterOptionsCaches.has(company)) filterOptionsCaches.set(company, { at: 0, value: null, pending: null });
  const filterOptionsCache = filterOptionsCaches.get(company);
  if (filterOptionsCache.value && now - filterOptionsCache.at < FILTER_OPTIONS_TTL_MS) {
    return filterOptionsCache.value;
  }
  if (!filterOptionsCache.pending) {
    filterOptionsCache.pending = Promise.all([User.distinct('department', NOT_INVOICE), User.distinct('location', NOT_INVOICE)])
      .then(([departments, locations]) => {
        Object.assign(filterOptionsCache, { at: Date.now(), value: { departments, locations }, pending: null });
        return filterOptionsCache.value;
      })
      .catch((err) => {
        filterOptionsCache.pending = null;
        throw err;
      });
  }
  return filterOptionsCache.pending;
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Display order used by the Users page: HR, Admin, Operation Manager, Social
// Media Head, Social Media team, everyone else.
const USER_PRIORITY_STAGE = (() => {
  const dept = { $toLower: { $trim: { input: { $ifNull: ['$department', ''] } } } };
  const role = { $toLower: { $trim: { input: { $ifNull: ['$role', ''] } } } };
  const has = (needle) => ({ $regexMatch: { input: dept, regex: escapeRegex(needle) } });
  return {
    $addFields: {
      _priority: {
        $switch: {
          branches: [
            { case: { $or: [{ $in: [role, ['humanresource', 'hr']] }, { $eq: [dept, 'hr'] }, has('human resource')] }, then: 1 },
            { case: { $or: [{ $eq: [role, 'admin'] }, { $eq: [dept, 'admin'] }, has('managing partner')] }, then: 2 },
            { case: { $or: [{ $in: [role, ['operationmanager', 'operation manager']] }, has('operation manager'), { $eq: [dept, 'operations manager'] }] }, then: 3 },
            { case: { $or: [has('social media head'), has('smm head')] }, then: 4 },
            { case: { $or: [has('social media'), { $in: [role, ['socialmediamanager', 'socialmediaexecutive']] }] }, then: 5 },
          ],
          default: 100,
        },
      },
      _deptSort: {
        $cond: [{ $in: [{ $ifNull: ['$department', ''] }, ['']] }, 'ZZZ', '$department'],
      },
    },
  };
})();

// Relieved = employmentStatus "relieved" or a deactivated account (same rule as the status filter)
const RELIEVED_EXPR = {
  $or: [{ $eq: ['$employmentStatus', 'relieved'] }, { $eq: ['$accountStatus', 'inactive'] }],
};

// Per-department rows from the stats $group -> card totals + department breakdown
const buildUserStats = (rows) => {
  const byDept = new Map();
  let total = 0;
  let relieved = 0;
  rows.forEach((row) => {
    total += row.total;
    relieved += row.relieved;
    const raw = typeof row._id === 'string' ? row._id : '';
    if (!raw.trim()) return; // users without a department still count in the totals
    const name = raw.toLowerCase() === 'social media manager' ? 'Social Media Executive' : raw;
    const entry = byDept.get(name) || { name, total: 0, active: 0, relieved: 0 };
    entry.total += row.total;
    entry.relieved += row.relieved;
    entry.active = entry.total - entry.relieved;
    byDept.set(name, entry);
  });
  return {
    total,
    active: total - relieved,
    relieved,
    departments: [...byDept.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
  };
};

// .....................................................get all user.................................


exports.getUsers = async (req, res) => {
  try {
    let query = { ...NOT_INVOICE };
    // Other people's water-reminder logs (up to 200 each) are never shown from this list
    const users = await User.find(query)
      .select('-waterReminder.logs')
      .populate({ path: 'profile', select: 'profileImage phone' })
      .lean();

    const sanitizedUsers = sanitizeUsersForViewer(users);


    res.status(200).json({
      success: true,
      count: sanitizedUsers.length,
      data: sanitizedUsers,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// .....................................................get users (paginated).................................
// GET /api/users/paginated?page=1&limit=10&search=&department=&location=&status=active|relieved|all
// Filtering, sorting and paging all happen in MongoDB so the browser only
// receives the rows for the current page. `all=true` returns every match
// (used by the Excel export), capped at 5000.
exports.getUsersPaginated = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const wantAll = req.query.all === 'true';
    const search = (req.query.search || '').trim();
    const department = (req.query.department || '').trim();
    const location = (req.query.location || '').trim();
    const status = (req.query.status || 'active').trim();

    // Search / department / location — the summary cards count within this scope (every status)
    const scope = [NOT_INVOICE];

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      scope.push({ $or: [{ name: rx }, { email: rx }, { location: rx }] });
    }

    if (department) {
      if (department === 'Social Media Executive' || department === 'Social Media Manager') {
        scope.push({ department: { $in: [/^social media executive$/i, /^social media manager$/i] } });
      } else {
        scope.push({ department });
      }
    }

    if (location) scope.push({ location });

    const and = [...scope];
    if (status === 'active') {
      and.push({ employmentStatus: { $ne: 'relieved' }, accountStatus: { $ne: 'inactive' } });
    } else if (status === 'relieved') {
      and.push({ $or: [{ employmentStatus: 'relieved' }, { accountStatus: 'inactive' }] });
    }

    const match = and.length ? { $and: and } : {};
    const scopeMatch = scope.length ? { $and: scope } : {};

    const pipeline = [
      { $match: match },
      USER_PRIORITY_STAGE,
      { $sort: { _priority: 1, _deptSort: 1, name: 1, _id: 1 } },
    ];

    const skip = wantAll ? 0 : (page - 1) * limit;
    const take = wantAll ? 5000 : limit;

    const [pageIds, total, filterOptions, deptBreakdown] = await Promise.all([
      User.aggregate([...pipeline, { $skip: skip }, { $limit: take }, { $project: { _id: 1 } }])
        .collation({ locale: 'en' }),
      User.countDocuments(match),
      getFilterOptions(),
      // Summary cards (not needed for the Excel export)
      wantAll
        ? Promise.resolve(null)
        : User.aggregate([
            { $match: scopeMatch },
            {
              $group: {
                // Raw value (not trimmed) so clicking a department filters with the exact stored name
                _id: { $ifNull: ['$department', ''] },
                total: { $sum: 1 },
                relieved: { $sum: { $cond: [RELIEVED_EXPR, 1, 0] } },
              },
            },
          ]),
    ]);

    const ids = pageIds.map((d) => d._id);
    // The list never shows water-reminder logs or pay details — keep them out of the payload
    const docs = await User.find({ _id: { $in: ids } })
      .select('-waterReminder -salary -overheadPercent')
      .populate({ path: 'profile', select: 'profileImage phone' })
      .lean();
    const byId = new Map(docs.map((d) => [d._id.toString(), d]));
    const ordered = ids.map((id) => byId.get(id.toString())).filter(Boolean);

    const data = sanitizeUsersForViewer(ordered);

    const { departments, locations } = filterOptions;
    const normDepts = [
      ...new Set(
        departments
          .filter((d) => typeof d === 'string' && d.trim())
          .map((d) => (d.toLowerCase() === 'social media manager' ? 'Social Media Executive' : d))
      ),
    ];

    res.status(200).json({
      success: true,
      count: data.length,
      data,
      pagination: {
        page: wantAll ? 1 : page,
        limit: wantAll ? data.length : limit,
        total,
        totalPages: wantAll ? 1 : Math.max(Math.ceil(total / limit), 1),
      },
      filters: {
        departments: normDepts,
        locations: locations.filter((l) => typeof l === 'string' && l.trim()).sort(),
      },
      ...(deptBreakdown ? { stats: buildUserStats(deptBreakdown) } : {}),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};







// .....................................................get user.................................
exports.getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).populate('profile').lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (user && typeof user.department === 'string' && user.department.toLowerCase() === 'social media manager') {
      user.department = 'Social Media Executive';
    }


    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};




// .....................................................create user.................................

exports.createUser = async (req, res) => {
  try {
    // Check permission
    const userPerm = req.user.permissions?.manage_users;
    const canCreateUser =
      req.user.role === 'admin' ||
      req.user.role === 'operationmanager' ||
      userPerm === true ||
      userPerm?.write === true ||
      userPerm?.create === true;

    if (!canCreateUser) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to create users',
      });
    }

    if (req.user.role !== 'admin' && req.body.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can create admin accounts',
      });
    }

    const {
      email,
      password,
    } = req.body;

    const asksForAccess =
      (req.body.role && req.body.role !== 'team') ||
      grantedPermissions(req.body.permissions).length > 0 ||
      (req.body.department || '').trim().toLowerCase() === 'social media head';
    if (!canManageAccess(req.user) && asksForAccess) {
      return res.status(403).json({
        success: false,
        message: 'Only an admin or operation manager can set roles and permissions',
      });
    }

    // Check existing user
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email',
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);

    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const userData = {
      ...req.body,
      password: hashedPassword,
    };
    delete userData.plainPassword;

    if (userData.department && userData.department.trim().toLowerCase() === 'social media head') {
      userData.role = 'socialmediamanager';
    }
    if (userData.role === 'socialmediamanager' && (!userData.department || userData.department.trim() === '')) {
      userData.department = 'Social media Head';
    }
    if (userData.role === 'humanresource' && (!userData.department || userData.department.trim() === '')) {
      userData.department = 'HR';
    }

    const user = await User.create(userData);

    res.status(201).json({
      success: true,
      data: user,
    });

  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};




// .....................................................update user.................................

// Only these may set roles and permissions; the manage_users permission alone is not enough
const canManageAccess = (user) => user.role === 'admin' || user.role === 'operationmanager';

// Comparable form of a permissions object: the sorted list of what is switched on
const grantedPermissions = (value, prefix = '') =>
  Object.entries(value || {})
    .flatMap(([key, v]) =>
      v && typeof v === 'object' ? grantedPermissions(v, `${prefix}${key}.`) : v ? [`${prefix}${key}`] : [])
    .sort();

// The only fields a user may change on their own account through PUT /users/me
const SELF_EDITABLE = ['themePreference', 'accentColor', 'soundEnabled', 'fontFamily', 'sidebarLayout', 'waterReminder'];

exports.updateUser = async (req, res) => {
  try {

    // PUT /users/me has no :id and no role check on the route
    const body = req.params.id
      ? req.body
      : Object.fromEntries(Object.entries(req.body).filter(([key]) => SELF_EDITABLE.includes(key)));

    const updateData = {
      ...body,
    };
    delete updateData.plainPassword;

    if (updateData.department && updateData.department.trim().toLowerCase() === 'social media head') {
      updateData.role = 'socialmediamanager';
    }
    if (updateData.role === 'socialmediamanager' && (!updateData.department || updateData.department.trim() === '')) {
      updateData.department = 'Social media Head';
    }
    if (updateData.role === 'humanresource' && (!updateData.department || updateData.department.trim() === '')) {
      updateData.department = 'HR';
    }

    // If password exists -> hash password
    if (body.password) {

      const salt = await bcrypt.genSalt(10);

      updateData.password = await bcrypt.hash(
        body.password,
        salt
      );
    }

    // Water reminder: validate & write as dotted paths so logs are never overwritten
    if (Object.prototype.hasOwnProperty.call(updateData, 'waterReminder')) {
      const wr = updateData.waterReminder || {};
      delete updateData.waterReminder;

      if (wr.enabled !== undefined) {
        updateData['waterReminder.enabled'] = wr.enabled === true || wr.enabled === 'true';
      }
      if (wr.interval !== undefined) {
        const interval = Number(wr.interval);
        if (!WATER_ALLOWED_INTERVALS.includes(interval)) {
          return res.status(400).json({
            success: false,
            message: `Reminder interval must be one of: ${WATER_ALLOWED_INTERVALS.join(', ')} minutes`,
          });
        }
        updateData['waterReminder.interval'] = interval;
      }
      if (wr.workingHours) {
        const { start, end } = wr.workingHours;
        if (!WATER_TIME_REGEX.test(start || '') || !WATER_TIME_REGEX.test(end || '')) {
          return res.status(400).json({ success: false, message: 'Working hours must be in HH:MM format' });
        }
        if (start === end) {
          return res.status(400).json({ success: false, message: 'Reminder start and end time cannot be the same' });
        }
        updateData['waterReminder.workingHours.start'] = start;
        updateData['waterReminder.workingHours.end'] = end;
      }
    }

    const targetId = (!req.params.id || req.params.id === 'me') ? req.user._id : req.params.id;

    // Security check: non-admins/operationmanagers cannot update other users unless they have manage_users permission
    const userPerm = req.user.permissions?.manage_users;
    const canUpdateUser =
      req.user.role === 'admin' ||
      req.user.role === 'operationmanager' ||
      targetId.toString() === req.user._id.toString() ||
      userPerm === true ||
      userPerm?.update === true ||
      userPerm?.write === true;

    if (!canUpdateUser) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this user',
      });
    }

    const userToUpdate = await User.findById(targetId);
    if (!userToUpdate) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Non-admins cannot update admin users
    if (req.user.role !== 'admin' && userToUpdate.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Non-admin users cannot update admin accounts',
      });
    }

    if (req.user.role !== 'admin' && updateData.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can give the admin role',
      });
    }

    if (!canManageAccess(req.user)) {
      // Otherwise a password reset would hand over an operation manager's account
      if (targetId.toString() !== req.user._id.toString() && userToUpdate.role === 'operationmanager') {
        return res.status(403).json({
          success: false,
          message: 'Only an admin or operation manager can update this account',
        });
      }
      const roleChanged = updateData.role !== undefined && updateData.role !== userToUpdate.role;
      const permissionsChanged =
        updateData.permissions !== undefined &&
        String(grantedPermissions(updateData.permissions)) !== String(grantedPermissions(userToUpdate.permissions));
      if (roleChanged || permissionsChanged) {
        return res.status(403).json({
          success: false,
          message: 'Only an admin or operation manager can change roles and permissions',
        });
      }
    }

    const user = await User.findByIdAndUpdate(
      targetId,
      updateData,
      {
        returnDocument: 'after',
        runValidators: true,
      }
    ).populate('profile');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }


    res.status(200).json({
      success: true,
      data: user,
    });

  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};




// .....................................................delete user.................................

exports.deleteUser = async (req, res) => {
  try {
    console.log("DELETE USER CALLED WITH ID:", req.params.id);

    const userPerm = req.user.permissions?.manage_users;
    const canDeleteUser =
      req.user.role === 'admin' ||
      req.user.role === 'operationmanager' ||
      userPerm === true ||
      userPerm?.delete === true ||
      userPerm?.write === true;

    if (!canDeleteUser) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete users',
      });
    }

    const userToFind = await User.findById(req.params.id);

    if (!userToFind) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Non-admins cannot delete admin users
    if (req.user.role !== 'admin' && userToFind.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete admin accounts',
      });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    req.app.get('io')?.in(String(req.params.id)).disconnectSockets(true);


    res.status(200).json({
      success: true,
      message: 'User deleted successfully',
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// .....................................................relieve user.................................

exports.relieveUser = async (req, res) => {
  try {
    const userPerm = req.user.permissions?.manage_users;
    const canRelieveUser =
      req.user.role === 'admin' ||
      req.user.role === 'operationmanager' ||
      userPerm === true ||
      userPerm?.update === true ||
      userPerm?.write === true;

    if (!canRelieveUser) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to relieve users',
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (user.role === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Admin accounts cannot be relieved',
      });
    }

    user.employmentStatus = 'relieved';
    user.accountStatus = 'inactive';
    user.relievedAt = new Date();
    user.relievedBy = req.user._id;
    user.relievedReason = req.body.reason || '';
    await user.save();
    await user.populate('profile');

    // Force logout active session via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.to(req.params.id.toString()).emit('account_deactivated', {
        userId: req.params.id,
        message: 'Your account has been deactivated. Please contact your administrator.',
      });
      // And cut the connection: a client could simply ignore the message above
      io.in(req.params.id.toString()).disconnectSockets(true);
    }


    res.status(200).json({
      success: true,
      data: user,
      message: 'User has been successfully relieved.',
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// .....................................................reactivate user.................................

exports.reactivateUser = async (req, res) => {
  try {
    const userPerm = req.user.permissions?.manage_users;
    const canReactivateUser =
      req.user.role === 'admin' ||
      req.user.role === 'operationmanager' ||
      userPerm === true ||
      userPerm?.update === true ||
      userPerm?.write === true;

    if (!canReactivateUser) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to reactivate users',
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    user.employmentStatus = 'active';
    user.accountStatus = 'active';
    user.relievedAt = null;
    user.relievedBy = null;
    user.relievedReason = '';
    await user.save();
    await user.populate('profile');


    res.status(200).json({
      success: true,
      data: user,
      message: 'User has been successfully reactivated.',
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// .....................................................get team active / daily presence status.................................
const formatHoursMins = (ms) => {
  if (!ms || ms <= 0) return '0h 0m';
  const totalMinutes = Math.floor(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
};

const classifyUserDepartment = (u) => {
  const role = (u.role || '').toLowerCase();
  const dept = (u.department || '').toLowerCase();
  const name = (u.name || '').toLowerCase();

  // 1. Admin user
  if (role === 'admin' || name.includes('admin')) {
    return {
      categoryId: 'admin',
      categoryName: 'Admin',
      order: 1,
      badgeColor: 'purple',
    };
  }

  // 2. Operation Manager
  if (role === 'operationmanager' || dept.includes('operation') || name.includes('operation')) {
    return {
      categoryId: 'operation_manager',
      categoryName: 'Operation Manager',
      order: 2,
      badgeColor: 'blue',
    };
  }

  // 3. Social Media Executive
  if (dept.includes('social') || dept.includes('media') || dept.includes('smm')) {
    return {
      categoryId: 'social_media_manager',
      categoryName: 'Social Media Executive',
      order: 3,
      badgeColor: 'pink',
    };
  }

  // 4. Graphic Designer
  if (dept.includes('graphic') || dept.includes('design') || dept.includes('ui') || dept.includes('ux')) {
    return {
      categoryId: 'graphic_designer',
      categoryName: 'Graphic Designer',
      order: 4,
      badgeColor: 'amber',
    };
  }

  // 5. Cinematographer
  if (dept.includes('cinema') || dept.includes('video') || dept.includes('edit') || dept.includes('shoot') || dept.includes('camera')) {
    return {
      categoryId: 'cinematographer',
      categoryName: 'Cinematographer',
      order: 5,
      badgeColor: 'emerald',
    };
  }

  // 6. Other departments (e.g. Web Developer, Mobile Developer, Content Writer, SEO, etc.)
  const customDept = u.department && u.department.trim() ? u.department.trim() : 'Other Department';
  return {
    categoryId: 'other_departments',
    categoryName: customDept,
    order: 6,
    badgeColor: 'indigo',
  };
};

exports.getTeamActivity = async (req, res) => {
  try {
    const todayStr = getTodayDateStr(new Date());
    const targetDate = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : todayStr;
    const isToday = (targetDate === todayStr);

    // Fetch all active users (exclude relieved and inactive employees)
    const [rawUsers, dailyActivities, activeTasks] = await Promise.all([
      User.find({
        ...NOT_INVOICE,
        employmentStatus: { $ne: 'relieved' },
        accountStatus: { $ne: 'inactive' },
      })
        .select('name email role department profile employmentStatus accountStatus presenceStatus lastSeen lastActivityAt')
        .populate({ path: 'profile', select: 'profileImage' })
        .lean(),
      UserDailyActivity.find({ date: targetDate }).lean(),
      Task.find({
        $or: [
          { status: { $in: ['In Progress', 'On Hold'] } },
          { 'subtasks.status': { $in: ['In Progress', 'On Hold'] } },
        ],
      })
        .select('title status autoPaused assignedTo client project subtasks._id subtasks.title subtasks.status subtasks.autoPaused subtasks.assignedTo')
        .populate('client', 'companyName')
        .populate('project', 'name')
        .lean(),
    ]);

    // Additional safeguard filter to ensure no relieved user is included
    const users = rawUsers.filter(
      (u) =>
        (u.employmentStatus || '').toLowerCase() !== 'relieved' &&
        (u.accountStatus || '').toLowerCase() !== 'inactive'
    );

    const activityMap = new Map();
    dailyActivities.forEach((act) => {
      activityMap.set(act.user.toString(), act);
    });

    const userActiveTaskMap = new Map();
    activeTasks.forEach((t) => {
      const assignees = Array.isArray(t.assignedTo) ? t.assignedTo : [t.assignedTo];
      assignees.forEach((aId) => {
        if (!aId) return;
        const uid = (aId?._id || aId).toString();
        if (t.status === 'In Progress' && !t.autoPaused) {
          userActiveTaskMap.set(uid, {
            _id: t._id,
            title: t.title,
            status: 'In Progress',
            isWorking: true,
            isPaused: false,
            project: t.project?.name || null,
            client: t.client?.companyName || null,
          });
        } else if (t.status === 'On Hold' || t.autoPaused) {
          if (!userActiveTaskMap.has(uid)) {
            userActiveTaskMap.set(uid, {
              _id: t._id,
              title: t.title,
              status: 'On Hold',
              isWorking: false,
              isPaused: true,
              project: t.project?.name || null,
              client: t.client?.companyName || null,
            });
          }
        }
      });

      (t.subtasks || []).forEach((sub) => {
        if (!sub?.assignedTo) return;
        const subUid = (sub.assignedTo?._id || sub.assignedTo).toString();
        if (sub.status === 'In Progress' && !sub.autoPaused) {
          userActiveTaskMap.set(subUid, {
            _id: t._id,
            subtaskId: sub._id,
            title: `${t.title} (${sub.title})`,
            status: 'In Progress',
            isWorking: true,
            isPaused: false,
            project: t.project?.name || null,
            client: t.client?.companyName || null,
          });
        } else if (sub.status === 'On Hold' || sub.autoPaused) {
          if (!userActiveTaskMap.has(subUid)) {
            userActiveTaskMap.set(subUid, {
              _id: t._id,
              subtaskId: sub._id,
              title: `${t.title} (${sub.title})`,
              status: 'On Hold',
              isWorking: false,
              isPaused: true,
              project: t.project?.name || null,
              client: t.client?.companyName || null,
            });
          }
        }
      });
    });

    const io = req.app.get('io');
    const onlineUsersMap = req.app.get('onlineUsers') || {};

    // Prune stale/dead socket IDs so inMemoryOnline is 100% accurate
    if (io && io.sockets && io.sockets.sockets) {
      Object.keys(onlineUsersMap).forEach((uid) => {
        const activeSockets = (onlineUsersMap[uid] || []).filter((sid) =>
          io.sockets.sockets.has(sid)
        );
        if (activeSockets.length === 0) {
          delete onlineUsersMap[uid];
        } else {
          onlineUsersMap[uid] = activeSockets;
        }
      });
    }
    const now = new Date();

    let onlineCount = 0;
    let offlineCount = 0;
    const presenceFixes = [];

    const enrichedUsers = users.map((u) => {
      const userIdStr = u._id.toString();
      const inMemoryOnline = Boolean(
        onlineUsersMap[userIdStr] && onlineUsersMap[userIdStr].length > 0
      );
      // Ground truth: A user is online if and only if they currently have an active socket connection
      const isOnline = inMemoryOnline;

      // Self-heal stale DB presence status asynchronously if desynced
      if (!isOnline && u.presenceStatus === 'online') {
        presenceFixes.push({ updateOne: { filter: { _id: u._id }, update: { $set: { presenceStatus: 'offline', lastSeen: u.lastSeen || now } } } });
      } else if (isOnline && u.presenceStatus !== 'online') {
        presenceFixes.push({ updateOne: { filter: { _id: u._id }, update: { $set: { presenceStatus: 'online', lastActivityAt: now } } } });
      }

      const activeTaskInfo = userActiveTaskMap.get(userIdStr) || null;
      const isWorking = Boolean(isOnline && activeTaskInfo?.isWorking);
      const workStatus = !isOnline
        ? 'offline'
        : (isWorking
            ? 'working'
            : (activeTaskInfo?.isPaused ? 'paused' : 'available'));

      const activity = activityMap.get(userIdStr);
      let totalOnlineMs = activity?.totalOnlineMs || 0;

      // If user is currently online today, add currently ongoing session duration
      if (isToday && isOnline) {
        let sessionStart = activity?.currentSessionStart
          ? new Date(activity.currentSessionStart)
          : (u.lastActivityAt ? new Date(u.lastActivityAt) : now);
        
        // Guard against future dates or anomalous session starts
        if (sessionStart.getTime() > now.getTime()) {
          sessionStart = now;
        }

        const runningSessionMs = Math.max(0, now.getTime() - sessionStart.getTime());
        totalOnlineMs += runningSessionMs;
      }

      // First seen and last seen calculations
      const firstSeen = activity?.firstLogin || (isOnline ? (u.lastActivityAt || now) : null);
      const lastSeen = activity?.lastSeen || u.lastSeen || (isOnline ? now : null);

      // Offline hours calculation
      let totalOfflineMs = 0;
      let hasLoggedToday = Boolean(activity?.firstLogin || isOnline || (isToday && u.lastSeen && new Date(u.lastSeen).toDateString() === now.toDateString()));

      if (hasLoggedToday && firstSeen) {
        const referenceEnd = isToday ? now : (lastSeen ? new Date(lastSeen) : now);
        const daySpanMs = Math.max(0, referenceEnd.getTime() - new Date(firstSeen).getTime());
        totalOfflineMs = Math.max(0, daySpanMs - totalOnlineMs);
      }

      if (isOnline) {
        onlineCount++;
      } else {
        offlineCount++;
      }

      const classification = classifyUserDepartment(u);

      return {
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        department: (u.department && u.department.toLowerCase() === 'social media manager' ? 'Social Media Executive' : u.department) || classification.categoryName,
        profileImage: u.profile?.profileImage?.url || null,
        employmentStatus: u.employmentStatus,
        accountStatus: u.accountStatus,
        isOnline,
        status: isOnline ? 'online' : 'offline',
        firstSeen,
        lastSeen,
        hasLoggedToday,
        totalOnlineMs,
        totalOfflineMs,
        onlineHoursFormatted: formatHoursMins(totalOnlineMs),
        offlineHoursFormatted: hasLoggedToday ? formatHoursMins(totalOfflineMs) : 'Not Logged In',
        category: classification,
        currentTask: activeTaskInfo,
        isWorking,
        workStatus,
      };
    });

    // One batched write (fire and forget) instead of one query per out-of-sync user
    if (presenceFixes.length) {
      User.bulkWrite(presenceFixes, { ordered: false }).catch(() => {});
    }

    // Sort users: First by category order (1: Admin, 2: Ops, 3: Social, 4: Graphic, 5: Cinema, 6: Others)
    // Within same category: Online users first, then alphabetically by name
    enrichedUsers.sort((a, b) => {
      if (a.category.order !== b.category.order) {
        return a.category.order - b.category.order;
      }
      if (a.isOnline !== b.isOnline) {
        return a.isOnline ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    // Group users by hierarchy categories for instant UI consumption
    const categoryDefinitions = [
      { id: 'admin', label: 'Admin', order: 1, icon: 'shield', color: 'purple' },
      { id: 'operation_manager', label: 'Operation Manager', order: 2, icon: 'briefcase', color: 'blue' },
      { id: 'social_media_manager', label: 'Social Media Executive', order: 3, icon: 'share', color: 'pink' },
      { id: 'graphic_designer', label: 'Graphic Designer', order: 4, icon: 'palette', color: 'amber' },
      { id: 'cinematographer', label: 'Cinematographer', order: 5, icon: 'video', color: 'emerald' },
      { id: 'other_departments', label: 'Other Departments', order: 6, icon: 'layers', color: 'indigo' },
    ];

    const categories = categoryDefinitions.map((cat) => {
      const catUsers = enrichedUsers.filter((u) => u.category.categoryId === cat.id);
      const catOnline = catUsers.filter((u) => u.isOnline).length;
      return {
        ...cat,
        totalCount: catUsers.length,
        onlineCount: catOnline,
        offlineCount: catUsers.length - catOnline,
        users: catUsers,
      };
    });


    res.status(200).json({
      success: true,
      date: targetDate,
      isToday,
      summary: {
        totalUsers: enrichedUsers.length,
        onlineCount,
        offlineCount,
        workingCount: enrichedUsers.filter((u) => u.isWorking).length,
        availableCount: enrichedUsers.filter((u) => u.isOnline && !u.isWorking).length,
      },
      categories,
      users: enrichedUsers,
    });
  } catch (err) {
    console.error('[GetTeamActivity Error]:', err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// .....................................................get my water reminder.................................
// Fresh settings + logs for the logged-in user (the client must not assume "enabled" when unknown)
exports.getWaterReminder = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('waterReminder');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.status(200).json({ success: true, waterReminder: user.waterReminder });
  } catch (err) {
    console.error('[getWaterReminder Error]:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// .....................................................log water break.................................
exports.logWaterBreak = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('waterReminder');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Use the client's local date (user's timezone) when valid, else server date
    const clientDate = req.body?.date;
    const todayStr = (typeof clientDate === 'string' && WATER_DATE_REGEX.test(clientDate))
      ? clientDate
      : new Date().toLocaleDateString('en-CA');

    const existingLogs = Array.isArray(user.waterReminder?.logs) ? user.waterReminder.logs : [];
    const todayCount = existingLogs.filter((l) => l.date === todayStr).length;

    if (todayCount >= WATER_MAX_LOGS_PER_DAY) {
      return res.status(429).json({
        success: false,
        message: `Daily limit reached (${WATER_MAX_LOGS_PER_DAY} glasses)`,
        countToday: todayCount,
        waterReminder: user.waterReminder,
      });
    }

    const lastLog = existingLogs[existingLogs.length - 1];
    if (lastLog?.timestamp && Date.now() - new Date(lastLog.timestamp).getTime() < WATER_MIN_LOG_GAP_MS) {
      return res.status(429).json({
        success: false,
        message: 'Glass already logged just now. Please wait a minute before logging again.',
        countToday: todayCount,
        waterReminder: user.waterReminder,
      });
    }

    const newLog = {
      timestamp: new Date(),
      date: todayStr,
    };

    // Atomic push (keeps only the latest N logs) — does not touch other settings
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        $push: {
          'waterReminder.logs': { $each: [newLog], $slice: -WATER_MAX_STORED_LOGS },
        },
      },
      { returnDocument: 'after' }
    ).select('waterReminder');

    const todayLogs = (updated.waterReminder?.logs || []).filter((l) => l.date === todayStr);

    res.status(200).json({
      success: true,
      message: 'Glass of water logged!',
      countToday: todayLogs.length,
      lastLog: newLog,
      waterReminder: updated.waterReminder,
    });
  } catch (err) {
    console.error('[logWaterBreak Error]:', err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

