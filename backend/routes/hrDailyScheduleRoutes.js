const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  authorize,
  getDailySchedule,
  toggleSlotCompletion,
  toggleSubtaskCompletion,
  getTeamSummary,
  submitDailySchedule,
  reopenDailySchedule,
  getReport,
} = require('../controllers/hrDailyScheduleController');

router.use(protect);
router.use(authorize);

router.get('/', getDailySchedule);
router.patch('/toggle-slot', toggleSlotCompletion);
router.patch('/toggle-subtask', toggleSubtaskCompletion);
router.get('/team-summary', getTeamSummary);
router.post('/submit', submitDailySchedule);
router.post('/reopen', reopenDailySchedule);
router.get('/report', getReport);

module.exports = router;
