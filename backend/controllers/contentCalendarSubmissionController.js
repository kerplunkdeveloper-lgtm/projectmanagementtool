const Client = require('../models/Client');
const SocialmediaTaskCalendor = require('../models/SocialmediaTaskCalendor');
const ContentCalendarSubmission = require('../models/ContentCalendarSubmission');

const { PENDING_REASONS } = ContentCalendarSubmission;
const BRANCHES = ['Pondicherry', 'Chennai'];
const DONE_STATUSES = new Set(['completed', 'live', 'published', 'published live']);
const BUCKETS = ['posts', 'reels', 'stories'];
const COMPENSATION_SOURCE = {
  'Compensated with extra Posts': 'posts',
  'Compensated with extra Reels': 'reels',
  'Compensated with extra Stories': 'stories',
};

// Month boundaries are computed in IST so a task on the 1st/last day lands in the same
// month the Content Calendar (browser, IST) shows it in, whatever the server timezone is.
const IST_OFFSET_MS = 330 * 60 * 1000;
const istMonthRange = (year, month) => ({
  start: new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS),
  end: new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1),
});
const istYearMonth = (date) => {
  const d = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
};

const canManage = (user) => {
  const role = (user?.role || '').toLowerCase().replace(/[\s_]/g, '');
  return role === 'admin' || role === 'operationmanager';
};

const normBranch = (b) => {
  const found = BRANCHES.find((x) => x.toLowerCase() === (b || '').trim().toLowerCase());
  return found || 'Pondicherry';
};

const parseYearMonth = (src) => {
  const year = parseInt(src.year, 10);
  const month = parseInt(src.month, 10);
  if (!year || year < 2000 || year > 2100 || !month || month < 1 || month > 12) return null;
  return { year, month };
};

const bucketOf = (contentType) => {
  const t = (contentType || '').trim().toLowerCase();
  if (t === 'others task' || t === 'other') return null;
  if (t === 'reel' || t === 'reels' || t === 'youtube') return 'reels';
  if (t === 'story' || t === 'stories') return 'stories';
  return 'posts';
};

/**
 * Live committed vs delivered numbers per client for a month + branch.
 * Mirrors the Content Calendar's commitment cards (smCommitmentUtils).
 */
const computeMonthRows = async (year, month, branch) => {
  const { start, end } = istMonthRange(year, month);
  const branchLower = branch.toLowerCase();

  const allClients = await Client.find({})
    .select('companyName branch status isTemporary onboardingDate posts reels story color')
    .lean();

  const inBranch = (c) => ((c.branch || '').trim().toLowerCase() || 'pondicherry') === branchLower;
  const clients = allClients.filter(
    (c) =>
      (c.status || 'Active').toLowerCase() !== 'inactive' &&
      !c.isTemporary &&
      inBranch(c) &&
      !(c.onboardingDate && new Date(c.onboardingDate).getTime() > end.getTime())
  );

  const allClientIds = new Set(allClients.map((c) => String(c._id)));
  const byId = new Map();
  const byName = new Map();
  const rows = clients.map((c) => {
    const row = {
      client: c._id,
      clientName: c.companyName,
      color: c.color || '#6366f1',
      posts: { committed: Number(c.posts) || 0, delivered: 0, inHand: 0 },
      reels: { committed: Number(c.reels) || 0, delivered: 0, inHand: 0 },
      stories: { committed: Number(c.story) || 0, delivered: 0, inHand: 0 },
    };
    byId.set(String(c._id), row);
    if (c.companyName) byName.set(c.companyName.trim().toLowerCase(), row);
    return row;
  });

  const tasks = await SocialmediaTaskCalendor.find({
    commitment: true,
    $or: [
      { publishDate: { $gte: start, $lte: end } },
      { publishDate: null, dueDate: { $gte: start, $lte: end } },
    ],
  })
    .select('client clientName contentType status publishDate dueDate createdAt')
    .lean();

  tasks.forEach((t) => {
    const date = t.publishDate || t.dueDate || t.createdAt;
    if (date) {
      const ym = istYearMonth(date);
      if (ym.year !== year || ym.month !== month) return;
    }
    // Match by client id; fall back to name only when the task has no valid client id,
    // so a same-named client in the other branch is never counted here.
    const hasKnownId = t.client && allClientIds.has(String(t.client));
    const row = hasKnownId
      ? byId.get(String(t.client))
      : byName.get((t.clientName || '').trim().toLowerCase());
    if (!row) return;
    const bucket = bucketOf(t.contentType);
    if (!bucket) return;
    if (DONE_STATUSES.has((t.status || '').trim().toLowerCase())) row[bucket].delivered += 1;
    else row[bucket].inHand += 1;
  });

  rows.forEach((row) => {
    BUCKETS.forEach((b) => {
      const x = row[b];
      x.pending = Math.max(0, x.committed - x.delivered);
      x.extra = Math.max(0, x.delivered - x.committed);
    });
  });

  return rows
    .filter((r) => BUCKETS.some((b) => r[b].committed > 0 || r[b].delivered > 0 || r[b].inHand > 0))
    .sort((a, b) => a.clientName.localeCompare(b.clientName));
};

