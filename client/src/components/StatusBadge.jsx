import { Bi, STATUS_LABELS } from './Bilingual.jsx';

const COLORS = {
  Draft: { bg: '#f1eff5', text: '#625b72' },
  Issued: { bg: '#e8f7ee', text: '#17633f' },
  Paid: { bg: '#e8f0fd', text: '#1d4fbf' },
  Cancelled: { bg: '#fdecea', text: '#b3261e' },
};

export default function StatusBadge({ status, bilingual }) {
  const c = COLORS[status] || COLORS.Draft;
  const label = STATUS_LABELS[status];
  return (
    <span className={`badge status-badge${bilingual ? ' bilingual' : ''}`} style={{ background: c.bg, color: c.text }}>
      {bilingual ? <Bi {...label} /> : <><span className="status-dot" />{label.en}</>}
    </span>
  );
}
