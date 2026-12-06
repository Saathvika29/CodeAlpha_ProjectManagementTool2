import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban, LayoutGrid, List, Plus, Search } from 'lucide-react';
import { projectService } from '../services/projectService';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatDate } from '../utils/format';
import { Avatar } from '../components/common/Avatar';
import { ProjectStatusBadge } from '../components/common/Badges';
import { EmptyState } from '../components/common/EmptyState';
import { Spinner } from '../components/common/Spinner';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';

export function Projects() {
  const { activeWorkspaceId } = useWorkspace();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('table');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [modalOpen, setModalOpen] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      setLoading(true);
      const data = await projectService.list({
        status: statusFilter,
        search: search.trim() || undefined,
        sort,
      });
      setProjects(data.projects || []);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, statusFilter, search, sort]);

  useEffect(() => {
    const t = setTimeout(loadProjects, 150);
    return () => clearTimeout(t);
  }, [loadProjects]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">
            Manage initiatives, milestones, team access, and completion progress.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={14} /> New Project
        </button>
      </div>

      {/* Filters Bar */}
      <div
        className="panel"
        style={{
          padding: '10px 12px',
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
          <div style={{ position: 'relative', minWidth: 210, flex: '1 1 220px', maxWidth: 300 }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter projects…"
              style={{ paddingLeft: 30 }}
            />
          </div>

          <select
            className="select"
            style={{ width: 140 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Planning">Planning</option>
            <option value="Active">Active</option>
            <option value="On Hold">On Hold</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </select>

          <select
            className="select"
            style={{ width: 140 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="dueDate">Due date</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>

        <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ borderRadius: 0 }}
            onClick={() => setViewMode('table')}
            title="Table view"
          >
            <List size={14} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ borderRadius: 0 }}
            onClick={() => setViewMode('grid')}
            title="Card view"
          >
            <LayoutGrid size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading projects…" />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Create your first project to organize tasks, assign teammates, and track progress on a Kanban board."
          action={
            <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
              <Plus size={14} /> Create Project
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Owner</th>
                  <th>Team</th>
                  <th>Progress</th>
                  <th>Target Date</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr
                    key={p._id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/projects/${p._id}`)}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <span className="badge-dot" style={{ background: p.color || 'var(--accent)', width: 8, height: 8 }} />
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginRight: 6 }}>
                              {p.key}
                            </span>
                            {p.name}
                          </div>
                          {p.description && (
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {p.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <ProjectStatusBadge status={p.status} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Avatar user={p.owner} size={22} />
                        <span style={{ fontSize: 12.5 }}>{p.owner?.name}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        {(p.members || []).slice(0, 4).map((m, idx) => (
                          <span key={m.user?._id || idx} style={{ marginLeft: idx === 0 ? 0 : -6 }}>
                            <Avatar user={m.user} size={22} />
                          </span>
                        ))}
                        {(p.members?.length || 0) > 4 && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 5 }}>
                            +{p.members.length - 4}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ minWidth: 120 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, height: 5, background: 'var(--bg-subtle)', borderRadius: 3, overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${p.taskStats?.progress || 0}%`,
                              height: '100%',
                              background: p.color || 'var(--accent)',
                            }}
                          />
                        </div>
                        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 34, textAlign: 'right' }}>
                          {p.taskStats?.progress || 0}%
                        </span>
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatDate(p.endDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: 12,
          }}
        >
          {projects.map((p) => (
            <div
              key={p._id}
              className="panel"
              style={{ padding: 14, cursor: 'pointer' }}
              onClick={() => navigate(`/projects/${p._id}`)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                  {p.key}
                </span>
                <ProjectStatusBadge status={p.status} />
              </div>
              <div style={{ fontWeight: 650, fontSize: 14.5, marginBottom: 4 }}>{p.name}</div>
              <div
                style={{
                  fontSize: 12.5,
                  color: 'var(--text-muted)',
                  marginBottom: 12,
                  minHeight: 34,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {p.description || 'No description provided.'}
              </div>

              <div style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {p.taskStats?.completed || 0}/{p.taskStats?.total || 0} tasks
                  </span>
                  <span className="mono" style={{ fontWeight: 600 }}>{p.taskStats?.progress || 0}%</span>
                </div>
                <div style={{ height: 5, background: 'var(--bg-subtle)', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${p.taskStats?.progress || 0}%`,
                      height: '100%',
                      background: p.color || 'var(--accent)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {(p.members || []).slice(0, 4).map((m, idx) => (
                    <span key={m.user?._id || idx} style={{ marginLeft: idx === 0 ? 0 : -5 }}>
                      <Avatar user={m.user} size={22} />
                    </span>
                  ))}
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Due {formatDate(p.endDate)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <ProjectFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => loadProjects()}
      />
    </div>
  );
}
