import { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { useWorkspace } from '../../context/WorkspaceContext';
import { projectService } from '../../services/projectService';
import { getApiErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { toDateInputValue } from '../../utils/format';

const COLORS = ['#4F46E5', '#0D9488', '#2563EB', '#D97706', '#DC2626', '#7C3AED'];

export function ProjectFormModal({ isOpen, onClose, project = null, onSaved }) {
  const { activeWorkspace } = useWorkspace();
  const { addToast } = useToast();

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('Active');
  const [color, setColor] = useState('#4F46E5');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [memberIds, setMemberIds] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (project) {
      setName(project.name || '');
      setKey(project.key || '');
      setDescription(project.description || '');
      setStatus(project.status || 'Active');
      setColor(project.color || '#4F46E5');
      setStartDate(toDateInputValue(project.startDate));
      setEndDate(toDateInputValue(project.endDate));
      setMemberIds((project.members || []).map((m) => m.user?._id || m.user));
    } else {
      setName('');
      setKey('');
      setDescription('');
      setStatus('Active');
      setColor('#4F46E5');
      setStartDate('');
      setEndDate('');
      setMemberIds([]);
    }
  }, [project, isOpen]);

  const toggleMember = (uid) => {
    setMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      addToast('Project name must be at least 2 characters', { type: 'error' });
      return;
    }
    try {
      setSaving(true);
      const payload = {
        name: name.trim(),
        key: key.trim() || undefined,
        description: description.trim(),
        status,
        color,
        startDate: startDate || null,
        endDate: endDate || null,
        ...(!project ? { memberIds } : {}),
      };
      const res = project
        ? await projectService.update(project._id, payload)
        : await projectService.create(payload);
      addToast(project ? 'Project updated' : 'Project created', { type: 'success' });
      onSaved?.(res.project);
      onClose();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to save project'), { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={project ? `Edit ${project.name}` : 'Create Project'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="project-form"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving ? 'Saving…' : project ? 'Save Changes' : 'Create Project'}
          </button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
          <div className="form-group">
            <label className="form-label">Project Name *</label>
            <input
              type="text"
              className="input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Customer Portal v2"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Key</label>
            <input
              type="text"
              className="input mono"
              disabled={Boolean(project)}
              maxLength={6}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              placeholder="AUTO"
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope, goals, and deliverables…"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Archived">Archived</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Start Date</label>
            <input
              type="date"
              className="input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Target End Date</label>
            <input
              type="date"
              className="input"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Project Color</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: c,
                  border: color === c ? '2px solid var(--text-primary)' : '2px solid transparent',
                  cursor: 'pointer',
                }}
                aria-label={`Select color ${c}`}
              />
            ))}
          </div>
        </div>

        {!project && activeWorkspace?.members?.length > 1 && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Add Workspace Members</label>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                padding: 8,
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                maxHeight: 130,
                overflowY: 'auto',
              }}
            >
              {activeWorkspace.members.map((m) => {
                const u = m.user;
                if (!u) return null;
                const selected = memberIds.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleMember(u._id)}
                    className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {u.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
