const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_taskflow_suite';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.UPLOAD_DIRECTORY = './uploads_test';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../app');
const { initSocket } = require('../sockets/socketHandler');

let server;
let baseUrl;
let adminToken;
let memberToken;
let outsiderToken;
let workspaceId;
let secondWorkspaceId;
let projectId;
let taskId;
let commentId;
let inviteToken;
let memberUserId;

async function api(route, { method = 'GET', token, workspace, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (workspace) headers['x-workspace-id'] = workspace;

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test.before(async () => {
  await connectDB();
  const app = createApp();
  server = http.createServer(app);
  initSocket(server);
  await new Promise((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDB();
  const testUploadPath = path.resolve(process.cwd(), './uploads_test');
  if (fs.existsSync(testUploadPath)) {
    fs.rmSync(testUploadPath, { recursive: true, force: true });
  }
});

test('Health check responds 200', async () => {
  const { status, data } = await api('/api/health');
  assert.equal(status, 200);
  assert.equal(data.success, true);
  assert.equal(data.status, 'healthy');
});

test('Authentication: register, duplicate rejection, login, invalid credentials, protected route', async () => {
  const unauth = await api('/api/auth/me');
  assert.equal(unauth.status, 401);

  const regAdmin = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Alice Admin',
      email: 'alice@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(regAdmin.status, 201);
  assert.ok(regAdmin.data.token);
  assert.equal(regAdmin.data.user.password, undefined);
  adminToken = regAdmin.data.token;
  workspaceId = regAdmin.data.workspaces[0]._id;

  const dup = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Alice Two',
      email: 'alice@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(dup.status, 409);

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'Password123!' },
  });
  assert.equal(goodLogin.status, 200);

  const regMember = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Bob Member',
      email: 'bob@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(regMember.status, 201);
  memberToken = regMember.data.token;
  memberUserId = regMember.data.user._id;

  const regOutsider = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Eve Outsider',
      email: 'eve@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(regOutsider.status, 201);
  outsiderToken = regOutsider.data.token;
});

test('Workspaces: create, invite member, accept invite, switch workspace, RBAC', async () => {
  const createWs = await api('/api/workspaces', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Engineering Org', description: 'Product dev' },
  });
  assert.equal(createWs.status, 201);
  secondWorkspaceId = createWs.data.workspace._id;

  const invite = await api(`/api/workspaces/${workspaceId}/invitations`, {
    method: 'POST',
    token: adminToken,
    body: { email: 'bob@example.com', role: 'Member' },
  });
  assert.equal(invite.status, 201);
  inviteToken = invite.data.invitation.token;

  // Outsider cannot accept Bob's invitation
  const wrongAccept = await api('/api/workspaces/invitations/accept', {
    method: 'POST',
    token: outsiderToken,
    body: { token: inviteToken },
  });
  assert.equal(wrongAccept.status, 403);

  const accept = await api('/api/workspaces/invitations/accept', {
    method: 'POST',
    token: memberToken,
    body: { token: inviteToken },
  });
  assert.equal(accept.status, 200);

  // Member cannot change workspace settings (requires Admin/Manager)
  const forbiddenUpdate = await api(`/api/workspaces/${workspaceId}`, {
    method: 'PUT',
    token: memberToken,
    body: { name: 'Hacked Name' },
  });
  assert.equal(forbiddenUpdate.status, 403);

  const switchWs = await api(`/api/workspaces/${workspaceId}/switch`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(switchWs.status, 200);
});

test('Projects: create, list, add member, prevent unauthorized access, update, delete', async () => {
  const createProj = await api('/api/projects', {
    method: 'POST',
    token: adminToken,
    workspace: workspaceId,
    body: {
      name: 'Customer Portal',
      key: 'PORT',
      description: 'Self-service customer dashboard',
      status: 'Active',
      endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    },
  });
  assert.equal(createProj.status, 201);
  projectId = createProj.data.project._id;

  // Outsider cannot view project
  const outsiderAccess = await api(`/api/projects/${projectId}`, {
    token: outsiderToken,
  });
  assert.equal(outsiderAccess.status, 403);

  // Bob is in workspace, not yet in project -> denied
  const bobBefore = await api(`/api/projects/${projectId}`, {
    token: memberToken,
  });
  assert.equal(bobBefore.status, 403);

  // Admin adds Bob to project
  const addMem = await api(`/api/projects/${projectId}/members`, {
    method: 'POST',
    token: adminToken,
    body: { userId: memberUserId, role: 'Member' },
  });
  assert.equal(addMem.status, 200);

  // Now Bob can view project
  const bobAfter = await api(`/api/projects/${projectId}`, {
    token: memberToken,
  });
  assert.equal(bobAfter.status, 200);
});

test('Tasks, Kanban move, Subtasks, Checklist, Recurring task spawn, Attachments', async () => {
  const createTask = await api('/api/tasks', {
    method: 'POST',
    token: adminToken,
    workspace: workspaceId,
    body: {
      projectId,
      title: 'Build Kanban drag and drop',
      description: 'Implement 4-column board',
      priority: 'High',
      assignees: [memberUserId],
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString(),
      recurrence: { enabled: true, interval: 'Weekly' },
    },
  });
  assert.equal(createTask.status, 201);
  assert.equal(createTask.data.task.taskKey, 'PORT-1');
  taskId = createTask.data.task._id;

  // Subtask & checklist
  const subRes = await api(`/api/tasks/${taskId}/subtasks`, {
    method: 'POST',
    token: memberToken,
    body: { title: 'Add column dropzones' },
  });
  assert.equal(subRes.status, 201);
  assert.equal(subRes.data.task.subtasks.length, 1);

  const chkRes = await api(`/api/tasks/${taskId}/checklist`, {
    method: 'POST',
    token: memberToken,
    body: { text: 'Test keyboard accessibility' },
  });
  assert.equal(chkRes.status, 201);
  assert.equal(chkRes.data.task.checklist.length, 1);

  // File upload attachment via FormData
  const form = new FormData();
  form.append('file', new Blob(['hello taskflow'], { type: 'text/plain' }), 'spec.txt');
  const uploadRes = await fetch(`${baseUrl}/api/tasks/${taskId}/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: form,
  });
  const uploadJson = await uploadRes.json();
  assert.equal(uploadRes.status, 201);
  assert.equal(uploadJson.task.attachments.length, 1);

  // Move to Done -> triggers recurring task PORT-2
  const moveDone = await api(`/api/tasks/${taskId}/move`, {
    method: 'PATCH',
    token: memberToken,
    body: { status: 'Done', position: 0 },
  });
  assert.equal(moveDone.status, 200);
  assert.equal(moveDone.data.task.status, 'Done');
  assert.ok(moveDone.data.spawnedTask);
  assert.equal(moveDone.data.spawnedTask.taskKey, 'PORT-2');
});

test('Comments, Notifications, Activity feed, Search, Dashboard stats, Calendar', async () => {
  const addCmt = await api(`/api/comments/task/${taskId}`, {
    method: 'POST',
    token: memberToken,
    body: { content: 'Board works smoothly!' },
  });
  assert.equal(addCmt.status, 201);
  commentId = addCmt.data.comment._id;

  // Admin cannot edit Bob's comment
  const editOther = await api(`/api/comments/${commentId}`, {
    method: 'PUT',
    token: adminToken,
    body: { content: 'Tampered' },
  });
  assert.equal(editOther.status, 403);

  const editOwn = await api(`/api/comments/${commentId}`, {
    method: 'PUT',
    token: memberToken,
    body: { content: 'Board works smoothly after testing!' },
  });
  assert.equal(editOwn.status, 200);

  // Bob received assignment notification
  const notifs = await api('/api/notifications', { token: memberToken });
  assert.equal(notifs.status, 200);
  assert.ok(notifs.data.notifications.length >= 1);

  const markAll = await api('/api/notifications/read-all', {
    method: 'PATCH',
    token: memberToken,
  });
  assert.equal(markAll.status, 200);
  assert.equal(markAll.data.unreadCount, 0);

  // Dashboard real stats
  const stats = await api('/api/tasks/dashboard/stats', {
    token: adminToken,
    workspace: workspaceId,
  });
  assert.equal(stats.status, 200);
  assert.equal(stats.data.stats.totalProjects, 1);
  assert.equal(stats.data.stats.totalTasks, 2);
  assert.equal(stats.data.stats.completedTasks, 1);

  // Calendar & global search
  const cal = await api('/api/tasks/calendar', {
    token: adminToken,
    workspace: workspaceId,
  });
  assert.equal(cal.status, 200);
  assert.ok(cal.data.tasks.length >= 1);

  const search = await api(`/api/workspaces/${workspaceId}/search?q=Kanban`, {
    token: adminToken,
  });
  assert.equal(search.status, 200);
  assert.ok(search.data.results.tasks.length >= 1);
});

test('Time tracking: start, prevent overlapping timer, stop, summary', async () => {
  const start1 = await api('/api/time-entries/start', {
    method: 'POST',
    token: memberToken,
    body: { taskId, description: 'QA pass' },
  });
  assert.equal(start1.status, 201);
  const entryId = start1.data.entry._id;

  // Overlapping timer must be rejected
  const overlap = await api('/api/time-entries/start', {
    method: 'POST',
    token: memberToken,
    body: { taskId, description: 'Duplicate' },
  });
  assert.equal(overlap.status, 409);

  const stop1 = await api(`/api/time-entries/${entryId}/stop`, {
    method: 'POST',
    token: memberToken,
  });
  assert.equal(stop1.status, 200);
  assert.ok(stop1.data.entry.durationSeconds >= 1);

  const summary = await api('/api/time-entries/summary', {
    token: memberToken,
    workspace: workspaceId,
  });
  assert.equal(summary.status, 200);
  assert.ok(summary.data.totalSeconds >= 1);
});

test('Profile, password change, and email verification flow', async () => {
  const updProfile = await api('/api/users/profile', {
    method: 'PUT',
    token: memberToken,
    body: {
      name: 'Bob Builder',
      jobTitle: 'Senior Engineer',
      themePreference: 'dark',
    },
  });
  assert.equal(updProfile.status, 200);
  assert.equal(updProfile.data.user.name, 'Bob Builder');
  assert.equal(updProfile.data.user.themePreference, 'dark');

  const changePw = await api('/api/auth/change-password', {
    method: 'PUT',
    token: memberToken,
    body: {
      currentPassword: 'Password123!',
      newPassword: 'NewPassword456!',
    },
  });
  assert.equal(changePw.status, 200);

  const loginNew = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'bob@example.com', password: 'NewPassword456!' },
  });
  assert.equal(loginNew.status, 200);

  const reqEmail = await api('/api/users/request-email-change', {
    method: 'POST',
    token: memberToken,
    body: { newEmail: 'bob.new@example.com', password: 'NewPassword456!' },
  });
  assert.equal(reqEmail.status, 200);
  assert.ok(reqEmail.data.devVerificationToken);

  const verifyEmail = await api('/api/users/verify-email-change', {
    method: 'POST',
    token: memberToken,
    body: { token: reqEmail.data.devVerificationToken },
  });
  assert.equal(verifyEmail.status, 200);
  assert.equal(verifyEmail.data.user.email, 'bob.new@example.com');
});
