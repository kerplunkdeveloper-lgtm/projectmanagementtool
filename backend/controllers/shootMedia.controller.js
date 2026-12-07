const mongoose = require('mongoose');
const Shoot = require('../models/Shoot');
const Client = require('../models/Client');
const User = require('../models/User');
const MediaAsset = require('../models/MediaAsset');
const ShootSetting = require('../models/ShootSetting');
const SocialmediaTaskCalendor = require('../models/SocialmediaTaskCalendor');
const {
  getShootAccess,
  canOnShoot,
  memberShootFilter,
  idOf,
  isSmmUser,
} = require('../utils/shootAccess');
const {
  isHttpUrl,
  todayKey,
  addDaysToKey,
  dateKey,
  parseDateKey,
  formatDateKey,
} = require('../utils/shootTime');
const { logShootActivity } = require('../utils/shootActivity');
const { runInTransaction, statusAfterRelease, PUBLISHED_TASK_STATUSES } = require('../utils/mediaUsage');

const { MEDIA_ASSET_TYPES, MEDIA_USAGE_STATUSES, MEDIA_CLASS_BY_TYPE, buildMediaDedupeKey } = MediaAsset;
const SETTING_DEFAULTS = ShootSetting.SHOOT_SETTING_DEFAULTS;

const DONE_TASK_STATUSES = [
  ...PUBLISHED_TASK_STATUSES,
  'Completed',
  'Completed and wait CLient Approval',
  'Completed and wait Client Approval',
];
const UPCOMING_SHOOT_STATUSES = ['Planning', 'Confirmed', 'Ready to Shoot', 'In Progress', 'Reshoot Required'];
const LEGACY_STATUS_MAP = { Completed: 'Shoot Completed', Reshoot: 'Reshoot Required' };
const canonicalStatus = (status) => LEGACY_STATUS_MAP[status] || status || 'Planning';

const isValidId = (value) => Boolean(value) && mongoose.Types.ObjectId.isValid(String(value));
const cleanText = (value, max = 1000) => String(value ?? '').trim().slice(0, max);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendError = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

const handleError = (res, error, fallback = 'Something went wrong') => {
  if (error?.kind === 'ObjectId' || error?.name === 'CastError') return sendError(res, 400, 'Invalid ID format');
  if (error?.name === 'ValidationError') {
    const message = Object.values(error.errors || {})
      .map((item) => item.message)
      .join(', ');
    return sendError(res, 400, message || 'Validation failed');
  }
  if (error?.code === 11000) return sendError(res, 409, 'This media asset is already registered');
  if (error?.status) return sendError(res, error.status, error.message, error.extra || {});
  console.error('[ShootMedia]', error);
  return sendError(res, 500, error?.message || fallback);
};

const httpError = (status, message, extra) => {
  const err = new Error(message);
  err.status = status;
  err.extra = extra;
  return err;
};

const emitMediaEvent = (req, payload) => {
  const io = req.app.get('io');
  if (io) io.emit('media_updated', payload);
};

const mediaCode = (id) => `MED-${String(id).slice(-6).toUpperCase()}`;

const serializeAsset = (asset, can) => {
  const data = asset.toObject ? asset.toObject() : { ...asset };
  data.mediaCode = mediaCode(data._id);
  data.assetClass = MEDIA_CLASS_BY_TYPE[data.assetType] || 'other';
  data.activeLinks = (data.linkedTasks || []).filter((link) => link.state === 'Active');
  if (can) data._can = can;
  return data;
};

/* -------------------------------------------------------------------------- */
/* Permissions                                                                */
/* -------------------------------------------------------------------------- */

// Client ids the user may see; null means every client.
const visibleClientIds = async (access) => {
  if (access.readAll) return null;
  const [shootClients, assignedClients] = await Promise.all([
    Shoot.distinct('client', memberShootFilter(access.userId)),
    Client.distinct('_id', { assignedTo: access.userId }),
  ]);
  return new Set([...shootClients, ...assignedClients].map(String));
};

const SHOOT_PERMISSION_FIELDS = 'client assignedTo smm shootTeam crew createdBy title schedule';

// Resolves what the user may do with each asset, loading every related shoot once.
const buildAssetPermissionResolver = async (access, assets) => {
  const shootIds = [...new Set(assets.map((asset) => idOf(asset.shoot)).filter(isValidId))];
  const shoots = shootIds.length
    ? await Shoot.find({ _id: { $in: shootIds } }).select(SHOOT_PERMISSION_FIELDS).lean()
    : [];
  const shootById = new Map(shoots.map((shoot) => [String(shoot._id), shoot]));

  const clientIds = [...new Set(assets.filter((asset) => !asset.shoot).map((asset) => idOf(asset.client)))];
  const managedClients = new Set();
  if (!access.updateAll && clientIds.length) {
    const owned = await Shoot.distinct('client', {
      client: { $in: clientIds },
      $or: [{ smm: access.userId }, { createdBy: access.userId }],
    });
    owned.forEach((id) => managedClients.add(String(id)));
  }

  return (asset) => {
    const shoot = shootById.get(idOf(asset.shoot));
    const inventory = shoot
      ? canOnShoot(access, shoot, 'inventory')
      : access.updateAll || managedClients.has(idOf(asset.client));
    const production = shoot ? canOnShoot(access, shoot, 'production') : inventory;
    return { edit: production || inventory, production: production || inventory, inventory, correct: access.management };
  };
};

const canManageClientInventory = async (access, clientId) => {
  if (access.updateAll || access.cinematographer) return true;
  const owns = await Shoot.exists({
    client: clientId,
    $or: [
      { smm: access.userId },
      { createdBy: access.userId },
      { assignedTo: access.userId },
      { shootTeam: access.userId },
      { 'crew.user': access.userId },
    ],
  });
  return Boolean(owns);
};

/* -------------------------------------------------------------------------- */
/* Media assets                                                               */
/* -------------------------------------------------------------------------- */

const summarise = (assets) => {
  const byStatus = { Available: 0, Reserved: 0, Used: 0, Unusable: 0 };
  const byClass = {};
  assets.forEach((asset) => {
    const quantity = asset.quantity || 1;
    byStatus[asset.usageStatus] = (byStatus[asset.usageStatus] || 0) + quantity;
    const cls = MEDIA_CLASS_BY_TYPE[asset.assetType] || 'other';
    if (!byClass[cls]) byClass[cls] = { Available: 0, Reserved: 0, Used: 0, Unusable: 0, total: 0 };
    byClass[cls][asset.usageStatus] += quantity;
    byClass[cls].total += quantity;
  });
  const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  return { total, usable: total - byStatus.Unusable, ...byStatus, byClass };
};

