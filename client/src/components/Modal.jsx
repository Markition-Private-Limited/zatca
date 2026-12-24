import { useLang, useText } from '../context/LanguageContext.jsx';
import { Ar } from './Bilingual.jsx';

export default function Modal({ title, titleAr, onClose, children, wide }) {
  const { lang } = useLang();
  const t = useText();
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal${wide ? ' wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0 }}>{lang === 'ar' ? titleAr || title : title}</h3>
            {lang === 'both' && titleAr && <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}><Ar>{titleAr}</Ar></p>}
          </div>
          <span className="link" title={t('Close', 'إغلاق')} onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>
            ×
          </span>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
