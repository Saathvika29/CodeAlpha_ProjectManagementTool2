const Comment = require('../models/Comment');
const Task = require('../models/Task');
const { loadAuthorizedTask } = require('./taskController');
const { isValidObjectId, sanitizeString, AppError } = require('../utils/validators');
const { logActivity, createNotifications } = require('../utils/activityAndNotify');
const { getIO } = require('../sockets/socketHandler');

/**
 * GET /api/comments/task/:taskId
 */
async function listTaskComments(req, res) {
  const { task } = await loadAuthorizedTask(req.params.taskId, req.user._id);

  const comments = await Comment.find({ task: task._id })
    .populate('author', 'name email avatar avatarColor jobTitle')
    .sort({ createdAt: 1 });

  res.json({ success: true, comments });
}

/**
 * POST /api/comments/task/:taskId
 */
async function addComment(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const content = sanitizeString(req.body.content, 3000);
  if (!content) {
    throw new AppError('Comment content cannot be empty', 400);
  }

  const comment = await Comment.create({
    workspace: task.workspace,
    project: project._id,
    task: task._id,
    author: req.user._id,
    content,
  });

  const commentCount = await Comment.countDocuments({ task: task._id });
  await Task.findByIdAndUpdate(task._id, { commentCount });

  const populated = await Comment.findById(comment._id).populate(
    'author',
    'name email avatar avatarColor jobTitle'
  );

  const recipients = Array.from(
    new Set([
      ...task.assignees.map((id) => String(id)),
      String(task.reporter),
    ])
  );

  await createNotifications({
    recipientIds: recipients,
    senderId: req.user._id,
    workspaceId: task.workspace,
    projectId: project._id,
    type: 'comment_added',
    title: `New comment on ${task.taskKey}`,
    message: `${req.user.name} commented on "${task.title}": "${content.slice(0, 80)}${content.length > 80 ? '…' : ''}"`,
    entityType: 'task',
    entityId: task._id,
  });

  await logActivity({
    workspaceId: task.workspace,
    projectId: project._id,
    taskId: task._id,
    actorId: req.user._id,
    action: 'comment_added',
    description: `${req.user.name} commented on ${task.taskKey}`,
  });

  const io = getIO();
  if (io) {
    io.to(`project:${project._id}`).emit('comment:added', {
      taskId: String(task._id),
      comment: populated,
      commentCount,
    });
  }

  res.status(201).json({ success: true, comment: populated, commentCount });
}

/**
 * PUT /api/comments/:commentId
 */
async function updateComment(req, res) {
  if (!isValidObjectId(req.params.commentId)) {
    throw new AppError('Invalid comment ID', 400);
  }

  const comment = await Comment.findById(req.params.commentId);
  if (!comment) throw new AppError('Comment not found', 404);

  if (String(comment.author) !== String(req.user._id)) {
    throw new AppError('You can only edit your own comments', 403);
  }

  const content = sanitizeString(req.body.content, 3000);
  if (!content) throw new AppError('Comment content cannot be empty', 400);

  comment.content = content;
  comment.editedAt = new Date();
  await comment.save();

  const populated = await Comment.findById(comment._id).populate(
    'author',
    'name email avatar avatarColor jobTitle'
  );

  const io = getIO();
  if (io) {
    io.to(`project:${comment.project}`).emit('comment:updated', {
      taskId: String(comment.task),
      comment: populated,
    });
  }

  res.json({ success: true, comment: populated });
}

/**
 * DELETE /api/comments/:commentId
 */
async function deleteComment(req, res) {
  if (!isValidObjectId(req.params.commentId)) {
    throw new AppError('Invalid comment ID', 400);
  }

  const comment = await Comment.findById(req.params.commentId);
  if (!comment) throw new AppError('Comment not found', 404);

  if (String(comment.author) !== String(req.user._id)) {
    throw new AppError('You can only delete your own comments', 403);
  }

  const taskId = comment.task;
  const projectId = comment.project;
  await Comment.deleteOne({ _id: comment._id });

  const commentCount = await Comment.countDocuments({ task: taskId });
  await Task.findByIdAndUpdate(taskId, { commentCount });

  const io = getIO();
  if (io) {
    io.to(`project:${projectId}`).emit('comment:deleted', {
      taskId: String(taskId),
      commentId: String(comment._id),
      commentCount,
    });
  }

  res.json({ success: true, message: 'Comment deleted', commentCount });
}

module.exports = {
  listTaskComments,
  addComment,
  updateComment,
  deleteComment,
};