// @desc    List media for a client or a shoot
// @route   GET /api/shoot-calendar/media?client=&shoot=&type=&status=&class=&q=
// @access  Private
exports.listMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const { client, shoot, type, status, q } = req.query;
    const cls = req.query.class;
    const filter = {};

    let shootDoc = null;
    if (shoot) {
      if (!isValidId(shoot)) return sendError(res, 400, 'Invalid shoot');
      shootDoc = await Shoot.findById(shoot).select(SHOOT_PERMISSION_FIELDS).lean();
      if (!shootDoc) return sendError(res, 404, 'Shoot not found');
      if (!canOnShoot(access, shootDoc, 'view')) return sendError(res, 403, 'Not authorized to view this media');
      filter.shoot = shootDoc._id;
    }
    if (client) {
      if (!isValidId(client)) return sendError(res, 400, 'Invalid client');
      filter.client = client;
    }
    if (!filter.shoot && !filter.client) return sendError(res, 400, 'Choose a client or a shoot');
    if (!filter.shoot) {
      const visible = await visibleClientIds(access);
      if (visible && !visible.has(String(client))) return sendError(res, 403, 'Not authorized to view this inventory');
    }

    const types = new Set();
    if (type) {
      String(type)
        .split(',')
        .map((item) => item.trim())
        .filter((item) => MEDIA_ASSET_TYPES.includes(item))
        .forEach((item) => types.add(item));
    }
    if (cls) {
      const classes = String(cls).split(',');
      Object.entries(MEDIA_CLASS_BY_TYPE).forEach(([assetType, assetClass]) => {
        if (classes.includes(assetClass)) types.add(assetType);
      });
    }
    if (types.size) filter.assetType = { $in: [...types] };
    if (status) {
      const statuses = String(status)
        .split(',')
        .filter((item) => MEDIA_USAGE_STATUSES.includes(item));
      if (statuses.length) filter.usageStatus = { $in: statuses };
    }
    if (q) {
      const pattern = new RegExp(escapeRegex(cleanText(q, 80)), 'i');
      filter.$or = [{ name: pattern }, { category: pattern }, { notes: pattern }];
    }

    const assets = await MediaAsset.find(filter)
      .sort({ createdAt: -1 })
      .limit(1000)
      .populate('capturedBy', 'name')
      .populate('shoot', 'title shootType schedule.shootDate')
      .populate('usageLog.by', 'name')
      .lean();

    const resolve = await buildAssetPermissionResolver(access, assets);
    const clientCan = filter.client ? await canManageClientInventory(access, filter.client) : false;
    const shootCan = shootDoc ? canOnShoot(access, shootDoc, 'production') : false;

    res.status(200).json({
      success: true,
      count: assets.length,
      data: assets.map((asset) => serializeAsset(asset, resolve(asset))),
      summary: summarise(assets),
      permissions: { register: shootCan || clientCan || assets.some((asset) => resolve(asset).production) },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load media');
  }
};

const buildAssetDoc = (item, { client, shoot, userId }) => {
  const errors = [];
  const name = cleanText(item.name, 160);
  if (!name) errors.push('Every asset needs a name');
  const assetType = MEDIA_ASSET_TYPES.includes(item.assetType) ? item.assetType : null;
  if (!assetType) errors.push(`Choose an asset type for "${name || 'asset'}"`);
  const link = cleanText(item.link, 1000);
  if (link && !isHttpUrl(link)) errors.push(`The link for "${name}" must start with https://`);
  const thumbnailUrl = cleanText(item.thumbnailUrl, 1000);
  if (thumbnailUrl && !isHttpUrl(thumbnailUrl)) errors.push(`The thumbnail for "${name}" must be a https:// link`);
  const quantity = item.quantity === undefined || item.quantity === '' ? 1 : Number(item.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) errors.push(`Quantity for "${name}" must be 1 or more`);
  const capturedDate = item.capturedDate ? parseDateKey(item.capturedDate) : shoot?.schedule?.shootDate || null;

  return {
    errors,
    doc: {
      client,
      shoot: shoot?._id || null,
      name,
      assetType,
      category: cleanText(item.category, 80),
      thumbnailUrl,
      link,
      capturedDate: capturedDate || undefined,
      capturedBy: isValidId(item.capturedBy) ? item.capturedBy : userId,
      quantity: Number.isInteger(quantity) ? quantity : 1,
      usageStatus: item.usageStatus === 'Unusable' ? 'Unusable' : 'Available',
      evergreen: item.evergreen === true,
      notes: cleanText(item.notes, 1000),
      usageLog: [
        {
          from: null,
          to: item.usageStatus === 'Unusable' ? 'Unusable' : 'Available',
          reason: 'Registered',
          by: userId,
        },
      ],
      dedupeKey: buildMediaDedupeKey({ shoot: shoot?._id, client, assetType, name }),
      createdBy: userId,
    },
  };
};

