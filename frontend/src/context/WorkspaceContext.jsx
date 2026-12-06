/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL, getApiErrorMessage } from '../services/api';
import { workspaceService } from '../services/workspaceService';
import { collaborationService } from '../services/collaborationService';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { user, workspaces, setWorkspaces, refreshMe } = useAuth();
  const { addToast } = useToast();

  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [myRole, setMyRole] = useState('Member');
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTimer, setActiveTimer] = useState(null);
  const [timerElapsed, setTimerElapsed] = useState(0);
  const [socket, setSocket] = useState(null);

  const socketRef = useRef(null);

  const activeWorkspaceId =
    user?.activeWorkspace ||
    localStorage.getItem('taskflow_workspace_id') ||
    workspaces?.[0]?._id ||
    null;

  const loadWorkspaceDetails = useCallback(
    async (wsId) => {
      if (!wsId || !user) return;
      try {
        localStorage.setItem('taskflow_workspace_id', wsId);
        const data = await workspaceService.getDetails(wsId);
        setActiveWorkspace(data.workspace);
        setMyRole(data.myRole);
        setOnlineUserIds(data.onlineUserIds || []);
      } catch (err) {
        console.error('Failed to load workspace details', err);
      }
    },
    [user]
  );

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await collaborationService.listNotifications({ limit: 30 });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore
    }
  }, [user]);

  const loadActiveTimer = useCallback(async () => {
    if (!user) return;
    try {
      const data = await collaborationService.getActiveTimer();
      setActiveTimer(data.activeEntry || null);
    } catch {
      // ignore
    }
  }, [user]);

  // Tick timer seconds every second when running
  useEffect(() => {
    if (!activeTimer?.isRunning || !activeTimer?.startTime) {
      setTimerElapsed(0);
      return;
    }
    const compute = () =>
      Math.max(
        0,
        Math.floor((Date.now() - new Date(activeTimer.startTime).getTime()) / 1000)
      );
    setTimerElapsed(compute());
    const id = setInterval(() => setTimerElapsed(compute()), 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  // Initialize Socket.IO connection when user is authenticated
  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
      }
      setActiveWorkspace(null);
      setNotifications([]);
      setUnreadCount(0);
      setActiveTimer(null);
      return;
    }

    const token = localStorage.getItem('taskflow_token');
    const socketUrl = import.meta.env.VITE_SOCKET_URL || SERVER_URL;
    const sock = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = sock;
    setSocket(sock);

    sock.on('presence:update', (payload) => {
      setOnlineUserIds(payload.onlineUserIds || []);
    });

    sock.on('notification:new', (notif) => {
      setNotifications((prev) => [notif, ...prev.slice(0, 29)]);
      setUnreadCount((c) => c + 1);
      addToast(notif.message, { title: notif.title, type: 'info' });
    });

    sock.on('timer:updated', (entry) => {
      setActiveTimer(entry);
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [user, addToast]);

  // Load workspace details + join socket room when activeWorkspaceId changes
  useEffect(() => {
    if (!user || !activeWorkspaceId) return;
    loadWorkspaceDetails(activeWorkspaceId);
    loadNotifications();
    loadActiveTimer();
    if (socketRef.current) {
      socketRef.current.emit('workspace:join', activeWorkspaceId);
    }
  }, [user, activeWorkspaceId, loadWorkspaceDetails, loadNotifications, loadActiveTimer]);

  const switchWorkspace = async (workspaceId) => {
    const data = await workspaceService.switchWorkspace(workspaceId);
    localStorage.setItem('taskflow_workspace_id', workspaceId);
    setActiveWorkspace(data.workspace);
    setOnlineUserIds(data.onlineUserIds || []);
    await refreshMe();
    if (socketRef.current) {
      socketRef.current.emit('workspace:join', workspaceId);
    }
    return data.workspace;
  };

  const createWorkspace = async (payload) => {
    const data = await workspaceService.create(payload);
    localStorage.setItem('taskflow_workspace_id', data.workspace._id);
    setWorkspaces((prev) => [...prev, data.workspace]);
    setActiveWorkspace(data.workspace);
    setMyRole('Admin');
    await refreshMe();
    if (socketRef.current) {
      socketRef.current.emit('workspace:join', data.workspace._id);
    }
    return data.workspace;
  };

  const startTimer = async (taskId, description = '') => {
    try {
      const data = await collaborationService.startTimer(taskId, description);
      setActiveTimer(data.entry);
      addToast(`Timer started for ${data.entry.task?.taskKey || 'task'}`, {
        type: 'success',
      });
      return data.entry;
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Could not start timer'), { type: 'error' });
      throw err;
    }
  };

  const stopTimer = async (description) => {
    if (!activeTimer) return null;
    try {
      const data = await collaborationService.stopTimer(activeTimer._id, description);
      setActiveTimer(null);
      addToast('Time entry saved', { type: 'success' });
      return data;
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Could not stop timer'), { type: 'error' });
      throw err;
    }
  };

  const markNotificationRead = async (id) => {
    const data = await collaborationService.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, read: true } : n))
    );
    setUnreadCount(data.unreadCount);
  };

  const markAllNotificationsRead = async () => {
    await collaborationService.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  return (
    <WorkspaceContext.Provider
      value={{
        activeWorkspace,
        activeWorkspaceId,
        myRole,
        onlineUserIds,
        notifications,
        unreadCount,
        activeTimer,
        timerElapsed,
        socket,
        loadWorkspaceDetails,
        loadNotifications,
        switchWorkspace,
        createWorkspace,
        startTimer,
        stopTimer,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
