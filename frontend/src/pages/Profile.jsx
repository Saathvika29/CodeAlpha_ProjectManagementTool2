import { useEffect, useState } from 'react';
import { Clock, KeyRound, Mail, Save, Upload } from 'lucide-react';
import { authService } from '../services/authService';
import { collaborationService } from '../services/collaborationService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatDuration } from '../utils/format';
import { Avatar } from '../components/common/Avatar';

export function Profile() {
  const { user, updateUser } = useAuth();
  const { preference, setThemePreference } = useTheme();
  const { activeWorkspaceId } = useWorkspace();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notificationPreferences || {
      taskAssigned: true,
      projectInvite: true,
      newComment: true,
      statusChanged: true,
      deadlineApproaching: true,
      taskCompleted: true,
    }
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Email change form
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [devTokenPreview, setDevTokenPreview] = useState('');

  // Time summary
  const [timeSummary, setTimeSummary] = useState({ totalSeconds: 0, entries: [] });

  useEffect(() => {
    if (!activeWorkspaceId) return;
    collaborationService
      .getTimeSummary()
      .then((d) => setTimeSummary({ totalSeconds: d.totalSeconds, entries: d.entries || [] }))
      .catch(() => {});
  }, [activeWorkspaceId]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      const res = await authService.updateProfile({
        name: name.trim(),
        jobTitle: jobTitle.trim(),
        themePreference: preference,
        notificationPreferences: notifPrefs,
      });
      updateUser(res.user);
      addToast('Profile and preferences saved', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await authService.uploadAvatar(file);
      updateUser(res.user);
      addToast('Avatar updated', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      setSavingPw(true);
      await authService.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      addToast('Password changed successfully', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setSavingPw(false);
    }
  };

  const handleRequestEmailChange = async (e) => {
    e.preventDefault();
    try {
      const res = await authService.requestEmailChange({
        newEmail: newEmail.trim(),
        password: emailPassword,
      });
      setPendingEmail(res.pendingEmail);
      setDevTokenPreview(res.devVerificationToken || '');
      setEmailPassword('');
      addToast(res.message, { type: 'info' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    try {
      const res = await authService.verifyEmailChange(verifyToken.trim());
      updateUser(res.user);
      setPendingEmail('');
      setNewEmail('');
      setVerifyToken('');
      setDevTokenPreview('');
      addToast('Email updated and verified', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Profile & Account Settings</h1>
          <p className="page-subtitle">
            Manage personal details, theme, notification preferences, security, and logged time.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
        {/* Profile & Preferences */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Profile & Preferences</h2>
          </div>
          <div className="panel-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <Avatar user={user} size={52} />
              <div>
                <div style={{ fontWeight: 600 }}>{user?.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {user?.email}
                </div>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={12} /> Upload Avatar
                  <input type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
                </label>
              </div>
            </div>

            <form onSubmit={handleSaveProfile}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Job Title</label>
                <input
                  type="text"
                  className="input"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Theme Preference</label>
                <select
                  className="select"
                  value={preference}
                  onChange={(e) => setThemePreference(e.target.value)}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System Default</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Notification Triggers</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12.5 }}>
                  {[
                    ['taskAssigned', 'Task Assigned'],
                    ['projectInvite', 'Invitations'],
                    ['newComment', 'Comments'],
                    ['statusChanged', 'Status Changes'],
                    ['deadlineApproaching', 'Deadlines'],
                    ['taskCompleted', 'Completions'],
                  ].map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={notifPrefs[key] !== false}
                        onChange={(e) =>
                          setNotifPrefs((p) => ({ ...p, [key]: e.target.checked }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                <Save size={14} /> {savingProfile ? 'Saving…' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>

        {/* Security: Password & Email */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={14} /> Change Password
              </h2>
            </div>
            <div className="panel-body">
              <form onSubmit={handleChangePassword}>
                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    className="input"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">New Password (min 6 chars)</label>
                  <input
                    type="password"
                    className="input"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-secondary" disabled={savingPw}>
                  {savingPw ? 'Updating…' : 'Update Password'}
                </button>
              </form>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Mail size={14} /> Update Email Address
              </h2>
            </div>
            <div className="panel-body">
              {!pendingEmail ? (
                <form onSubmit={handleRequestEmailChange}>
                  <div className="form-group">
                    <label className="form-label">New Email</label>
                    <input
                      type="email"
                      className="input"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="new@company.com"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Confirm Password</label>
                    <input
                      type="password"
                      className="input"
                      required
                      value={emailPassword}
                      onChange={(e) => setEmailPassword(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-secondary">
                    Request Verification Token
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyEmail}>
                  <p style={{ marginTop: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Pending verification for <strong>{pendingEmail}</strong>.
                  </p>
                  {devTokenPreview && (
                    <div
                      className="mono"
                      style={{
                        padding: 8,
                        marginBottom: 10,
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--accent-soft)',
                        fontSize: 11.5,
                        wordBreak: 'break-all',
                      }}
                    >
                      Dev token: {devTokenPreview}
                    </div>
                  )}
                  <div className="form-group">
                    <label className="form-label">Verification Token</label>
                    <input
                      type="text"
                      className="input mono"
                      required
                      value={verifyToken}
                      onChange={(e) => setVerifyToken(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Verify & Update Email
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Time Tracking Summary */}
      <div className="panel" style={{ marginTop: 14 }}>
        <div className="panel-header">
          <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={14} /> My Time Tracking Summary
          </h2>
          <span className="mono" style={{ fontWeight: 600 }}>
            Total: {formatDuration(timeSummary.totalSeconds)}
          </span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Project</th>
                <th>Started</th>
                <th style={{ textAlign: 'right' }}>Duration</th>
              </tr>
            </thead>
            <tbody>
              {timeSummary.entries.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
                    No time sessions logged in this workspace yet.
                  </td>
                </tr>
              ) : (
                timeSummary.entries.slice(0, 10).map((e) => (
                  <tr key={e._id}>
                    <td>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginRight: 6 }}>
                        {e.task?.taskKey}
                      </span>
                      {e.task?.title}
                    </td>
                    <td>{e.project?.name}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatDateTime(e.startTime)}</td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatDuration(e.durationSeconds)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
