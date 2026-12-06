const Activity = require('../models/Activity');
const Project = require('../models/Project');
const { isValidObjectId, AppError } = require('../utils/validators');

/**
 * GET /api/activities
 */
async function listActivities(req, res) {
  const projectFilter = { workspace: req.workspace._id };
  if (req.workspaceRole !== 'Admin') {
    projectFilter.$or = [{ owner: req.user._id }, { 'members.user': req.user._id }];
  }
  const authorizedProjects = await Project.find(projectFilter).select('_id');
  const authorizedIds = authorizedProjects.map((p) => p._id);

  const filter = {
    workspace: req.workspace._id,
    $or: [{ project: { $in: authorizedIds } }, { project: null }],
  };

  if (req.query.projectId) {
    if (!isValidObjectId(req.query.projectId)) {
      throw new AppError('Invalid projectId', 400);
    }
    const allowed = authorizedIds.some(
      (id) => String(id) === String(req.query.projectId)
    );
    if (!allowed) throw new AppError('Access denied to project activity', 403);
    filter.project = req.query.projectId;
    delete filter.$or;
  }

  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
  const activities = await Activity.find(filter)
    .populate('actor', 'name email avatar avatarColor jobTitle')
    .populate('project', 'name key color')
    .populate('task', 'title taskKey')
    .sort({ createdAt: -1 })
    .limit(limit);

  res.json({ success: true, activities });
}

module.exports = { listActivities };
