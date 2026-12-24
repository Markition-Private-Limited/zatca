import { useText } from '../context/LanguageContext.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { Bi, BiLines, Message, PageTitle, ROLE_LABELS } from '../components/Bilingual.jsx';

const ROLES = ['accountant', 'cashier', 'viewer'];

export default function Team() {
  const t = useText();
  const [users, setUsers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [form, setForm] = useState({ email: '', role: 'cashier' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);

  const load = async () => {
    const { users, pendingInvites } = await api.listTeam();
    setUsers(users);
    setInvites(pendingInvites);
  };

  useEffect(() => {
    load();
  }, []);

  const onInvite = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(null);
    try {
      await api.inviteTeammate(form);
      setSuccess({ en: `Invite sent to ${form.email}.`, ar: `تم إرسال الدعوة إلى ${form.email}.` });
      setForm({ email: '', role: 'cashier' });
      load();
    } catch (err) {
      setError(err.data?.error || err.message);
    }
  };

  const onRemove = async (userId) => {
    if (!confirm(t('Remove this teammate? Their access will be cut off immediately.', 'هل تريد إزالة هذا العضو من الفريق؟ ستنتهي صلاحية وصوله فورًا.'))) return;
    await api.removeTeammate(userId);
    load();
  };

  return (
    <div className="content settings">
      <PageTitle
        eyebrow={{ en: 'Settings', ar: 'الإعدادات' }}
        en="Team & roles"
        ar="الفريق والأدوار"
        sub="Invite teammates and control what they can see and do in this workspace."
        subAr="دعوة أعضاء الفريق والتحكم فيما يمكنهم الاطلاع عليه والقيام به في مساحة العمل هذه."
      />

      <div className="card">
        <h3><Bi en="Invite a teammate" ar="دعوة عضو إلى الفريق" /></h3>
        <form onSubmit={onInvite}>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div>
              <label><Bi en="Email" ar="البريد الإلكتروني" /></label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label><Bi en="Role" ar="الدور" /></label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(ROLE_LABELS[r].en, ROLE_LABELS[r].ar)}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ flex: '0 0 auto' }}>
              <button type="submit"><Bi en="Invite" ar="دعوة" /></button>
            </div>
          </div>
        </form>
        {error && <div className="error"><Message text={error} /></div>}
        {success && <div className="success"><BiLines {...success} /></div>}
      </div>

      <div className="card">
        <h3><Bi en="Team members" ar="أعضاء الفريق" /></h3>
        <table>
          <thead>
            <tr>
              <th><Bi en="Email" ar="البريد الإلكتروني" /></th>
              <th><Bi en="Role" ar="الدور" /></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td>{u.email}</td>
                <td>
                  <span className="badge"><Bi {...ROLE_LABELS[u.role]} /></span>
                </td>
                <td>
                  {u.role !== 'owner' && (
                    <span className="link" onClick={() => onRemove(u._id)}>
                      <Bi en="Remove" ar="إزالة" />
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {invites.length > 0 && (
        <div className="card">
          <h3><Bi en="Pending invites" ar="الدعوات المعلقة" /></h3>
          <table>
            <thead>
              <tr>
                <th><Bi en="Email" ar="البريد الإلكتروني" /></th>
                <th><Bi en="Role" ar="الدور" /></th>
              </tr>
            </thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i._id}>
                  <td>{i.email}</td>
                  <td>
                    <span className="badge"><Bi {...ROLE_LABELS[i.role]} /></span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
