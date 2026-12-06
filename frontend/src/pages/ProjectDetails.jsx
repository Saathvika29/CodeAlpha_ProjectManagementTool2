import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  ArrowLeft,
  Columns3,
  Edit3,
  List,
  Plus,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { formatDate, formatRelativeTime, isOverdue } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import {
  PriorityBadge,
  ProjectStatusBadge,
  RoleBadge,
  StatusBadge,
} from '../components/common/Badges';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Spinner } from '../components/common/Spinner';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { TaskFormModal } from '../components/tasks/TaskFormModal';

export function ProjectDetails() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeWorkspace, myRole, socket } = useWorkspace();
  const { addToast } = useToast();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('kanban');

  // Filters for Kanban & List
  const [taskSearch, setTaskSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [assigneeFilter, setAssigneeFilter] = useState('All');

  // Modals
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskDefaultStatus, setTaskDefaultStatus] = useState('To Do');

  // Add member
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState('Member');

  // Add milestone
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDate, setMilestoneDate] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [projRes, tasksRes] = await Promise.all([
        projectService.getDetails(projectId),
        taskService.list({ projectId, limit: 200 }),
      ]);
      setProject(projRes.project);
      setRecentActivity(projRes.recentActivity || []);
      setTasks(tasksRes.tasks || []);
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to load project'), { type: 'error' });
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  }, [projectId, addToast, navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time Socket.IO room subscription for live Kanban & project updates
  useEffect(() => {
    if (!socket || !projectId) return;
    socket.emit('project:join', projectId);

    const onTaskCreated = (task) => {
      if (String(task.project?._id || task.project) !== String(projectId)) return;
      setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev : [...prev, task]));
    };
    const onTaskUpdated = (task) => {
      if (String(task.project?._id || task.project) !== String(projectId)) return;
      setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t)));
    };
    const onTaskDeleted = ({ taskId }) => {
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
    };
    const onActivity = (act) => {
      if (String(act.project?._id || act.project) === String(projectId)) {
        setRecentActivity((prev) => [act, ...prev.slice(0, 24)]);
      }
    };

    socket.on('task:created', onTaskCreated);
    socket.on('task:updated', onTaskUpdated);
    socket.on('task:deleted', onTaskDeleted);
    socket.on('activity:new', onActivity);

    return () => {
      socket.emit('project:leave', projectId);
      socket.off('task:created', onTaskCreated);
      socket.off('task:updated', onTaskUpdated);
      socket.off('task:deleted', onTaskDeleted);
      socket.off('activity:new', onActivity);
    };
  }, [socket, projectId]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (
        assigneeFilter !== 'All' &&
        !t.assignees?.some((a) => String(a._id || a) === String(assigneeFilter))
      ) {
        return false;
      }
      if (taskSearch.trim()) {
        const q = taskSearch.trim().toLowerCase();
        if (
          !t.title.toLowerCase().includes(q) &&
          !t.taskKey.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, priorityFilter, assigneeFilter, taskSearch]);

  const handleMoveTask = async (taskId, newStatus) => {
    const previous = tasks;
    setTasks((prev) =>
      prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t))
    );
    try {
      const res = await taskService.moveKanban(taskId, { status: newStatus, position: 0 });
      setTasks((prev) => {
        const updated = prev.map((t) => (t._id === taskId ? res.task : t));
        return res.spawnedTask ? [...updated, res.spawnedTask] : updated;
      });
      if (res.spawnedTask) {
        addToast(`Recurring task ${res.spawnedTask.taskKey} created`, { type: 'info' });
      }
    } catch (err) {
      setTasks(previous);
      addToast(getApiErrorMessage(err, 'Could not move task'), { type: 'error' });
    }
  };

  const handleDeleteProject = async () => {
    try {
      setDeleting(true);
      await projectService.remove(projectId);
      addToast('Project deleted', { type: 'success' });
      navigate('/projects');
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to delete project'), { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;
    try {
      const res = await projectService.addMember(projectId, {
        userId: selectedUserId,
        role: selectedRole,
      });
      setProject((prev) => ({ ...prev, members: res.project.members }));
      setSelectedUserId('');
      addToast('Member added to project', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleRemoveMember = async (uid) => {
    try {
      const res = await projectService.removeMember(projectId, uid);
      setProject((prev) => ({ ...prev, members: res.project.members }));
      addToast('Member removed from project', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!milestoneTitle.trim() || !milestoneDate) return;
    try {
      const updated = [
        ...(project.milestones || []),
        { title: milestoneTitle.trim(), dueDate: milestoneDate, completed: false },
      ];
      const res = await projectService.update(projectId, { milestones: updated });
      setProject((prev) => ({ ...prev, milestones: res.project.milestones }));
      setMilestoneTitle('');
      setMilestoneDate('');
      addToast('Milestone added', { type: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  const toggleMilestone = async (idx) => {
    const updated = (project.milestones || []).map((m, i) =>
      i === idx ? { ...m, completed: !m.completed } : m
    );
    try {
      const res = await projectService.update(projectId, { milestones: updated });
      setProject((prev) => ({ ...prev, milestones: res.project.milestones }));
    } catch (err) {
      addToast(getApiErrorMessage(err), { type: 'error' });
    }
  };

  if (loading || !project) {
    return <Spinner label="Loading project…" />;
  }

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => t.status === 'Done').length;
  const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const isOwner = String(project.owner?._id || project.owner) === String(user?._id);
  const myMemberRec = project.members?.find(
    (m) => String(m.user?._id || m.user) === String(user?._id)
  );
  const canEdit = ['Admin', 'Manager'].includes(myRole) || isOwner || myMemberRec?.role === 'Lead';
  const canDelete = myRole === 'Admin' || isOwner;

  const projectMemberIds = new Set(
    (project.members || []).map((m) => String(m.user?._id || m.user))
  );
  const availableWsMembers = (activeWorkspace?.members || []).filter(
    (m) => m.user && !projectMemberIds.has(String(m.user._id))
  );

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 12 }}>
        <Link
          to="/projects"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 12,
            color: 'var(--text-muted)',
            marginBottom: 8,
          }}
        >
          <ArrowLeft size={13} /> Back to Projects
        </Link>

        <div className="page-header" style={{ marginBottom: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
              <span className="badge-dot" style={{ background: project.color, width: 10, height: 10 }} />
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                {project.key}
              </span>
              <h1 className="page-title">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
            </div>
            {project.description && (
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                {project.description}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {canEdit && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditProjectOpen(true)}
              >
                <Edit3 size={13} /> Edit
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setTaskDefaultStatus('To Do');
                setTaskModalOpen(true);
              }}
            >
              <Plus size={14} /> Add Task
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div
          className="panel"
          style={{
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: 12.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            <span>
              <strong className="tabular">{totalTasks}</strong> tasks ({doneTasks} done)
            </span>
            <span>
              Progress: <strong className="mono">{progress}%</strong>
            </span>
            <span>
              Timeline: <strong>{formatDate(project.startDate)}</strong> →{' '}
              <strong>{formatDate(project.endDate)}</strong>
            </span>
            <span>
              Members: <strong>{project.members?.length || 0}</strong>
            </span>
          </div>
          <div style={{ width: 180, height: 6, background: 'var(--bg-subtle)', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: project.color || 'var(--accent)' }} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: 14 }}>
        <button type="button" className={`tab-btn ${tab === 'kanban' ? 'active' : ''}`} onClick={() => setTab('kanban')}>
          <Columns3 size={14} /> Kanban Board
        </button>
        <button type="button" className={`tab-btn ${tab === 'list' ? 'active' : ''}`} onClick={() => setTab('list')}>
          <List size={14} /> Task List
        </button>
        <button type="button" className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          Overview & Milestones
        </button>
        <button type="button" className={`tab-btn ${tab === 'members' ? 'active' : ''}`} onClick={() => setTab('members')}>
          <Users size={14} /> Members ({project.members?.length || 0})
        </button>
        <button type="button" className={`tab-btn ${tab === 'activity' ? 'active' : ''}`} onClick={() => setTab('activity')}>
          <ActivityIcon size={14} /> Activity
        </button>
        {canEdit && (
          <button type="button" className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
            <Settings size={14} /> Settings
          </button>
        )}
      </div>

      {/* Filter Bar for Kanban & List */}
      {(tab === 'kanban' || tab === 'list') && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <div style={{ position: 'relative', minWidth: 200, flex: '1 1 200px', maxWidth: 280 }}>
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
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              placeholder="Filter board tasks…"
            />
          </div>

          <select
            className="select"
            style={{ width: 130, height: 30 }}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="All">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            className="select"
            style={{ width: 150, height: 30 }}
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
          >
            <option value="All">All Assignees</option>
            {(project.members || []).map((m) => (
              <option key={m.user?._id} value={m.user?._id}>
                {m.user?.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tab Content */}
      {tab === 'kanban' && (
        <KanbanBoard
          tasks={filteredTasks}
          onMoveTask={handleMoveTask}
          onAddTask={(colStatus) => {
            setTaskDefaultStatus(colStatus);
            setTaskModalOpen(true);
          }}
        />
      )}

      {tab === 'list' && (
        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Assignees</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                      No tasks match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((t) => {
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
                        <td style={{ fontWeight: 550 }}>{t.title}</td>
                        <td>
                          <StatusBadge status={t.status} />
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
                          }}
                        >
                          {formatDate(t.dueDate)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Project Details</h3>
            </div>
            <div className="panel-body" style={{ fontSize: 13 }}>
              <p style={{ marginTop: 0, color: 'var(--text-secondary)' }}>
                {project.description || 'No description added yet.'}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Owner</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                    <Avatar user={project.owner} size={22} />
                    <strong>{project.owner?.name}</strong>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Status</div>
                  <div style={{ marginTop: 3 }}>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Milestones</h3>
            </div>
            <div className="panel-body">
              {(project.milestones || []).length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
                  No milestones configured.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                  {project.milestones.map((m, idx) => (
                    <label
                      key={m._id || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-subtle)',
                        cursor: canEdit ? 'pointer' : 'default',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={Boolean(m.completed)}
                          onChange={() => toggleMilestone(idx)}
                        />
                        <span style={{ textDecoration: m.completed ? 'line-through' : 'none' }}>
                          {m.title}
                        </span>
                      </span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {formatDate(m.dueDate)}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {canEdit && (
                <form onSubmit={handleAddMilestone} style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Milestone title…"
                    value={milestoneTitle}
                    onChange={(e) => setMilestoneTitle(e.target.value)}
                  />
                  <input
                    type="date"
                    className="input"
                    style={{ width: 140 }}
                    value={milestoneDate}
                    onChange={(e) => setMilestoneDate(e.target.value)}
                  />
                  <button type="submit" className="btn btn-secondary">
                    Add
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Project Team</h3>
          </div>
          <div className="panel-body">
            {canEdit && availableWsMembers.length > 0 && (
              <form
                onSubmit={handleAddMember}
                style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}
              >
                <select
                  className="select"
                  style={{ flex: 1, minWidth: 200 }}
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                >
                  <option value="">Select workspace member to add…</option>
                  {availableWsMembers.map((m) => (
                    <option key={m.user._id} value={m.user._id}>
                      {m.user.name} ({m.user.email})
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  style={{ width: 120 }}
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                >
                  <option value="Member">Member</option>
                  <option value="Lead">Lead</option>
                </select>
                <button type="submit" className="btn btn-primary">
                  <UserPlus size={14} /> Add Member
                </button>
              </form>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Job Title</th>
                    <th>Project Role</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(project.members || []).map((m) => {
                    const u = m.user;
                    const isProjectOwner = String(u?._id) === String(project.owner?._id || project.owner);
                    return (
                      <tr key={u?._id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Avatar user={u} size={26} />
                            <div>
                              <div style={{ fontWeight: 600 }}>{u?.name}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{u?.email}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ color: 'var(--text-secondary)' }}>{u?.jobTitle || '—'}</td>
                        <td>
                          <RoleBadge role={isProjectOwner ? 'Admin' : m.role} />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {canDelete && !isProjectOwner && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--danger)' }}
                              onClick={() => handleRemoveMember(u._id)}
                            >
                              Remove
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
      )}

      {tab === 'activity' && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Project Activity Feed</h3>
          </div>
          <div className="panel-body" style={{ padding: 0 }}>
            {recentActivity.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                No activity recorded yet.
              </div>
            ) : (
              recentActivity.map((act) => (
                <div
                  key={act._id}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Avatar user={act.actor} size={26} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13 }}>{act.description}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {formatRelativeTime(act.createdAt)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && canEdit && (
        <div className="panel" style={{ maxWidth: 640 }}>
          <div className="panel-header">
            <h3 className="panel-title">Project Settings</h3>
          </div>
          <div className="panel-body">
            <p style={{ marginTop: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Update project details, timeline, or archive status, or permanently remove this project.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditProjectOpen(true)}
              >
                <Edit3 size={14} /> Edit Project Properties
              </button>
              {canDelete && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 size={14} /> Delete Project
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ProjectFormModal
        isOpen={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        project={project}
        onSaved={(updated) => setProject((prev) => ({ ...prev, ...updated }))}
      />

      <TaskFormModal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        defaultProjectId={projectId}
        defaultStatus={taskDefaultStatus}
        onSaved={(newTask) => {
          setTasks((prev) =>
            prev.some((t) => t._id === newTask._id) ? prev : [...prev, newTask]
          );
        }}
      />

      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteProject}
        loading={deleting}
        title={`Delete ${project.name}?`}
        message="This will permanently delete the project along with all its tasks, comments, attachments, and time entries. This action cannot be undone."
        confirmLabel="Delete Project"
      />
    </div>
  );
}
