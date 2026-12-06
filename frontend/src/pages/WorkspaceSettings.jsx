import { useCallback, useEffect, useState } from 'react';
import { Copy, Mail, Save, Trash2, UserPlus } from 'lucide-react';
import { workspaceService } from '../services/workspaceService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { RoleBadge } from '../components/common/Badges';
import { Spinner } from '../components/common/Spinner';

export function WorkspaceSettings() {
  const { user } = useAuth();
  const {
    activeWorkspaceId,
    activeWorkspace,
    myRole,
    onlineUserIds,
    loadWorkspaceDetails,
  } = useWorkspace();
  const { addToast } = useToast();

  const [details, setDetails] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Settings form
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [allowMemberCreate, setAllowMemberCreate] = useState(true);
  const [defaultPriority, setDefaultPriority] = useState('Medium');
  const [saving, setSaving] = useState(false);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Member');
  const [lastInviteLink, setLastInviteLink] = useState(null);
  const [inviting, setInviting] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      setLoading(true);
      const res = await workspaceService.getDetails(activeWorkspaceId);
      setDetails(res.workspace);
      setInvitations(res.invitations || []);
      setName(res.workspace.name || '');
      setDescription(res.workspace.description || '');
      setAllowMemberCreate(res.workspace.settings?.allowMemberProjectCreate ?? true);
      setDefaultPriority(res.workspace.settings?.defaultTaskPriority || 'Medium');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canManage = ['Admin', 'Manager'].includes(myRole);
  const isAdmin = myRole === 'Admin';

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await workspaceService.update(activeWorkspaceId, {
        name: name.trim(),
        description: description.trim(),
        settings: {
          allowMemberProjectCreate: allowMemberCreate,
          defaultTaskPriority: defaultPriority,
        },
      });
      await loadWorkspaceDetails(activeWorkspaceId);
      addToast('Workspace settings saved', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    try {
      setInviting(true);
      const res = await workspaceService.inviteMember(activeWorkspaceId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail('');
      setLastInviteLink({
        link: res.inviteLink,
        token: res.invitation.token,
        email: res.invitation.email,
      });
      await loadData();
      addToast(`Invitation created for ${res.invitation.email}`, { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await workspaceService.updateMemberRole(activeWorkspaceId, userId, newRole);
      await loadData();
      await loadWorkspaceDetails(activeWorkspaceId);
      addToast('Member role updated', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      await workspaceService.removeMember(activeWorkspaceId, userId);
      await loadData();
      await loadWorkspaceDetails(activeWorkspaceId);
      addToast('Member removed', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleRevokeInvite = async (invId) => {
    try {
      await workspaceService.revokeInvitation(activeWorkspaceId, invId);
      await loadData();
      addToast('Invitation revoked', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  if (loading && !details) {
    return <Spinner label="Loading workspace configuration…" />;
  }

  const ws = details || activeWorkspace;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Workspace Settings</h1>
          <p className="page-subtitle">
            Manage members, role-based permissions, invitations, and workspace defaults.
          </p>
        </div>
        <RoleBadge role={myRole} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14, marginBottom: 14 }}>
        {/* General Settings */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">General Configuration</h2>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSaveSettings}>
              <div className="form-group">
                <label className="form-label">Workspace Name</label>
                <input
                  type="text"
                  className="input"
                  disabled={!canManage}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  className="textarea"
                  disabled={!canManage}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Default Task Priority</label>
                <select
                  className="select"
                  disabled={!canManage}
                  value={defaultPriority}
                  onChange={(e) => setDefaultPriority(e.target.value)}
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 14 }}>
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={allowMemberCreate}
                  onChange={(e) => setAllowMemberCreate(e.target.checked)}
                />
                Allow Members to create new projects
              </label>

              {canManage && (
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={14} /> {saving ? 'Saving…' : 'Save Settings'}
                </button>
              )}
            </form>
          </div>
        </div>

        {/* Invitations */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mail size={14} /> Invite Teammates
            </h2>
          </div>
          <div className="panel-body">
            {canManage ? (
              <form onSubmit={handleInvite} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="email"
                    className="input"
                    style={{ flex: 1, minWidth: 180 }}
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                  />
                  <select
                    className="select"
                    style={{ width: 115 }}
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  >
                    <option value="Member">Member</option>
                    <option value="Manager">Manager</option>
                    {isAdmin && <option value="Admin">Admin</option>}
                  </select>
                  <button type="submit" className="btn btn-primary" disabled={inviting}>
                    <UserPlus size={14} /> Invite
                  </button>
                </div>
              </form>
            ) : (
              <p style={{ marginTop: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
                Only Admins and Managers can invite new members.
              </p>
            )}

            {lastInviteLink && (
              <div
                style={{
                  padding: 10,
                  marginBottom: 12,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent)',
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 600, color: 'var(--accent-text)', marginBottom: 4 }}>
                  Local Dev Invite Fallback ({lastInviteLink.email})
                </div>
                <div style={{ color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Share this token or link with the teammate to accept in-app:
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="text"
                    readOnly
                    className="input mono"
                    style={{ height: 28, fontSize: 11 }}
                    value={lastInviteLink.token}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastInviteLink.link);
                      addToast('Invite link copied', { type: 'success' });
                    }}
                  >
                    <Copy size={12} /> Copy Link
                  </button>
                </div>
              </div>
            )}

            {invitations.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Pending Invitations
                </div>
                {invitations.map((inv) => (
                  <div
                    key={inv._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 0',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 12.5,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 550 }}>{inv.email}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {inv.role} · Expires {formatDate(inv.expiresAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => handleRevokeInvite(inv._id)}
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Members Table */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Workspace Members ({ws?.members?.length || 0})</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Job Title</th>
                <th>Role</th>
                <th>Joined</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(ws?.members || []).map((m) => {
                const u = m.user;
                if (!u) return null;
                const isOwner = String(ws.owner?._id || ws.owner) === String(u._id);
                const isSelf = String(u._id) === String(user?._id);
                const isOnline = onlineUserIds.includes(String(u._id));

                return (
                  <tr key={u._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <Avatar user={u} size={28} showOnline isOnline={isOnline} />
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {u.name} {isOwner ? '(Owner)' : ''}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{u.jobTitle || '—'}</td>
                    <td>
                      {isAdmin && !isOwner ? (
                        <select
                          className="select"
                          style={{ width: 115, height: 28, fontSize: 12 }}
                          value={m.role}
                          onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        >
                          <option value="Admin">Admin</option>
                          <option value="Manager">Manager</option>
                          <option value="Member">Member</option>
                        </select>
                      ) : (
                        <RoleBadge role={m.role} />
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatDate(m.joinedAt)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {!isOwner && (isAdmin || isSelf) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => handleRemoveMember(u._id)}
                        >
                          <Trash2 size={13} /> {isSelf ? 'Leave' : 'Remove'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
