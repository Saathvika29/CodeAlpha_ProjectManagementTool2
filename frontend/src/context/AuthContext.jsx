/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const { setThemePreference } = useTheme();

  const applySession = useCallback(
    (data) => {
      if (data.token) {
        localStorage.setItem('taskflow_token', data.token);
      }
      setUser(data.user);
      setWorkspaces(data.workspaces || []);
      setPendingInvitations(data.pendingInvitations || []);

      if (data.user?.activeWorkspace) {
        localStorage.setItem('taskflow_workspace_id', data.user.activeWorkspace);
      } else if (data.workspaces?.[0]?._id) {
        localStorage.setItem('taskflow_workspace_id', data.workspaces[0]._id);
      }

      if (data.user?.themePreference) {
        setThemePreference(data.user.themePreference);
      }
    },
    [setThemePreference]
  );

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('taskflow_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await authService.getMe();
      applySession(data);
    } catch {
      localStorage.removeItem('taskflow_token');
      localStorage.removeItem('taskflow_workspace_id');
      setUser(null);
      setWorkspaces([]);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    applySession(data);
    return data;
  };

  const register = async (payload) => {
    const data = await authService.register(payload);
    applySession(data);
    return data;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem('taskflow_token');
    localStorage.removeItem('taskflow_workspace_id');
    setUser(null);
    setWorkspaces([]);
    setPendingInvitations([]);
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        setWorkspaces,
        pendingInvitations,
        setPendingInvitations,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshMe,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
