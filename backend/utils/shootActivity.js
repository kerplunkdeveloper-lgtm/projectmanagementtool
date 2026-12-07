const ShootActivity = require('../models/ShootActivity');
const { idOf } = require('./shootAccess');

// Append one or more entries to the shoot audit trail. Logging never breaks
// the request that triggered it.
const logShootActivity = async (entries) => {
  const list = (Array.isArray(entries) ? entries : [entries])
    .filter(Boolean)
    .map((entry) => ({
      shoot: idOf(entry.shoot),
      client: idOf(entry.client || entry.shoot?.client) || undefined,
      type: entry.type,
      message: entry.message || '',
      changes: Array.isArray(entry.changes) ? entry.changes : [],
      link: entry.link && entry.link.url ? entry.link : undefined,
      actor: idOf(entry.actor) || undefined,
      meta: entry.meta,
    }))
    .filter((entry) => entry.shoot && entry.type);

  if (list.length === 0) return;
  try {
    await ShootActivity.insertMany(list, { ordered: false });
  } catch (err) {
    console.error('[ShootActivity] Failed to record activity:', err.message);
  }
};

// Records deliverable (Task) events on the shoot the task belongs to.
const logDeliverableActivity = async (task, actorId, { created = false, previousStatus } = {}) => {
  if (!task?.shoot) return;
  try {
    // Lazy require keeps the Task <-> Shoot modules free of load-order issues.
    const Shoot = require('../models/Shoot');
    const shoot = await Shoot.findById(idOf(task.shoot)).select('client').lean();
    if (!shoot) return;
    const title = task.title || 'Deliverable';
    if (created) {
      await logShootActivity({
        shoot: shoot._id,
        client: shoot.client,
        type: 'deliverable_created',
        actor: actorId,
        message: `Deliverable created: "${title}"`,
        meta: { task: task._id },
      });
      return;
    }
    if (!previousStatus || previousStatus === task.status) return;
    const isQc = /\bqc\b|quality/i.test(title);
    await logShootActivity({
      shoot: shoot._id,
      client: shoot.client,
      type: isQc && task.status === 'Completed' ? 'qc_completed' : 'deliverable_updated',
      actor: actorId,
      message: `"${title}" moved from ${previousStatus} to ${task.status}`,
      changes: [{ field: 'status', label: title, from: previousStatus, to: task.status }],
      meta: { task: task._id },
    });
  } catch (err) {
    console.error('[ShootActivity] Deliverable log failed:', err.message);
  }
};

module.exports = { logShootActivity, logDeliverableActivity };
