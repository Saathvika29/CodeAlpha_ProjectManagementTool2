const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIO } = require('../sockets/socketHandler');

const PREF_BY_TYPE = {
  task_assigned: 'taskAssigned',
  project_invited: 'projectInvite',
  workspace_invited: 'projectInvite',
  comment_added: 'newComment',
  status_changed: 'statusChanged',
  deadline_approaching: 'deadlineApproaching',
  task_completed: 'taskCompleted',
};

/**
 * Record an activity log entry and emit it to workspace/project rooms.
 */
async function logActivity({
  workspaceId,
  projectId = null,
  taskId = null,
  actorId,
  action,
  description,
  metadata = {},
}) {
  const activity = await Activity.create({
    workspace: workspaceId,
    project: projectId,
    task: taskId,
    actor: actorId,
    action,
    description,
    metadata,
  });

  const populated = await Activity.findById(activity._id)
    .populate('actor', 'name email avatar avatarColor jobTitle')
    .populate('project', 'name key color')
    .populate('task', 'title taskKey');

  const io = getIO();
  if (io) {
    io.to(`workspace:${workspaceId}`).emit('activity:new', populated);
    if (projectId) {
      io.to(`project:${projectId}`).emit('activity:new', populated);
    }
  }

  return populated;
}

/**
 * Create notifications for one or more recipients (excluding actor) respecting preferences,
 * and emit real-time socket notifications.
 */
async function createNotifications({
  recipientIds = [],
  senderId = null,
  workspaceId,
  projectId = null,
  type,
  title,
  message,
  entityType = 'task',
  entityId = null,
}) {
  const uniqueIds = Array.from(
    new Set(recipientIds.map((id) => String(id)).filter(Boolean))
  ).filter((id) => !senderId || id !== String(senderId));

  if (uniqueIds.length === 0) return [];

  const users = await User.find({ _id: { $in: uniqueIds } }).select(
    'notificationPreferences'
  );
  const prefKey = PREF_BY_TYPE[type];
  const allowedUserIds = users
    .filter((u) => {
      if (!prefKey) return true;
      return u.notificationPreferences?.[prefKey] !== false;
    })
    .map((u) => u._id);

  if (allowedUserIds.length === 0) return [];

  const docs = await Notification.insertMany(
    allowedUserIds.map((recipient) => ({
      recipient,
      sender: senderId,
      workspace: workspaceId,
      project: projectId,
      type,
      title,
      message,
      entityType,
      entityId,
    }))
  );

  const io = getIO();
  if (io) {
    const populated = await Notification.find({
      _id: { $in: docs.map((d) => d._id) },
    })
      .populate('sender', 'name email avatar avatarColor')
      .populate('project', 'name key');

    for (const notif of populated) {
      io.to(`user:${notif.recipient}`).emit('notification:new', notif);
    }
  }

  return docs;
}

module.exports = { logActivity, createNotifications };
