const STATUS_STYLES = {
  'To Do': { bg: 'var(--bg-subtle)', color: 'var(--text-secondary)', dot: '#6B7280' },
  'In Progress': { bg: 'var(--info-soft)', color: 'var(--info)', dot: '#2563EB' },
  'In Review': { bg: 'var(--warning-soft)', color: 'var(--warning)', dot: '#D97706' },
  Done: { bg: 'var(--success-soft)', color: 'var(--success)', dot: '#059669' },
};

const PRIORITY_STYLES = {
  Low: { bg: 'var(--bg-subtle)', color: 'var(--text-secondary)', dot: '#6B7280' },
  Medium: { bg: 'var(--info-soft)', color: 'var(--info)', dot: '#2563EB' },
  High: { bg: 'var(--warning-soft)', color: 'var(--warning)', dot: '#D97706' },
  Urgent: { bg: 'var(--danger-soft)', color: 'var(--danger)', dot: '#DC2626' },
};

const PROJECT_STATUS_STYLES = {
  Planning: { bg: 'var(--bg-subtle)', color: 'var(--text-secondary)', dot: '#6B7280' },
  Active: { bg: 'var(--success-soft)', color: 'var(--success)', dot: '#059669' },
  'On Hold': { bg: 'var(--warning-soft)', color: 'var(--warning)', dot: '#D97706' },
  Completed: { bg: 'var(--info-soft)', color: 'var(--info)', dot: '#2563EB' },
  Archived: { bg: 'var(--bg-subtle)', color: 'var(--text-muted)', dot: '#9CA3AF' },
};

const ROLE_STYLES = {
  Admin: { bg: 'var(--accent-soft)', color: 'var(--accent-text)' },
  Manager: { bg: 'var(--info-soft)', color: 'var(--info)' },
  Member: { bg: 'var(--bg-subtle)', color: 'var(--text-secondary)' },
  Lead: { bg: 'var(--accent-soft)', color: 'var(--accent-text)' },
};

export function StatusBadge({ status }) {
  const st = STATUS_STYLES[status] || STATUS_STYLES['To Do'];
  return (
    <span className="badge" style={{ background: st.bg, color: st.color }}>
      <span className="badge-dot" style={{ background: st.dot }} />
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const st = PRIORITY_STYLES[priority] || PRIORITY_STYLES.Medium;
  return (
    <span className="badge" style={{ background: st.bg, color: st.color }}>
      <span className="badge-dot" style={{ background: st.dot }} />
      {priority}
    </span>
  );
}

export function ProjectStatusBadge({ status }) {
  const st = PROJECT_STATUS_STYLES[status] || PROJECT_STATUS_STYLES.Active;
  return (
    <span className="badge" style={{ background: st.bg, color: st.color }}>
      <span className="badge-dot" style={{ background: st.dot }} />
      {status}
    </span>
  );
}

export function RoleBadge({ role }) {
  const st = ROLE_STYLES[role] || ROLE_STYLES.Member;
  return (
    <span className="badge" style={{ background: st.bg, color: st.color }}>
      {role}
    </span>
  );
}
