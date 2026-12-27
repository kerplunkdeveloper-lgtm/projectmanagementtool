const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Organization = require('../models/Organization');
const tenant = require('../utils/tenant');
const tokenKey = require('../utils/tokenKey');

// Signed-in company users; everything after this runs inside their company
exports.protect = (req, res, next) => authenticate(req, res, async () => {
  try {
    if (req.user.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'The super admin has no company workspace' });
    }
    const orgId = String(req.user.organization || tenant.DEFAULT_ORG_ID);
    if (orgId !== tenant.DEFAULT_ORG_ID && !(await Organization.exists({ _id: orgId, status: 'active' }))) {
      return res.status(401).json({
        success: false,
        accountDeactivated: true,
        message: 'Your company account is suspended. Please contact support.',
      });
    }
    tenant.run(orgId, next);
  } catch (err) {
    next(err);
  }
});

exports.protectSuperAdmin = (req, res, next) => authenticate(req, res, () =>
  req.user.role === 'superadmin'
    ? next()
    : res.status(403).json({ success: false, message: 'Super admin only' }));

const authenticate = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    // Set token from Bearer token in header
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies.token) {
    // Set token from cookie
    token = req.cookies.token;
  }

  // Make sure token exists
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route',
    });
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, tokenKey());

    // Look up outside the public-request context, which would hide other companies' users
    req.user = await tenant.unscoped(async () => await User.findById(decoded.id));

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User no longer exists',
      });
    }

    if (req.user.employmentStatus === 'relieved' || req.user.accountStatus === 'inactive') {
      return res.status(401).json({
        success: false,
        accountDeactivated: true,
        message: 'Your account has been deactivated. Please contact your administrator.',
      });
    }

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route',
    });
  }
};

// Grant access to specific roles or users with appropriate permissions
exports.authorize = (...roles) => {
  return (req, res, next) => {
    const roleLower = (req.user?.role || '').toLowerCase();
    const deptLower = (req.user?.department || '').toLowerCase();
    const isSocialMediaManager =
      roleLower === 'socialmediamanager' ||
      roleLower === 'socialmediahead' ||
      deptLower.includes('social media head');

    // Admin & Operation Manager always have full access
    if (req.user.role === 'admin' || req.user.role === 'operationmanager' || req.user.role === 'operation manager') {
      return next();
    }

    const isSocialMedia =
      isSocialMediaManager ||
      deptLower.includes('social media') ||
      roleLower.includes('social');

    // Social Media Manager / Executive has managerial access for tasks, shoots, calendar-events, projects, clients, and social media
    const url = req.originalUrl || '';
    if (isSocialMedia) {
      if (
        url.includes('/tasks') ||
        url.includes('/shoots') ||
        url.includes('/calendar-events') ||
        url.includes('/projects') ||
        url.includes('/clients') ||
        url.includes('/socialmedia')
      ) {
        return next();
      }
    }

    // Check if user has explicit role access
    if (
      roles.includes(req.user.role) ||
      (roles.includes('team') &&
        (req.user.role === 'humanresource' || req.user.role === 'socialmediamanager' || isSocialMediaManager))
    ) {
      return next();
    }

    // Check permission based on the endpoint
    const permissions = req.user.permissions || {};

    let hasPermission = false;
    if (url.includes('/projects') || url.includes('/business-projects')) {
      const perm = permissions.manage_projects;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/tasks')) {
      const perm = permissions.manage_tasks;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/portfolios') || url.includes('/templates') || url.includes('/overheads')) {
      const perm = permissions.manage_settings || permissions.manage_portfolios;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/clients')) {
      const perm = permissions.manage_clients;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/users')) {
      const perm = permissions.manage_users;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/eod-reports')) {
      const perm = permissions.view_reports;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    } else if (url.includes('/shoot-calendar') || url.includes('/shoots')) {
      const perm = permissions.manage_shoots || permissions.shoot_calendar;
      hasPermission = perm === true || perm?.read || perm?.write || perm?.update || perm?.delete || perm?.create;
    }

    if (hasPermission) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: `User role ${req.user.role} is not authorized to access this route`,
    });
  };
};