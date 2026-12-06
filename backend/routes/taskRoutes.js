const express = require('express');
const {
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
} = require('../controllers/taskController');
const { protect } = require('../middleware/authMiddleware');
const { requireWorkspaceAccess } = require('../middleware/roleMiddleware');
const { uploadAttachment } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

router.get(
  '/dashboard/stats',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  getDashboardStats
);
router.get(
  '/calendar',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  getCalendarData
);

router.get(
  '/',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  listTasks
);
router.post(
  '/',
  requireWorkspaceAccess(['Admin', 'Manager', 'Member']),
  createTask
);

router.get('/:taskId', getTaskDetails);
router.put('/:taskId', updateTask);
router.patch('/:taskId/move', moveTaskKanban);
router.delete('/:taskId', deleteTask);

router.post('/:taskId/subtasks', addSubtask);
router.patch('/:taskId/subtasks/:subtaskId', updateSubtask);
router.delete('/:taskId/subtasks/:subtaskId', deleteSubtask);

router.post('/:taskId/checklist', addChecklistItem);
router.patch('/:taskId/checklist/:itemId', updateChecklistItem);
router.delete('/:taskId/checklist/:itemId', deleteChecklistItem);

router.post(
  '/:taskId/attachments',
  uploadAttachment.single('file'),
  uploadTaskAttachment
);
router.delete('/:taskId/attachments/:attachmentId', deleteTaskAttachment);

module.exports = router;
