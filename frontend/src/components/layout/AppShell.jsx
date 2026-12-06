import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Square,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { workspaceService } from '../../services/workspaceService';
import { getApiErrorMessage } from '../../services/api';
import { formatClock, formatRelativeTime } from '../../utils/format';
import { Logo } from '../common/Logo';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/Badges';

export function AppShell() {
  const { user, workspaces, logout, pendingInvitations } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    activeWorkspace,
    activeWorkspaceId,
    myRole,
    onlineUserIds,
    notifications,
    unreadCount,
    activeTimer,
    timerElapsed,
    switchWorkspace,
    createWorkspace,
    stopTimer,
    markNotificationRead,
    markAllNotificationsRead,
  } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [createWsOpen, setCreateWsOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchResults(null);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !activeWorkspaceId) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const data = await workspaceService.search(activeWorkspaceId, q);
        setSearchResults(data.results);
      } catch {
        // ignore
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, activeWorkspaceId]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    try {
      setCreatingWs(true);
      await createWorkspace({ name: newWsName.trim(), description: newWsDesc.trim() });
      addToast('Workspace created and switched', { type: 'success' });
      setNewWsName('');
      setNewWsDesc('');
      setCreateWsOpen(false);
      setWsDropdownOpen(false);
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setCreatingWs(false);
    }
  };

  const handleSwitchWorkspace = async (wsId) => {
    setWsDropdownOpen(false);
    if (wsId === activeWorkspaceId) return;
    try {
      await switchWorkspace(wsId);
      addToast('Switched workspace', { type: 'success' });
      navigate('/dashboard');
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : null,
    },
    { to: '/workspace-settings', label: 'Workspace', icon: Settings },
  ];

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
      >
        <div className="sidebar-header">
          <NavLink to="/dashboard" onClick={() => setMobileOpen(false)}>
            <Logo size={24} showWordmark={!collapsed} />
          </NavLink>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Workspace Switcher */}
        {!collapsed && (
          <div className="sidebar-workspace" style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                width: '100%',
                justifyContent: 'space-between',
                height: 34,
                padding: '0 9px',
              }}
              onClick={() => setWsDropdownOpen((o) => !o)}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontWeight: 600,
                  fontSize: 12.5,
                }}
              >
                {activeWorkspace?.name || 'Select Workspace'}
              </span>
              <ChevronDown size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
            </button>

            {wsDropdownOpen && (
              <div
                className="panel"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 10,
                  right: 10,
                  zIndex: 60,
                  padding: 6,
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    padding: '4px 6px',
                  }}
                >
                  Workspaces
                </div>
                {workspaces.map((ws) => (
                  <button
                    key={ws._id}
                    type="button"
                    className="nav-item"
                    style={{
                      width: '100%',
                      justifyContent: 'space-between',
                      background:
                        ws._id === activeWorkspaceId ? 'var(--accent-soft)' : 'transparent',
                      color:
                        ws._id === activeWorkspaceId
                          ? 'var(--accent-text)'
                          : 'var(--text-primary)',
                    }}
                    onClick={() => handleSwitchWorkspace(ws._id)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ws.name}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {ws.role || ''}
                    </span>
                  </button>
                ))}
                <div style={{ borderTop: '1px solid var(--border)', margin: '4px 0' }} />
                <button
                  type="button"
                  className="nav-item"
                  style={{ width: '100%', color: 'var(--accent-text)' }}
                  onClick={() => {
                    setCreateWsOpen(true);
                    setWsDropdownOpen(false);
                  }}
                >
                  <Plus size={14} />
                  <span>Create workspace</span>
                </button>
              </div>
            )}
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Main navigation">
          {!collapsed && <div className="nav-section-label">Workspace</div>}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={16} style={{ flexShrink: 0 }} />
                {!collapsed && (
                  <>
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {item.badge && (
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '1px 6px',
                          borderRadius: 10,
                          background: 'var(--accent)',
                          color: '#fff',
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          {pendingInvitations.length > 0 && !collapsed && (
            <div style={{ marginTop: 12, padding: '8px', borderRadius: 'var(--radius-md)', background: 'var(--accent-soft)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-text)' }}>
                {pendingInvitations.length} pending invite{pendingInvitations.length > 1 ? 's' : ''}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 6, width: '100%' }}
                onClick={() => {
                  navigate(`/accept-invite?token=${pendingInvitations[0].token}`);
                  setMobileOpen(false);
                }}
              >
                Review Invite
              </button>
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          {!collapsed ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Avatar user={user} size={28} showOnline isOnline />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {user?.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {myRole} · {onlineUserIds.length} online
                  </div>
                </div>
              </div>
              <NavLink
                to="/profile"
                className="btn btn-ghost btn-icon"
                title="Profile & preferences"
                onClick={() => setMobileOpen(false)}
              >
                <UserIcon size={15} />
              </NavLink>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NavLink to="/profile" title={user?.name}>
                <Avatar user={user} size={28} showOnline isOnline />
              </NavLink>
            </div>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-only"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>

            {/* Global Search */}
            <div ref={searchBoxRef} style={{ position: 'relative', flex: 1, maxWidth: 420 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                ref={searchInputRef}
                type="text"
                className="input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, projects, teammates… (⌘K)"
                style={{ paddingLeft: 30, paddingRight: searchQuery ? 28 : 10, height: 32 }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  style={{
                    position: 'absolute',
                    right: 3,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 24,
                    height: 24,
                  }}
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults(null);
                  }}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}

              {searchResults && (
                <div
                  className="panel"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    zIndex: 70,
                    maxHeight: 380,
                    overflowY: 'auto',
                    padding: 8,
                    boxShadow: 'var(--shadow-lg)',
                  }}
                >
                  {searching && (
                    <div style={{ padding: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                      Searching…
                    </div>
                  )}
                  {!searching &&
                    searchResults.projects.length === 0 &&
                    searchResults.tasks.length === 0 &&
                    searchResults.members.length === 0 && (
                      <div style={{ padding: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>
                        No results for “{searchQuery}”
                      </div>
                    )}

                  {searchResults.projects.length > 0 && (
                    <div style={{ marginBottom: 8 }}>
                      <div className="nav-section-label" style={{ paddingTop: 2 }}>
                        Projects
                      </div>
                      {searchResults.projects.map((p) => (
                        <button
                          key={p._id}
                          type="button"
                          className="nav-item"
                          style={{ width: '100%', justifyContent: 'space-between' }}
                          onClick={() => {
                            setSearchResults(null);
                            setSearchQuery('');
                            navigate(`/projects/${p._id}`);
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <span
                              className="badge-dot"
                              style={{ background: p.color || 'var(--accent)' }}
                            />
                            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {p.key}
                            </span>
                            <span>{p.name}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.tasks.length > 0 && (
                    <div style={{ marginBottom: 8 }}>
                      <div className="nav-section-label" style={{ paddingTop: 2 }}>
                        Tasks
                      </div>
                      {searchResults.tasks.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          className="nav-item"
                          style={{ width: '100%', justifyContent: 'space-between' }}
                          onClick={() => {
                            setSearchResults(null);
                            setSearchQuery('');
                            navigate(`/tasks/${t._id}`);
                          }}
                        >
                          <span
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 7,
                              overflow: 'hidden',
                            }}
                          >
                            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {t.taskKey}
                            </span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {t.title}
                            </span>
                          </span>
                          <StatusBadge status={t.status} />
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.members.length > 0 && (
                    <div>
                      <div className="nav-section-label" style={{ paddingTop: 2 }}>
                        Members
                      </div>
                      {searchResults.members.map((m) => (
                        <div
                          key={m._id}
                          className="nav-item"
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Avatar user={m} size={22} />
                            <span>{m.name}</span>
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {m.role}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* Active Timer Indicator */}
            {activeTimer && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--danger-soft)',
                  border: '1px solid var(--danger)',
                  fontSize: 12,
                }}
              >
                <button
                  type="button"
                  onClick={() => navigate(`/tasks/${activeTimer.task?._id || activeTimer.task}`)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    fontWeight: 600,
                    color: 'var(--danger)',
                  }}
                >
                  {activeTimer.task?.taskKey || 'Timer'}
                </button>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {formatClock(timerElapsed)}
                </span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ height: 22, padding: '0 7px', fontSize: 11 }}
                  onClick={() => stopTimer()}
                  title="Stop active timer"
                >
                  <Square size={10} /> Stop
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Notifications Menu */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => {
                  setNotifDropdownOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
                style={{ position: 'relative' }}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 3,
                      right: 3,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'var(--danger)',
                    }}
                  />
                )}
              </button>

              {notifDropdownOpen && (
                <div
                  className="panel"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 6px)',
                    width: 340,
                    maxWidth: '90vw',
                    zIndex: 70,
                    boxShadow: 'var(--shadow-lg)',
                  }}
                >
                  <div className="panel-header" style={{ padding: '9px 12px' }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Notifications ({unreadCount})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={markAllNotificationsRead}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                        You are all caught up.
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div
                          key={n._id}
                          onClick={async () => {
                            if (!n.read) await markNotificationRead(n._id);
                            setNotifDropdownOpen(false);
                            if (n.entityType === 'task' && n.entityId) {
                              navigate(`/tasks/${n.entityId}`);
                            } else if (n.entityType === 'project' && n.entityId) {
                              navigate(`/projects/${n.entityId}`);
                            }
                          }}
                          style={{
                            padding: '9px 12px',
                            borderBottom: '1px solid var(--border)',
                            cursor: 'pointer',
                            background: n.read ? 'transparent' : 'var(--accent-soft)',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ fontWeight: 600, fontSize: 12.5 }}>{n.title}</span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                            {n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div style={{ padding: 8, textAlign: 'center', borderTop: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setNotifDropdownOpen(false);
                        navigate('/notifications');
                      }}
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* User Menu */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0 6px', height: 32 }}
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifDropdownOpen(false);
                }}
              >
                <Avatar user={user} size={24} />
                <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />
              </button>

              {userMenuOpen && (
                <div
                  className="panel"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 6px)',
                    width: 210,
                    zIndex: 70,
                    padding: 6,
                    boxShadow: 'var(--shadow-lg)',
                  }}
                >
                  <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user?.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="nav-item"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/profile');
                    }}
                  >
                    <UserIcon size={14} /> Profile & Settings
                  </button>
                  <button
                    type="button"
                    className="nav-item"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/accept-invite');
                    }}
                  >
                    <Plus size={14} /> Join via Invite Token
                  </button>
                  <button
                    type="button"
                    className="nav-item"
                    style={{ width: '100%', color: 'var(--danger)' }}
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await logout();
                      navigate('/login');
                    }}
                  >
                    <LogOut size={14} /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      {/* Create Workspace Modal */}
      <Modal
        isOpen={createWsOpen}
        onClose={() => setCreateWsOpen(false)}
        title="Create Workspace"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCreateWsOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-ws-form"
              className="btn btn-primary"
              disabled={creatingWs}
            >
              {creatingWs ? 'Creating…' : 'Create Workspace'}
            </button>
          </>
        }
      >
        <form id="create-ws-form" onSubmit={handleCreateWorkspace}>
          <div className="form-group">
            <label className="form-label">Workspace Name *</label>
            <input
              type="text"
              className="input"
              required
              minLength={2}
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="e.g. Acme Engineering"
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Description</label>
            <textarea
              className="textarea"
              value={newWsDesc}
              onChange={(e) => setNewWsDesc(e.target.value)}
              placeholder="Optional workspace purpose or team notes"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
