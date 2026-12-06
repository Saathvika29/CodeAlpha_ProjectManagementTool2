const express = require('express');
const {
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
} = require('../controllers/workspaceController');
const { protect } = require('../middleware/authMiddleware');
const { requireWorkspaceAccess } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listWorkspaces);
router.post('/', createWorkspace);
router.post('/invitations/accept', acceptInvitation);
router.post('/:workspaceId/switch', switchWorkspace);

router.get(
  '/:workspaceId',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  getWorkspaceDetails
);
router.put(
  '/:workspaceId',
  requireWorkspaceAccess(['Admin', 'Manager']),
  updateWorkspace
);
router.get(
  '/:workspaceId/search',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  globalSearch
);
router.post(
  '/:workspaceId/invitations',
  requireWorkspaceAccess(['Admin', 'Manager']),
  inviteMember
);
router.delete(
  '/:workspaceId/invitations/:invitationId',
  requireWorkspaceAccess(['Admin', 'Manager']),
  revokeInvitation
);
router.put(
  '/:workspaceId/members/:userId',
  requireWorkspaceAccess(['Admin']),
  updateMemberRole
);
router.delete(
  '/:workspaceId/members/:userId',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  removeMember
);

module.exports = router;
