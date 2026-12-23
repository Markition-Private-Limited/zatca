import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

const ROLES = ['accountant', 'cashier', 'viewer'];

export default function Team() {
  const [users, setUsers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [form, setForm] = useState({ email: '', role: 'cashier' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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
    setSuccess('');
    try {
      await api.inviteTeammate(form);
      setSuccess(`Invite sent to ${form.email}.`);
      setForm({ email: '', role: 'cashier' });
      load();
    } catch (err) {
      setError(err.data?.error || err.message);
    }
  };

  const onRemove = async (userId) => {
    if (!confirm('Remove this teammate? Their access will be cut off immediately.')) return;
    await api.removeTeammate(userId);
    load();
  };

  return (
    <div className="content">
      <div className="eyebrow">Settings</div>
      <h1 className="page-title">Team &amp; roles</h1>
      <p className="page-subtitle">
        Invite teammates and control what they can see and do in this workspace.
      </p>

      <div className="card">
        <h3>Invite a teammate</h3>
        <form onSubmit={onInvite}>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div>
              <label>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label>Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ flex: '0 0 auto' }}>
              <button type="submit">Invite</button>
            </div>
          </div>
        </form>
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      <div className="card">
        <h3>Team members</h3>
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Role</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td>{u.email}</td>
                <td>
                  <span className="badge">{u.role}</span>
                </td>
                <td>
                  {u.role !== 'owner' && (
                    <span className="link" onClick={() => onRemove(u._id)}>
                      Remove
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
          <h3>Pending invites</h3>
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i._id}>
                  <td>{i.email}</td>
                  <td>
                    <span className="badge">{i.role}</span>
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
