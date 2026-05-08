import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context';

export default function MyAccount() {
  const { user } = useAuth();
  const [form, setForm] = useState({ current: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const changePassword = async (e) => {
    e.preventDefault();
    setError(''); setMsg('');
    if (form.newPassword !== form.confirm) return setError('Les mots de passe ne correspondent pas.');
    if (form.newPassword.length < 6) return setError('Le mot de passe doit faire au moins 6 caractères.');
    try {
      await api.changePassword(form.current, form.newPassword);
      setMsg('Mot de passe modifié avec succès.');
      setForm({ current: '', newPassword: '', confirm: '' });
    } catch (e) { setError(e.message); }
  };

  return (
    <>
      <div className="page-header"><h1 className="page-title">Mon compte</h1></div>
      <div className="page-body">
        <div className="grid-2" style={{ maxWidth: 800 }}>
          <div className="card">
            <div className="card-header"><span className="card-title">Mes informations</span></div>
            <div className="card-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div className="text-xs text-gray" style={{ marginBottom: 2 }}>Nom</div>
                  <div className="font-bold">{user.name}</div>
                </div>
                <div>
                  <div className="text-xs text-gray" style={{ marginBottom: 2 }}>Email</div>
                  <div>{user.email}</div>
                </div>
                <div>
                  <div className="text-xs text-gray" style={{ marginBottom: 2 }}>Rôle</div>
                  <span className={`badge ${user.role === 'admin' ? 'badge-primary' : 'badge-neutral'}`}>
                    {user.role === 'admin' ? '⚡ Administrateur' : '👤 Membre'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><span className="card-title">Changer mon mot de passe</span></div>
            <div className="card-body">
              {msg && <div className="alert alert-success">{msg}</div>}
              {error && <div className="alert alert-error">{error}</div>}
              <form onSubmit={changePassword}>
                <div className="form-group">
                  <label>Mot de passe actuel</label>
                  <input type="password" value={form.current} onChange={e => setForm(p => ({ ...p, current: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label>Nouveau mot de passe</label>
                  <input type="password" value={form.newPassword} onChange={e => setForm(p => ({ ...p, newPassword: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label>Confirmer le mot de passe</label>
                  <input type="password" value={form.confirm} onChange={e => setForm(p => ({ ...p, confirm: e.target.value }))} required />
                </div>
                <button type="submit" className="btn btn-primary">Modifier le mot de passe</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
