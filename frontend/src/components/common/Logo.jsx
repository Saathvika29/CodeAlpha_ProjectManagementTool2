export function Logo({ size = 24, showWordmark = true }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="28" height="28" rx="6" fill="var(--accent)" />
        <rect x="6" y="7" width="16" height="3.2" rx="1.2" fill="#FFFFFF" />
        <rect x="6" y="12.4" width="11" height="3.2" rx="1.2" fill="#FFFFFF" fillOpacity="0.88" />
        <rect x="6" y="17.8" width="7" height="3.2" rx="1.2" fill="#FFFFFF" fillOpacity="0.72" />
        <circle cx="20" cy="19.4" r="2.2" fill="#34D399" />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontWeight: 700,
            fontSize: 15,
            letterSpacing: '-0.02em',
            color: 'var(--text-primary)',
          }}
        >
          TaskFlow
        </span>
      )}
    </div>
  );
}
