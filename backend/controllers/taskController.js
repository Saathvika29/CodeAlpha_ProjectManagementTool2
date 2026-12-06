const fs = require('fs');
const path = require('path');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const TimeEntry = require('../models/TimeEntry');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const { checkProjectMembership } = require('../middleware/roleMiddleware');
const { uploadDir } = require('../middleware/uploadMiddleware');
const {
  isValidObjectId,
  sanitizeString,
  escapeRegex,
  AppError,
} = require('../utils/validators');
const { logActivity, createNotifications } = require('../utils/activityAndNotify');
const { getIO } = require('../sockets/socketHandler');

const PRIORITY_WEIGHT = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

async function getAuthorizedProjectIds(workspaceId, userId, workspaceRole) {
  const filter = { workspace: workspaceId };
  if (workspaceRole !== 'Admin') {
    filter.$or = [{ owner: userId }, { 'members.user': userId }];
  }
  const projects = await Project.find(filter).select('_id name key color milestones');
  return projects;
}

async function loadAuthorizedTask(taskId, userId) {
  if (!isValidObjectId(taskId)) {
    throw new AppError('Invalid task ID', 400);
  }
  const task = await Task.findById(taskId);
  if (!task) {
    throw new AppError('Task not found', 404);
  }
  const project = await Project.findById(task.project);
  if (!project) {
    throw new AppError('Parent project not found', 404);
  }
  const Workspace = require('../models/Workspace');
  const workspace = await Workspace.findById(task.workspace);
  if (!workspace) {
    throw new AppError('Workspace not found', 404);
  }
  const wsMember = workspace.members.find((m) => String(m.user) === String(userId));
  if (!wsMember) {
    throw new AppError('Access denied: not a workspace member', 403);
  }
  const hasAccess = await checkProjectMembership(project, userId, wsMember.role);
  if (!hasAccess) {
    throw new AppError('Access denied: you do not have access to this project', 403);
  }
  return { task, project, workspace, workspaceRole: wsMember.role };
}

function populateTaskQuery(query) {
  return query
    .populate('project', 'name key color')
    .populate('assignees', 'name email avatar avatarColor jobTitle')
    .populate('reporter', 'name email avatar avatarColor')
    .populate('subtasks.assignee', 'name email avatar avatarColor')
    .populate('attachments.uploadedBy', 'name email');
}

function computeNextRecurrenceDate(currentDate, interval) {
  const base = currentDate ? new Date(currentDate) : new Date();
  const next = new Date(base);
  if (interval === 'Daily') next.setDate(next.getDate() + 1);
  else if (interval === 'Weekly') next.setDate(next.getDate() + 7);
  else if (interval === 'Monthly') next.setMonth(next.getMonth() + 1);
  return next;
}

async function spawnRecurringTask(completedTask, actorId) {
  if (!completedTask.recurrence?.enabled) return null;
  const interval = completedTask.recurrence.interval || 'Weekly';
  const nextDue = computeNextRecurrenceDate(completedTask.dueDate, interval);

  const updatedProject = await Project.findByIdAndUpdate(
    completedTask.project,
    { $inc: { taskSequence: 1 } },
    { returnDocument: 'after' }
  );
  if (!updatedProject) return null;

  const nextTask = await Task.create({
    workspace: completedTask.workspace,
    project: completedTask.project,
    taskKey: `${updatedProject.key}-${updatedProject.taskSequence}`,
    title: completedTask.title,
    description: completedTask.description,
    status: 'To Do',
    priority: completedTask.priority,
    position: 0,
    assignees: completedTask.assignees,
    reporter: actorId,
    dueDate: nextDue,
    labels: completedTask.labels,
    subtasks: completedTask.subtasks.map((s) => ({
      title: s.title,
      completed: false,
      assignee: s.assignee,
    })),
    checklist: completedTask.checklist.map((c) => ({
      text: c.text,
      completed: false,
    })),
    recurrence: {
      enabled: true,
      interval,
      nextRunAt: computeNextRecurrenceDate(nextDue, interval),
    },
  });

  return populateTaskQuery(Task.findById(nextTask._id));
}

