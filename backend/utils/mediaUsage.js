// Media inventory usage helpers shared by the Shoot Calendar and the Content
// Calendar (social media tasks).
//
//   reserve  : asset linked to an upcoming content task       -> Reserved
//   publish  : linked content task goes Live / Published      -> Used
//   release  : task removed or asset unlinked, nothing else   -> Available
//              (or back to Used when it had been published before)

const mongoose = require('mongoose');
const MediaAsset = require('../models/MediaAsset');
const { logShootActivity } = require('./shootActivity');

const PUBLISHED_TASK_STATUSES = ['Live', 'Published', 'Published Live'];

// Runs `work(session)` inside a MongoDB transaction. Standalone servers do not
// support transactions, so the work is re-run without a session there; every
// write in this module is also guarded by a conditional filter.
const runInTransaction = async (work) => {
  let session = null;
  try {
    session = await mongoose.startSession();
  } catch (err) {
    return work(null);
  }

  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const message = String(err?.message || '');
    if (err?.code === 20 || /replica set|Transaction numbers|transactions are not supported/i.test(message)) {
      return work(null);
    }
    throw err;
  } finally {
    try {
      await session.endSession();
    } catch (endErr) {
      // ignore
    }
  }
};

const toObjectIds = (ids) =>
  (Array.isArray(ids) ? ids : [ids])
    .filter((id) => id && mongoose.Types.ObjectId.isValid(String(id)))
    .map((id) => new mongoose.Types.ObjectId(String(id)));

// Status an asset falls back to once it has no active reservation left.
const statusAfterRelease = (asset) => {
  if (asset.usageStatus !== 'Reserved') return asset.usageStatus;
  const stillReserved = (asset.linkedTasks || []).some((link) => link.state === 'Active');
  if (stillReserved) return 'Reserved';
  return (asset.publicationHistory || []).length > 0 ? 'Used' : 'Available';
};

const groupByShoot = (assets) => {
  const groups = new Map();
  assets.forEach((asset) => {
    if (!asset.shoot) return;
    const key = String(asset.shoot);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(asset);
  });
  return groups;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Called after a content task is saved. When the task is Live / Published,
// every asset reserved for it becomes Used and gains a publication record.
const syncContentTaskMedia = async (task, actorId) => {
  if (!task?._id || !PUBLISHED_TASK_STATUSES.includes(String(task.status || ''))) return;

  const assets = await MediaAsset.find({
    linkedTasks: { $elemMatch: { task: task._id, state: 'Active' } },
  });
  if (assets.length === 0) return;

  const publishedAt = task.publishDate || new Date();
  const platforms = Array.isArray(task.platforms) && task.platforms.length
    ? task.platforms
    : task.platform
      ? [task.platform]
      : [];

  for (const asset of assets) {
    asset.linkedTasks.forEach((link) => {
      if (String(link.task) === String(task._id) && link.state === 'Active') {
        link.state = 'Published';
        link.closedAt = new Date();
      }
    });
    asset.publicationHistory.push({
      task: task._id,
      title: task.taskTitle || '',
      platforms,
      publishedAt,
    });
    if (asset.usageStatus !== 'Used') {
      asset.usageLog.push({
        from: asset.usageStatus,
        to: 'Used',
        reason: `Published: ${task.taskTitle || 'content task'}`,
        by: actorId,
      });
      asset.usageStatus = 'Used';
    }
    asset.updatedBy = actorId;
    await asset.save();
  }

  const groups = groupByShoot(assets);
  await logShootActivity(
    [...groups.entries()].map(([shootId, list]) => ({
      shoot: shootId,
      client: list[0].client,
      type: 'asset_published',
      actor: actorId,
      message: `${plural(list.length, 'asset')} marked Used - "${task.taskTitle || 'Content'}" was published`,
      meta: { task: task._id, assets: list.map((asset) => asset._id) },
    })),
  );
};

// Releases every active reservation held by the given content tasks.
const releaseContentTaskMedia = async (taskIds, actorId, reason = 'Content task removed') => {
  const ids = toObjectIds(taskIds);
  if (ids.length === 0) return;
  const idSet = new Set(ids.map(String));

  const assets = await MediaAsset.find({
    linkedTasks: { $elemMatch: { task: { $in: ids }, state: 'Active' } },
  });
  if (assets.length === 0) return;

  for (const asset of assets) {
    asset.linkedTasks.forEach((link) => {
      if (idSet.has(String(link.task)) && link.state === 'Active') {
        link.state = 'Released';
        link.closedAt = new Date();
      }
    });
    const next = statusAfterRelease(asset);
    if (next !== asset.usageStatus) {
      asset.usageLog.push({ from: asset.usageStatus, to: next, reason, by: actorId });
      asset.usageStatus = next;
    }
    asset.updatedBy = actorId;
    await asset.save();
  }

  const groups = groupByShoot(assets);
  await logShootActivity(
    [...groups.entries()].map(([shootId, list]) => ({
      shoot: shootId,
      client: list[0].client,
      type: 'asset_released',
      actor: actorId,
      message: `${plural(list.length, 'asset')} released - ${reason.toLowerCase()}`,
      meta: { assets: list.map((asset) => asset._id) },
    })),
  );
};

// Fire-and-forget wrappers for controllers outside the shoot module.
const syncContentTaskMediaSafe = (task, actorId) => {
  Promise.resolve()
    .then(() => syncContentTaskMedia(task, actorId))
    .catch((err) => console.error('[MediaUsage] Publish sync failed:', err.message));
};

const releaseContentTaskMediaSafe = (taskIds, actorId, reason) => {
  Promise.resolve()
    .then(() => releaseContentTaskMedia(taskIds, actorId, reason))
    .catch((err) => console.error('[MediaUsage] Release failed:', err.message));
};

module.exports = {
  PUBLISHED_TASK_STATUSES,
  runInTransaction,
  toObjectIds,
  statusAfterRelease,
  syncContentTaskMedia,
  releaseContentTaskMedia,
  syncContentTaskMediaSafe,
  releaseContentTaskMediaSafe,
};
