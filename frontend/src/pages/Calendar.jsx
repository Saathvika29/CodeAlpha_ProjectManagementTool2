import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { taskService } from '../services/taskService';
import { projectService } from '../services/projectService';
import { useWorkspace } from '../context/WorkspaceContext';
import { isOverdue } from '../utils/format';
import { Spinner } from '../components/common/Spinner';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function Calendar() {
  const { activeWorkspaceId } = useWorkspace();
  const navigate = useNavigate();

  const [view, setView] = useState('month'); // 'month' | 'week'
  const [cursor, setCursor] = useState(() => new Date());
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [tasks, setTasks] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);

  const range = useMemo(() => {
    if (view === 'month') {
      const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const start = new Date(firstOfMonth);
      start.setDate(start.getDate() - start.getDay());
      const end = new Date(start);
      end.setDate(end.getDate() + 41);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
    const start = new Date(cursor);
    start.setDate(start.getDate() - start.getDay());
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }, [view, cursor]);

  const days = useMemo(() => {
    const arr = [];
    const cur = new Date(range.start);
    while (cur <= range.end) {
      arr.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return arr;
  }, [range]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    projectService.list().then((d) => setProjects(d.projects || [])).catch(() => {});
  }, [activeWorkspaceId]);

  const loadCalendar = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      setLoading(true);
      const res = await taskService.getCalendarData({
        start: range.start.toISOString(),
        end: range.end.toISOString(),
        projectId: projectId || undefined,
      });
      setTasks(res.tasks || []);
      setMilestones(res.milestones || []);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, range, projectId]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const stepPeriod = (dir) => {
    const next = new Date(cursor);
    if (view === 'month') {
      next.setMonth(next.getMonth() + dir);
    } else {
      next.setDate(next.getDate() + dir * 7);
    }
    setCursor(next);
  };

  const today = new Date();
  const titleLabel =
    view === 'month'
      ? cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : `Week of ${range.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar & Deadlines</h1>
          <p className="page-subtitle">
            Track task due dates, overdue items, and project milestones.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 160, height: 32 }}
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                [{p.key}] {p.name}
              </option>
            ))}
          </select>

          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              type="button"
              className={`btn btn-sm ${view === 'month' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => setView('month')}
            >
              Month
            </button>
            <button
              type="button"
              className={`btn btn-sm ${view === 'week' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 0 }}
              onClick={() => setView('week')}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-icon" onClick={() => stepPeriod(-1)}>
              <ChevronLeft size={15} />
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCursor(new Date())}>
              Today
            </button>
            <button type="button" className="btn btn-secondary btn-icon" onClick={() => stepPeriod(1)}>
              <ChevronRight size={15} />
            </button>
            <span style={{ fontWeight: 650, fontSize: 14, marginLeft: 4 }}>{titleLabel}</span>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {tasks.length} tasks · {milestones.length} milestones
          </span>
        </div>

        {loading ? (
          <Spinner label="Loading schedule…" />
        ) : (
          <div className="table-wrap">
            <div className="calendar-grid">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="calendar-weekday">
                  {wd}
                </div>
              ))}

              {days.map((day) => {
                const isOutside =
                  view === 'month' && day.getMonth() !== cursor.getMonth();
                const isToday = sameDay(day, today);
                const dayTasks = tasks.filter((t) =>
                  sameDay(new Date(t.dueDate), day)
                );
                const dayMilestones = milestones.filter((m) =>
                  sameDay(new Date(m.dueDate), day)
                );

                return (
                  <div
                    key={day.toISOString()}
                    className={`calendar-cell ${isOutside ? 'outside' : ''} ${
                      isToday ? 'today' : ''
                    }`}
                    style={{ minHeight: view === 'week' ? 240 : 112 }}
                  >
                    <div
                      className="mono"
                      style={{
                        fontSize: 11.5,
                        fontWeight: isToday ? 700 : 500,
                        color: isToday ? 'var(--accent-text)' : 'inherit',
                        marginBottom: 2,
                      }}
                    >
                      {day.getDate()}
                    </div>

                    {dayMilestones.map((m) => (
                      <div
                        key={m._id}
                        className="calendar-event"
                        style={{
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                          fontWeight: 600,
                        }}
                        onClick={() => navigate(`/projects/${m.project._id}`)}
                        title={`Milestone: ${m.title}`}
                      >
                        <Flag size={10} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {m.title}
                        </span>
                      </div>
                    ))}

                    {dayTasks.map((t) => {
                      const overdue = isOverdue(t.dueDate, t.status);
                      return (
                        <div
                          key={t._id}
                          className={`calendar-event ${overdue ? 'overdue' : ''}`}
                          onClick={() => navigate(`/tasks/${t._id}`)}
                          title={`${t.taskKey}: ${t.title} (${t.status})`}
                        >
                          <span
                            className="badge-dot"
                            style={{ background: t.project?.color || 'var(--accent)' }}
                          />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <span className="mono" style={{ fontSize: 10.5 }}>{t.taskKey}</span>{' '}
                            {t.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