// @desc    Register one or more media assets
// @route   POST /api/shoot-calendar/media   body: { shoot | client, assets: [...] } or a single asset
// @access  Private (production team of the shoot, SMM, managers)
exports.createMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const items = Array.isArray(req.body.assets) ? req.body.assets : [req.body];
    if (items.length === 0) return sendError(res, 400, 'Add at least one asset');
    if (items.length > 200) return sendError(res, 400, 'Register up to 200 assets at a time');

    const shootId = req.body.shoot || items[0]?.shoot;
    let shoot = null;
    let clientId = req.body.client || items[0]?.client;
    if (shootId) {
      if (!isValidId(shootId)) return sendError(res, 400, 'Invalid shoot');
      shoot = await Shoot.findById(shootId).select(SHOOT_PERMISSION_FIELDS).lean();
      if (!shoot) return sendError(res, 404, 'Shoot not found');
      if (!canOnShoot(access, shoot, 'production')) {
        return sendError(res, 403, 'Only the assigned production team can register media for this shoot');
      }
      clientId = String(shoot.client);
    } else {
      if (!isValidId(clientId)) return sendError(res, 400, 'Choose a client');
      const exists = await Client.exists({ _id: clientId });
      if (!exists) return sendError(res, 404, 'Client not found');
      if (!(await canManageClientInventory(access, clientId))) {
        return sendError(res, 403, 'You cannot add media to this client inventory');
      }
    }

    const errors = [];
    const docs = [];
    const seen = new Set();
    items.forEach((item) => {
      const { doc, errors: itemErrors } = buildAssetDoc(item || {}, { client: clientId, shoot, userId: req.user._id });
      errors.push(...itemErrors);
      if (!itemErrors.length) {
        if (seen.has(doc.dedupeKey)) errors.push(`"${doc.name}" is listed twice`);
        seen.add(doc.dedupeKey);
        docs.push(doc);
      }
    });
    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const duplicates = await MediaAsset.find({ dedupeKey: { $in: docs.map((doc) => doc.dedupeKey) } })
      .select('name')
      .lean();
    if (duplicates.length) {
      return sendError(res, 409, `Already in the inventory: ${duplicates.map((item) => item.name).join(', ')}`);
    }

    const created = await runInTransaction((session) =>
      MediaAsset.insertMany(docs, session ? { session } : {}),
    );

    if (shoot) {
      await logShootActivity({
        shoot,
        type: 'media_updated',
        actor: req.user._id,
        message:
          docs.length === 1
            ? `Registered ${docs[0].assetType.toLowerCase()} "${docs[0].name}"`
            : `Registered ${plural(docs.length, 'media asset')}`,
      });
    }
    emitMediaEvent(req, { client: clientId, shoot: shoot?._id || null });

    const ids = created.map((asset) => asset._id);
    const fresh = await MediaAsset.find({ _id: { $in: ids } })
      .populate('capturedBy', 'name')
      .populate('shoot', 'title shootType schedule.shootDate')
      .lean();
    const resolve = await buildAssetPermissionResolver(access, fresh);
    res.status(201).json({ success: true, data: fresh.map((asset) => serializeAsset(asset, resolve(asset))) });
  } catch (error) {
    handleError(res, error, 'Failed to register media');
  }
};

// @desc    Edit media details (usage changes go through the usage endpoints)
// @route   PUT /api/shoot-calendar/media/:mediaId
// @access  Private
exports.updateMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const asset = await MediaAsset.findById(req.params.mediaId);
    if (!asset) return sendError(res, 404, 'Media asset not found');
    const resolve = await buildAssetPermissionResolver(access, [asset]);
    const can = resolve(asset);
    if (!can.edit) return sendError(res, 403, 'You cannot edit this media asset');

    const errors = [];
    const body = req.body || {};
    if (body.name !== undefined) {
      const name = cleanText(body.name, 160);
      if (!name) errors.push('Asset name is required');
      else asset.name = name;
    }
    if (body.assetType !== undefined) {
      if (!MEDIA_ASSET_TYPES.includes(body.assetType)) errors.push('Choose a valid asset type');
      else asset.assetType = body.assetType;
    }
    if (body.category !== undefined) asset.category = cleanText(body.category, 80);
    ['link', 'thumbnailUrl'].forEach((key) => {
      if (body[key] === undefined) return;
      const value = cleanText(body[key], 1000);
      if (value && !isHttpUrl(value)) errors.push('Links must start with https://');
      else asset[key] = value;
    });
    if (body.quantity !== undefined) {
      const quantity = Number(body.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) errors.push('Quantity must be 1 or more');
      else asset.quantity = quantity;
    }
    if (body.notes !== undefined) asset.notes = cleanText(body.notes, 1000);
    if (body.capturedDate !== undefined) {
      const date = parseDateKey(body.capturedDate);
      if (body.capturedDate && !date) errors.push('Captured date is not valid');
      else asset.capturedDate = date || undefined;
    }
    if (body.evergreen !== undefined) {
      if (!can.inventory) errors.push('Only the SMM or operations can change evergreen reuse');
      else asset.evergreen = body.evergreen === true;
    }
    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const nextKey = buildMediaDedupeKey({ shoot: asset.shoot, client: asset.client, assetType: asset.assetType, name: asset.name });
    if (nextKey !== asset.dedupeKey) {
      const clash = await MediaAsset.exists({ dedupeKey: nextKey, _id: { $ne: asset._id } });
      if (clash) return sendError(res, 409, 'Another asset with this name and type already exists');
      asset.dedupeKey = nextKey;
    }
    asset.updatedBy = req.user._id;
    await asset.save();

    emitMediaEvent(req, { client: asset.client, shoot: asset.shoot });
    const fresh = await MediaAsset.findById(asset._id)
      .populate('capturedBy', 'name')
      .populate('shoot', 'title shootType schedule.shootDate')
      .populate('usageLog.by', 'name')
      .lean();
    res.status(200).json({ success: true, data: serializeAsset(fresh, can) });
  } catch (error) {
    handleError(res, error, 'Failed to update media');
  }
};

// @desc    Remove a media record that was never allocated
// @route   DELETE /api/shoot-calendar/media/:mediaId
// @access  Private
exports.deleteMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const asset = await MediaAsset.findById(req.params.mediaId);
    if (!asset) return sendError(res, 404, 'Media asset not found');
    const resolve = await buildAssetPermissionResolver(access, [asset]);
    if (!resolve(asset).inventory && idOf(asset.createdBy) !== access.userId) {
      return sendError(res, 403, 'You cannot remove this media asset');
    }
    const hasHistory =
      ['Reserved', 'Used'].includes(asset.usageStatus) ||
      (asset.publicationHistory || []).length > 0 ||
      (asset.linkedTasks || []).some((link) => link.state === 'Active');
    if (hasHistory) {
      return sendError(res, 409, 'This asset has been allocated or published. Mark it Unusable instead of deleting it.');
    }

    await asset.deleteOne();
    if (asset.shoot) {
      await logShootActivity({
        shoot: asset.shoot,
        client: asset.client,
        type: 'media_updated',
        actor: req.user._id,
        message: `Removed ${asset.assetType.toLowerCase()} "${asset.name}" from the inventory`,
      });
    }
    emitMediaEvent(req, { client: asset.client, shoot: asset.shoot });
    res.status(200).json({ success: true, data: { id: asset._id } });
  } catch (error) {
    handleError(res, error, 'Failed to remove media');
  }
};

