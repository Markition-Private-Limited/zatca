import { Bi, STATUS_LABELS } from './Bilingual.jsx';

const COLORS = {
  Draft: { bg: '#f1eff5', text: '#625b72' },
  Issued: { bg: '#e8f7ee', text: '#17633f' },
  Pending: { bg: '#fff4dc', text: '#8a5a00' },
  Cleared: { bg: '#e8f7ee', text: '#17633f' },
  Reported: { bg: '#e8f7ee', text: '#17633f' },
  Rejected: { bg: '#fdecea', text: '#b3261e' },
};

export default function StatusBadge({ status }) {
  const c = COLORS[status] || COLORS.Draft;
  return (
    <span className="badge status-badge" style={{ background: c.bg, color: c.text }}>
      <Bi {...STATUS_LABELS[status]} />
    </span>
  );
}
