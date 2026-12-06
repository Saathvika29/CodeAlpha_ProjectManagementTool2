const express = require('express');
const {
  getActiveTimer,
  getTimeSummary,
  startTimer,
  stopTimer,
  deleteTimeEntry,
} = require('../controllers/timeTrackingController');
const { protect } = require('../middleware/authMiddleware');
const { requireWorkspaceAccess } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/active', getActiveTimer);
router.get(
  '/summary',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  getTimeSummary
);
router.post('/start', startTimer);
router.post('/:entryId/stop', stopTimer);
router.delete('/:entryId', deleteTimeEntry);

module.exports = router;
