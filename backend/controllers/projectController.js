const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const TimeEntry = require('../models/TimeEntry');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const {
  isValidObjectId,
  sanitizeString,
  escapeRegex,
  AppError,
} = require('../utils/validators');
const { logActivity, createNotifications } = require('../utils/activityAndNotify');
const { getIO } = require('../sockets/socketHandler');

async function generateProjectKey(workspaceId, name, requestedKey) {
  let base = sanitizeString(requestedKey || '', 8)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!base) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      base = words
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4);
    } else {
      base = name
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 3);
    }
  }
  if (!base || base.length < 2) base = 'PRJ';

  let key = base.slice(0, 6);
  let counter = 1;
  while (await Project.exists({ workspace: workspaceId, key })) {
    key = `${base.slice(0, 4)}${counter++}`;
  }
  return key;
}

/**
 * GET /api/projects
 */
async function listProjects(req, res) {
  const filter = { workspace: req.workspace._id };
  if (req.workspaceRole !== 'Admin') {
    filter.$or = [{ owner: req.user._id }, { 'members.user': req.user._id }];
  }

  if (req.query.status && req.query.status !== 'All') {
    filter.status = req.query.status;
  }

  if (req.query.search) {
    const regex = new RegExp(escapeRegex(sanitizeString(req.query.search, 100)), 'i');
    const searchOr = [{ name: regex }, { key: regex }, { description: regex }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
      delete filter.$or;
    } else {
      filter.$or = searchOr;
    }
  }

  let sortOption = { updatedAt: -1 };
  if (req.query.sort === 'oldest') sortOption = { createdAt: 1 };
  if (req.query.sort === 'newest') sortOption = { createdAt: -1 };
  if (req.query.sort === 'dueDate') sortOption = { endDate: 1, createdAt: -1 };
  if (req.query.sort === 'name') sortOption = { name: 1 };

  const projects = await Project.find(filter)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle')
    .sort(sortOption);

  const projectIds = projects.map((p) => p._id);
  const taskStats = await Task.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        total: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ['$status', 'Done'] }, 1, 0] },
        },
        inProgress: {
          $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] },
        },
      },
    },
  ]);

  const statsMap = new Map(taskStats.map((s) => [String(s._id), s]));

  const enriched = projects.map((p) => {
    const st = statsMap.get(String(p._id)) || { total: 0, completed: 0, inProgress: 0 };
    const progress = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
    return {
      ...p.toObject(),
      taskStats: {
        total: st.total,
        completed: st.completed,
        inProgress: st.inProgress,
        progress,
      },
    };
  });

  res.json({ success: true, projects: enriched });
}

/**
 * POST /api/projects
 */
async function createProject(req, res) {
  if (
    req.workspaceRole === 'Member' &&
    !req.workspace.settings?.allowMemberProjectCreate
  ) {
    throw new AppError(
      'Workspace settings restrict project creation to Admins and Managers',
      403
    );
  }

  const name = sanitizeString(req.body.name, 100);
  const description = sanitizeString(req.body.description, 2000);
  const status = req.body.status || 'Active';
  const color = /^#[0-9A-Fa-f]{6}$/.test(req.body.color || '')
    ? req.body.color
    : '#4F46E5';

  if (!name || name.length < 2) {
    throw new AppError('Project name must be at least 2 characters', 400);
  }
  if (!['Planning', 'Active', 'On Hold', 'Completed', 'Archived'].includes(status)) {
    throw new AppError('Invalid project status', 400);
  }

  const key = await generateProjectKey(req.workspace._id, name, req.body.key);

  const wsMemberIds = new Set(
    req.workspace.members.map((m) => String(m.user))
  );
  const initialMembers = [{ user: req.user._id, role: 'Lead' }];
  const invitedUserIds = [];

  if (Array.isArray(req.body.memberIds)) {
    for (const mId of req.body.memberIds) {
      if (
        isValidObjectId(mId) &&
        wsMemberIds.has(String(mId)) &&
        String(mId) !== String(req.user._id)
      ) {
        initialMembers.push({ user: mId, role: 'Member' });
        invitedUserIds.push(mId);
      }
    }
  }

  const project = await Project.create({
    workspace: req.workspace._id,
    name,
    key,
    description,
    owner: req.user._id,
    members: initialMembers,
    status,
    color,
    startDate: req.body.startDate || null,
    endDate: req.body.endDate || null,
  });

  await logActivity({
    workspaceId: req.workspace._id,
    projectId: project._id,
    actorId: req.user._id,
    action: 'project_created',
    description: `${req.user.name} created project ${project.name} (${project.key})`,
  });

  if (invitedUserIds.length > 0) {
    await createNotifications({
      recipientIds: invitedUserIds,
      senderId: req.user._id,
      workspaceId: req.workspace._id,
      projectId: project._id,
      type: 'project_invited',
      title: 'Added to project',
      message: `${req.user.name} added you to project "${project.name}".`,
      entityType: 'project',
      entityId: project._id,
    });
  }

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle');

  res.status(201).json({
    success: true,
    project: {
      ...populated.toObject(),
      taskStats: { total: 0, completed: 0, inProgress: 0, progress: 0 },
    },
  });
}

