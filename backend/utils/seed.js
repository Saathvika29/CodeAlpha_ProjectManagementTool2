require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');

async function seedIfEmpty() {
  const existing = await User.findOne({ email: 'alex@taskflow.dev' });
  if (existing) {
    return false;
  }

  const alex = await User.create({
    name: 'Alex Rivera',
    email: 'alex@taskflow.dev',
    password: 'Password123!',
    jobTitle: 'Engineering Lead',
    avatarColor: '#4F46E5',
  });

  const priya = await User.create({
    name: 'Priya Nair',
    email: 'priya@taskflow.dev',
    password: 'Password123!',
    jobTitle: 'Product Designer',
    avatarColor: '#0D9488',
  });

  const marcus = await User.create({
    name: 'Marcus Chen',
    email: 'marcus@taskflow.dev',
    password: 'Password123!',
    jobTitle: 'Backend Engineer',
    avatarColor: '#D97706',
  });

  const workspace = await Workspace.create({
    name: 'Acme Core Platform',
    slug: 'acme-core-platform',
    description: 'Primary engineering and product delivery workspace',
    owner: alex._id,
    members: [
      { user: alex._id, role: 'Admin' },
      { user: priya._id, role: 'Manager' },
      { user: marcus._id, role: 'Member' },
    ],
  });

  await User.updateMany(
    { _id: { $in: [alex._id, priya._id, marcus._id] } },
    { activeWorkspace: workspace._id }
  );

  const now = new Date();
  const day = 24 * 60 * 60 * 1000;

  const coreApi = await Project.create({
    workspace: workspace._id,
    name: 'Core API v2 Migration',
    key: 'API',
    description: 'Migrate legacy endpoints to modular Express 5 services with strict validation.',
    owner: alex._id,
    members: [
      { user: alex._id, role: 'Lead' },
      { user: marcus._id, role: 'Member' },
      { user: priya._id, role: 'Member' },
    ],
    status: 'Active',
    color: '#4F46E5',
    startDate: new Date(now.getTime() - 10 * day),
    endDate: new Date(now.getTime() + 18 * day),
    taskSequence: 4,
    milestones: [
      { title: 'Schema Freeze', dueDate: new Date(now.getTime() + 4 * day), completed: false },
      { title: 'Beta Rollout', dueDate: new Date(now.getTime() + 14 * day), completed: false },
    ],
  });

  const designSys = await Project.create({
    workspace: workspace._id,
    name: 'Design System Refresh',
    key: 'DSN',
    description: 'Standardize typography, spacing tokens, and accessible form components.',
    owner: priya._id,
    members: [
      { user: priya._id, role: 'Lead' },
      { user: alex._id, role: 'Member' },
    ],
    status: 'Active',
    color: '#0D9488',
    startDate: new Date(now.getTime() - 6 * day),
    endDate: new Date(now.getTime() + 12 * day),
    taskSequence: 2,
  });

  const tasks = await Task.insertMany([
    {
      workspace: workspace._id,
      project: coreApi._id,
      taskKey: 'API-1',
      title: 'Implement JWT rotation and middleware hardening',
      description: 'Ensure all protected endpoints enforce role and workspace boundaries.',
      status: 'Done',
      priority: 'High',
      position: 0,
      assignees: [alex._id],
      reporter: alex._id,
      dueDate: new Date(now.getTime() - 2 * day),
      completedAt: new Date(now.getTime() - 1 * day),
      labels: [{ name: 'Security', color: '#DC2626' }],
      subtasks: [
        { title: 'Add bearer token check', completed: true },
        { title: 'Add workspace role guard', completed: true },
      ],
    },
    {
      workspace: workspace._id,
      project: coreApi._id,
      taskKey: 'API-2',
      title: 'Optimize task query indexes and pagination',
      description: 'Add compound indexes for status, priority, and due date queries.',
      status: 'In Progress',
      priority: 'Urgent',
      position: 0,
      assignees: [marcus._id],
      reporter: alex._id,
      dueDate: new Date(now.getTime() + 1 * day),
      labels: [{ name: 'Performance', color: '#D97706' }],
      checklist: [
        { text: 'Verify explain plan on tasks', completed: true },
        { text: 'Benchmark 500 task rows', completed: false },
      ],
    },
    {
      workspace: workspace._id,
      project: coreApi._id,
      taskKey: 'API-3',
      title: 'Document invitation token fallback behavior',
      description: 'Add clear local development instructions when SMTP is unconfigured.',
      status: 'In Review',
      priority: 'Medium',
      position: 0,
      assignees: [alex._id, marcus._id],
      reporter: priya._id,
      dueDate: new Date(now.getTime() + 3 * day),
      labels: [{ name: 'Docs', color: '#2563EB' }],
    },
    {
      workspace: workspace._id,
      project: coreApi._id,
      taskKey: 'API-4',
      title: 'Weekly dependency security audit',
      description: 'Review npm audit report and outdated packages.',
      status: 'To Do',
      priority: 'Low',
      position: 0,
      assignees: [marcus._id],
      reporter: alex._id,
      dueDate: new Date(now.getTime() - 1 * day),
      recurrence: { enabled: true, interval: 'Weekly' },
    },
    {
      workspace: workspace._id,
      project: designSys._id,
      taskKey: 'DSN-1',
      title: 'Finalize dark theme contrast tokens',
      description: 'Check WCAG AA contrast across badges, tables, and inputs.',
      status: 'In Progress',
      priority: 'High',
      position: 0,
      assignees: [priya._id],
      reporter: priya._id,
      dueDate: new Date(now.getTime() + 2 * day),
      labels: [{ name: 'UI', color: '#0D9488' }],
    },
    {
      workspace: workspace._id,
      project: designSys._id,
      taskKey: 'DSN-2',
      title: 'Audit mobile Kanban drawer ergonomics',
      description: 'Verify column tabs and status pills on 375px viewport.',
      status: 'To Do',
      priority: 'Medium',
      position: 0,
      assignees: [priya._id, alex._id],
      reporter: alex._id,
      dueDate: new Date(now.getTime() + 5 * day),
    },
  ]);

  await Comment.create({
    workspace: workspace._id,
    project: coreApi._id,
    task: tasks[1]._id,
    author: alex._id,
    content: 'Please keep page size capped at 200 items max so responses stay sub-50ms.',
  });
  await Task.findByIdAndUpdate(tasks[1]._id, { commentCount: 1 });

  await Activity.create([
    {
      workspace: workspace._id,
      project: coreApi._id,
      actor: alex._id,
      action: 'project_created',
      description: 'Alex Rivera created project Core API v2 Migration (API)',
    },
    {
      workspace: workspace._id,
      project: coreApi._id,
      task: tasks[0]._id,
      actor: alex._id,
      action: 'task_completed',
      description: 'Alex Rivera completed API-1: Implement JWT rotation and middleware hardening',
    },
    {
      workspace: workspace._id,
      project: coreApi._id,
      task: tasks[1]._id,
      actor: alex._id,
      action: 'comment_added',
      description: 'Alex Rivera commented on API-2',
    },
  ]);

  await Notification.create({
    recipient: alex._id,
    sender: priya._id,
    workspace: workspace._id,
    project: coreApi._id,
    type: 'task_assigned',
    title: 'Assigned to API-3',
    message: 'Priya Nair assigned you to "Document invitation token fallback behavior".',
    entityType: 'task',
    entityId: tasks[2]._id,
  });

  console.log('[Seed] Seeded users: alex@taskflow.dev / priya@taskflow.dev / marcus@taskflow.dev (Password123!)');
  return true;
}

if (require.main === module) {
  connectDB()
    .then(() => seedIfEmpty())
    .then(() => disconnectDB())
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = { seedIfEmpty };
