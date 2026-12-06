const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    avatar: {
      type: String,
      default: '',
    },
    avatarColor: {
      type: String,
      default: '#4F46E5',
    },
    jobTitle: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Team Member',
    },
    activeWorkspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    themePreference: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'light',
    },
    notificationPreferences: {
      taskAssigned: { type: Boolean, default: true },
      projectInvite: { type: Boolean, default: true },
      newComment: { type: Boolean, default: true },
      statusChanged: { type: Boolean, default: true },
      deadlineApproaching: { type: Boolean, default: true },
      taskCompleted: { type: Boolean, default: true },
    },
    pendingEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      select: false,
    },
    emailVerificationToken: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      default: null,
      select: false,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.toSafeJSON = function () {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    avatar: this.avatar,
    avatarColor: this.avatarColor,
    jobTitle: this.jobTitle,
    activeWorkspace: this.activeWorkspace,
    themePreference: this.themePreference,
    notificationPreferences: this.notificationPreferences,
    lastSeenAt: this.lastSeenAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
