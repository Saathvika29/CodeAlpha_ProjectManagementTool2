import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { taskService } from '../services/taskService';
import { projectService } from '../services/projectService';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { formatDate, formatDuration, isOverdue } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { PriorityBadge } from '../components/common/Badges';
import { EmptyState } from '../components/common/EmptyState';
import { Spinner } from '../components/common/Spinner';
import { TaskFormModal } from '../components/tasks/TaskFormModal';

export function MyTasks() {
  const { activeWorkspaceId, activeWorkspace } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState('mine'); // 'mine' | 'all'
  const [status, setStatus] = useState('All');
  const [priority, setPriority] = useState('All');
  const [projectId, setProjectId] = useState('');
  const [assignee, setAssignee] = useState('');
  const [dueFilter, setDueFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    projectService.list().then((d) => setProjects(d.projects || [])).catch(() => {});
  }, [activeWorkspaceId]);

  const loadTasks = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      setLoading(true);
      const data = await taskService.list({
        assignedToMe: scope === 'mine' ? 'true' : undefined,
        status,
        priority,
        projectId: projectId || undefined,
        assignee: scope === 'all' && assignee ? assignee : undefined,
        dueFilter: dueFilter || undefined,
        sort,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setTasks(data.tasks || []);
      setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [
    activeWorkspaceId,
    scope,
    status,
    priority,
    projectId,
    assignee,
    dueFilter,
    sort,
    search,
    page,
    addToast,
  ]);

  useEffect(() => {
    const t = setTimeout(loadTasks, 150);
    return () => clearTimeout(t);
  }, [loadTasks]);

  const handleQuickStatus = async (taskId, newStatus) => {
    try {
      const res = await taskService.moveKanban(taskId, { status: newStatus, position: 0 });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? res.task : t)));
      addToast(`Moved to ${newStatus}`, { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">
            Filter, sort, and update tasks across your projects ({pagination.total} total).
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={14} /> New Task
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="panel" style={{ padding: '10px 12px', marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'mine' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => {
                setScope('mine');
                setPage(1);
              }}
            >
              Assigned to Me
            </button>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'all' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => {
                setScope('all');
                setPage(1);
              }}
            >
              All Workspace
            </button>
          </div>

          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180, maxWidth: 260 }}>
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: 9,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 28, height: 30 }}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search tasks…"
            />
          </div>

          <select
            className="select"
            style={{ width: 130, height: 30 }}
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                [{p.key}] {p.name}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 120, height: 30 }}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Status</option>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="In Review">In Review</option>
            <option value="Done">Done</option>
          </select>

          <select
            className="select"
            style={{ width: 120, height: 30 }}
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Priority</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            className="select"
            style={{ width: 125, height: 30 }}
            value={dueFilter}
            onChange={(e) => {
              setDueFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Any Due Date</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due Today</option>
            <option value="week">Next 7 Days</option>
            <option value="none">No Due Date</option>
          </select>

          {scope === 'all' && (
            <select
              className="select"
              style={{ width: 135, height: 30 }}
              value={assignee}
              onChange={(e) => {
                setAssignee(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any Assignee</option>
              {(activeWorkspace?.members || []).map((m) => (
                <option key={m.user?._id} value={m.user?._id}>
                  {m.user?.name}
                </option>
              ))}
            </select>
          )}

          <select
            className="select"
            style={{ width: 125, height: 30 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="dueDate">Due date</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading tasks…" />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks match these filters"
          description="Adjust your filters or create a new task."
          action={
            <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
              <Plus size={14} /> Create Task
            </button>
          }
        />
      ) : (
        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Assignees</th>
                  <th>Due Date</th>
                  <th>Tracked</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const overdue = isOverdue(t.dueDate, t.status);
                  return (
                    <tr
                      key={t._id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/tasks/${t._id}`)}
                    >
                      <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {t.taskKey}
                      </td>
                      <td style={{ fontWeight: 550, maxWidth: 320 }}>{t.title}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                          <span className="badge-dot" style={{ background: t.project?.color || 'var(--accent)' }} />
                          {t.project?.name}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select
                          className="select"
                          style={{ height: 26, fontSize: 12, width: 118, padding: '2px 6px' }}
                          value={t.status}
                          onChange={(e) => handleQuickStatus(t._id, e.target.value)}
                        >
                          <option value="To Do">To Do</option>
                          <option value="In Progress">In Progress</option>
                          <option value="In Review">In Review</option>
                          <option value="Done">Done</option>
                        </select>
                      </td>
                      <td>
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td>
                        <div style={{ display: 'flex' }}>
                          {(t.assignees || []).map((a, idx) => (
                            <span key={a._id} style={{ marginLeft: idx === 0 ? 0 : -5 }}>
                              <Avatar user={a} size={22} />
                            </span>
                          ))}
                        </div>
                      </td>
                      <td
                        className="mono"
                        style={{
                          fontSize: 12,
                          color: overdue ? 'var(--danger)' : 'var(--text-secondary)',
                          fontWeight: overdue ? 600 : 400,
                        }}
                      >
                        {formatDate(t.dueDate)}
                      </td>
                      <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {t.totalTimeSeconds > 0 ? formatDuration(t.totalTimeSeconds) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.pages > 1 && (
            <div
              style={{
                padding: '10px 14px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12.5,
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>
                Page {pagination.page} of {pagination.pages}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <TaskFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => loadTasks()}
      />
    </div>
  );
}