/**
 * GET /api/projects/:projectId
 */
async function getProjectDetails(req, res) {
  const project = await Project.findById(req.project._id)
    .populate('owner', 'name email avatar avatarColor jobTitle')
    .populate('members.user', 'name email avatar avatarColor jobTitle lastSeenAt');

  const tasks = await Task.find({ project: project._id }).select(
    'status priority dueDate'
  );

  const now = new Date();
  const statusCounts = {
    'To Do': 0,
    'In Progress': 0,
    'In Review': 0,
    Done: 0,
  };
  let overdue = 0;

  for (const t of tasks) {
    statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
    if (t.status !== 'Done' && t.dueDate && new Date(t.dueDate) < now) {
      overdue++;
    }
  }

  const total = tasks.length;
  const completed = statusCounts.Done;
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

  const recentActivity = await Activity.find({ project: project._id })
    .populate('actor', 'name email avatar avatarColor')
    .sort({ createdAt: -1 })
    .limit(25);

  res.json({
    success: true,
    project: {
      ...project.toObject(),
      taskStats: {
        total,
        completed,
        overdue,
        progress,
        byStatus: statusCounts,
      },
    },
    recentActivity,
  });
}

/**
 * PUT /api/projects/:projectId
 */
async function updateProject(req, res) {
  const project = req.project;
  const memberRecord = project.members.find(
    (m) => String(m.user) === String(req.user._id)
  );
  const canEdit =
    req.workspaceRole === 'Admin' ||
    req.workspaceRole === 'Manager' ||
    String(project.owner) === String(req.user._id) ||
    memberRecord?.role === 'Lead';

  if (!canEdit) {
    throw new AppError('Only project leads, owners, or workspace admins can update this project', 403);
  }

  if (req.body.name !== undefined) {
    const name = sanitizeString(req.body.name, 100);
    if (name.length < 2) throw new AppError('Project name must be at least 2 characters', 400);
    project.name = name;
  }
  if (req.body.description !== undefined) {
    project.description = sanitizeString(req.body.description, 2000);
  }
  if (req.body.status !== undefined) {
    if (!['Planning', 'Active', 'On Hold', 'Completed', 'Archived'].includes(req.body.status)) {
      throw new AppError('Invalid project status', 400);
    }
    project.status = req.body.status;
  }
  if (req.body.color !== undefined && /^#[0-9A-Fa-f]{6}$/.test(req.body.color)) {
    project.color = req.body.color;
  }
  if (req.body.startDate !== undefined) {
    project.startDate = req.body.startDate || null;
  }
  if (req.body.endDate !== undefined) {
    project.endDate = req.body.endDate || null;
  }
  if (Array.isArray(req.body.milestones)) {
    project.milestones = req.body.milestones
      .filter((m) => m && m.title && m.dueDate)
      .map((m) => ({
        ...(m._id ? { _id: m._id } : {}),
        title: sanitizeString(m.title, 120),
        dueDate: m.dueDate,
        completed: Boolean(m.completed),
      }));
  }

  await project.save();

  await logActivity({
    workspaceId: project.workspace,
    projectId: project._id,
    actorId: req.user._id,
    action: 'project_updated',
    description: `${req.user.name} updated project "${project.name}"`,
  });

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle');

  const io = getIO();
  if (io) {
    io.to(`project:${project._id}`).emit('project:updated', populated);
  }

  res.json({ success: true, project: populated });
}

