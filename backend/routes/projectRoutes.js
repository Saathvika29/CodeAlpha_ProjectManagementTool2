const express = require('express');
const {
  listProjects,
  createProject,
  getProjectDetails,
  updateProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
} = require('../controllers/projectController');
const { protect } = require('../middleware/authMiddleware');
const {
  requireWorkspaceAccess,
  requireProjectAccess,
} = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get(
  '/',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  listProjects
);
router.post(
  '/',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  createProject
);

router.get('/:projectId', requireProjectAccess, getProjectDetails);
router.put('/:projectId', requireProjectAccess, updateProject);
router.delete('/:projectId', requireProjectAccess, deleteProject);
router.post('/:projectId/members', requireProjectAccess, addProjectMember);
router.delete(
  '/:projectId/members/:userId',
  requireProjectAccess,
  removeProjectMember
);

module.exports = router;
