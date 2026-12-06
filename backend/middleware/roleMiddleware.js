const Workspace = require('../models/Workspace');
const Project = require('../models/Project');
const { isValidObjectId, AppError } = require('../utils/validators');

/**
 * Resolve workspace ID from params, body, query, or x-workspace-id header,
 * verify membership, and optionally enforce allowed workspace roles.
 */
function requireWorkspaceAccess(allowedRoles = ['Admin', 'Manager', 'Member']) {
  return async (req, res, next) => {
    const workspaceId =
      req.params.workspaceId ||
      req.body?.workspaceId ||
      req.query?.workspaceId ||
      req.headers['x-workspace-id'] ||
      req.user?.activeWorkspace;

    if (!workspaceId || !isValidObjectId(workspaceId)) {
      return next(new AppError('Valid workspace ID is required', 400));
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return next(new AppError('Workspace not found', 404));
    }

    const member = workspace.members.find(
      (m) => String(m.user) === String(req.user._id)
    );
    if (!member) {
      return next(new AppError('Access denied: you are not a member of this workspace', 403));
    }

    if (!allowedRoles.includes(member.role)) {
      return next(
        new AppError(
          `Insufficient permissions: requires ${allowedRoles.join(' or ')} role`,
          403
        )
      );
    }

    req.workspace = workspace;
    req.workspaceRole = member.role;
    next();
  };
}

/**
 * Check if a user is authorized to view/access a specific project.
 * Authorized if: project owner, project member, or Workspace Admin.
 */
async function checkProjectMembership(project, userId, workspaceRole) {
  if (!project) return false;
  if (workspaceRole === 'Admin') return true;
  if (String(project.owner) === String(userId)) return true;
  return project.members.some((m) => String(m.user) === String(userId));
}

/**
 * Middleware to load req.project and req.workspace and enforce membership.
 */
async function requireProjectAccess(req, res, next) {
  const projectId = req.params.projectId || req.params.id || req.body?.projectId;
  if (!projectId || !isValidObjectId(projectId)) {
    return next(new AppError('Valid project ID is required', 400));
  }

  const project = await Project.findById(projectId);
  if (!project) {
    return next(new AppError('Project not found', 404));
  }

  const workspace = await Workspace.findById(project.workspace);
  if (!workspace) {
    return next(new AppError('Workspace not found', 404));
  }

  const wsMember = workspace.members.find(
    (m) => String(m.user) === String(req.user._id)
  );
  if (!wsMember) {
    return next(new AppError('Access denied: not a member of this workspace', 403));
  }

  const hasAccess = await checkProjectMembership(project, req.user._id, wsMember.role);
  if (!hasAccess) {
    return next(new AppError('Access denied: you are not a member of this project', 403));
  }

  req.project = project;
  req.workspace = workspace;
  req.workspaceRole = wsMember.role;
  next();
}

module.exports = {
  requireWorkspaceAccess,
  requireProjectAccess,
  checkProjectMembership,
};