/**
 * DELETE /api/projects/:projectId
 */
async function deleteProject(req, res) {
  const project = req.project;
  const canDelete =
    req.workspaceRole === 'Admin' || String(project.owner) === String(req.user._id);

  if (!canDelete) {
    throw new AppError('Only the project owner or workspace Admin can delete this project', 403);
  }

  const projectName = project.name;
  const workspaceId = project.workspace;

  await Promise.all([
    Task.deleteMany({ project: project._id }),
    Comment.deleteMany({ project: project._id }),
    TimeEntry.deleteMany({ project: project._id }),
    Notification.deleteMany({ project: project._id }),
    Project.deleteOne({ _id: project._id }),
  ]);

  await logActivity({
    workspaceId,
    actorId: req.user._id,
    action: 'project_deleted',
    description: `${req.user.name} deleted project "${projectName}"`,
  });

  res.json({ success: true, message: 'Project deleted successfully' });
}

/**
 * POST /api/projects/:projectId/members
 */
async function addProjectMember(req, res) {
  const { userId, role = 'Member' } = req.body;
  if (!isValidObjectId(userId)) {
    throw new AppError('Valid user ID is required', 400);
  }
  if (!['Lead', 'Member'].includes(role)) {
    throw new AppError('Role must be Lead or Member', 400);
  }

  const project = req.project;
  const canManage =
    req.workspaceRole === 'Admin' ||
    req.workspaceRole === 'Manager' ||
    String(project.owner) === String(req.user._id);
  if (!canManage) {
    throw new AppError('Insufficient permissions to add project members', 403);
  }

  const inWorkspace = req.workspace.members.some(
    (m) => String(m.user) === String(userId)
  );
  if (!inWorkspace) {
    throw new AppError('User must be a member of the workspace first', 400);
  }

  const existing = project.members.find((m) => String(m.user) === String(userId));
  if (existing) {
    existing.role = role;
  } else {
    project.members.push({ user: userId, role });
  }
  await project.save();

  await createNotifications({
    recipientIds: [userId],
    senderId: req.user._id,
    workspaceId: project.workspace,
    projectId: project._id,
    type: 'project_invited',
    title: 'Added to project',
    message: `${req.user.name} added you to "${project.name}" as ${role}.`,
    entityType: 'project',
    entityId: project._id,
  });

  await logActivity({
    workspaceId: project.workspace,
    projectId: project._id,
    actorId: req.user._id,
    action: 'member_joined',
    description: `${req.user.name} added a team member to "${project.name}"`,
  });

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle');

  res.json({ success: true, project: populated });
}

/**
 * DELETE /api/projects/:projectId/members/:userId
 */
async function removeProjectMember(req, res) {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) {
    throw new AppError('Invalid user ID', 400);
  }

  const project = req.project;
  const canManage =
    req.workspaceRole === 'Admin' || String(project.owner) === String(req.user._id);
  if (!canManage) {
    throw new AppError('Only project owner or workspace Admin can remove project members', 403);
  }

  if (String(project.owner) === String(userId)) {
    throw new AppError('Project owner cannot be removed from the project', 400);
  }

  project.members = project.members.filter(
    (m) => String(m.user) !== String(userId)
  );
  await project.save();

  const populated = await Project.findById(project._id)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle');

  res.json({ success: true, project: populated });
}

module.exports = {
  listProjects,
  createProject,
  getProjectDetails,
  updateProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
};
