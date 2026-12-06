const Notification = require('../models/Notification');
const { isValidObjectId, AppError } = require('../utils/validators');

/**
 * GET /api/notifications
 */
async function listNotifications(req, res) {
  const filter = { recipient: req.user._id };
  if (req.query.unreadOnly === 'true') {
    filter.read = false;
  }
  if (req.query.workspaceId && isValidObjectId(req.query.workspaceId)) {
    filter.workspace = req.query.workspaceId;
  }

  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .populate('sender', 'name email avatar avatarColor')
      .populate('project', 'name key color')
      .sort({ createdAt: -1 })
      .limit(limit),
    Notification.countDocuments({ recipient: req.user._id, read: false }),
  ]);

  res.json({
    success: true,
    notifications,
    unreadCount,
  });
}

/**
 * PATCH /api/notifications/:notificationId/read
 */
async function markAsRead(req, res) {
  if (!isValidObjectId(req.params.notificationId)) {
    throw new AppError('Invalid notification ID', 400);
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, recipient: req.user._id },
    { read: true, readAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    read: false,
  });

  res.json({ success: true, notification, unreadCount });
}

/**
 * PATCH /api/notifications/read-all
 */
async function markAllAsRead(req, res) {
  await Notification.updateMany(
    { recipient: req.user._id, read: false },
    { read: true, readAt: new Date() }
  );

  res.json({ success: true, unreadCount: 0 });
}

/**
 * DELETE /api/notifications/:notificationId
 */
async function deleteNotification(req, res) {
  if (!isValidObjectId(req.params.notificationId)) {
    throw new AppError('Invalid notification ID', 400);
  }
  const deleted = await Notification.findOneAndDelete({
    _id: req.params.notificationId,
    recipient: req.user._id,
  });
  if (!deleted) {
    throw new AppError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    read: false,
  });

  res.json({ success: true, unreadCount });
}

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
