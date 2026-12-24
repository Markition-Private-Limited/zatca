export default function Modal({ title, subtitle, onClose, children, wide }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal${wide ? ' wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0 }}>{title}</h3>
            {subtitle && <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{subtitle}</p>}
          </div>
          <span className="link" title="Close / إغلاق" onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>
            ×
          </span>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
