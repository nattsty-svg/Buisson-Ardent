import { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context';

function fmt(n) { return Number(n || 0).toFixed(2).replace('.', ',') + ' €'; }
function fmtDate(d) { return d ? new Date(d).toLocaleDateString('fr-FR') : '—'; }

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [memberStats, setMemberStats] = useState(null);
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    api.stats()
      .then(setStats)
      .catch(() => setError('Impossible de charger les données. Vérifiez que le serveur est démarré (node server.js).'));

    api.meetings.list()
      .then(ms => setMeetings(ms.slice(0, 5)))
      .catch(() => {});

    if (user.role !== 'admin') {
      api.participations.memberStats(user.id)
        .then(setMemberStats)
        .catch(() => {});
    }
  }, [user.id, user.role]);

  if (error) {
    return (
      <>
        <div className="page-header"><h1 className="page-title">Tableau de bord</h1></div>
        <div className="page-body">
          <div className="alert alert-error" style={{ fontSize: '1rem' }}>
            ⚠️ {error}
          </div>
        </div>
      </>
    );
  }

  if (!stats) {
    return (
      <>
        <div className="page-header"><h1 className="page-title">Tableau de bord</h1></div>
        <div className="page-body">
          <div className="empty-state"><div className="icon">⏳</div>Chargement des données...</div>
        </div>
      </>
    );
  }

  const month = stats.currentMonth
    ? new Date(stats.currentMonth + '-01').toLocaleString('fr-FR', { month: 'long', year: 'numeric' })
    : '';
  const paidCount = Number(stats.monthStats?.paid) || 0;
  const totalCount = Number(stats.monthStats?.total) || 0;
  const pct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Tableau de bord</h1>
        <span className="text-sm text-gray">Bienvenue, {user.name}</span>
      </div>
      <div className="page-body">

        {user.role === 'admin' && (
          <>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon">👥</div>
                <div className="stat-label">Membres actifs</div>
                <div className="stat-value">{stats.totalMembers}</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🙏</div>
                <div className="stat-label">Rencontres</div>
                <div className="stat-value">{stats.totalMeetings}</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⛪</div>
                <div className="stat-label">Total quêtes validées</div>
                <div className="stat-value" style={{ color: 'var(--success)' }}>{fmt(stats.totalQuetes)}</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">💶</div>
                <div className="stat-label">Participations validées</div>
                <div className="stat-value" style={{ color: 'var(--primary)' }}>{fmt(stats.totalParticipations)}</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⚠️</div>
                <div className="stat-label">Participations en attente</div>
                <div className="stat-value" style={{ color: 'var(--warning)' }}>{fmt(stats.pendingParticipations)}</div>
              </div>
            </div>

            <div className="card mb-4">
              <div className="card-header">
                <span className="card-title">Participations — {month}</span>
                <span className="badge badge-primary">{paidCount} / {totalCount}</span>
              </div>
              <div className="card-body">
                <div className="flex items-center gap-3" style={{ marginBottom: 8 }}>
                  <div className="progress-bar" style={{ flex: 1 }}>
                    <div className={`progress-fill${pct === 100 ? ' success' : ''}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-sm font-bold">{pct}%</span>
                </div>
                <p className="text-sm text-gray">
                  {paidCount} membre(s) ont payé leur participation ce mois-ci
                </p>
              </div>
            </div>
          </>
        )}

        {user.role !== 'admin' && memberStats && (
          <>
            <div className="stats-grid" style={{ marginBottom: 24 }}>
              <div className="stat-card">
                <div className="stat-icon">✅</div>
                <div className="stat-label">Total versé</div>
                <div className="stat-value" style={{ color: 'var(--success)' }}>{fmt(memberStats.paid)}</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⏳</div>
                <div className="stat-label">En attente de paiement</div>
                <div className="stat-value" style={{ color: 'var(--warning)' }}>{fmt(memberStats.pending)}</div>
              </div>
            </div>

            <div className="card mb-4">
              <div className="card-header"><span className="card-title">Mes participations mensuelles</span></div>
              <div className="table-wrap">
                {memberStats.history.length === 0 ? (
                  <div className="empty-state"><div className="icon">📋</div>Aucune participation enregistrée</div>
                ) : (
                  <table>
                    <thead>
                      <tr><th>Mois</th><th>Montant</th><th>Statut</th><th>Date paiement</th></tr>
                    </thead>
                    <tbody>
                      {memberStats.history.map(p => (
                        <tr key={p.id}>
                          <td>{new Date(p.month + '-01').toLocaleString('fr-FR', { month: 'long', year: 'numeric' })}</td>
                          <td><strong>{fmt(p.amount)}</strong></td>
                          <td>
                            {p.validated
                              ? <span className="badge badge-success">✓ Validé</span>
                              : p.paid
                                ? <span className="badge badge-warning">Payé (en attente)</span>
                                : <span className="badge badge-danger">Non payé</span>}
                          </td>
                          <td>{fmtDate(p.payment_date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}

        <div className="card">
          <div className="card-header"><span className="card-title">Dernières rencontres</span></div>
          <div className="table-wrap">
            {meetings.length === 0 ? (
              <div className="empty-state"><div className="icon">🙏</div>Aucune rencontre enregistrée</div>
            ) : (
              <table>
                <thead>
                  <tr><th>Date</th><th>Titre</th><th>Quête</th><th>Statut</th></tr>
                </thead>
                <tbody>
                  {meetings.map(m => (
                    <tr key={m.id}>
                      <td>{fmtDate(m.date)}</td>
                      <td>{m.title}</td>
                      <td><strong>{m.quete_amount != null ? fmt(m.quete_amount) : '—'}</strong></td>
                      <td>
                        {m.quete_id == null
                          ? <span className="badge badge-neutral">Sans quête</span>
                          : m.quete_validated
                            ? <span className="badge badge-success">✓ Validée</span>
                            : <span className="badge badge-warning">En attente</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>
    </>
  );
}