/**
 * GET /api/tasks
 */
async function listTasks(req, res) {
  const authorizedProjects = await getAuthorizedProjectIds(
    req.workspace._id,
    req.user._id,
    req.workspaceRole
  );
  const authorizedIds = authorizedProjects.map((p) => p._id);

  const filter = { project: { $in: authorizedIds } };

  if (req.query.projectId) {
    if (!isValidObjectId(req.query.projectId)) {
      throw new AppError('Invalid projectId filter', 400);
    }
    const allowed = authorizedIds.some(
      (id) => String(id) === String(req.query.projectId)
    );
    if (!allowed) {
      throw new AppError('Access denied to requested project', 403);
    }
    filter.project = req.query.projectId;
  }

  if (req.query.status && req.query.status !== 'All') {
    filter.status = req.query.status;
  }
  if (req.query.priority && req.query.priority !== 'All') {
    filter.priority = req.query.priority;
  }
  if (req.query.assignedToMe === 'true') {
    filter.assignees = req.user._id;
  } else if (req.query.assignee && isValidObjectId(req.query.assignee)) {
    filter.assignees = req.query.assignee;
  }

  if (req.query.dueFilter) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);
    const endOfWeek = new Date(startOfToday);
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    if (req.query.dueFilter === 'overdue') {
      filter.dueDate = { $lt: now };
      filter.status = { $ne: 'Done' };
    } else if (req.query.dueFilter === 'today') {
      filter.dueDate = { $gte: startOfToday, $lt: endOfToday };
    } else if (req.query.dueFilter === 'week') {
      filter.dueDate = { $gte: startOfToday, $lte: endOfWeek };
    } else if (req.query.dueFilter === 'none') {
      filter.dueDate = null;
    }
  }

  if (req.query.search) {
    const regex = new RegExp(escapeRegex(sanitizeString(req.query.search, 100)), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { taskKey: regex }];
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
  const skip = (page - 1) * limit;

  let sortOption = { position: 1, createdAt: -1 };
  if (req.query.sort === 'newest') sortOption = { createdAt: -1 };
  if (req.query.sort === 'oldest') sortOption = { createdAt: 1 };
  if (req.query.sort === 'dueDate') sortOption = { dueDate: 1, createdAt: -1 };

  let tasks;
  const total = await Task.countDocuments(filter);

  if (req.query.sort === 'priority') {
    const allTasks = await populateTaskQuery(Task.find(filter));
    allTasks.sort(
      (a, b) =>
        (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0)
    );
    tasks = allTasks.slice(skip, skip + limit);
  } else {
    tasks = await populateTaskQuery(
      Task.find(filter).sort(sortOption).skip(skip).limit(limit)
    );
  }

  res.json({
    success: true,
    tasks,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
    },
  });
}

/**
 * POST /api/tasks
 */
