import { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { taskService } from '../../services/taskService';
import { projectService } from '../../services/projectService';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { getApiErrorMessage } from '../../services/api';
import { toDateInputValue } from '../../utils/format';

export function TaskFormModal({
  isOpen,
  onClose,
  defaultProjectId = '',
  defaultStatus = 'To Do',
  task = null,
  onSaved,
}) {
  const { activeWorkspace } = useWorkspace();
  const { addToast } = useToast();

  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(defaultStatus);
  const [priority, setPriority] = useState('Medium');
  const [dueDate, setDueDate] = useState('');
  const [assignees, setAssignees] = useState([]);
  const [labelsInput, setLabelsInput] = useState('');
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [recurrenceInterval, setRecurrenceInterval] = useState('Weekly');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    projectService.list().then((d) => setProjects(d.projects || [])).catch(() => {});
  }, [isOpen]);

  const firstProjectId = projects[0]?._id || '';

  useEffect(() => {
    if (task) {
      setProjectId(task.project?._id || task.project || defaultProjectId);
      setTitle(task.title || '');
      setDescription(task.description || '');
      setStatus(task.status || 'To Do');
      setPriority(task.priority || 'Medium');
      setDueDate(toDateInputValue(task.dueDate));
      setAssignees((task.assignees || []).map((a) => a._id || a));
      setLabelsInput((task.labels || []).map((l) => l.name).join(', '));
      setRecurrenceEnabled(Boolean(task.recurrence?.enabled));
      setRecurrenceInterval(task.recurrence?.interval || 'Weekly');
    } else {
      setProjectId(defaultProjectId || firstProjectId);
      setTitle('');
      setDescription('');
      setStatus(defaultStatus || 'To Do');
      setPriority(activeWorkspace?.settings?.defaultTaskPriority || 'Medium');
      setDueDate('');
      setAssignees([]);
      setLabelsInput('');
      setRecurrenceEnabled(false);
      setRecurrenceInterval('Weekly');
    }
  }, [task, defaultProjectId, defaultStatus, isOpen, firstProjectId, activeWorkspace]);

  const toggleAssignee = (uid) => {
    setAssignees((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!projectId && !task) {
      addToast('Please select a project', { type: 'error' });
      return;
    }
    if (title.trim().length < 2) {
      addToast('Task title must be at least 2 characters', { type: 'error' });
      return;
    }

    const labels = labelsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8)
      .map((name) => ({ name, color: '#4F46E5' }));

    try {
      setSaving(true);
      const payload = {
        ...(!task ? { projectId } : {}),
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        dueDate: dueDate || null,
        assignees,
        labels,
        recurrence: {
          enabled: recurrenceEnabled,
          interval: recurrenceInterval,
        },
      };

      const res = task
        ? await taskService.update(task._id, payload)
        : await taskService.create(payload);

      addToast(task ? 'Task updated' : 'Task created', { type: 'success' });
      onSaved?.(res.task);
      onClose();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to save task'), { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const members = activeWorkspace?.members || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={task ? `Edit ${task.taskKey}` : 'New Task'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : task ? 'Save Task' : 'Create Task'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit}>
        {!task && (
          <div className="form-group">
            <label className="form-label">Project *</label>
            <select
              className="select"
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">Select project…</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Task Title *</label>
          <input
            type="text"
            className="input"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Concise, actionable summary…"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Acceptance criteria, context, links…"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="To Do">To Do</option>
              <option value="In Progress">In Progress</option>
              <option value="In Review">In Review</option>
              <option value="Done">Done</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Priority</label>
            <select className="select" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Due Date</label>
            <input
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Labels (comma-separated)</label>
          <input
            type="text"
            className="input"
            value={labelsInput}
            onChange={(e) => setLabelsInput(e.target.value)}
            placeholder="e.g. Frontend, API, Bug"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Assignees</label>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              padding: 8,
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              maxHeight: 110,
              overflowY: 'auto',
            }}
          >
            {members.map((m) => {
              const u = m.user;
              if (!u) return null;
              const selected = assignees.includes(u._id);
              return (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => toggleAssignee(u._id)}
                  className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {u.name}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '8px 10px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={recurrenceEnabled}
              onChange={(e) => setRecurrenceEnabled(e.target.checked)}
            />
            Recurring task
          </label>
          {recurrenceEnabled && (
            <select
              className="select"
              style={{ width: 140, height: 28 }}
              value={recurrenceInterval}
              onChange={(e) => setRecurrenceInterval(e.target.value)}
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
            </select>
          )}
        </div>
      </form>
    </Modal>
  );
}
