const express = require('express');

const {
  getUsers,
  getUsersPaginated,
  getUser,
  getTeamActivity,
  createUser,
  updateUser,
  deleteUser,
  relieveUser,
  reactivateUser,
  logWaterBreak,
  getWaterReminder,
} = require('../controllers/userController');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();


// READ - All roles
router.get(
  '/',
  protect,
  authorize('admin', 'operationmanager', 'team', 'humanresource'),
  getUsers
);

router.get(
  '/paginated',
  protect,
  authorize('admin', 'operationmanager', 'team', 'humanresource'),
  getUsersPaginated
);

router.get(
  '/team-activity',
  protect,
  (req, res, next) => {
    const deptLower = (req.user?.department || '').toLowerCase();
    const isHr =
      deptLower.includes('hr') ||
      deptLower.includes('human resource') ||
      req.user?.department === 'HR' ||
      req.user?.role === 'humanresource';
    const userPerm = req.user?.permissions?.manage_users;
    const hasUsersPerm = userPerm === true || userPerm?.read || userPerm?.write;

    const roleLower = (req.user?.role || '').toLowerCase().trim();
    if (
      roleLower === 'admin' ||
      roleLower === 'operationmanager' ||
      roleLower === 'operation manager' ||
      roleLower.includes('managing partner') ||
      isHr ||
      hasUsersPerm
    ) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: 'Not authorized to view team activity',
    });
  },
  getTeamActivity
);

// MY WATER REMINDER (any logged-in user) — must stay above '/:id'
router.get(
  '/water-reminder',
  protect,
  getWaterReminder
);

router.get(
  '/:id',
  protect,
  authorize('admin', 'operationmanager', 'team', 'humanresource'),
  getUser
);


// CREATE - Admin only
router.post(
  '/',
  protect,
  authorize('admin', 'operationmanager'),
  createUser
);


// UPDATE CURRENT USER PREFERENCES
router.put(
  '/me',
  protect,
  updateUser
);

// LOG WATER BREAK
router.post(
  '/water-log',
  protect,
  logWaterBreak
);

// RELIEVE USER - Admin only
router.put(
  '/:id/relieve',
  protect,
  authorize('admin', 'operationmanager'),
  relieveUser
);

// REACTIVATE USER - Admin only
router.put(
  '/:id/reactivate',
  protect,
  authorize('admin', 'operationmanager'),
  reactivateUser
);

// UPDATE - Admin only
router.put(
  '/:id',
  protect,
  authorize('admin', 'operationmanager'),
  updateUser
);


// DELETE - Admin only
router.delete(
  '/:id',
  protect,
  authorize('admin', 'operationmanager'),
  deleteUser
);

module.exports = router;