async function createTask(req, res) {
  const { projectId } = req.body;
  if (!isValidObjectId(projectId)) {
    throw new AppError('Valid projectId is required', 400);
  }

  const project = await Project.findById(projectId);
  if (!project || String(project.workspace) !== String(req.workspace._id)) {
    throw new AppError('Project not found in active workspace', 404);
  }

  const hasAccess = await checkProjectMembership(
    project,
    req.user._id,
    req.workspaceRole
  );
  if (!hasAccess) {
    throw new AppError('Access denied: you are not a member of this project', 403);
  }

  const title = sanitizeString(req.body.title, 200);
  if (!title || title.length < 2) {
    throw new AppError('Task title must be at least 2 characters', 400);
  }

  const status = req.body.status || 'To Do';
  const priority =
    req.body.priority || req.workspace.settings?.defaultTaskPriority || 'Medium';

  if (!['To Do', 'In Progress', 'In Review', 'Done'].includes(status)) {
    throw new AppError('Invalid task status', 400);
  }
  if (!['Low', 'Medium', 'High', 'Urgent'].includes(priority)) {
    throw new AppError('Invalid task priority', 400);
  }

  const wsMemberIds = new Set(req.workspace.members.map((m) => String(m.user)));
  const assignees = Array.isArray(req.body.assignees)
    ? req.body.assignees.filter((id) => isValidObjectId(id) && wsMemberIds.has(String(id)))
    : [];

  const labels = Array.isArray(req.body.labels)
    ? req.body.labels
        .filter((l) => l && l.name)
        .slice(0, 8)
        .map((l) => ({
          name: sanitizeString(l.name, 32),
          color: /^#[0-9A-Fa-f]{6}$/.test(l.color || '') ? l.color : '#4F46E5',
        }))
    : [];

  const subtasks = Array.isArray(req.body.subtasks)
    ? req.body.subtasks
        .filter((s) => s && s.title)
        .map((s) => ({
          title: sanitizeString(s.title, 200),
          completed: Boolean(s.completed),
        }))
    : [];

  const checklist = Array.isArray(req.body.checklist)
    ? req.body.checklist
        .filter((c) => c && c.text)
        .map((c) => ({
          text: sanitizeString(c.text, 200),
          completed: Boolean(c.completed),
        }))
    : [];

  const updatedProject = await Project.findByIdAndUpdate(
    project._id,
    { $inc: { taskSequence: 1 } },
    { returnDocument: 'after' }
  );

  const countInColumn = await Task.countDocuments({ project: project._id, status });

  const recurrence = req.body.recurrence?.enabled
    ? {
        enabled: true,
        interval: ['Daily', 'Weekly', 'Monthly'].includes(req.body.recurrence.interval)
          ? req.body.recurrence.interval
          : 'Weekly',
        nextRunAt: req.body.dueDate
          ? computeNextRecurrenceDate(req.body.dueDate, req.body.recurrence.interval)
          : null,
      }
    : { enabled: false, interval: 'Weekly', nextRunAt: null };

  const task = await Task.create({
    workspace: req.workspace._id,
    project: project._id,
    taskKey: `${updatedProject.key}-${updatedProject.taskSequence}`,
    title,
    description: sanitizeString(req.body.description, 5000),
    status,
    priority,
    position: countInColumn,
    assignees,
    reporter: req.user._id,
    dueDate: req.body.dueDate || null,
    labels,
    subtasks,
    checklist,
    recurrence,
    completedAt: status === 'Done' ? new Date() : null,
  });

  const populated = await populateTaskQuery(Task.findById(task._id));

  await logActivity({
    workspaceId: req.workspace._id,
    projectId: project._id,
    taskId: task._id,
    actorId: req.user._id,
    action: 'task_created',
    description: `${req.user.name} created task ${task.taskKey}: ${task.title}`,
  });

  if (assignees.length > 0) {
    await createNotifications({
      recipientIds: assignees,
      senderId: req.user._id,
      workspaceId: req.workspace._id,
      projectId: project._id,
      type: 'task_assigned',
      title: `Assigned to ${task.taskKey}`,
      message: `${req.user.name} assigned you to "${task.title}" in ${project.name}.`,
      entityType: 'task',
      entityId: task._id,
    });
  }

  const io = getIO();
  if (io) {
    io.to(`project:${project._id}`).emit('task:created', populated);
    io.to(`workspace:${req.workspace._id}`).emit('task:created', populated);
  }

  res.status(201).json({ success: true, task: populated });
}

/**
 * GET /api/tasks/:taskId
 */
async function getTaskDetails(req, res) {
  const { task } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const populated = await populateTaskQuery(Task.findById(task._id));

  const [activity, timeEntries] = await Promise.all([
    Activity.find({ task: task._id })
      .populate('actor', 'name email avatar avatarColor')
      .sort({ createdAt: -1 })
      .limit(30),
    TimeEntry.find({ task: task._id })
      .populate('user', 'name email avatar avatarColor')
      .sort({ startTime: -1 }),
  ]);

  res.json({
    success: true,
    task: populated,
    activity,
    timeEntries,
  });
}

