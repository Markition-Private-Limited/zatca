import { Bi, STATUS_LABELS } from './Bilingual.jsx';

const COLORS = {
  Draft: { bg: '#f1eff5', text: '#625b72' },
  Issued: { bg: '#e8f7ee', text: '#17633f' },
};

export default function StatusBadge({ status }) {
  const c = COLORS[status] || COLORS.Draft;
  return (
    <span className="badge status-badge" style={{ background: c.bg, color: c.text }}>
      <Bi {...STATUS_LABELS[status]} />
    </span>
  );
}
