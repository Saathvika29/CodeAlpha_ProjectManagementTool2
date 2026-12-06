import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { collaborationService } from '../services/collaborationService';
import { formatDateTime } from '../utils/format';
import { EmptyState } from '../components/common/EmptyState';

export function Notifications() {
  const {
    notifications,
    unreadCount,
    loadNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useWorkspace();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'

  const displayed =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const handleDelete = async (id) => {
    await collaborationService.deleteNotification(id);
    await loadNotifications();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-subtitle">
            Stay updated on task assignments, comments, status transitions, and deadlines.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              type="button"
              className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => setFilter('all')}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filter === 'unread' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => setFilter('unread')}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={markAllNotificationsRead}
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          )}
        </div>
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="Notifications appear when teammates assign tasks, comment, invite you, or when deadlines approach."
        />
      ) : (
        <div className="panel">
          {displayed.map((n) => (
            <div
              key={n._id}
              style={{
                padding: '12px 14px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                background: n.read ? 'transparent' : 'var(--accent-soft)',
              }}
            >
              <div
                style={{ flex: 1, cursor: 'pointer' }}
                onClick={async () => {
                  if (!n.read) await markNotificationRead(n._id);
                  if (n.entityType === 'task' && n.entityId) {
                    navigate(`/tasks/${n.entityId}`);
                  } else if (n.entityType === 'project' && n.entityId) {
                    navigate(`/projects/${n.entityId}`);
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {!n.read && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: 'var(--accent)',
                      }}
                    />
                  )}
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{n.title}</span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {formatDateTime(n.createdAt)}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {n.message}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                {!n.read && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => markNotificationRead(n._id)}
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleDelete(n._id)}
                  aria-label="Delete notification"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