/**
 * PUT /api/tasks/:taskId
 */
async function updateTask(req, res) {
  const { task, project, workspace } = await loadAuthorizedTask(
    req.params.taskId,
    req.user._id
  );

  const prevStatus = task.status;
  const prevAssignees = task.assignees.map((id) => String(id));

  if (req.body.title !== undefined) {
    const title = sanitizeString(req.body.title, 200);
    if (title.length < 2) throw new AppError('Task title must be at least 2 characters', 400);
    task.title = title;
  }
  if (req.body.description !== undefined) {
    task.description = sanitizeString(req.body.description, 5000);
  }
  if (req.body.priority !== undefined) {
    if (!['Low', 'Medium', 'High', 'Urgent'].includes(req.body.priority)) {
      throw new AppError('Invalid priority', 400);
    }
    task.priority = req.body.priority;
  }
  if (req.body.status !== undefined) {
    if (!['To Do', 'In Progress', 'In Review', 'Done'].includes(req.body.status)) {
      throw new AppError('Invalid status', 400);
    }
    task.status = req.body.status;
    if (req.body.status === 'Done' && prevStatus !== 'Done') {
      task.completedAt = new Date();
    } else if (req.body.status !== 'Done') {
      task.completedAt = null;
    }
  }
  if (req.body.dueDate !== undefined) {
    task.dueDate = req.body.dueDate || null;
  }
  if (Array.isArray(req.body.labels)) {
    task.labels = req.body.labels
      .filter((l) => l && l.name)
      .slice(0, 8)
      .map((l) => ({
        name: sanitizeString(l.name, 32),
        color: /^#[0-9A-Fa-f]{6}$/.test(l.color || '') ? l.color : '#4F46E5',
      }));
  }
  if (Array.isArray(req.body.assignees)) {
    const wsMemberIds = new Set(workspace.members.map((m) => String(m.user)));
    task.assignees = req.body.assignees.filter(
      (id) => isValidObjectId(id) && wsMemberIds.has(String(id))
    );
  }
  if (req.body.recurrence !== undefined) {
    task.recurrence = req.body.recurrence?.enabled
      ? {
          enabled: true,
          interval: ['Daily', 'Weekly', 'Monthly'].includes(req.body.recurrence.interval)
            ? req.body.recurrence.interval
            : 'Weekly',
          nextRunAt: task.dueDate
            ? computeNextRecurrenceDate(task.dueDate, req.body.recurrence.interval)
            : null,
        }
      : { enabled: false, interval: 'Weekly', nextRunAt: null };
  }

  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));

  // Notify new assignees
  const newlyAssigned = task.assignees
    .map((id) => String(id))
    .filter((id) => !prevAssignees.includes(id));

  if (newlyAssigned.length > 0) {
    await createNotifications({
      recipientIds: newlyAssigned,
      senderId: req.user._id,
      workspaceId: task.workspace,
      projectId: project._id,
      type: 'task_assigned',
      title: `Assigned to ${task.taskKey}`,
      message: `${req.user.name} assigned you to "${task.title}".`,
      entityType: 'task',
      entityId: task._id,
    });
    await logActivity({
      workspaceId: task.workspace,
      projectId: project._id,
      taskId: task._id,
      actorId: req.user._id,
      action: 'task_assigned',
      description: `${req.user.name} updated assignees on ${task.taskKey}`,
    });
  }

  // Handle status change notifications + recurring spawn
  let spawnedTask = null;
  if (task.status !== prevStatus) {
    const statusRecipients = Array.from(
      new Set([
        ...task.assignees.map((id) => String(id)),
        String(task.reporter),
      ])
    );

    if (task.status === 'Done') {
      await logActivity({
        workspaceId: task.workspace,
        projectId: project._id,
        taskId: task._id,
        actorId: req.user._id,
        action: 'task_completed',
        description: `${req.user.name} completed ${task.taskKey}: ${task.title}`,
      });
      await createNotifications({
        recipientIds: statusRecipients,
        senderId: req.user._id,
        workspaceId: task.workspace,
        projectId: project._id,
        type: 'task_completed',
        title: `Task completed: ${task.taskKey}`,
        message: `${req.user.name} marked "${task.title}" as Done.`,
        entityType: 'task',
        entityId: task._id,
      });

      if (task.recurrence?.enabled) {
        spawnedTask = await spawnRecurringTask(task, req.user._id);
      }
    } else {
      await logActivity({
        workspaceId: task.workspace,
        projectId: project._id,
        taskId: task._id,
        actorId: req.user._id,
        action: 'task_status_changed',
        description: `${req.user.name} moved ${task.taskKey} from ${prevStatus} to ${task.status}`,
      });
      await createNotifications({
        recipientIds: statusRecipients,
        senderId: req.user._id,
        workspaceId: task.workspace,
        projectId: project._id,
        type: 'status_changed',
        title: `Status updated: ${task.taskKey}`,
        message: `${req.user.name} moved "${task.title}" to ${task.status}.`,
        entityType: 'task',
        entityId: task._id,
      });
    }
  } else if (newlyAssigned.length === 0) {
    await logActivity({
      workspaceId: task.workspace,
      projectId: project._id,
      taskId: task._id,
      actorId: req.user._id,
      action: 'task_updated',
      description: `${req.user.name} updated ${task.taskKey}`,
    });
  }

  const io = getIO();
  if (io) {
    io.to(`project:${project._id}`).emit('task:updated', populated);
    io.to(`workspace:${task.workspace}`).emit('task:updated', populated);
    if (spawnedTask) {
      io.to(`project:${project._id}`).emit('task:created', spawnedTask);
    }
  }

  res.json({ success: true, task: populated, spawnedTask });
}