// Decide whether one asset may move to `target`. Returns { ok, releaseLinks, correction } or { ok:false, reason }.
const planUsageChange = (asset, target, can, reason) => {
  const from = asset.usageStatus;
  const published = (asset.publicationHistory || []).length > 0 ||
    (asset.linkedTasks || []).some((link) => link.state === 'Published');
  const activeLinks = (asset.linkedTasks || []).filter((link) => link.state === 'Active');

  if (target === 'Used') {
    if (!can.inventory && !can.production) return { ok: false, reason: 'You cannot mark this media as used' };
    if (from === 'Unusable') return { ok: false, reason: 'Unusable media has to be marked Available first' };
    return { ok: true };
  }
  if (target === 'Reserved') {
    if (!can.inventory) return { ok: false, reason: 'Only the SMM or operations can reserve media' };
    if (from === 'Unusable') return { ok: false, reason: 'Unusable media cannot be reserved' };
    if (from === 'Used' && !asset.evergreen) return { ok: false, reason: 'Already used - mark it evergreen to reuse it' };
    return { ok: true };
  }
  // Available / Unusable
  if (from === 'Used' && published) {
    if (!can.correct) return { ok: false, reason: 'Published media can only be changed by operations (authorised correction)' };
    if (cleanText(reason).length < 3) return { ok: false, reason: 'Add a reason for the correction' };
    return { ok: true, correction: true, releaseLinks: activeLinks.length > 0 };
  }
  if (from === 'Used' || from === 'Reserved') {
    if (target === 'Available' && from === 'Used' && (can.inventory || can.production)) {
      return { ok: true, releaseLinks: activeLinks.length > 0 };
    }
    if (!can.inventory) return { ok: false, reason: 'Only the SMM or operations can release allocated media' };
    return { ok: true, releaseLinks: activeLinks.length > 0 };
  }
  if (!can.production) return { ok: false, reason: 'You cannot change this media asset' };
  return { ok: true };
};

// @desc    Tick / untick usage for one or many assets (all-or-nothing)
// @route   PATCH /api/shoot-calendar/media/bulk-status   body: { ids, status, reason }
// @access  Private
exports.bulkUpdateUsage = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const { status } = req.body;
    const reason = cleanText(req.body.reason, 500);
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).filter(isValidId);
    if (!MEDIA_USAGE_STATUSES.includes(status)) return sendError(res, 400, 'Invalid usage status');
    if (ids.length === 0) return sendError(res, 400, 'Select at least one asset');
    if (ids.length > 500) return sendError(res, 400, 'Update up to 500 assets at a time');

    const assets = await MediaAsset.find({ _id: { $in: ids } });
    if (assets.length === 0) return sendError(res, 404, 'Media assets not found');
    const resolve = await buildAssetPermissionResolver(access, assets);

    const plans = [];
    const blocked = [];
    assets.forEach((asset) => {
      if (asset.usageStatus === status) return;
      const plan = planUsageChange(asset, status, resolve(asset), reason);
      if (!plan.ok) blocked.push({ id: asset._id, name: asset.name, reason: plan.reason });
      else plans.push({ asset, plan });
    });
    if (blocked.length) {
      return sendError(
        res,
        blocked.every((item) => /only|cannot change/i.test(item.reason)) ? 403 : 409,
        blocked.length === 1
          ? `${blocked[0].name}: ${blocked[0].reason}`
          : `${blocked.length} selected assets cannot be changed. ${blocked[0].name}: ${blocked[0].reason}`,
        { blocked },
      );
    }
    if (plans.length === 0) return res.status(200).json({ success: true, updated: 0 });

    const now = new Date();
    await runInTransaction(async (session) => {
      const options = session ? { session } : {};
      for (const { asset, plan } of plans) {
        const from = asset.usageStatus;
        const linkedTasks = (asset.linkedTasks || []).map((link) => {
          const plain = link.toObject ? link.toObject() : { ...link };
          if (plan.releaseLinks && plain.state === 'Active') {
            plain.state = 'Released';
            plain.closedAt = now;
          }
          return plain;
        });
        const result = await MediaAsset.updateOne(
          { _id: asset._id, usageStatus: from },
          {
            $set: { usageStatus: status, linkedTasks, updatedBy: req.user._id },
            $push: {
              usageLog: {
                from,
                to: status,
                reason: reason || (plan.correction ? 'Authorised correction' : `Marked ${status}`),
                by: req.user._id,
                at: now,
              },
            },
          },
          options,
        );
        if (result.matchedCount === 0) {
          throw httpError(409, `"${asset.name}" was changed by someone else. Refresh and try again.`);
        }
      }
    });

    const byShoot = new Map();
    plans.forEach(({ asset, plan }) => {
      if (!asset.shoot) return;
      const key = String(asset.shoot);
      if (!byShoot.has(key)) byShoot.set(key, { client: asset.client, count: 0, correction: false });
      const entry = byShoot.get(key);
      entry.count += 1;
      entry.correction = entry.correction || Boolean(plan.correction);
    });
    await logShootActivity(
      [...byShoot.entries()].map(([shootId, entry]) => ({
        shoot: shootId,
        client: entry.client,
        type: entry.correction ? 'asset_corrected' : 'media_updated',
        actor: req.user._id,
        message: `${plural(entry.count, 'asset')} marked ${status}${entry.correction ? ' (authorised correction)' : ''}${reason ? ` - ${reason}` : ''}`,
      })),
    );

    const clients = [...new Set(plans.map(({ asset }) => String(asset.client)))];
    clients.forEach((client) => emitMediaEvent(req, { client }));
    res.status(200).json({ success: true, updated: plans.length });
  } catch (error) {
    handleError(res, error, 'Failed to update media usage');
  }
};

