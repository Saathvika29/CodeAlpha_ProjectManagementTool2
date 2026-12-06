const mongoose = require('mongoose');

const timeEntrySchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    isRunning: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

timeEntrySchema.index({ user: 1, isRunning: 1 });
timeEntrySchema.index({ task: 1, startTime: -1 });
timeEntrySchema.index({ workspace: 1, user: 1, startTime: -1 });

module.exports = mongoose.model('TimeEntry', timeEntrySchema);