/**
 * PATCH /api/tasks/:taskId/move
 * Kanban drag-and-drop move between/within columns
 */
async function moveTaskKanban(req, res) {
  const { status, position = 0 } = req.body;
  if (!['To Do', 'In Progress', 'In Review', 'Done'].includes(status)) {
    throw new AppError('Invalid Kanban status column', 400);
  }

  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const prevStatus = task.status;

  task.status = status;
  task.position = Number(position) || 0;
  if (status === 'Done' && prevStatus !== 'Done') {
    task.completedAt = new Date();
  } else if (status !== 'Done') {
    task.completedAt = null;
  }
  await task.save();

  let spawnedTask = null;
  if (status !== prevStatus) {
    const recipients = Array.from(
      new Set([...task.assignees.map((id) => String(id)), String(task.reporter)])
    );
    if (status === 'Done') {
      await logActivity({
        workspaceId: task.workspace,
        projectId: project._id,
        taskId: task._id,
        actorId: req.user._id,
        action: 'task_completed',
        description: `${req.user.name} completed ${task.taskKey}`,
      });
      await createNotifications({
        recipientIds: recipients,
        senderId: req.user._id,
        workspaceId: task.workspace,
        projectId: project._id,
        type: 'task_completed',
        title: `Task completed: ${task.taskKey}`,
        message: `${req.user.name} moved "${task.title}" to Done.`,
        entityType: 'task',
        entityId: task._id,
      });
      if (task.recurrence?.enabled) {
        spawnedTask = await spawnRecurringTask(task, req.user._id);
      }
    } else {
      await logActivity({
        workspaceId: task.workspace,
        projectId: project._id,
        taskId: task._id,
        actorId: req.user._id,
        action: 'task_status_changed',
        description: `${req.user.name} moved ${task.taskKey} from ${prevStatus} to ${status}`,
      });
      await createNotifications({
        recipientIds: recipients,
        senderId: req.user._id,
        workspaceId: task.workspace,
        projectId: project._id,
        type: 'status_changed',
        title: `Task moved: ${task.taskKey}`,
        message: `${req.user.name} moved "${task.title}" to ${status}.`,
        entityType: 'task',
        entityId: task._id,
      });
    }
  }

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) {
    io.to(`project:${project._id}`).emit('task:updated', populated);
    io.to(`workspace:${task.workspace}`).emit('task:updated', populated);
    if (spawnedTask) {
      io.to(`project:${project._id}`).emit('task:created', spawnedTask);
    }
  }

  res.json({ success: true, task: populated, spawnedTask });
}

