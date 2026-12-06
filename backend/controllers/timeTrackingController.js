const TimeEntry = require('../models/TimeEntry');
const Task = require('../models/Task');
const { loadAuthorizedTask } = require('./taskController');
const { isValidObjectId, sanitizeString, AppError } = require('../utils/validators');
const { logActivity } = require('../utils/activityAndNotify');
const { getIO } = require('../sockets/socketHandler');

async function recalculateTaskTime(taskId) {
  const agg = await TimeEntry.aggregate([
    { $match: { task: taskId, isRunning: false } },
    { $group: { _id: null, total: { $sum: '$durationSeconds' } } },
  ]);
  const totalSeconds = agg[0]?.total || 0;
  await Task.findByIdAndUpdate(taskId, { totalTimeSeconds: totalSeconds });
  return totalSeconds;
}

/**
 * GET /api/time-entries/active
 */
async function getActiveTimer(req, res) {
  const activeEntry = await TimeEntry.findOne({
    user: req.user._id,
    isRunning: true,
  })
    .populate('task', 'title taskKey project')
    .populate('project', 'name key color');

  res.json({ success: true, activeEntry });
}

/**
 * GET /api/time-entries/summary
 * Workspace time summary for current user and tasks
 */
async function getTimeSummary(req, res) {
  const filter = {
    workspace: req.workspace._id,
    user: req.user._id,
    isRunning: false,
  };
  if (req.query.taskId && isValidObjectId(req.query.taskId)) {
    filter.task = req.query.taskId;
  }

  const entries = await TimeEntry.find(filter)
    .populate('task', 'title taskKey status')
    .populate('project', 'name key color')
    .sort({ startTime: -1 })
    .limit(50);

  const totalSeconds = entries.reduce((sum, e) => sum + (e.durationSeconds || 0), 0);

  res.json({
    success: true,
    totalSeconds,
    entries,
  });
}

/**
 * POST /api/time-entries/start
 */
async function startTimer(req, res) {
  const { taskId, description = '' } = req.body;
  const { task, project } = await loadAuthorizedTask(taskId, req.user._id);

  // Prevent invalid overlapping timers for the same user
  const existingRunning = await TimeEntry.findOne({
    user: req.user._id,
    isRunning: true,
  }).populate('task', 'taskKey title');

  if (existingRunning) {
    throw new AppError(
      `You already have a running timer on ${existingRunning.task?.taskKey || 'another task'}. Stop it before starting a new timer.`,
      409
    );
  }

  const entry = await TimeEntry.create({
    workspace: task.workspace,
    project: project._id,
    task: task._id,
    user: req.user._id,
    description: sanitizeString(description, 200),
    startTime: new Date(),
    isRunning: true,
  });

  const populated = await TimeEntry.findById(entry._id)
    .populate('task', 'title taskKey project')
    .populate('project', 'name key color')
    .populate('user', 'name email avatar avatarColor');

  const io = getIO();
  if (io) {
    io.to(`user:${req.user._id}`).emit('timer:updated', populated);
  }

  res.status(201).json({ success: true, entry: populated });
}

/**
 * POST /api/time-entries/:entryId/stop
 */
async function stopTimer(req, res) {
  if (!isValidObjectId(req.params.entryId)) {
    throw new AppError('Invalid time entry ID', 400);
  }

  const entry = await TimeEntry.findOne({
    _id: req.params.entryId,
    user: req.user._id,
  });
  if (!entry) {
    throw new AppError('Time entry not found', 404);
  }
  if (!entry.isRunning) {
    throw new AppError('Timer is already stopped', 400);
  }

  const endTime = new Date();
  const durationSeconds = Math.max(
    1,
    Math.round((endTime.getTime() - entry.startTime.getTime()) / 1000)
  );

  entry.endTime = endTime;
  entry.durationSeconds = durationSeconds;
  entry.isRunning = false;
  if (req.body?.description !== undefined) {
    entry.description = sanitizeString(req.body.description, 200);
  }
  await entry.save();

  const totalTimeSeconds = await recalculateTaskTime(entry.task);
  const task = await Task.findById(entry.task).select('taskKey title project');

  await logActivity({
    workspaceId: entry.workspace,
    projectId: entry.project,
    taskId: entry.task,
    actorId: req.user._id,
    action: 'time_logged',
    description: `${req.user.name} logged ${Math.max(1, Math.round(durationSeconds / 60))}m on ${task?.taskKey || 'task'}`,
  });

  const populated = await TimeEntry.findById(entry._id)
    .populate('task', 'title taskKey project')
    .populate('project', 'name key color')
    .populate('user', 'name email avatar avatarColor');

  const io = getIO();
  if (io) {
    io.to(`user:${req.user._id}`).emit('timer:updated', null);
    io.to(`project:${entry.project}`).emit('task:timeUpdated', {
      taskId: String(entry.task),
      totalTimeSeconds,
    });
  }

  res.json({ success: true, entry: populated, totalTimeSeconds });
}

/**
 * DELETE /api/time-entries/:entryId
 */
async function deleteTimeEntry(req, res) {
  if (!isValidObjectId(req.params.entryId)) {
    throw new AppError('Invalid time entry ID', 400);
  }
  const entry = await TimeEntry.findOne({
    _id: req.params.entryId,
    user: req.user._id,
  });
  if (!entry) {
    throw new AppError('Time entry not found', 404);
  }

  const taskId = entry.task;
  await TimeEntry.deleteOne({ _id: entry._id });
  const totalTimeSeconds = await recalculateTaskTime(taskId);

  res.json({ success: true, message: 'Time entry deleted', totalTimeSeconds });
}

module.exports = {
  getActiveTimer,
  getTimeSummary,
  startTimer,
  stopTimer,
  deleteTimeEntry,
};
