import { SERVER_URL } from '../../services/api';
import { getInitials } from '../../utils/format';

export function Avatar({ user, size = 28, showOnline = false, isOnline = false }) {
  const src = user?.avatar
    ? user.avatar.startsWith('http')
      ? user.avatar
      : `${SERVER_URL}${user.avatar}`
    : null;

  return (
    <span
      title={user?.name || 'User'}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: '50%',
        background: src ? 'transparent' : user?.avatarColor || 'var(--accent)',
        color: '#ffffff',
        fontSize: Math.max(10, Math.round(size * 0.38)),
        fontWeight: 600,
        flexShrink: 0,
        overflow: 'visible',
        border: '1px solid var(--border)',
      }}
    >
      {src ? (
        <img
          src={src}
          alt={user?.name || 'Avatar'}
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            objectFit: 'cover',
          }}
        />
      ) : (
        getInitials(user?.name || 'U')
      )}
      {showOnline && (
        <span
          style={{
            position: 'absolute',
            right: -1,
            bottom: -1,
            width: Math.max(7, Math.round(size * 0.28)),
            height: Math.max(7, Math.round(size * 0.28)),
            borderRadius: '50%',
            background: isOnline ? 'var(--success)' : 'var(--text-muted)',
            border: '2px solid var(--bg-surface)',
          }}
        />
      )}
    </span>
  );
}