/**
 * DELETE /api/tasks/:taskId
 */
async function deleteTask(req, res) {
  const { task, project, workspaceRole } = await loadAuthorizedTask(
    req.params.taskId,
    req.user._id
  );

  const memberRecord = project.members.find(
    (m) => String(m.user) === String(req.user._id)
  );
  const canDelete =
    ['Admin', 'Manager'].includes(workspaceRole) ||
    String(project.owner) === String(req.user._id) ||
    memberRecord?.role === 'Lead' ||
    String(task.reporter) === String(req.user._id);

  if (!canDelete) {
    throw new AppError('Insufficient permissions to delete this task', 403);
  }

  const taskKey = task.taskKey;
  const projectId = project._id;
  const workspaceId = task.workspace;

  await Promise.all([
    Comment.deleteMany({ task: task._id }),
    TimeEntry.deleteMany({ task: task._id }),
    Task.deleteOne({ _id: task._id }),
  ]);

  await logActivity({
    workspaceId,
    projectId,
    actorId: req.user._id,
    action: 'task_deleted',
    description: `${req.user.name} deleted task ${taskKey}`,
  });

  const io = getIO();
  if (io) {
    io.to(`project:${projectId}`).emit('task:deleted', {
      taskId: String(task._id),
      projectId: String(projectId),
    });
    io.to(`workspace:${workspaceId}`).emit('task:deleted', {
      taskId: String(task._id),
      projectId: String(projectId),
    });
  }

  res.json({ success: true, message: 'Task deleted' });
}

/**
 * Subtasks CRUD
 */
async function addSubtask(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const title = sanitizeString(req.body.title, 200);
  if (!title) throw new AppError('Subtask title is required', 400);

  task.subtasks.push({
    title,
    completed: false,
    assignee: isValidObjectId(req.body.assignee) ? req.body.assignee : null,
    dueDate: req.body.dueDate || null,
  });
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.status(201).json({ success: true, task: populated });
}

async function updateSubtask(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const subtask = task.subtasks.id(req.params.subtaskId);
  if (!subtask) throw new AppError('Subtask not found', 404);

  if (req.body.title !== undefined) {
    const title = sanitizeString(req.body.title, 200);
    if (!title) throw new AppError('Subtask title cannot be empty', 400);
    subtask.title = title;
  }
  if (typeof req.body.completed === 'boolean') {
    subtask.completed = req.body.completed;
  }
  if (req.body.assignee !== undefined) {
    subtask.assignee = isValidObjectId(req.body.assignee) ? req.body.assignee : null;
  }
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.json({ success: true, task: populated });
}

async function deleteSubtask(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const subtask = task.subtasks.id(req.params.subtaskId);
  if (!subtask) throw new AppError('Subtask not found', 404);

  subtask.deleteOne();
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.json({ success: true, task: populated });
}

/**
 * Checklist CRUD
 */
async function addChecklistItem(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const text = sanitizeString(req.body.text, 200);
  if (!text) throw new AppError('Checklist item text is required', 400);

  task.checklist.push({ text, completed: false });
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.status(201).json({ success: true, task: populated });
}

async function updateChecklistItem(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const item = task.checklist.id(req.params.itemId);
  if (!item) throw new AppError('Checklist item not found', 404);

  if (req.body.text !== undefined) {
    const text = sanitizeString(req.body.text, 200);
    if (!text) throw new AppError('Checklist text cannot be empty', 400);
    item.text = text;
  }
  if (typeof req.body.completed === 'boolean') {
    item.completed = req.body.completed;
  }
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.json({ success: true, task: populated });
}

async function deleteChecklistItem(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const item = task.checklist.id(req.params.itemId);
  if (!item) throw new AppError('Checklist item not found', 404);

  item.deleteOne();
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.json({ success: true, task: populated });
}

