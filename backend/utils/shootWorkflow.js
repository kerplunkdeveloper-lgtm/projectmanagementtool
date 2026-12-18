// Single place that changes a shoot's workflow status. It sets the current
// status, the milestone timestamp and the history entry on the same document,
// so one save() writes all three atomically.

const PRIMARY = [
  'Planning',
  'Confirmed',
  'Ready to Shoot',
  'In Progress',
  'Shoot Completed',
  'Post Production',
  'Delivered',
  'Closed',
];

// status -> milestone field
const MILESTONE_FIELD = {
  Planning: 'planning_at',
  Confirmed: 'confirmed_at',
  'Ready to Shoot': 'ready_to_shoot_at',
  'In Progress': 'shoot_started_at',
  'Shoot Completed': 'shoot_completed_at',
  'Post Production': 'post_production_at',
  Delivered: 'delivered_at',
  Closed: 'closed_at',
  Cancelled: 'cancelled_at',
};

const applyStatusChange = (shoot, target, { actor = null, now = new Date(), remarks = '' } = {}) => {
  const from = shoot.status || '';
  if (from === target) return false;

  // A forward jump through the primary flow fills the stages it skipped, so
  // counts like "completed" never miss a shoot. Existing timestamps are kept.
  const fromIdx = PRIMARY.indexOf(from === 'Completed' ? 'Shoot Completed' : from);
  const toIdx = PRIMARY.indexOf(target);
  if (toIdx >= 0 && fromIdx < toIdx) {
    for (let i = Math.max(fromIdx, 0); i <= toIdx; i += 1) {
      const field = MILESTONE_FIELD[PRIMARY[i]];
      if (!shoot[field]) shoot[field] = now;
    }
  }
  const field = MILESTONE_FIELD[target];
  if (field && !shoot[field]) shoot[field] = now;

  shoot.status = target;
  shoot.statusChangedAt = now;
  if (!Array.isArray(shoot.statusHistory)) shoot.statusHistory = [];
  shoot.statusHistory.push({ from, to: target, changedBy: actor, changedAt: now, remarks: remarks || '' });
  return true;
};

module.exports = { applyStatusChange, MILESTONE_FIELD, PRIMARY };
