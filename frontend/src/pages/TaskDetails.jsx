import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckSquare,
  Clock,
  Edit3,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  Send,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { taskService } from '../services/taskService';
import { collaborationService } from '../services/collaborationService';
import { SERVER_URL, getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import {
  formatClock,
  formatDate,
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  isOverdue,
  toDateInputValue,
} from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { PriorityBadge, StatusBadge } from '../components/common/Badges';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Spinner } from '../components/common/Spinner';

export function TaskDetails() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    activeWorkspace,
    activeTimer,
    timerElapsed,
    startTimer,
    stopTimer,
    socket,
  } = useWorkspace();
  const { addToast } = useToast();

  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [timeEntries, setTimeEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  // Inline edit state
  const [editingDesc, setEditingDesc] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');

  // Subtasks & checklist inputs
  const [newSubtask, setNewSubtask] = useState('');
  const [newChecklist, setNewChecklist] = useState('');

  // Comments
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  // Timer note
  const [timerNote, setTimerNote] = useState('');

  // Delete confirm
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [taskRes, commentRes] = await Promise.all([
        taskService.getDetails(taskId),
        collaborationService.listComments(taskId),
      ]);
      setTask(taskRes.task);
      setTitleDraft(taskRes.task.title);
      setDescDraft(taskRes.task.description || '');
      setActivity(taskRes.activity || []);
      setTimeEntries(taskRes.timeEntries || []);
      setComments(commentRes.comments || []);
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to load task'), { type: 'error' });
      navigate('/my-tasks');
    } finally {
      setLoading(false);
    }
  }, [taskId, addToast, navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time task & comment updates via Socket.IO
  useEffect(() => {
    if (!socket || !task?.project?._id) return;
    const projectId = task.project._id;
    socket.emit('project:join', projectId);

    const onTaskUpdated = (updated) => {
      if (String(updated._id) === String(taskId)) {
        setTask(updated);
      }
    };
    const onCommentAdded = ({ taskId: tid, comment }) => {
      if (String(tid) === String(taskId)) {
        setComments((prev) =>
          prev.some((c) => c._id === comment._id) ? prev : [...prev, comment]
        );
      }
    };
    const onCommentUpdated = ({ taskId: tid, comment }) => {
      if (String(tid) === String(taskId)) {
        setComments((prev) => prev.map((c) => (c._id === comment._id ? comment : c)));
      }
    };
    const onCommentDeleted = ({ taskId: tid, commentId }) => {
      if (String(tid) === String(taskId)) {
        setComments((prev) => prev.filter((c) => c._id !== commentId));
      }
    };

    socket.on('task:updated', onTaskUpdated);
    socket.on('comment:added', onCommentAdded);
    socket.on('comment:updated', onCommentUpdated);
    socket.on('comment:deleted', onCommentDeleted);

    return () => {
      socket.off('task:updated', onTaskUpdated);
      socket.off('comment:added', onCommentAdded);
      socket.off('comment:updated', onCommentUpdated);
      socket.off('comment:deleted', onCommentDeleted);
    };
  }, [socket, task?.project?._id, taskId]);

  const patchTask = async (payload, toastMsg) => {
    try {
      const res = await taskService.update(taskId, payload);
      setTask(res.task);
      if (toastMsg) addToast(toastMsg, { type: 'success' });
      if (res.spawnedTask) {
        addToast(`Recurring task ${res.spawnedTask.taskKey} created`, { type: 'info' });
      }
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleToggleAssignee = (uid) => {
    const current = (task.assignees || []).map((a) => String(a._id || a));
    const next = current.includes(String(uid))
      ? current.filter((id) => id !== String(uid))
      : [...current, String(uid)];
    patchTask({ assignees: next });
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    try {
      const res = await taskService.addSubtask(taskId, { title: newSubtask.trim() });
      setTask(res.task);
      setNewSubtask('');
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleAddChecklist = async (e) => {
    e.preventDefault();
    if (!newChecklist.trim()) return;
    try {
      const res = await taskService.addChecklistItem(taskId, newChecklist.trim());
      setTask(res.task);
      setNewChecklist('');
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await taskService.uploadAttachment(taskId, file);
      setTask(res.task);
      addToast(`Uploaded ${file.name}`, { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Upload failed'), { type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const res = await collaborationService.addComment(taskId, commentText.trim());
      setComments((prev) =>
        prev.some((c) => c._id === res.comment._id) ? prev : [...prev, res.comment]
      );
      setCommentText('');
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleSaveCommentEdit = async (cid) => {
    if (!editingCommentText.trim()) return;
    try {
      const res = await collaborationService.updateComment(cid, editingCommentText.trim());
      setComments((prev) => prev.map((c) => (c._id === cid ? res.comment : c)));
      setEditingCommentId(null);
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleDeleteComment = async (cid) => {
    try {
      await collaborationService.deleteComment(cid);
      setComments((prev) => prev.filter((c) => c._id !== cid));
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleDeleteTask = async () => {
    try {
      setDeleting(true);
      await taskService.remove(taskId);
      addToast('Task deleted', { type: 'success' });
      navigate(task.project?._id ? `/projects/${task.project._id}` : '/my-tasks');
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !task) {
    return <Spinner label="Loading task…" />;
  }

  const checklistTotal = task.checklist?.length || 0;
  const checklistDone = task.checklist?.filter((c) => c.completed).length || 0;
  const checklistPct = checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;

  const isThisTaskRunning =
    activeTimer && String(activeTimer.task?._id || activeTimer.task) === String(task._id);
  const overdue = isOverdue(task.dueDate, task.status);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
          <Link
            to={task.project?._id ? `/projects/${task.project._id}` : '/my-tasks'}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}
          >
            <ArrowLeft size={13} /> {task.project?.name || 'Tasks'}
          </Link>
          <span style={{ color: 'var(--text-muted)' }}>/</span>
          <span className="mono" style={{ fontWeight: 600 }}>{task.taskKey}</span>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ color: 'var(--danger)' }}
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 size={13} /> Delete Task
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 310px',
          gap: 14,
          alignItems: 'start',
        }}
        className="task-detail-grid"
      >
        {/* Main Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="panel" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {overdue && (
                <span className="badge" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                  Overdue
                </span>
              )}
            </div>

            {editingDesc ? (
              <div>
                <input
                  type="text"
                  className="input"
                  style={{ fontWeight: 650, fontSize: 16, marginBottom: 8 }}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                />
                <textarea
                  className="textarea"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Describe requirements and acceptance criteria…"
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await patchTask({ title: titleDraft, description: descDraft }, 'Task updated');
                      setEditingDesc(false);
                    }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setTitleDraft(task.title);
                      setDescDraft(task.description || '');
                      setEditingDesc(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <h1 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 650 }}>{task.title}</h1>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditingDesc(true)}
                  >
                    <Edit3 size={13} /> Edit
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                  {task.description || 'No description provided. Click Edit to add context.'}
                </p>
              </div>
            )}
          </div>

          {/* Subtasks */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Subtasks ({task.subtasks?.length || 0})</h2>
            </div>
            <div className="panel-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {(task.subtasks || []).map((st) => (
                  <div
                    key={st._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={st.completed}
                        onChange={async () => {
                          const res = await taskService.updateSubtask(taskId, st._id, {
                            completed: !st.completed,
                          });
                          setTask(res.task);
                        }}
                      />
                      <span style={{ textDecoration: st.completed ? 'line-through' : 'none', color: st.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                        {st.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={async () => {
                        const res = await taskService.deleteSubtask(taskId, st._id);
                        setTask(res.task);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddSubtask} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="input"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a subtask…"
                />
                <button type="submit" className="btn btn-secondary">
                  <Plus size={14} /> Add
                </button>
              </form>
            </div>
          </div>

          {/* Checklist */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckSquare size={14} /> Checklist
              </h2>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {checklistDone}/{checklistTotal} ({checklistPct}%)
              </span>
            </div>
            <div className="panel-body">
              {checklistTotal > 0 && (
                <div style={{ height: 5, background: 'var(--bg-subtle)', borderRadius: 3, overflow: 'hidden', marginBottom: 10 }}>
                  <div style={{ width: `${checklistPct}%`, height: '100%', background: 'var(--success)' }} />
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {(task.checklist || []).map((item) => (
                  <div
                    key={item._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '5px 8px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={async () => {
                          const res = await taskService.updateChecklistItem(taskId, item._id, {
                            completed: !item.completed,
                          });
                          setTask(res.task);
                        }}
                      />
                      <span style={{ textDecoration: item.completed ? 'line-through' : 'none', color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                        {item.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={async () => {
                        const res = await taskService.deleteChecklistItem(taskId, item._id);
                        setTask(res.task);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddChecklist} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="input"
                  value={newChecklist}
                  onChange={(e) => setNewChecklist(e.target.value)}
                  placeholder="Add checklist item…"
                />
                <button type="submit" className="btn btn-secondary">
                  <Plus size={14} /> Add
                </button>
              </form>
            </div>
          </div>

          {/* Attachments */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Paperclip size={14} /> Attachments ({task.attachments?.length || 0})
              </h2>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Upload File
                <input type="file" hidden onChange={handleUploadAttachment} />
              </label>
            </div>
            <div className="panel-body">
              {(task.attachments || []).length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  No files attached. Supported: images, PDF, Markdown, CSV, Office docs, JSON, ZIP (max 5 MB).
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {task.attachments.map((att) => (
                    <div
                      key={att._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <a
                        href={`${SERVER_URL}${att.url}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--accent-text)', fontWeight: 500, fontSize: 13 }}
                      >
                        {att.originalName}
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>
                          ({Math.max(1, Math.round(att.size / 1024))} KB)
                        </span>
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        style={{ width: 24, height: 24, color: 'var(--danger)' }}
                        onClick={async () => {
                          const res = await taskService.deleteAttachment(taskId, att._id);
                          setTask(res.task);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Comments */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={14} /> Discussion ({comments.length})
              </h2>
            </div>
            <div className="panel-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                {comments.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    No comments yet. Start the discussion below.
                  </div>
                ) : (
                  comments.map((c) => {
                    const isMine = String(c.author?._id) === String(user?._id);
                    return (
                      <div
                        key={c._id}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-subtle)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <Avatar user={c.author} size={22} />
                            <strong style={{ fontSize: 12.5 }}>{c.author?.name}</strong>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {formatDateTime(c.createdAt)}
                              {c.editedAt ? ' (edited)' : ''}
                            </span>
                          </div>
                          {isMine && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                                onClick={() => {
                                  setEditingCommentId(c._id);
                                  setEditingCommentText(c.content);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ height: 22, padding: '0 6px', fontSize: 11, color: 'var(--danger)' }}
                                onClick={() => handleDeleteComment(c._id)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                        {editingCommentId === c._id ? (
                          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                            <input
                              type="text"
                              className="input"
                              value={editingCommentText}
                              onChange={(e) => setEditingCommentText(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleSaveCommentEdit(c._id)}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditingCommentId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.content}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleAddComment} style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment…"
                />
                <button type="submit" className="btn btn-primary">
                  <Send size={13} /> Post
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Right Metadata & Time Tracking Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="panel" style={{ padding: 14 }}>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select
                className="select"
                value={task.status}
                onChange={(e) => patchTask({ status: e.target.value }, 'Status updated')}
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Done">Done</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Priority</label>
              <select
                className="select"
                value={task.priority}
                onChange={(e) => patchTask({ priority: e.target.value }, 'Priority updated')}
              >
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
                value={toDateInputValue(task.dueDate)}
                onChange={(e) => patchTask({ dueDate: e.target.value || null }, 'Due date updated')}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Assignees</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {(activeWorkspace?.members || []).map((m) => {
                  const u = m.user;
                  if (!u) return null;
                  const active = (task.assignees || []).some(
                    (a) => String(a._id || a) === String(u._id)
                  );
                  return (
                    <button
                      key={u._id}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => handleToggleAssignee(u._id)}
                    >
                      {u.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <div>Reporter: {task.reporter?.name}</div>
              <div>Created: {formatDate(task.createdAt, { withYear: true })}</div>
              {task.recurrence?.enabled && (
                <div style={{ color: 'var(--accent-text)', marginTop: 2 }}>
                  Repeats: {task.recurrence.interval}
                </div>
              )}
            </div>
          </div>

          {/* Time Tracking Panel */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} /> Time Tracking
              </h3>
              <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                {formatDuration(task.totalTimeSeconds || 0)}
              </span>
            </div>
            <div className="panel-body">
              {isThisTaskRunning ? (
                <div style={{ marginBottom: 10 }}>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 700, color: 'var(--danger)', marginBottom: 8 }}>
                    {formatClock(timerElapsed)}
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ width: '100%' }}
                    onClick={async () => {
                      const res = await stopTimer();
                      if (res?.entry) {
                        setTimeEntries((prev) => [res.entry, ...prev]);
                        setTask((prev) => ({ ...prev, totalTimeSeconds: res.totalTimeSeconds }));
                      }
                    }}
                  >
                    <Square size={13} /> Stop Timer
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 10 }}>
                  <input
                    type="text"
                    className="input"
                    value={timerNote}
                    onChange={(e) => setTimerNote(e.target.value)}
                    placeholder="What are you working on?"
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => startTimer(task._id, timerNote)}
                  >
                    <Play size={13} /> Start Timer
                  </button>
                </div>
              )}

              {timeEntries.filter((e) => !e.isRunning).length > 0 && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                    Logged Sessions
                  </div>
                  {timeEntries
                    .filter((e) => !e.isRunning)
                    .slice(0, 6)
                    .map((e) => (
                      <div
                        key={e._id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 12,
                          padding: '4px 0',
                        }}
                      >
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {e.user?.name?.split(' ')[0]} · {formatDate(e.startTime)}
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatDuration(e.durationSeconds)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Activity History */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Activity History</h3>
            </div>
            <div className="panel-body" style={{ padding: '8px 12px', maxHeight: 240, overflowY: 'auto' }}>
              {activity.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No history yet.</div>
              ) : (
                activity.map((a) => (
                  <div key={a._id} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                    <div>{a.description}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {formatRelativeTime(a.createdAt)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .task-detail-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteTask}
        loading={deleting}
        title={`Delete ${task.taskKey}?`}
        message="This will permanently delete this task along with its subtasks, checklist, comments, and time logs."
        confirmLabel="Delete Task"
      />
    </div>
  );
}
