const crypto = require('crypto');
const Workspace = require('../models/Workspace');
const Invitation = require('../models/Invitation');
const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');
const {
  isValidObjectId,
  isValidEmail,
  sanitizeString,
  escapeRegex,
  AppError,
} = require('../utils/validators');
const { logActivity, createNotifications } = require('../utils/activityAndNotify');
const { getOnlineUserIds } = require('../sockets/socketHandler');

async function generateUniqueSlug(name) {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'workspace';
  let slug = base;
  let count = 1;
  while (await Workspace.exists({ slug })) {
    slug = `${base}-${count++}`;
  }
  return slug;
}

/**
 * GET /api/workspaces
 */
async function listWorkspaces(req, res) {
  const workspaces = await Workspace.find({ 'members.user': req.user._id })
    .populate('owner', 'name email avatar avatarColor')
    .sort({ createdAt: 1 });

  const formatted = workspaces.map((ws) => {
    const member = ws.members.find((m) => String(m.user) === String(req.user._id));
    return {
      _id: ws._id,
      name: ws.name,
      slug: ws.slug,
      description: ws.description,
      owner: ws.owner,
      memberCount: ws.members.length,
      role: member?.role || 'Member',
      settings: ws.settings,
      createdAt: ws.createdAt,
    };
  });

  res.json({ success: true, workspaces: formatted });
}

/**
 * POST /api/workspaces
 */
async function createWorkspace(req, res) {
  const name = sanitizeString(req.body.name, 80);
  const description = sanitizeString(req.body.description, 300);

  if (!name || name.length < 2) {
    throw new AppError('Workspace name must be at least 2 characters', 400);
  }

  const slug = await generateUniqueSlug(name);
  const workspace = await Workspace.create({
    name,
    slug,
    description,
    owner: req.user._id,
    members: [{ user: req.user._id, role: 'Admin' }],
  });

  await User.findByIdAndUpdate(req.user._id, { activeWorkspace: workspace._id });

  await logActivity({
    workspaceId: workspace._id,
    actorId: req.user._id,
    action: 'workspace_created',
    description: `${req.user.name} created workspace "${workspace.name}"`,
  });

  const populated = await Workspace.findById(workspace._id).populate(
    'members.user',
    'name email avatar avatarColor jobTitle lastSeenAt'
  );

  res.status(201).json({
    success: true,
    workspace: populated,
  });
}

/**
 * POST /api/workspaces/:workspaceId/switch
 */
async function switchWorkspace(req, res) {
  const { workspaceId } = req.params;
  if (!isValidObjectId(workspaceId)) {
    throw new AppError('Invalid workspace ID', 400);
  }

  const workspace = await Workspace.findOne({
    _id: workspaceId,
    'members.user': req.user._id,
  }).populate('members.user', 'name email avatar avatarColor jobTitle lastSeenAt');

  if (!workspace) {
    throw new AppError('Workspace not found or access denied', 404);
  }

  await User.findByIdAndUpdate(req.user._id, { activeWorkspace: workspace._id });

  res.json({
    success: true,
    workspace,
    onlineUserIds: getOnlineUserIds(workspace._id),
  });
}

/**
 * GET /api/workspaces/:workspaceId
 */
async function getWorkspaceDetails(req, res) {
  const workspace = await Workspace.findById(req.workspace._id)
    .populate('owner', 'name email avatar avatarColor')
    .populate('members.user', 'name email avatar avatarColor jobTitle lastSeenAt');

  let invitations = [];
  if (['Admin', 'Manager'].includes(req.workspaceRole)) {
    // Auto-expire overdue pending invitations
    await Invitation.updateMany(
      {
        workspace: workspace._id,
        status: 'pending',
        expiresAt: { $lte: new Date() },
      },
      { status: 'expired' }
    );

    invitations = await Invitation.find({
      workspace: workspace._id,
      status: 'pending',
    })
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 });
  }

  res.json({
    success: true,
    workspace,
    myRole: req.workspaceRole,
    invitations,
    onlineUserIds: getOnlineUserIds(workspace._id),
  });
}

/**
 * PUT /api/workspaces/:workspaceId
 * Admin or Manager
 */
async function updateWorkspace(req, res) {
  const workspace = req.workspace;

  if (req.body.name !== undefined) {
    const name = sanitizeString(req.body.name, 80);
    if (name.length < 2) throw new AppError('Workspace name must be at least 2 characters', 400);
    workspace.name = name;
  }

  if (req.body.description !== undefined) {
    workspace.description = sanitizeString(req.body.description, 300);
  }

  if (req.body.settings && typeof req.body.settings === 'object') {
    if (typeof req.body.settings.allowMemberProjectCreate === 'boolean') {
      workspace.settings.allowMemberProjectCreate =
        req.body.settings.allowMemberProjectCreate;
    }
    if (
      ['Low', 'Medium', 'High', 'Urgent'].includes(
        req.body.settings.defaultTaskPriority
      )
    ) {
      workspace.settings.defaultTaskPriority = req.body.settings.defaultTaskPriority;
    }
  }

  await workspace.save();

  await logActivity({
    workspaceId: workspace._id,
    actorId: req.user._id,
    action: 'workspace_updated',
    description: `${req.user.name} updated workspace settings`,
  });

  const populated = await Workspace.findById(workspace._id).populate(
    'members.user',
    'name email avatar avatarColor jobTitle lastSeenAt'
  );

  res.json({
    success: true,
    workspace: populated,
  });
}

