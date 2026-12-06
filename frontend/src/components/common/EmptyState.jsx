export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div
      className="panel"
      style={{
        padding: '32px 20px',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      {Icon && (
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={18} />
        </div>
      )}
      <div style={{ fontWeight: 600, fontSize: 14 }}>{title}</div>
      {description && (
        <div style={{ color: 'var(--text-muted)', fontSize: 12.5, maxWidth: 380 }}>
          {description}
        </div>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
