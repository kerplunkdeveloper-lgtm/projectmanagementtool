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
  updateTaskLists,
  carryForwardTasks,
  getEditingTasks,
  setEditingDone,
  getPublicCommitment,
  updatePublicCommitment,
  getPublicNonCommitment,
  updatePublicNonCommitment,
} = require('../controllers/shoot.controller');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Public QR-code commitment & non-commitment form routes (accessible from mobile scan or direct link)
router.get('/public-commitment/:id', getPublicCommitment);
router.put('/public-commitment/:id', updatePublicCommitment);
router.get('/public-non-commitment/:id', getPublicNonCommitment);
router.put('/public-non-commitment/:id', updatePublicNonCommitment);

router.use(protect);

router.route('/').post(createShoot).get(getShoots);

// Static routes must stay above the /:id routes.
router.get('/availability', getAvailability);
router.get('/editing-tasks', getEditingTasks);

router.patch('/:id/status', updateShootStatus);
router.post('/:id/reschedule', rescheduleShoot);
router.post('/:id/completion-report', submitCompletionReport);
router.patch('/:id/availability-response', respondAvailability);
router.route('/:id/activity').get(getActivity).post(addActivityNote);
router.get('/:id/deliverables', getDeliverables);
router.put('/:id/task-lists', updateTaskLists);
router.post('/:id/carry-forward', carryForwardTasks);
router.post('/:id/editing-done', setEditingDone);

router.route('/:id').get(getShoot).put(updateShoot).delete(deleteShoot);

module.exports = router;
