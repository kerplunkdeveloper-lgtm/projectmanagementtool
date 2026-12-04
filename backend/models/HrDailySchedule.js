const mongoose = require('mongoose');
const SmDailySchedule = require('./SmDailySchedule');

// HR daily checklist uses the exact same document shape as the Social Media daily schedule
// (slots + subtasks, timing status, end-of-day submission), stored in its own collection.
const hrDailyScheduleSchema = SmDailySchedule.schema.clone();
hrDailyScheduleSchema.path('totalSlotsCount').default(8);
hrDailyScheduleSchema.path('userDepartment').default('HR');

module.exports =
  mongoose.models.HrDailySchedule || mongoose.model('HrDailySchedule', hrDailyScheduleSchema);
