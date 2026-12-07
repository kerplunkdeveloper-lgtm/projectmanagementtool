const express = require('express');
const { protect } = require('../middleware/auth');
const {
  getStatus,
  getPreview,
  submitMonth,
  reopenMonth,
  getYearReport,
  requireManager,
} = require('../controllers/contentCalendarSubmissionController');

const router = express.Router();

router.use(protect);

// Any logged-in user can see whether a month is closed (calendar badge)
router.get('/status', getStatus);

// Submit / close / reopen and the monthly report: Admin & Operation Manager only
router.get('/preview', requireManager, getPreview);
router.get('/report', requireManager, getYearReport);
router.post('/submit', requireManager, submitMonth);
router.post('/reopen', requireManager, reopenMonth);

module.exports = router;