/**
 * Task File Attachments
 */
async function uploadTaskAttachment(req, res) {
  if (!req.file) {
    throw new AppError('Please select a file to upload', 400);
  }
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);

  task.attachments.push({
    filename: req.file.filename,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    url: `/uploads/${req.file.filename}`,
    uploadedBy: req.user._id,
  });
  await task.save();

  await logActivity({
    workspaceId: task.workspace,
    projectId: project._id,
    taskId: task._id,
    actorId: req.user._id,
    action: 'attachment_added',
    description: `${req.user.name} attached "${req.file.originalname}" to ${task.taskKey}`,
  });

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.status(201).json({ success: true, task: populated });
}

async function deleteTaskAttachment(req, res) {
  const { task, project } = await loadAuthorizedTask(req.params.taskId, req.user._id);
  const attachment = task.attachments.id(req.params.attachmentId);
  if (!attachment) throw new AppError('Attachment not found', 404);

  const safeName = path.basename(attachment.filename);
  const filePath = path.join(uploadDir, safeName);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  attachment.deleteOne();
  await task.save();

  const populated = await populateTaskQuery(Task.findById(task._id));
  const io = getIO();
  if (io) io.to(`project:${project._id}`).emit('task:updated', populated);

  res.json({ success: true, task: populated });
}

/**
 * GET /api/tasks/dashboard/stats
 * Real MongoDB statistics for Dashboard
 */
async function getDashboardStats(req, res) {
  const projects = await getAuthorizedProjectIds(
    req.workspace._id,
    req.user._id,
    req.workspaceRole
  );
  const projectIds = projects.map((p) => p._id);

  const fullProjects = await Project.find({ _id: { $in: projectIds } }).select(
    'name key status color endDate'
  );
  const tasks = await Task.find({ project: { $in: projectIds } })
    .populate('project', 'name key color')
    .populate('assignees', 'name email avatar avatarColor');

  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const totalProjects = fullProjects.length;
  const activeProjects = fullProjects.filter((p) => p.status === 'Active').length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Done').length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'Done' && t.dueDate && new Date(t.dueDate) < now
  );
  const assignedToMeTasks = tasks.filter((t) =>
    t.assignees.some((a) => String(a._id) === String(req.user._id))
  );

  // Trigger approaching deadline notifications once per 24h for user's due-soon tasks
  const dueSoonForUser = assignedToMeTasks.filter(
    (t) =>
      t.status !== 'Done' &&
      t.dueDate &&
      new Date(t.dueDate) >= now &&
      new Date(t.dueDate) <= in24Hours
  );
  for (const t of dueSoonForUser) {
    const alreadyNotified = await Notification.exists({
      recipient: req.user._id,
      entityId: t._id,
      type: 'deadline_approaching',
      createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    });
    if (!alreadyNotified) {
      await createNotifications({
        recipientIds: [req.user._id],
        workspaceId: req.workspace._id,
        projectId: t.project?._id || null,
        type: 'deadline_approaching',
        title: `Deadline approaching: ${t.taskKey}`,
        message: `"${t.title}" is due within 24 hours.`,
        entityType: 'task',
        entityId: t._id,
      });
    }
  }

  const statusCounts = {
    'To Do': 0,
    'In Progress': 0,
    'In Review': 0,
    Done: 0,
  };
  const priorityCounts = {
    Low: 0,
    Medium: 0,
    High: 0,
    Urgent: 0,
  };

  for (const t of tasks) {
    statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
    priorityCounts[t.priority] = (priorityCounts[t.priority] || 0) + 1;
  }

  const tasksByStatus = Object.entries(statusCounts).map(([name, value]) => ({
    name,
    value,
  }));
  const tasksByPriority = Object.entries(priorityCounts).map(([name, value]) => ({
    name,
    value,
  }));

  const projectProgress = fullProjects.map((p) => {
    const pTasks = tasks.filter((t) => String(t.project?._id) === String(p._id));
    const done = pTasks.filter((t) => t.status === 'Done').length;
    const total = pTasks.length;
    return {
      _id: p._id,
      name: p.name,
      key: p.key,
      color: p.color,
      status: p.status,
      total,
      completed: done,
      pending: total - done,
      progress: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  });

  // 14-day productivity trend computed from actual createdAt and completedAt
  const trendMap = new Map();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    trendMap.set(key, {
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      created: 0,
      completed: 0,
    });
  }
  for (const t of tasks) {
    if (t.createdAt) {
      const cKey = new Date(t.createdAt).toISOString().slice(0, 10);
      if (trendMap.has(cKey)) trendMap.get(cKey).created++;
    }
    if (t.completedAt) {
      const dKey = new Date(t.completedAt).toISOString().slice(0, 10);
      if (trendMap.has(dKey)) trendMap.get(dKey).completed++;
    }
  }
  const productivityTrend = Array.from(trendMap.values());

  const upcomingDeadlines = tasks
    .filter(
      (t) =>
        t.status !== 'Done' &&
        t.dueDate &&
        new Date(t.dueDate) <= in7Days
    )
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 12);

  const recentActivity = await Activity.find({
    workspace: req.workspace._id,
    $or: [{ project: { $in: projectIds } }, { project: null }],
  })
    .populate('actor', 'name email avatar avatarColor')
    .populate('project', 'name key color')
    .populate('task', 'title taskKey')
    .sort({ createdAt: -1 })
    .limit(15);

  res.json({
    success: true,
    stats: {
      totalProjects,
      activeProjects,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks: overdueTasks.length,
      assignedToMe: assignedToMeTasks.length,
      assignedToMeOpen: assignedToMeTasks.filter((t) => t.status !== 'Done').length,
      completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    },
    tasksByStatus,
    tasksByPriority,
    projectProgress,
    productivityTrend,
    upcomingDeadlines,
    recentActivity,
  });
}

