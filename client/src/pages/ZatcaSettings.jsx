import { useAuth } from '../context/AuthContext.jsx';

export default function ZatcaSettings() {
  const { user } = useAuth();
  const canManage = user.role === 'owner';

  return (
    <div className="content">
      <div className="eyebrow">Settings</div>
      <h1 className="page-title">ZATCA settings</h1>
      <p className="page-subtitle">Your e-invoicing compliance status with ZATCA.</p>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: 'var(--purple-tint)',
              color: 'var(--purple)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              flexShrink: 0,
            }}
          >
            🛡
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Phase 1 — Generation</h3>
              <span className="badge">Active</span>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 8 }}>
              Your workspace is currently in <strong>Phase 1</strong>: invoices are generated in a compliant
              format, but not yet cleared or reported with ZATCA automatically. Phase 2 adds integration for
              real-time clearance (B2B) and reporting (B2C) through the ZATCA platform.
            </p>

            <div
              style={{
                marginTop: 16,
                background: 'var(--card-bg-tint)',
                border: '0.8px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                padding: 14,
              }}
            >
              <p style={{ margin: 0, fontSize: 13.5 }}>
                Set up Phase 2 to connect your workspace to ZATCA for clearance and reporting.
              </p>
              <button
                disabled={!canManage}
                title={!canManage ? 'Only the workspace owner can set up Phase 2.' : ''}
                onClick={() => alert('Demo only: Phase 2 onboarding is not implemented yet.')}
                style={{ marginTop: 12 }}
              >
                Set up Phase 2 →
              </button>
            </div>
          </div>
        </div>
      </div>

      {!canManage && (
        <div className="readonly-banner">Only the workspace owner can change ZATCA settings.</div>
      )}
    </div>
  );
}
