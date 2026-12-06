const express = require('express');
const {
  updateProfile,
  requestEmailChange,
  verifyEmailChange,
  uploadUserAvatar,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { uploadAvatar } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);
router.put('/profile', updateProfile);
router.post('/request-email-change', requestEmailChange);
router.post('/verify-email-change', verifyEmailChange);
router.post('/avatar', uploadAvatar.single('avatar'), uploadUserAvatar);

module.exports = router;
