const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const Project = require('../models/Project');
const { isValidObjectId } = require('../utils/validators');

let ioInstance = null;
// Map<workspaceId, Map<userId, Set<socketId>>>
const workspacePresence = new Map();

function getOnlineUserIds(workspaceId) {
  const wsMap = workspacePresence.get(String(workspaceId));
  if (!wsMap) return [];
  return Array.from(wsMap.keys());
}

function addPresence(workspaceId, userId, socketId) {
  const wsKey = String(workspaceId);
  const uKey = String(userId);
  if (!workspacePresence.has(wsKey)) {
    workspacePresence.set(wsKey, new Map());
  }
  const wsMap = workspacePresence.get(wsKey);
  if (!wsMap.has(uKey)) {
    wsMap.set(uKey, new Set());
  }
  wsMap.get(uKey).add(socketId);
}

function removeSocketPresence(socketId) {
  const affectedWorkspaces = [];
  for (const [wsKey, wsMap] of workspacePresence.entries()) {
    let changed = false;
    for (const [uKey, sockets] of wsMap.entries()) {
      if (sockets.has(socketId)) {
        sockets.delete(socketId);
        changed = true;
        if (sockets.size === 0) {
          wsMap.delete(uKey);
        }
      }
    }
    if (changed) {
      affectedWorkspaces.push(wsKey);
    }
    if (wsMap.size === 0) {
      workspacePresence.delete(wsKey);
    }
  }
  return affectedWorkspaces;
}

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user) {
        return next(new Error('User not found'));
      }
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);

    socket.on('workspace:join', async (workspaceId) => {
      if (!isValidObjectId(workspaceId)) return;
      const ws = await Workspace.findOne({
        _id: workspaceId,
        'members.user': userId,
      }).select('_id');
      if (!ws) return;

      // Leave previous workspace rooms
      for (const room of socket.rooms) {
        if (room.startsWith('workspace:') && room !== `workspace:${workspaceId}`) {
          socket.leave(room);
        }
      }

      socket.join(`workspace:${workspaceId}`);
      addPresence(workspaceId, userId, socket.id);
      ioInstance.to(`workspace:${workspaceId}`).emit('presence:update', {
        workspaceId: String(workspaceId),
        onlineUserIds: getOnlineUserIds(workspaceId),
      });
    });

    socket.on('project:join', async (projectId) => {
      if (!isValidObjectId(projectId)) return;
      const project = await Project.findById(projectId).select('workspace owner members');
      if (!project) return;
      const ws = await Workspace.findOne({
        _id: project.workspace,
        'members.user': userId,
      }).select('members');
      if (!ws) return;

      const member = ws.members.find((m) => String(m.user) === userId);
      const isProjectMember =
        member?.role === 'Admin' ||
        String(project.owner) === userId ||
        project.members.some((m) => String(m.user) === userId);
      if (!isProjectMember) return;

      socket.join(`project:${projectId}`);
    });

    socket.on('project:leave', (projectId) => {
      if (isValidObjectId(projectId)) {
        socket.leave(`project:${projectId}`);
      }
    });

    socket.on('disconnect', async () => {
      const affected = removeSocketPresence(socket.id);
      for (const wsId of affected) {
        ioInstance.to(`workspace:${wsId}`).emit('presence:update', {
          workspaceId: wsId,
          onlineUserIds: getOnlineUserIds(wsId),
        });
      }
      await User.findByIdAndUpdate(userId, { lastSeenAt: new Date() }).catch(() => {});
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

module.exports = { initSocket, getIO, getOnlineUserIds };