/**
 * POST /api/workspaces/:workspaceId/invitations
 * Admin or Manager
 */
async function inviteMember(req, res) {
  const email = sanitizeString(req.body.email, 160).toLowerCase();
  const role = req.body.role || 'Member';

  if (!isValidEmail(email)) {
    throw new AppError('Please provide a valid email address', 400);
  }
  if (!['Admin', 'Manager', 'Member'].includes(role)) {
    throw new AppError('Invalid role. Allowed: Admin, Manager, Member', 400);
  }
  if (role === 'Admin' && req.workspaceRole !== 'Admin') {
    throw new AppError('Only workspace Admins can invite another Admin', 403);
  }

  const workspace = await Workspace.findById(req.workspace._id).populate(
    'members.user',
    'email'
  );
  const alreadyMember = workspace.members.some(
    (m) => m.user && m.user.email === email
  );
  if (alreadyMember) {
    throw new AppError('This user is already a member of the workspace', 409);
  }

  const existingInvite = await Invitation.findOne({
    workspace: workspace._id,
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });
  if (existingInvite) {
    throw new AppError('A pending invitation already exists for this email', 409);
  }

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  const invitation = await Invitation.create({
    workspace: workspace._id,
    email,
    role,
    invitedBy: req.user._id,
    token,
    expiresAt,
  });

  // If the invited user already has a TaskFlow account, notify them in-app
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    await createNotifications({
      recipientIds: [existingUser._id],
      senderId: req.user._id,
      workspaceId: workspace._id,
      type: 'workspace_invited',
      title: 'Workspace invitation',
      message: `${req.user.name} invited you to join "${workspace.name}" as ${role}.`,
      entityType: 'workspace',
      entityId: workspace._id,
    });
  }

  await logActivity({
    workspaceId: workspace._id,
    actorId: req.user._id,
    action: 'member_invited',
    description: `${req.user.name} invited ${email} as ${role}`,
  });

  const populatedInvite = await Invitation.findById(invitation._id).populate(
    'invitedBy',
    'name email'
  );

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  res.status(201).json({
    success: true,
    invitation: populatedInvite,
    // Documented local-dev fallback when SMTP email transport is not configured
    inviteLink: `${clientUrl}/accept-invite?token=${token}`,
    devNote:
      'SMTP email delivery is not configured in local mode; share the inviteLink or token directly with the teammate.',
  });
}

/**
 * POST /api/workspaces/invitations/accept
 */
async function acceptInvitation(req, res) {
  const token = sanitizeString(req.body.token, 128);
  if (!token) {
    throw new AppError('Invitation token is required', 400);
  }

  const invitation = await Invitation.findOne({ token });
  if (!invitation) {
    throw new AppError('Invitation not found', 404);
  }
  if (invitation.status !== 'pending') {
    throw new AppError(`Invitation is already ${invitation.status}`, 400);
  }
  if (invitation.expiresAt <= new Date()) {
    invitation.status = 'expired';
    await invitation.save();
    throw new AppError('This invitation has expired', 400);
  }

  if (invitation.email !== req.user.email.toLowerCase()) {
    throw new AppError(
      `This invitation was issued for ${invitation.email}. Please log in with that email address.`,
      403
    );
  }

  const workspace = await Workspace.findById(invitation.workspace);
  if (!workspace) {
    throw new AppError('Workspace no longer exists', 404);
  }

  const alreadyMember = workspace.members.some(
    (m) => String(m.user) === String(req.user._id)
  );
  if (!alreadyMember) {
    workspace.members.push({ user: req.user._id, role: invitation.role });
    await workspace.save();
  }

  invitation.status = 'accepted';
  await invitation.save();

  await User.findByIdAndUpdate(req.user._id, { activeWorkspace: workspace._id });

  await logActivity({
    workspaceId: workspace._id,
    actorId: req.user._id,
    action: 'member_joined',
    description: `${req.user.name} joined workspace "${workspace.name}" as ${invitation.role}`,
  });

  res.json({
    success: true,
    message: `Joined ${workspace.name}`,
    workspaceId: workspace._id,
  });
}

/**
 * DELETE /api/workspaces/:workspaceId/invitations/:invitationId
 */
async function revokeInvitation(req, res) {
  const { invitationId } = req.params;
  if (!isValidObjectId(invitationId)) {
    throw new AppError('Invalid invitation ID', 400);
  }

  const invitation = await Invitation.findOne({
    _id: invitationId,
    workspace: req.workspace._id,
  });
  if (!invitation) {
    throw new AppError('Invitation not found', 404);
  }

  invitation.status = 'revoked';
  await invitation.save();

  res.json({ success: true, message: 'Invitation revoked' });
}