const computeTotals = (rows) => {
  const empty = () => ({ committed: 0, delivered: 0, pending: 0, extra: 0, compensated: 0, netPending: 0 });
  const totals = { posts: empty(), reels: empty(), stories: empty(), overall: empty() };
  rows.forEach((r) => {
    BUCKETS.forEach((b) => {
      const x = r[b];
      const comp = Math.min(x.pending, Number(x.compensated) || 0);
      ['committed', 'delivered', 'pending', 'extra'].forEach((k) => {
        totals[b][k] += x[k] || 0;
        totals.overall[k] += x[k] || 0;
      });
      totals[b].compensated += comp;
      totals.overall.compensated += comp;
    });
  });
  // Totals: pending = committed − delivered (one client's extra offsets another's shortfall)
  Object.values(totals).forEach((t) => {
    t.pending = Math.max(0, t.committed - t.delivered);
    t.extra = Math.max(0, t.delivered - t.committed);
    t.compensated = Math.min(t.compensated, t.pending);
    t.netPending = t.pending - t.compensated;
  });
  return totals;
};

// GET /status?year&month&branch — any logged-in user (calendar "Closed" badge)
exports.getStatus = async (req, res) => {
  try {
    const ym = parseYearMonth(req.query);
    if (!ym) return res.status(400).json({ success: false, message: 'Valid year and month are required' });
    const branch = normBranch(req.query.branch);
    const doc = await ContentCalendarSubmission.findOne({ ...ym, branch })
      .select('status submittedByName submittedAt reopenedByName reopenedAt draftSavedByName draftSavedAt')
      .lean();
    res.json({ success: true, data: doc || null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /preview?year&month&branch — live numbers + the saved submission (if any)
exports.getPreview = async (req, res) => {
  try {
    const ym = parseYearMonth(req.query);
    if (!ym) return res.status(400).json({ success: false, message: 'Valid year and month are required' });
    const branch = normBranch(req.query.branch);
    const [rows, submission] = await Promise.all([
      computeMonthRows(ym.year, ym.month, branch),
      ContentCalendarSubmission.findOne({ ...ym, branch }).lean(),
    ]);
    res.json({
      success: true,
      data: { ...ym, branch, rows, totals: computeTotals(rows), submission, reasons: PENDING_REASONS },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const applyInputsToRows = (rows, clientsInput) => {
  const inputByKey = new Map();
  (Array.isArray(clientsInput) ? clientsInput : []).forEach((c) => {
    if (c?.client) inputByKey.set(String(c.client), c);
    if (c?.clientName) inputByKey.set(`name:${String(c.clientName).trim().toLowerCase()}`, c);
  });

  const missing = [];
  rows.forEach((row) => {
    const input =
      inputByKey.get(String(row.client)) || inputByKey.get(`name:${row.clientName.trim().toLowerCase()}`) || {};
    row.remarks = String(input.remarks || '').slice(0, 1000);
    BUCKETS.forEach((b) => {
      const x = row[b];
      const given = input[b] || {};
      x.reason = '';
      x.compensated = 0;
      x.note = '';
      if (x.pending > 0) {
        // A type can't be compensated by extra of the same type
        const reason =
          PENDING_REASONS.includes(given.reason) && COMPENSATION_SOURCE[given.reason] !== b ? given.reason : '';
        if (!reason) missing.push(`${row.clientName} – ${b}`);
        x.reason = reason;
        x.note = String(given.note || '').slice(0, 1000);
        if (COMPENSATION_SOURCE[reason]) {
          const n = parseInt(given.compensated, 10);
          x.compensated = Math.max(0, Math.min(x.pending, Number.isNaN(n) ? x.pending : n));
        }
      }
    });
  });
  return missing;
};

// POST /draft — save partial pending reasons, notes & remarks without closing the month
exports.saveDraft = async (req, res) => {
  try {
    const ym = parseYearMonth(req.body);
    if (!ym) return res.status(400).json({ success: false, message: 'Valid year and month are required' });
    const branch = normBranch(req.body.branch);

    const existing = await ContentCalendarSubmission.findOne({ ...ym, branch });
    if (existing && existing.status === 'Closed') {
      return res.status(409).json({ success: false, message: 'This month is already submitted and closed. Reopen it to edit.' });
    }

    const rows = await computeMonthRows(ym.year, ym.month, branch);
    applyInputsToRows(rows, req.body.clients);

    const payload = {
      ...ym,
      branch,
      status: existing?.status === 'Reopened' ? 'Reopened' : 'Draft',
      clients: rows,
      totals: computeTotals(rows),
      overallRemarks: String(req.body.overallRemarks || '').slice(0, 2000),
      draftSavedBy: req.user._id,
      draftSavedByName: req.user.name || '',
      draftSavedAt: new Date(),
    };

    const doc = existing
      ? await Object.assign(existing, payload).save()
      : await ContentCalendarSubmission.create(payload);

    res.status(existing ? 200 : 201).json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /submit — { year, month, branch, clients: [{ client, clientName, posts:{reason,compensated,note}, ..., remarks }], overallRemarks }
exports.submitMonth = async (req, res) => {
  try {
    const ym = parseYearMonth(req.body);
    if (!ym) return res.status(400).json({ success: false, message: 'Valid year and month are required' });
    const branch = normBranch(req.body.branch);

    const existing = await ContentCalendarSubmission.findOne({ ...ym, branch });
    if (existing && existing.status === 'Closed') {
      return res.status(409).json({ success: false, message: 'This month is already submitted and closed. Reopen it to submit again.' });
    }

    // Numbers always come from the server; only reasons / notes come from the request
    const rows = await computeMonthRows(ym.year, ym.month, branch);
    const missing = applyInputsToRows(rows, req.body.clients);

    if (missing.length) {
      return res.status(400).json({
        success: false,
        message: `Pending reason is required for: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`,
        missing,
      });
    }

    const payload = {
      ...ym,
      branch,
      status: 'Closed',
      clients: rows,
      totals: computeTotals(rows),
      overallRemarks: String(req.body.overallRemarks || '').slice(0, 2000),
      submittedBy: req.user._id,
      submittedByName: req.user.name || '',
      submittedAt: new Date(),
    };

    const doc = existing
      ? await Object.assign(existing, payload).save()
      : await ContentCalendarSubmission.create(payload);

    res.status(existing ? 200 : 201).json({ success: true, data: doc });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'This month was just submitted by someone else. Refresh and try again.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /reopen — { year, month, branch, reason }
exports.reopenMonth = async (req, res) => {
  try {
    const ym = parseYearMonth(req.body);
    if (!ym) return res.status(400).json({ success: false, message: 'Valid year and month are required' });
    const branch = normBranch(req.body.branch);
    const doc = await ContentCalendarSubmission.findOne({ ...ym, branch });
    if (!doc) return res.status(404).json({ success: false, message: 'No submission found for this month' });
    doc.status = 'Reopened';
    doc.reopenedBy = req.user._id;
    doc.reopenedByName = req.user.name || '';
    doc.reopenedAt = new Date();
    doc.reopenReason = String(req.body.reason || '').slice(0, 1000);
    await doc.save();
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /report?year&branch — month-wise report for a year
exports.getYearReport = async (req, res) => {
  try {
    const year = parseInt(req.query.year, 10);
    if (!year) return res.status(400).json({ success: false, message: 'Valid year is required' });
    const branch = normBranch(req.query.branch);
    const docs = await ContentCalendarSubmission.find({ year, branch }).sort({ month: 1 }).lean();
    // Current assignees per client, used for team performance attribution
    const clientIds = [...new Set(docs.flatMap((d) => (d.clients || []).map((c) => c.client && String(c.client)).filter(Boolean)))];
    const assigned = clientIds.length
      ? await Client.find({ _id: { $in: clientIds } }).select('assignedTo').populate('assignedTo', 'name role').lean()
      : [];
    const owners = {};
    assigned.forEach((c) => {
      owners[String(c._id)] = (c.assignedTo || []).map((u) => ({ _id: String(u._id), name: u.name, role: u.role }));
    });
    res.json({ success: true, data: { year, branch, submissions: docs, reasons: PENDING_REASONS, owners } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.requireManager = (req, res, next) => {
  if (!canManage(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Admin and Operation Manager can access this' });
  }
  next();
};
