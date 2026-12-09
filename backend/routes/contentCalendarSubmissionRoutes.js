const express = require('express');
const { protect } = require('../middleware/auth');
const {
  getStatus,
  getPreview,
  saveDraft,
  submitMonth,
  reopenMonth,
  getYearReport,
  requireManager,
} = require('../controllers/contentCalendarSubmissionController');

const router = express.Router();

router.use(protect);

// Any logged-in user can see whether a month is closed (calendar badge)
router.get('/status', getStatus);

// Submit / draft / close / reopen and the monthly report: Admin & Operation Manager only
router.get('/preview', requireManager, getPreview);
router.get('/report', requireManager, getYearReport);
router.post('/draft', requireManager, saveDraft);
router.post('/submit', requireManager, submitMonth);
router.post('/reopen', requireManager, reopenMonth);

module.exports = router;
