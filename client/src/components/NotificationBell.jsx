// The bell in the top bar: a person's own messages (for example the certificate reminders). The count shows unread ones;
// opening the list shows them, and "Mark all as read" clears the count.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';
import { Bi } from './Bilingual.jsx';
import { IconBell } from './icons.jsx';

const EVENT = 'zatca-certificate-changed';

export default function NotificationBell() {
  const navigate = useNavigate();
  const { lang } = useLang();
  const [data, setData] = useState({ unread: 0, notifications: [] });
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  const load = useCallback(() => {
    api.notifications().then(setData).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    window.addEventListener(EVENT, load);
    const t = setInterval(load, 5 * 60 * 1000);
    return () => { window.removeEventListener(EVENT, load); clearInterval(t); };
  }, [load]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const markAll = async () => {
    await api.notificationsRead().catch(() => {});
    load();
  };
  const go = async (n) => {
    setOpen(false);
    if (!n.read) await api.notificationsRead([n.id]).catch(() => {});
    load();
    if (n.link) navigate(n.link);
  };
  const ar = lang === 'ar';
  const both = lang === 'both';

  return (
    <div className="bell-wrap" ref={box}>
      <button type="button" className="bell-btn" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <IconBell />
        {data.unread > 0 && <span className="bell-count">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="bell-menu" role="dialog" aria-label="Notifications">
          <div className="bell-menu-head">
            <strong><Bi en="Notifications" ar="الإشعارات" /></strong>
            {data.unread > 0 && <button type="button" className="link-button" onClick={markAll}><Bi en="Mark all as read" ar="تحديد الكل كمقروء" /></button>}
          </div>
          {data.notifications.length === 0 ? (
            <p className="muted bell-empty"><Bi en="Nothing new." ar="لا جديد." /></p>
          ) : (
            <ul>
              {data.notifications.map((n) => (
                <li key={n.id}>
                  <button type="button" className={`bell-item ${n.level} ${n.read ? 'read' : ''}`} onClick={() => go(n)}>
                    <strong>{ar ? n.titleAr || n.titleEn : n.titleEn}</strong>
                    {both && n.titleAr && <strong className="ar" dir="rtl">{n.titleAr}</strong>}
                    <span>{ar ? n.bodyAr || n.bodyEn : n.bodyEn}</span>
                    {both && n.bodyAr && <span className="ar" dir="rtl">{n.bodyAr}</span>}
                    <small className="muted">{new Date(n.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
