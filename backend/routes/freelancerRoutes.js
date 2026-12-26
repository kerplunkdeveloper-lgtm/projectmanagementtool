const express = require('express');
const Freelancer = require('../models/Freelancer');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
const canRead = authorize('admin', 'operationmanager', 'team', 'humanresource');
const canWrite = authorize('admin', 'operationmanager');

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join(', ');
      return res.status(400).json({ success: false, message });
    }
    if (err.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Freelancer not found' });
    }
    console.error('[freelancers]', err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const notFound = (res) => res.status(404).json({ success: false, message: 'Freelancer not found' });

router.get('/', protect, canRead, handle(async (req, res) => {
  const data = await Freelancer.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, data });
}));

router.post('/', protect, canWrite, handle(async (req, res) => {
  const { name, phone, department } = req.body;
  const data = await Freelancer.create({ name, phone, department, createdBy: req.user._id });
  res.status(201).json({ success: true, data });
}));

router.put('/:id', protect, canWrite, handle(async (req, res) => {
  const doc = await Freelancer.findById(req.params.id);
  if (!doc) return notFound(res);
  doc.name = req.body.name;
  doc.phone = req.body.phone;
  doc.department = req.body.department;
  await doc.save();
  res.json({ success: true, data: doc });
}));

router.delete('/:id', protect, canWrite, handle(async (req, res) => {
  const doc = await Freelancer.findByIdAndDelete(req.params.id);
  if (!doc) return notFound(res);
  res.json({ success: true });
}));

module.exports = router;
