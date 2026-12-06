import { Loader2 } from 'lucide-react';

export function Spinner({ label = 'Loading…', height = 160 }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: height,
        color: 'var(--text-muted)',
        fontSize: 13,
      }}
    >
      <Loader2 size={16} className="spin" />
      <span>{label}</span>
      <style>{`
        .spin { animation: tf-spin 0.9s linear infinite; }
        @keyframes tf-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
