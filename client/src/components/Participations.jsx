import { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context';

function Modal({ title, onClose, children, footer }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header"><span className="modal-title">{title}</span><button className="btn-icon" onClick={onClose}>✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

function fmt(n) { return Number(n || 0).toFixed(2).replace('.', ',') + ' €'; }
function fmtDate(d) { return d ? new Date(d).toLocaleDateString('fr-FR') : '—'; }
function monthLabel(m) { return m ? new Date(m + '-01').toLocaleString('fr-FR', { month: 'long', year: 'numeric' }) : ''; }

export default function Participations() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [participations, setParticipations] = useState([]);
  const [members, setMembers] = useState([]);
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ user_id: '', month: '', amount: 10, notes: '' });
  const [editForm, setEditForm] = useState({ amount: 10, notes: '', paid: false, payment_date: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    const params = {};
    if (filterMonth) params.month = filterMonth;
    if (!isAdmin) params.user_id = user.id;
    api.participations.list(params).then(setParticipations);
  };

  useEffect(() => { load(); }, [filterMonth]);
  useEffect(() => { if (isAdmin) api.members.list().then(ms => setMembers(ms.filter(m => m.role === 'member' && m.active))); }, []);

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  const openAdd = () => {
    setForm({ user_id: members[0]?.id || '', month: new Date().toISOString().slice(0, 7), amount: 10, notes: '' });
    setModal('add'); setError('');
  };

  const openEdit = (p) => {
    setSelected(p);
    setEditForm({ amount: p.amount, notes: p.notes || '', paid: !!p.paid, payment_date: p.payment_date ? p.payment_date.slice(0, 10) : '' });
    setModal('edit'); setError('');
  };

  const generate = async () => {
    if (!filterMonth) return;
    if (!confirm(`Générer les participations pour tous les membres actifs pour ${monthLabel(filterMonth)} ?`)) return;
    const r = await api.participations.generate(filterMonth);
    load(); flash(r.message);
  };

  const save = async () => {
    try {
      await api.participations.create(form);
      load(); setModal(null); flash('Participation créée.');
    } catch (e) { setError(e.message); }
  };

  const saveEdit = async () => {
    try {
      await api.participations.update(selected.id, editForm);
      load(); setModal(null); flash('Participation modifiée.');
    } catch (e) { setError(e.message); }
  };

  const validate = async (p) => {
    await api.participations.validate(p.id, !p.validated);
    load(); flash(!p.validated ? 'Participation validée.' : 'Validation annulée.');
  };

  const del = async (p) => {
    if (!confirm('Supprimer cette participation ?')) return;
    await api.participations.delete(p.id);
    load(); flash('Supprimée.');
  };

  const paid = participations.filter(p => p.paid).reduce((s, p) => s + p.amount, 0);
  const pending = participations.filter(p => !p.paid).reduce((s, p) => s + p.amount, 0);
  const validated = participations.filter(p => p.validated).reduce((s, p) => s + p.amount, 0);

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Participations mensuelles</h1>
        {isAdmin && (
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={generate}>⚡ Générer pour ce mois</button>
            <button className="btn btn-primary" onClick={openAdd}>+ Ajouter</button>
          </div>
        )}
      </div>
      <div className="page-body">
        {msg && <div className="alert alert-success">{msg}</div>}

        {/* Filter */}
        <div className="card" style={{ marginBottom: 16, padding: '14px 20px' }}>
          <div className="flex items-center gap-3">
            <label style={{ margin: 0, whiteSpace: 'nowrap' }}>Filtrer par mois :</label>
            <input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)} style={{ width: 180 }} />
            {filterMonth && <span className="text-sm text-gray">{monthLabel(filterMonth)}</span>}
          </div>
        </div>

        {/* Summary */}
        <div className="stats-grid" style={{ marginBottom: 20 }}>
          <div className="stat-card">
            <div className="stat-icon">✅</div>
            <div className="stat-label">Total validé</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{fmt(validated)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">💶</div>
            <div className="stat-label">Payé (non validé)</div>
            <div className="stat-value" style={{ color: 'var(--primary)' }}>{fmt(paid - validated)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">⚠️</div>
            <div className="stat-label">Non payé</div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{fmt(pending)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">📋</div>
            <div className="stat-label">Membres</div>
            <div className="stat-value">{participations.filter(p => p.paid).length} / {participations.length}</div>
            <div className="stat-sub">ont payé</div>
          </div>
        </div>

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {isAdmin && <th>Membre</th>}
                  <th>Mois</th><th>Montant</th><th>Statut</th>
                  <th>Date paiement</th><th>Validé par</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {participations.map(p => (
                  <tr key={p.id}>
                    {isAdmin && <td><strong>{p.member_name}</strong><br /><span className="text-xs text-gray">{p.member_email}</span></td>}
                    <td>{monthLabel(p.month)}</td>
                    <td><strong>{fmt(p.amount)}</strong></td>
                    <td>
                      {p.validated ? <span className="badge badge-success">✓ Validé</span>
                        : p.paid ? <span className="badge badge-warning">Payé</span>
                        : <span className="badge badge-danger">Non payé</span>}
                    </td>
                    <td>{fmtDate(p.payment_date)}</td>
                    <td>{p.validated_by_name || '—'}</td>
                    {isAdmin && (
                      <td>
                        <div className="flex gap-2">
                          <button className="btn-icon" title="Modifier" onClick={() => openEdit(p)}>✏️</button>
                          <button className="btn-icon" title={p.validated ? 'Annuler validation' : 'Valider'} onClick={() => validate(p)}>
                            {p.validated ? '↩️' : '✅'}
                          </button>
                          <button className="btn-icon" title="Supprimer" onClick={() => del(p)}>🗑️</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {participations.length === 0 && (
                  <tr><td colSpan={isAdmin ? 7 : 5}><div className="empty-state"><div className="icon">💶</div>Aucune participation pour ce mois</div></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modal === 'add' && (
        <Modal title="Ajouter une participation" onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-primary" onClick={save}>Enregistrer</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>Membre *</label>
            <select value={form.user_id} onChange={e => setForm(p => ({ ...p, user_id: e.target.value }))}>
              {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Mois *</label>
              <input type="month" value={form.month} onChange={e => setForm(p => ({ ...p, month: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Montant (€)</label>
              <input type="number" step="0.01" value={form.amount} onChange={e => setForm(p => ({ ...p, amount: parseFloat(e.target.value) }))} />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} style={{ resize: 'vertical' }} />
          </div>
        </Modal>
      )}

      {modal === 'edit' && selected && (
        <Modal title={`Modifier — ${selected.member_name} (${monthLabel(selected.month)})`} onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-primary" onClick={saveEdit}>Enregistrer</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-row">
            <div className="form-group">
              <label>Montant (€)</label>
              <input type="number" step="0.01" value={editForm.amount} onChange={e => setEditForm(p => ({ ...p, amount: parseFloat(e.target.value) }))} />
            </div>
            <div className="form-group">
              <label>Date de paiement</label>
              <input type="date" value={editForm.payment_date} onChange={e => setEditForm(p => ({ ...p, payment_date: e.target.value }))} />
            </div>
          </div>
          <div className="form-group">
            <label>Statut</label>
            <select value={editForm.paid ? '1' : '0'} onChange={e => setEditForm(p => ({ ...p, paid: e.target.value === '1' }))}>
              <option value="0">Non payé</option>
              <option value="1">Payé</option>
            </select>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea rows={2} value={editForm.notes} onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))} style={{ resize: 'vertical' }} />
          </div>
        </Modal>
      )}
    </>
  );
}
