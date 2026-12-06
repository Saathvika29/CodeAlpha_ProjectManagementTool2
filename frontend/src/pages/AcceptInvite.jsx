import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { workspaceService } from '../services/workspaceService';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';

export function AcceptInvite() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const { refreshMe } = useAuth();
  const { switchWorkspace } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleAccept = async (e) => {
    e.preventDefault();
    if (!token.trim()) return;
    try {
      setLoading(true);
      const res = await workspaceService.acceptInvitation(token.trim());
      await refreshMe();
      if (res.workspaceId) {
        await switchWorkspace(res.workspaceId);
      }
      addToast(res.message || 'Invitation accepted!', { type: 'success' });
      navigate('/dashboard');
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Could not accept invitation'), { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 480, margin: '24px auto' }}>
      <div className="panel" style={{ padding: 20 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 650 }}>
          Join a Workspace
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)' }}>
          Paste the invitation token shared with you to join your team’s workspace.
        </p>

        <form onSubmit={handleAccept}>
          <div className="form-group">
            <label className="form-label">Invitation Token</label>
            <input
              type="text"
              className="input mono"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste token…"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <CheckCircle2 size={14} />
            {loading ? 'Joining…' : 'Accept Invitation'}
          </button>
        </form>
      </div>
    </div>
  );
}
