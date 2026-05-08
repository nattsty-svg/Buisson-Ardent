import { useState, useEffect } from 'react';
import { api } from '../api';

function Modal({ title, onClose, children, footer }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">{title}</span>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export default function Members() {
  const [members, setMembers] = useState([]);
  const [modal, setModal] = useState(null); // 'add' | 'edit' | 'password'
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'member', password: '', active: true });
  const [pwdForm, setPwdForm] = useState({ password: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => api.members.list().then(setMembers);
  useEffect(() => { load(); }, []);

  const openAdd = () => { setForm({ name: '', email: '', phone: '', role: 'member', password: '123456', active: true }); setModal('add'); setError(''); };
  const openEdit = (m) => { setSelected(m); setForm({ name: m.name, email: m.email, phone: m.phone || '', role: m.role, password: '', active: m.active === 1 }); setModal('edit'); setError(''); };
  const openPwd = (m) => { setSelected(m); setPwdForm({ password: '' }); setModal('password'); setError(''); };

  const save = async () => {
    try {
      if (modal === 'add') await api.members.create(form);
      else await api.members.update(selected.id, form);
      await load(); setModal(null); setMsg('Enregistré avec succès.');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setError(e.message); }
  };

  const resetPwd = async () => {
    try {
      await api.members.resetPassword(selected.id, pwdForm.password);
      setModal(null); setMsg('Mot de passe réinitialisé.');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setError(e.message); }
  };

  const toggleActive = async (m) => {
    await api.members.update(m.id, { name: m.name, email: m.email, phone: m.phone, role: m.role, active: !m.active });
    load();
  };

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Membres</h1>
        <button className="btn btn-primary" onClick={openAdd}>+ Ajouter un membre</button>
      </div>
      <div className="page-body">
        {msg && <div className="alert alert-success">{msg}</div>}

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Nom</th><th>Email</th><th>Téléphone</th><th>Rôle</th><th>Statut</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {members.map(m => (
                  <tr key={m.id}>
                    <td><strong>{m.name}</strong></td>
                    <td>{m.email}</td>
                    <td>{m.phone || '—'}</td>
                    <td><span className={`badge ${m.role === 'admin' ? 'badge-primary' : 'badge-neutral'}`}>{m.role === 'admin' ? '⚡ Admin' : '👤 Membre'}</span></td>
                    <td><span className={`badge ${m.active ? 'badge-success' : 'badge-danger'}`}>{m.active ? 'Actif' : 'Inactif'}</span></td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn-icon" title="Modifier" onClick={() => openEdit(m)}>✏️</button>
                        <button className="btn-icon" title="Mot de passe" onClick={() => openPwd(m)}>🔑</button>
                        <button className="btn-icon" title={m.active ? 'Désactiver' : 'Activer'} onClick={() => toggleActive(m)}>{m.active ? '🚫' : '✅'}</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {members.length === 0 && <tr><td colSpan={6}><div className="empty-state"><div className="icon">👥</div>Aucun membre</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {(modal === 'add' || modal === 'edit') && (
        <Modal title={modal === 'add' ? 'Ajouter un membre' : 'Modifier le membre'} onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-primary" onClick={save}>Enregistrer</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-row">
            <div className="form-group">
              <label>Nom complet *</label>
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Prénom Nom" />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="email@exemple.fr" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Téléphone</label>
              <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} placeholder="06 00 00 00 00" />
            </div>
            <div className="form-group">
              <label>Rôle</label>
              <select value={form.role} onChange={e => setForm(p => ({ ...p, role: e.target.value }))}>
                <option value="member">Membre</option>
                <option value="admin">Administrateur</option>
              </select>
            </div>
          </div>
          {modal === 'add' && (
            <div className="form-group">
              <label>Mot de passe initial</label>
              <input type="text" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} placeholder="123456" />
            </div>
          )}
          {modal === 'edit' && (
            <div className="form-group">
              <label>Statut</label>
              <select value={form.active ? '1' : '0'} onChange={e => setForm(p => ({ ...p, active: e.target.value === '1' }))}>
                <option value="1">Actif</option>
                <option value="0">Inactif</option>
              </select>
            </div>
          )}
        </Modal>
      )}

      {modal === 'password' && (
        <Modal title={`Réinitialiser le mot de passe — ${selected?.name}`} onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-primary" onClick={resetPwd}>Réinitialiser</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>Nouveau mot de passe</label>
            <input type="text" value={pwdForm.password} onChange={e => setPwdForm({ password: e.target.value })} placeholder="Nouveau mot de passe" />
          </div>
        </Modal>
      )}
    </>
  );
}