// @desc    Reserve media for a content calendar task
// @route   POST /api/shoot-calendar/media/reserve   body: { ids, taskId }
// @access  Private (SMM, managers)
exports.reserveMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).filter(isValidId);
    const { taskId } = req.body;
    if (ids.length === 0) return sendError(res, 400, 'Select at least one asset');
    if (!isValidId(taskId)) return sendError(res, 400, 'Choose a content task');

    const task = await SocialmediaTaskCalendor.findById(taskId)
      .select('taskTitle client contentType publishDate dueDate status')
      .lean();
    if (!task) return sendError(res, 404, 'Content task not found');
    if (PUBLISHED_TASK_STATUSES.includes(task.status)) {
      return sendError(res, 400, 'This content has already been published');
    }

    const assets = await MediaAsset.find({ _id: { $in: ids } });
    const resolve = await buildAssetPermissionResolver(access, assets);
    const blocked = [];
    const plans = [];
    assets.forEach((asset) => {
      const can = resolve(asset);
      const activeLinks = (asset.linkedTasks || []).filter((link) => link.state === 'Active');
      if (activeLinks.some((link) => String(link.task) === String(task._id))) return;
      if (!can.inventory) blocked.push({ id: asset._id, name: asset.name, reason: 'Only the SMM or operations can reserve media' });
      else if (task.client && String(asset.client) !== String(task.client)) {
        blocked.push({ id: asset._id, name: asset.name, reason: 'Belongs to a different client' });
      } else if (asset.usageStatus === 'Unusable') {
        blocked.push({ id: asset._id, name: asset.name, reason: 'Marked unusable' });
      } else if (asset.usageStatus === 'Used' && !asset.evergreen) {
        blocked.push({ id: asset._id, name: asset.name, reason: 'Already used - mark it evergreen to reuse it' });
      } else if (activeLinks.length && !asset.evergreen) {
        blocked.push({
          id: asset._id,
          name: asset.name,
          reason: `Already reserved for "${activeLinks[0].title || 'another task'}"`,
        });
      } else {
        plans.push(asset);
      }
    });
    if (blocked.length) {
      return sendError(
        res,
        409,
        blocked.length === 1
          ? `${blocked[0].name}: ${blocked[0].reason}`
          : `${blocked.length} selected assets cannot be reserved. ${blocked[0].name}: ${blocked[0].reason}`,
        { blocked },
      );
    }
    if (plans.length === 0) return res.status(200).json({ success: true, reserved: 0 });

    const now = new Date();
    const applied = [];
    try {
      await runInTransaction(async (session) => {
        const options = session ? { session } : {};
        applied.length = 0;
        for (const asset of plans) {
          const from = asset.usageStatus;
          const result = await MediaAsset.updateOne(
            {
              _id: asset._id,
              usageStatus: from,
              linkedTasks: { $not: { $elemMatch: { task: task._id, state: 'Active' } } },
            },
            {
              $set: { usageStatus: 'Reserved', updatedBy: req.user._id },
              $push: {
                linkedTasks: {
                  task: task._id,
                  title: task.taskTitle || '',
                  contentType: task.contentType || '',
                  publishDate: task.publishDate || task.dueDate || undefined,
                  state: 'Active',
                  linkedAt: now,
                  linkedBy: req.user._id,
                },
                usageLog: {
                  from,
                  to: 'Reserved',
                  reason: `Reserved for "${task.taskTitle || 'content task'}"`,
                  by: req.user._id,
                  at: now,
                },
              },
            },
            options,
          );
          if (result.matchedCount === 0) {
            throw httpError(409, `"${asset.name}" was reserved by someone else. Refresh and try again.`);
          }
          applied.push({ id: asset._id, from, session: Boolean(session) });
        }
      });
    } catch (err) {
      // Without transactions, undo the reservations that were already written.
      const written = applied.filter((item) => !item.session);
      for (const item of written) {
        await MediaAsset.updateOne(
          { _id: item.id, usageStatus: 'Reserved' },
          {
            $set: { usageStatus: item.from },
            $pull: { linkedTasks: { task: task._id, state: 'Active' } },
            $pop: { usageLog: 1 },
          },
        ).catch(() => {});
      }
      throw err;
    }

    const byShoot = new Map();
    plans.forEach((asset) => {
      if (!asset.shoot) return;
      const key = String(asset.shoot);
      if (!byShoot.has(key)) byShoot.set(key, { client: asset.client, count: 0 });
      byShoot.get(key).count += 1;
    });
    await logShootActivity(
      [...byShoot.entries()].map(([shootId, entry]) => ({
        shoot: shootId,
        client: entry.client,
        type: 'asset_reserved',
        actor: req.user._id,
        message: `${plural(entry.count, 'asset')} reserved for "${task.taskTitle || 'content task'}"`,
        meta: { task: task._id },
      })),
    );
    emitMediaEvent(req, { client: task.client || plans[0].client });
    res.status(200).json({ success: true, reserved: plans.length });
  } catch (error) {
    handleError(res, error, 'Failed to reserve media');
  }
};

// @desc    Release reservations (for one task, or every active reservation)
// @route   POST /api/shoot-calendar/media/release   body: { ids, taskId? }
// @access  Private (SMM, managers)
exports.releaseMedia = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).filter(isValidId);
    const taskId = isValidId(req.body.taskId) ? String(req.body.taskId) : null;
    if (ids.length === 0) return sendError(res, 400, 'Select at least one asset');

    const assets = await MediaAsset.find({ _id: { $in: ids } });
    const resolve = await buildAssetPermissionResolver(access, assets);
    const denied = assets.filter((asset) => !resolve(asset).inventory);
    if (denied.length) return sendError(res, 403, 'Only the SMM or operations can release media');

    const now = new Date();
    const released = [];
    await runInTransaction(async (session) => {
      const options = session ? { session } : {};
      released.length = 0;
      for (const asset of assets) {
        const linkedTasks = (asset.linkedTasks || []).map((link) => {
          const plain = link.toObject ? link.toObject() : { ...link };
          if (plain.state === 'Active' && (!taskId || String(plain.task) === taskId)) {
            plain.state = 'Released';
            plain.closedAt = now;
          }
          return plain;
        });
        const changedLinks = linkedTasks.filter((link, index) => link.state !== asset.linkedTasks[index].state).length;
        if (!changedLinks) continue;
        const next = statusAfterRelease({ ...asset.toObject(), linkedTasks });
        const update = { $set: { linkedTasks, usageStatus: next, updatedBy: req.user._id } };
        if (next !== asset.usageStatus) {
          update.$push = { usageLog: { from: asset.usageStatus, to: next, reason: 'Reservation released', by: req.user._id, at: now } };
        }
        const result = await MediaAsset.updateOne({ _id: asset._id, usageStatus: asset.usageStatus }, update, options);
        if (result.matchedCount === 0) {
          throw httpError(409, `"${asset.name}" was changed by someone else. Refresh and try again.`);
        }
        released.push(asset);
      }
    });

    const byShoot = new Map();
    released.forEach((asset) => {
      if (!asset.shoot) return;
      const key = String(asset.shoot);
      if (!byShoot.has(key)) byShoot.set(key, { client: asset.client, count: 0 });
      byShoot.get(key).count += 1;
    });
    await logShootActivity(
      [...byShoot.entries()].map(([shootId, entry]) => ({
        shoot: shootId,
        client: entry.client,
        type: 'asset_released',
        actor: req.user._id,
        message: `${plural(entry.count, 'reservation')} released`,
      })),
    );
    [...new Set(released.map((asset) => String(asset.client)))].forEach((client) => emitMediaEvent(req, { client }));
    res.status(200).json({ success: true, released: released.length });
  } catch (error) {
    handleError(res, error, 'Failed to release media');
  }
};

