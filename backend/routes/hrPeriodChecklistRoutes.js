const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  authorize,
  getChecklist,
  setPlannedDate,
  toggleItem,
  getTeamSummary,
  submitChecklist,
  reopenChecklist,
  getReport,
} = require('../controllers/hrPeriodChecklistController');

router.use(protect);
router.use(authorize);

router.get('/', getChecklist);
router.patch('/plan-date', setPlannedDate);
router.patch('/toggle-item', toggleItem);
router.get('/team-summary', getTeamSummary);
router.post('/submit', submitChecklist);
router.post('/reopen', reopenChecklist);
router.get('/report', getReport);

module.exports = router;
