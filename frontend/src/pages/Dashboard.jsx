import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  Plus,
} from 'lucide-react';
import { taskService } from '../services/taskService';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatDate, formatRelativeTime, isOverdue } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { PriorityBadge } from '../components/common/Badges';
import { Spinner } from '../components/common/Spinner';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { TaskFormModal } from '../components/tasks/TaskFormModal';

const STATUS_COLORS = {
  'To Do': '#6B7280',
  'In Progress': '#2563EB',
  'In Review': '#D97706',
  Done: '#059669',
};

export function Dashboard() {
  const { user } = useAuth();
  const { activeWorkspaceId, activeWorkspace, socket } = useWorkspace();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  const loadStats = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await taskService.getDashboardStats();
      setData(res);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadStats();
    socket.on('task:created', refresh);
    socket.on('task:updated', refresh);
    socket.on('task:deleted', refresh);
    socket.on('activity:new', refresh);
    return () => {
      socket.off('task:created', refresh);
      socket.off('task:updated', refresh);
      socket.off('task:deleted', refresh);
      socket.off('activity:new', refresh);
    };
  }, [socket, loadStats]);

  if (loading && !data) {
    return <Spinner label="Loading workspace metrics…" />;
  }

  const stats = data?.stats || {};
  const kpis = [
    {
      label: 'Total Projects',
      value: stats.totalProjects ?? 0,
      sub: `${stats.activeProjects ?? 0} active`,
      icon: FolderKanban,
      color: 'var(--accent)',
    },
    {
      label: 'Total Tasks',
      value: stats.totalTasks ?? 0,
      sub: `${stats.completedTasks ?? 0} completed (${stats.completionRate ?? 0}%)`,
      icon: ListTodo,
      color: 'var(--info)',
    },
    {
      label: 'Pending / Assigned',
      value: stats.pendingTasks ?? 0,
      sub: `${stats.assignedToMeOpen ?? 0} open assigned to you`,
      icon: CheckCircle2,
      color: 'var(--success)',
    },
    {
      label: 'Overdue Tasks',
      value: stats.overdueTasks ?? 0,
      sub: 'Require immediate attention',
      icon: AlertCircle,
      color: (stats.overdueTasks ?? 0) > 0 ? 'var(--danger)' : 'var(--text-muted)',
    },
  ];

  return (
    <div>
      {/* Compact Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {activeWorkspace?.name || 'Workspace'} Overview
          </h1>
          <p className="page-subtitle">
            Welcome back, {user?.name?.split(' ')[0]}. Here is live delivery status across your projects.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setProjectModalOpen(true)}
          >
            <Plus size={14} /> New Project
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setTaskModalOpen(true)}
          >
            <Plus size={14} /> New Task
          </button>
        </div>
      </div>

      {/* Compact KPI Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          marginBottom: 14,
        }}
      >
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="panel" style={{ padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>
                  {item.label}
                </span>
                <Icon size={15} style={{ color: item.color }} />
              </div>
              <div
                className="tabular"
                style={{ fontSize: 22, fontWeight: 700, margin: '4px 0 2px', letterSpacing: '-0.02em' }}
              >
                {item.value}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Analytics Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 12,
          marginBottom: 14,
        }}
      >
        {/* 14-Day Productivity Trend */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">14-Day Task Throughput</h2>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Created vs Completed</span>
          </div>
          <div className="panel-body" style={{ height: 215 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.productivityTrend || []} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="created" name="Created" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.14} strokeWidth={2} />
                <Area type="monotone" dataKey="completed" name="Completed" stroke="#059669" fill="#059669" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Task Distribution by Status */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Tasks by Status</h2>
            <Link to="/my-tasks" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
              View all →
            </Link>
          </div>
          <div className="panel-body" style={{ height: 215 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.tasksByStatus || []} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" name="Tasks" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {(data?.tasksByStatus || []).map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#4F46E5'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Operational Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 12,
        }}
      >
        {/* Project Progress */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Project Progress</h2>
            <Link to="/projects" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
              All projects <ArrowRight size={12} style={{ verticalAlign: 'middle' }} />
            </Link>
          </div>
          <div className="panel-body" style={{ padding: 0 }}>
            {(data?.projectProgress || []).length === 0 ? (
              <div style={{ padding: 20, fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                No projects yet. Create a project to begin tracking.
              </div>
            ) : (
              <div>
                {data.projectProgress.slice(0, 6).map((p) => (
                  <div
                    key={p._id}
                    onClick={() => navigate(`/projects/${p._id}`)}
                    style={{
                      padding: '10px 14px',
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 12.5 }}>
                      <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span className="badge-dot" style={{ background: p.color || 'var(--accent)' }} />
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {p.key}
                        </span>
                        {p.name}
                      </span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {p.completed}/{p.total} ({p.progress}%)
                      </span>
                    </div>
                    <div style={{ height: 5, background: 'var(--bg-subtle)', borderRadius: 3, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${p.progress}%`,
                          height: '100%',
                          background: p.color || 'var(--accent)',
                          transition: 'width 0.25s ease',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CalendarClock size={14} /> Upcoming Deadlines
            </h2>
            <Link to="/calendar" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
              Calendar →
            </Link>
          </div>
          <div className="panel-body" style={{ padding: 0 }}>
            {(data?.upcomingDeadlines || []).length === 0 ? (
              <div style={{ padding: 20, fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                No upcoming or overdue task deadlines in the next 7 days.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <tbody>
                    {data.upcomingDeadlines.map((t) => {
                      const overdue = isOverdue(t.dueDate, t.status);
                      return (
                        <tr
                          key={t._id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => navigate(`/tasks/${t._id}`)}
                        >
                          <td>
                            <div style={{ fontWeight: 550, fontSize: 12.5 }}>{t.title}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              <span className="mono">{t.taskKey}</span> · {t.project?.name}
                            </div>
                          </td>
                          <td>
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td
                            className="mono"
                            style={{
                              fontSize: 11.5,
                              textAlign: 'right',
                              color: overdue ? 'var(--danger)' : 'var(--text-secondary)',
                              fontWeight: overdue ? 600 : 400,
                            }}
                          >
                            {overdue ? `Overdue (${formatDate(t.dueDate)})` : formatDate(t.dueDate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Recent Team Activity */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Recent Team Activity</h2>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Live feed</span>
          </div>
          <div className="panel-body" style={{ padding: 0, maxHeight: 330, overflowY: 'auto' }}>
            {(data?.recentActivity || []).length === 0 ? (
              <div style={{ padding: 20, fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                Activity will appear here as your team works.
              </div>
            ) : (
              data.recentActivity.map((act) => (
                <div
                  key={act._id}
                  style={{
                    padding: '9px 14px',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 9,
                  }}
                >
                  <Avatar user={act.actor} size={24} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                      {act.description}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {act.project ? `${act.project.name} · ` : ''}
                      {formatRelativeTime(act.createdAt)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <ProjectFormModal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onSaved={() => loadStats()}
      />
      <TaskFormModal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSaved={() => loadStats()}
      />
    </div>
  );
}