// @desc    Upcoming, unpublished content calendar tasks of a client (for reserving media)
// @route   GET /api/shoot-calendar/media/content-tasks?client=
// @access  Private
exports.listContentTasks = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const { client } = req.query;
    if (!isValidId(client)) return sendError(res, 400, 'Choose a client');
    const visible = await visibleClientIds(access);
    if (visible && !visible.has(String(client))) return sendError(res, 403, 'Not authorized to view this client');

    const since = new Date(Date.now() - 7 * 86400000);
    const tasks = await SocialmediaTaskCalendor.find({
      client,
      status: { $nin: DONE_TASK_STATUSES },
      $or: [{ publishDate: { $gte: since } }, { publishDate: null, dueDate: { $gte: since } }],
    })
      .select('taskTitle contentType publishDate dueDate status platforms commitment')
      .sort({ publishDate: 1, dueDate: 1 })
      .limit(150)
      .lean();

    const taskIds = tasks.map((task) => task._id);
    const linked = taskIds.length
      ? await MediaAsset.aggregate([
          { $match: { 'linkedTasks.task': { $in: taskIds } } },
          { $unwind: '$linkedTasks' },
          { $match: { 'linkedTasks.task': { $in: taskIds }, 'linkedTasks.state': 'Active' } },
          { $group: { _id: '$linkedTasks.task', count: { $sum: 1 } } },
        ])
      : [];
    const counts = new Map(linked.map((item) => [String(item._id), item.count]));

    res.status(200).json({
      success: true,
      data: tasks.map((task) => ({ ...task, linkedAssets: counts.get(String(task._id)) || 0 })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load content tasks');
  }
};

/* -------------------------------------------------------------------------- */
/* Client content availability dashboard                                      */
/* -------------------------------------------------------------------------- */

const pickDefined = (doc) => {
  const out = {};
  if (!doc) return out;
  Object.keys(SETTING_DEFAULTS).forEach((key) => {
    if (doc[key] !== undefined && doc[key] !== null) out[key] = doc[key];
  });
  return out;
};

const contentClass = (contentType) => {
  const text = String(contentType || '').toLowerCase();
  if (/reel|video/.test(text)) return 'reel';
  if (/story/.test(text)) return 'story';
  return 'photo';
};

const emptyBucket = () => ({ Available: 0, Reserved: 0, Used: 0, Unusable: 0 });

const pickClientSmm = (client) => {
  const people = (client.assignedTo || []).filter(Boolean);
  return (
    people.find((user) => isSmmUser(user)) ||
    people.find((user) => /social/i.test(`${user.role || ''} ${user.department || ''}`)) ||
    null
  );
};

const SEVERITY_RANK = { red: 0, amber: 1, info: 2 };
const HEALTH_RANK = { red: 0, amber: 1, green: 2, none: 3 };

// @desc    Content availability for every client (inventory health dashboard)
// @route   GET /api/shoot-calendar/inventory/summary?client=
// @access  Private
exports.getInventorySummary = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const visible = await visibleClientIds(access);
    const clientFilter = { status: { $ne: 'Inactive' }, isTemporary: { $ne: true } };
    if (visible) clientFilter._id = { $in: [...visible] };
    if (req.query.client) {
      if (!isValidId(req.query.client)) return sendError(res, 400, 'Invalid client');
      if (visible && !visible.has(String(req.query.client))) return sendError(res, 403, 'Not authorized');
      clientFilter._id = req.query.client;
    }

    const clients = await Client.find(clientFilter)
      .select('companyName color icon assignedTo reels posts story branch')
      .populate({ path: 'assignedTo', select: 'name role department profile', populate: { path: 'profile', select: 'profileImage' } })
      .lean();
    const clientIds = clients.map((client) => client._id);

    const today = todayKey();
    const horizonDays = 30;
    const horizonEnd = new Date(parseDateKey(addDaysToKey(today, horizonDays)).getTime() + 86399999);

    const [shoots, mediaGroups, tasks, settings] = await Promise.all([
      Shoot.find({ client: { $in: clientIds } })
        .select('client title schedule status clientConfirmation completionReport.submittedAt smm')
        .populate({ path: 'smm', select: 'name profile', populate: { path: 'profile', select: 'profileImage' } })
        .lean(),
      MediaAsset.aggregate([
        { $match: { client: { $in: clientIds } } },
        {
          $group: {
            _id: { client: '$client', type: '$assetType', status: '$usageStatus' },
            quantity: { $sum: '$quantity' },
          },
        },
      ]),
      SocialmediaTaskCalendor.find({
        client: { $in: clientIds },
        status: { $nin: DONE_TASK_STATUSES },
        publishDate: { $gte: parseDateKey(today), $lte: horizonEnd },
      })
        .select('client contentType publishDate')
        .lean(),
      ShootSetting.find({ $or: [{ scope: 'global' }, { scope: 'client', client: { $in: clientIds } }] }).lean(),
    ]);

    const taskIds = tasks.map((task) => task._id);
    const coveredTasks = taskIds.length
      ? new Set(
          (
            await MediaAsset.aggregate([
              { $match: { 'linkedTasks.task': { $in: taskIds } } },
              { $unwind: '$linkedTasks' },
              { $match: { 'linkedTasks.task': { $in: taskIds }, 'linkedTasks.state': 'Active' } },
              { $group: { _id: '$linkedTasks.task' } },
            ])
          ).map((item) => String(item._id)),
        )
      : new Set();

    const globalSetting = settings.find((item) => item.scope === 'global');
    const clientSettings = new Map(
      settings.filter((item) => item.scope === 'client').map((item) => [String(item.client), item]),
    );

    const media = new Map();
    mediaGroups.forEach(({ _id, quantity }) => {
      const key = String(_id.client);
      if (!media.has(key)) media.set(key, { reel: emptyBucket(), photo: emptyBucket(), story: emptyBucket(), raw: emptyBucket(), other: emptyBucket() });
      const cls = MEDIA_CLASS_BY_TYPE[_id.type] || 'other';
      media.get(key)[cls][_id.status] = (media.get(key)[cls][_id.status] || 0) + quantity;
    });

    const shootsByClient = new Map();
    shoots.forEach((shoot) => {
      const key = String(shoot.client);
      if (!shootsByClient.has(key)) shootsByClient.set(key, []);
      shootsByClient.get(key).push({ ...shoot, status: canonicalStatus(shoot.status), day: dateKey(shoot.schedule?.shootDate) });
    });

    const tasksByClient = new Map();
    tasks.forEach((task) => {
      const key = String(task.client);
      if (!tasksByClient.has(key)) tasksByClient.set(key, []);
      tasksByClient.get(key).push(task);
    });

    const nowMs = Date.now();
    const rows = clients.map((client) => {
      const key = String(client._id);
      const setting = { ...SETTING_DEFAULTS, ...pickDefined(globalSetting), ...pickDefined(clientSettings.get(key)) };
      const buckets = media.get(key) || { reel: emptyBucket(), photo: emptyBucket(), story: emptyBucket(), raw: emptyBucket(), other: emptyBucket() };
      const withTotals = (bucket) => ({
        ...bucket,
        usable: bucket.Available + bucket.Reserved + bucket.Used,
        captured: bucket.Available + bucket.Reserved + bucket.Used + bucket.Unusable,
      });
      const reels = withTotals(buckets.reel);
      const photos = withTotals(buckets.photo);

      const commitment = { reels: client.reels || 0, posts: client.posts || 0, stories: client.story || 0 };
      const upcoming = { reel: 0, photo: 0, story: 0, uncoveredReel: 0, uncoveredPhoto: 0, total: 0 };
      (tasksByClient.get(key) || []).forEach((task) => {
        const cls = contentClass(task.contentType);
        upcoming[cls] += 1;
        upcoming.total += 1;
        if (!coveredTasks.has(String(task._id))) {
          if (cls === 'reel') upcoming.uncoveredReel += 1;
          if (cls === 'photo') upcoming.uncoveredPhoto += 1;
        }
      });

      const dailyNeedReels = Math.max(commitment.reels / 30, upcoming.reel / horizonDays);
      const dailyNeedPhotos = Math.max(commitment.posts / 30, upcoming.photo / horizonDays);
      const coverageReels = dailyNeedReels > 0 ? reels.Available / dailyNeedReels : null;
      const coveragePhotos = dailyNeedPhotos > 0 ? photos.Available / dailyNeedPhotos : null;
      const coverages = [coverageReels, coveragePhotos].filter((value) => value !== null);
      const coverageDays = coverages.length ? Math.min(...coverages) : null;
      const shortfall = {
        reels: Math.max(0, upcoming.uncoveredReel - reels.Available),
        photos: Math.max(0, upcoming.uncoveredPhoto - photos.Available),
      };

      const clientShoots = (shootsByClient.get(key) || []).sort((a, b) => (a.day < b.day ? -1 : 1));
      const nextShoot = clientShoots.find((shoot) => shoot.day >= today && UPCOMING_SHOOT_STATUSES.includes(shoot.status)) || null;
      const lastShoot = [...clientShoots]
        .reverse()
        .find((shoot) => shoot.day < today && !['Cancelled', 'Postponed'].includes(shoot.status)) || null;
      const overdue = clientShoots.filter((shoot) => {
        if (!['Planning', 'Confirmed', 'Ready to Shoot', 'In Progress'].includes(shoot.status)) return false;
        if (shoot.completionReport?.submittedAt) return false;
        const date = parseDateKey(shoot.day);
        return date && date.getTime() + 86400000 + setting.handoverSlaHours * 3600000 < nowMs;
      });

      const hasNeed = dailyNeedReels > 0 || dailyNeedPhotos > 0;
      const belowFloor =
        (setting.minReels > 0 && reels.Available < setting.minReels) ||
        (setting.minPhotos > 0 && photos.Available < setting.minPhotos);
      let health = 'none';
      if (hasNeed || belowFloor) {
        if (belowFloor || shortfall.reels > 0 || shortfall.photos > 0 || (coverageDays !== null && coverageDays <= setting.leadTimeDays)) {
          health = 'red';
        } else if (coverageDays !== null && coverageDays <= setting.leadTimeDays + setting.bufferDays) {
          health = 'amber';
        } else {
          health = 'green';
        }
      }

      const coverageUntil = coverageDays !== null ? addDaysToKey(today, Math.floor(coverageDays)) : null;
      const recommendedShootBy =
        coverageDays !== null ? addDaysToKey(today, Math.max(0, Math.floor(coverageDays - setting.leadTimeDays))) : null;
      // A confirmed shoot that lands before the content runs out softens a red status.
      const mitigatedByShoot =
        health === 'red' &&
        nextShoot &&
        nextShoot.clientConfirmation?.status === 'Confirmed' &&
        coverageUntil &&
        nextShoot.day <= coverageUntil &&
        shortfall.reels === 0 &&
        shortfall.photos === 0;
      if (mitigatedByShoot) health = 'amber';

      const recommendations = [];
      const add = (severity, type, message) => recommendations.push({ severity, type, message });
      if (dailyNeedReels > 0 || setting.minReels > 0) {
        if (reels.Available === 0) add('red', 'no_reels', 'No available reel concepts left');
        else if (shortfall.reels > 0) add('red', 'reel_shortfall', `Upcoming calendar needs ${plural(shortfall.reels, 'more reel')}`);
        else if (reels.Available <= 2) add('amber', 'low_reels', `Only ${plural(reels.Available, 'available reel concept')} left`);
      }
      if (dailyNeedPhotos > 0 || setting.minPhotos > 0) {
        if (photos.usable === 0) add('red', 'no_photos', 'No usable photographs available');
        else if (photos.Available === 0) add('red', 'no_available_photos', 'All usable photographs are already allocated');
        else if (shortfall.photos > 0) add('red', 'photo_shortfall', `Upcoming calendar needs ${plural(shortfall.photos, 'more photo')}`);
      }
      if (overdue.length) {
        add('red', 'handover_overdue', `Media handover overdue for the ${formatDateKey(overdue[0].day)} shoot`);
      }
      if (nextShoot && nextShoot.clientConfirmation?.status !== 'Confirmed') {
        add('amber', 'confirmation_pending', `Client confirmation pending for the ${formatDateKey(nextShoot.day)} shoot`);
      }
      if ((health === 'red' || health === 'amber') && !nextShoot) {
        add(
          health,
          'schedule_shoot',
          !recommendedShootBy || recommendedShootBy <= today
            ? 'Schedule a shoot now'
            : `Schedule the next shoot by ${formatDateKey(recommendedShootBy)}`,
        );
      }
      if (nextShoot && coverageUntil && nextShoot.day > coverageUntil && hasNeed) {
        add('amber', 'shoot_too_late', `Content runs out on ${formatDateKey(coverageUntil)}, before the next shoot`);
      }
      recommendations.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

      const smmUser = pickClientSmm(client) || nextShoot?.smm || lastShoot?.smm || null;
      const nextAction =
        recommendations[0]?.message ||
        (health === 'green' ? 'Inventory healthy' : health === 'none' ? 'No content commitment' : 'Keep an eye on usage');

      return {
        client: { _id: client._id, companyName: client.companyName, color: client.color, icon: client.icon, branch: client.branch },
        smm: smmUser ? { _id: smmUser._id, name: smmUser.name, profile: smmUser.profile } : null,
        lastShoot: lastShoot ? { _id: lastShoot._id, date: lastShoot.day, status: lastShoot.status, title: lastShoot.title } : null,
        nextShoot: nextShoot
          ? {
              _id: nextShoot._id,
              date: nextShoot.day,
              status: nextShoot.status,
              title: nextShoot.title,
              confirmation: nextShoot.clientConfirmation?.status || 'Pending',
            }
          : null,
        reels,
        photos,
        stories: withTotals(buckets.story),
        raw: withTotals(buckets.raw),
        commitment,
        upcoming,
        shortfall,
        coverage: {
          days: coverageDays === null ? null : Math.round(coverageDays * 10) / 10,
          until: coverageUntil,
          reelsDays: coverageReels === null ? null : Math.round(coverageReels * 10) / 10,
          photosDays: coveragePhotos === null ? null : Math.round(coveragePhotos * 10) / 10,
        },
        recommendedShootBy,
        health,
        mitigatedByShoot: Boolean(mitigatedByShoot),
        overdueHandover: overdue.length,
        recommendations,
        nextAction,
        settings: {
          leadTimeDays: setting.leadTimeDays,
          bufferDays: setting.bufferDays,
          minReels: setting.minReels,
          minPhotos: setting.minPhotos,
          custom: clientSettings.has(key),
        },
      };
    });

    rows.sort(
      (a, b) =>
        HEALTH_RANK[a.health] - HEALTH_RANK[b.health] ||
        (a.coverage.days ?? Infinity) - (b.coverage.days ?? Infinity) ||
        a.client.companyName.localeCompare(b.client.companyName),
    );

    const totals = rows.reduce(
      (acc, row) => {
        acc[row.health] += 1;
        acc.availableReels += row.reels.Available;
        acc.availablePhotos += row.photos.Available;
        acc.reservedReels += row.reels.Reserved;
        acc.reservedPhotos += row.photos.Reserved;
        acc.alerts += row.recommendations.filter((item) => item.severity === 'red').length;
        return acc;
      },
      { red: 0, amber: 0, green: 0, none: 0, availableReels: 0, availablePhotos: 0, reservedReels: 0, reservedPhotos: 0, alerts: 0 },
    );

    res.status(200).json({
      success: true,
      data: rows,
      meta: {
        today,
        horizonDays,
        totals,
        settings: { ...SETTING_DEFAULTS, ...pickDefined(globalSetting) },
        canEditSettings: access.manager || access.updateAll,
        canEditGlobal: access.management,
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load inventory summary');
  }
};

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

const SETTING_BOUNDS = {
  travelBufferMinutes: [0, 480],
  leadTimeDays: [0, 120],
  bufferDays: [0, 180],
  minReels: [0, 1000],
  minPhotos: [0, 5000],
  handoverSlaHours: [1, 720],
};
const CLIENT_SETTING_KEYS = ['leadTimeDays', 'bufferDays', 'minReels', 'minPhotos'];

// @desc    Shoot calendar settings (global defaults and per-client thresholds)
// @route   GET /api/shoot-calendar/settings?client=
// @access  Private
exports.getSettings = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    if (!access.readAll && !access.create) return sendError(res, 403, 'Not authorized');
    const globalDoc = await ShootSetting.findOne({ scope: 'global' }).lean();
    let clientDoc = null;
    if (isValidId(req.query.client)) {
      clientDoc = await ShootSetting.findOne({ scope: 'client', client: req.query.client }).lean();
    }
    res.status(200).json({
      success: true,
      data: {
        defaults: SETTING_DEFAULTS,
        global: { ...SETTING_DEFAULTS, ...pickDefined(globalDoc) },
        client: clientDoc ? pickDefined(clientDoc) : null,
        effective: { ...SETTING_DEFAULTS, ...pickDefined(globalDoc), ...pickDefined(clientDoc) },
        canEditGlobal: access.management,
        canEditClient: access.manager || access.updateAll,
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load settings');
  }
};

// @desc    Update global defaults or a client's thresholds ('' / null resets a client value)
// @route   PUT /api/shoot-calendar/settings   body: { scope, client?, ...values }
// @access  Private (operations for global, SMM / operations for clients)
exports.updateSettings = async (req, res) => {
  try {
    const access = getShootAccess(req.user);
    const scope = req.body.scope === 'client' ? 'client' : 'global';
    if (scope === 'global' && !access.management) {
      return sendError(res, 403, 'Only operations can change the agency defaults');
    }
    if (scope === 'client' && !(access.manager || access.updateAll)) {
      return sendError(res, 403, 'Not authorized to change client thresholds');
    }
    let clientId = null;
    if (scope === 'client') {
      if (!isValidId(req.body.client)) return sendError(res, 400, 'Choose a client');
      const exists = await Client.exists({ _id: req.body.client });
      if (!exists) return sendError(res, 404, 'Client not found');
      clientId = req.body.client;
    }

    const keys = scope === 'client' ? CLIENT_SETTING_KEYS : Object.keys(SETTING_BOUNDS);
    const $set = { updatedBy: req.user._id };
    const $unset = {};
    const errors = [];
    keys.forEach((key) => {
      if (req.body[key] === undefined) return;
      if (req.body[key] === '' || req.body[key] === null) {
        if (scope === 'client') $unset[key] = 1;
        return;
      }
      const value = Number(req.body[key]);
      const [min, max] = SETTING_BOUNDS[key];
      if (!Number.isFinite(value) || value < min || value > max) errors.push(`${key} must be between ${min} and ${max}`);
      else $set[key] = Math.round(value * 10) / 10;
    });
    if (errors.length) return sendError(res, 400, errors[0], { errors });

    const update = { $set };
    if (Object.keys($unset).length) update.$unset = $unset;
    const doc = await ShootSetting.findOneAndUpdate({ scope, client: clientId }, update, {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
      setDefaultsOnInsert: true,
    }).lean();

    const io = req.app.get('io');
    if (io) io.emit('media_updated', { settings: true, client: clientId });
    res.status(200).json({ success: true, data: pickDefined(doc) });
  } catch (error) {
    handleError(res, error, 'Failed to save settings');
  }
};
