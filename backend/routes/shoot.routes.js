const express = require('express');
const {
  createShoot,
  getShoots,
  getShoot,
  updateShoot,
  updateShootStatus,
  rescheduleShoot,
  submitCompletionReport,
  respondAvailability,
  deleteShoot,
  getAvailability,
  getActivity,
  addActivityNote,
  getDeliverables,
} = require('../controllers/shoot.controller');
const {
  listMedia,
  createMedia,
  updateMedia,
  deleteMedia,
  bulkUpdateUsage,
  reserveMedia,
  releaseMedia,
  listContentTasks,
  getInventorySummary,
  getSettings,
  updateSettings,
} = require('../controllers/shootMedia.controller');

const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/').post(createShoot).get(getShoots);

// Static routes must stay above the /:id routes.
router.get('/availability', getAvailability);
router.route('/settings').get(getSettings).put(updateSettings);
router.get('/inventory/summary', getInventorySummary);

router.route('/media').get(listMedia).post(createMedia);
router.patch('/media/bulk-status', bulkUpdateUsage);
router.post('/media/reserve', reserveMedia);
router.post('/media/release', releaseMedia);
router.get('/media/content-tasks', listContentTasks);
router.route('/media/:mediaId').put(updateMedia).delete(deleteMedia);

router.patch('/:id/status', updateShootStatus);
router.post('/:id/reschedule', rescheduleShoot);
router.post('/:id/completion-report', submitCompletionReport);
router.patch('/:id/availability-response', respondAvailability);
router.route('/:id/activity').get(getActivity).post(addActivityNote);
router.get('/:id/deliverables', getDeliverables);

router.route('/:id').get(getShoot).put(updateShoot).delete(deleteShoot);

module.exports = router;
