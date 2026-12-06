const express = require('express');
const { listActivities } = require('../controllers/activityController');
const { protect } = require('../middleware/authMiddleware');
const { requireWorkspaceAccess } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);
router.get(
  '/',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  listActivities
);

module.exports = router;