/**
 * GET /api/tasks/calendar
 */
async function getCalendarData(req, res) {
  const projects = await getAuthorizedProjectIds(
    req.workspace._id,
    req.user._id,
    req.workspaceRole
  );
  const projectIds = projects.map((p) => p._id);

  const start = req.query.start ? new Date(req.query.start) : null;
  const end = req.query.end ? new Date(req.query.end) : null;

  const taskFilter = {
    project: { $in: projectIds },
    dueDate: { $ne: null },
  };
  if (start && end && !isNaN(start) && !isNaN(end)) {
    taskFilter.dueDate = { $gte: start, $lte: end };
  }
  if (req.query.projectId && isValidObjectId(req.query.projectId)) {
    const allowed = projectIds.some((id) => String(id) === String(req.query.projectId));
    if (allowed) taskFilter.project = req.query.projectId;
  }

  const tasks = await Task.find(taskFilter)
    .select('title taskKey status priority dueDate project assignees')
    .populate('project', 'name key color')
    .populate('assignees', 'name avatar avatarColor')
    .sort({ dueDate: 1 });

  const milestones = [];
  for (const p of projects) {
    if (req.query.projectId && String(p._id) !== String(req.query.projectId)) continue;
    for (const m of p.milestones || []) {
      const mDate = new Date(m.dueDate);
      if (start && end && !isNaN(start) && !isNaN(end)) {
        if (mDate < start || mDate > end) continue;
      }
      milestones.push({
        _id: m._id,
        title: m.title,
        dueDate: m.dueDate,
        completed: m.completed,
        project: { _id: p._id, name: p.name, key: p.key, color: p.color },
      });
    }
  }

  res.json({ success: true, tasks, milestones });
}

module.exports = {
  listTasks,
  createTask,
  getTaskDetails,
  updateTask,
  moveTaskKanban,
  deleteTask,
  addSubtask,
  updateSubtask,
  deleteSubtask,
  addChecklistItem,
  updateChecklistItem,
  deleteChecklistItem,
  uploadTaskAttachment,
  deleteTaskAttachment,
  getDashboardStats,
  getCalendarData,
  loadAuthorizedTask,
};
