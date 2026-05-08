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

export default function Meetings() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [meetings, setMeetings] = useState([]);
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ date: '', title: 'Rencontre de prière', location: '', notes: '' });
  const [queteForm, setQueteForm] = useState({ amount: '', notes: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [summary, setSummary] = useState(null);

  const load = () => api.meetings.list().then(setMeetings);
  const loadSummary = () => api.quetes.summary().then(setSummary);

  useEffect(() => { load(); loadSummary(); }, []);

  const openAdd = () => { setForm({ date: new Date().toISOString().slice(0, 10), title: 'Rencontre de prière', location: '', notes: '' }); setModal('meeting'); setSelected(null); setError(''); };
  const openEdit = (m) => { setSelected(m); setForm({ date: m.date, title: m.title, location: m.location || '', notes: m.notes || '' }); setModal('meeting'); setError(''); };
  const openQuete = (m) => { setSelected(m); setQueteForm({ amount: m.quete_amount || '', notes: '' }); setModal('quete'); setError(''); };

  const saveMeeting = async () => {
    try {
      if (selected) await api.meetings.update(selected.id, form);
      else await api.meetings.create(form);
      load(); setModal(null); flash('Rencontre enregistrée.');
    } catch (e) { setError(e.message); }
  };

  const deleteMeeting = async (id) => {
    if (!confirm('Supprimer cette rencontre ?')) return;
    await api.meetings.delete(id); load(); flash('Rencontre supprimée.');
  };

  const saveQuete = async () => {
    try {
      await api.quetes.save({ meeting_id: selected.id, amount: parseFloat(queteForm.amount), notes: queteForm.notes });
      load(); loadSummary(); setModal(null); flash('Quête enregistrée.');
    } catch (e) { setError(e.message); }
  };

  const validateQuete = async (queteId, current) => {
    await api.quetes.validate(queteId, !current);
    load(); loadSummary(); flash(!current ? 'Quête validée.' : 'Validation annulée.');
  };

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  const total = meetings.reduce((s, m) => s + (m.quete_validated ? m.quete_amount || 0 : 0), 0);

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Rencontres de prière</h1>
        {isAdmin && <button className="btn btn-primary" onClick={openAdd}>+ Nouvelle rencontre</button>}
      </div>
      <div className="page-body">
        {msg && <div className="alert alert-success">{msg}</div>}

        {summary && (
          <div className="stats-grid" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-icon">✅</div>
              <div className="stat-label">Total quêtes validées</div>
              <div className="stat-value" style={{ color: 'var(--success)' }}>{fmt(summary.validated)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">⏳</div>
              <div className="stat-label">En attente de validation</div>
              <div className="stat-value" style={{ color: 'var(--warning)' }}>{fmt(summary.pending)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">🙏</div>
              <div className="stat-label">Nombre de rencontres</div>
              <div className="stat-value">{meetings.length}</div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Titre</th><th>Lieu</th>
                  <th>Montant quête</th><th>Statut quête</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {meetings.map(m => (
                  <tr key={m.id}>
                    <td><strong>{fmtDate(m.date)}</strong></td>
                    <td>{m.title}</td>
                    <td>{m.location || '—'}</td>
                    <td><strong style={{ color: m.quete_amount ? 'var(--success)' : undefined }}>{m.quete_amount != null ? fmt(m.quete_amount) : '—'}</strong></td>
                    <td>
                      {m.quete_id == null
                        ? <span className="badge badge-neutral">Non saisie</span>
                        : m.quete_validated
                          ? <span className="badge badge-success">✓ Validée</span>
                          : <span className="badge badge-warning">En attente</span>}
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="flex gap-2">
                          <button className="btn-icon" title="Modifier rencontre" onClick={() => openEdit(m)}>✏️</button>
                          <button className="btn-icon" title="Saisir/modifier quête" onClick={() => openQuete(m)}>💰</button>
                          {m.quete_id && (
                            <button className="btn-icon" title={m.quete_validated ? 'Annuler validation' : 'Valider quête'} onClick={() => validateQuete(m.quete_id, m.quete_validated)}>
                              {m.quete_validated ? '↩️' : '✅'}
                            </button>
                          )}
                          <button className="btn-icon" title="Supprimer" onClick={() => deleteMeeting(m.id)}>🗑️</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {meetings.length === 0 && (
                  <tr><td colSpan={isAdmin ? 6 : 5}><div className="empty-state"><div className="icon">🙏</div>Aucune rencontre</div></td></tr>
                )}
              </tbody>
              {meetings.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'right', fontWeight: 700, padding: '12px 14px' }}>Total validé :</td>
                    <td style={{ fontWeight: 700, color: 'var(--success)', padding: '12px 14px' }}>{fmt(total)}</td>
                    <td colSpan={isAdmin ? 2 : 1} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {modal === 'meeting' && (
        <Modal title={selected ? 'Modifier la rencontre' : 'Nouvelle rencontre'} onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-primary" onClick={saveMeeting}>Enregistrer</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-row">
            <div className="form-group">
              <label>Date *</label>
              <input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Titre</label>
              <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
            </div>
          </div>
          <div className="form-group">
            <label>Lieu</label>
            <input value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))} placeholder="Église, salle, domicile..." />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea rows={3} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Observations..." style={{ resize: 'vertical' }} />
          </div>
        </Modal>
      )}

      {modal === 'quete' && (
        <Modal title={`Quête — ${selected?.title} (${fmtDate(selected?.date)})`} onClose={() => setModal(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(null)}>Annuler</button><button className="btn btn-success" onClick={saveQuete}>Enregistrer la quête</button></>}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label>Montant collecté (€) *</label>
            <input type="number" step="0.01" min="0" value={queteForm.amount} onChange={e => setQueteForm(p => ({ ...p, amount: e.target.value }))} placeholder="0,00" />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea rows={3} value={queteForm.notes} onChange={e => setQueteForm(p => ({ ...p, notes: e.target.value }))} placeholder="Observations..." style={{ resize: 'vertical' }} />
          </div>
        </Modal>
      )}
    </>
  );
}