/**
 * PUT /api/workspaces/:workspaceId/members/:userId
 * Admin only
 */
async function updateMemberRole(req, res) {
  const { userId } = req.params;
  const { role } = req.body;

  if (!isValidObjectId(userId)) {
    throw new AppError('Invalid user ID', 400);
  }
  if (!['Admin', 'Manager', 'Member'].includes(role)) {
    throw new AppError('Invalid role', 400);
  }

  const workspace = req.workspace;
  const memberIndex = workspace.members.findIndex(
    (m) => String(m.user) === String(userId)
  );
  if (memberIndex === -1) {
    throw new AppError('Member not found in workspace', 404);
  }

  if (String(workspace.owner) === String(userId) && role !== 'Admin') {
    throw new AppError('Workspace owner must remain an Admin', 400);
  }

  workspace.members[memberIndex].role = role;
  await workspace.save();

  const populated = await Workspace.findById(workspace._id).populate(
    'members.user',
    'name email avatar avatarColor jobTitle lastSeenAt'
  );

  res.json({
    success: true,
    workspace: populated,
  });
}

/**
 * DELETE /api/workspaces/:workspaceId/members/:userId
 */
async function removeMember(req, res) {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) {
    throw new AppError('Invalid user ID', 400);
  }

  const workspace = req.workspace;
  const isSelf = String(userId) === String(req.user._id);

  if (!isSelf && req.workspaceRole !== 'Admin') {
    throw new AppError('Only workspace Admins can remove other members', 403);
  }

  if (String(workspace.owner) === String(userId)) {
    throw new AppError('Workspace owner cannot be removed', 400);
  }

  const exists = workspace.members.some((m) => String(m.user) === String(userId));
  if (!exists) {
    throw new AppError('Member not found in workspace', 404);
  }

  workspace.members = workspace.members.filter(
    (m) => String(m.user) !== String(userId)
  );
  await workspace.save();

  // Remove user from projects inside this workspace as well
  await Project.updateMany(
    { workspace: workspace._id },
    { $pull: { members: { user: userId } } }
  );

  const removedUser = await User.findById(userId).select('name activeWorkspace');
  if (removedUser && String(removedUser.activeWorkspace) === String(workspace._id)) {
    const fallbackWs = await Workspace.findOne({ 'members.user': userId }).select('_id');
    removedUser.activeWorkspace = fallbackWs ? fallbackWs._id : null;
    await removedUser.save();
  }

  await logActivity({
    workspaceId: workspace._id,
    actorId: req.user._id,
    action: 'member_removed',
    description: `${req.user.name} removed ${removedUser?.name || 'a member'} from workspace`,
  });

  res.json({ success: true, message: 'Member removed from workspace' });
}

/**
 * GET /api/workspaces/:workspaceId/search?q=...
 */
async function globalSearch(req, res) {
  const q = sanitizeString(req.query.q || '', 100);
  if (!q) {
    return res.json({
      success: true,
      results: { projects: [], tasks: [], members: [] },
    });
  }

  const regex = new RegExp(escapeRegex(q), 'i');

  const projectFilter = { workspace: req.workspace._id };
  if (req.workspaceRole !== 'Admin') {
    projectFilter.$or = [
      { owner: req.user._id },
      { 'members.user': req.user._id },
    ];
  }

  const authorizedProjects = await Project.find(projectFilter).select(
    '_id name key color status'
  );
  const authorizedProjectIds = authorizedProjects.map((p) => p._id);

  const matchingProjects = authorizedProjects
    .filter((p) => regex.test(p.name) || regex.test(p.key))
    .slice(0, 8);

  const matchingTasks = await Task.find({
    project: { $in: authorizedProjectIds },
    $or: [{ title: regex }, { taskKey: regex }, { description: regex }],
  })
    .select('title taskKey status priority dueDate project')
    .populate('project', 'name key color')
    .limit(10)
    .sort({ updatedAt: -1 });

  const wsPopulated = await Workspace.findById(req.workspace._id).populate(
    'members.user',
    'name email avatar avatarColor jobTitle'
  );
  const matchingMembers = wsPopulated.members
    .filter(
      (m) =>
        m.user &&
        (regex.test(m.user.name) ||
          regex.test(m.user.email) ||
          regex.test(m.user.jobTitle || ''))
    )
    .slice(0, 8)
    .map((m) => ({
      ...m.user.toObject(),
      role: m.role,
    }));

  res.json({
    success: true,
    results: {
      projects: matchingProjects,
      tasks: matchingTasks,
      members: matchingMembers,
    },
  });
}

module.exports = {
  listWorkspaces,
  createWorkspace,
  switchWorkspace,
  getWorkspaceDetails,
  updateWorkspace,
  inviteMember,
  acceptInvitation,
  revokeInvitation,
  updateMemberRole,
  removeMember,
  globalSearch,
};
