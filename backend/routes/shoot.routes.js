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
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/').post(createShoot).get(getShoots);

// Static routes must stay above the /:id routes.
router.get('/availability', getAvailability);

router.patch('/:id/status', updateShootStatus);
router.post('/:id/reschedule', rescheduleShoot);
router.post('/:id/completion-report', submitCompletionReport);
router.patch('/:id/availability-response', respondAvailability);
router.route('/:id/activity').get(getActivity).post(addActivityNote);
router.get('/:id/deliverables', getDeliverables);

router.route('/:id').get(getShoot).put(updateShoot).delete(deleteShoot);

module.exports = router;
