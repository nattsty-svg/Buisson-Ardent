import { useState, useEffect, useCallback } from 'react';
import { api } from './api';
import { AuthContext } from './context';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import Members from './components/Members';
import Meetings from './components/Meetings';
import Participations from './components/Participations';
import MyAccount from './components/MyAccount';
import ErrorBoundary from './components/ErrorBoundary';

const NAV = [
  { id: 'dashboard',      label: 'Tableau de bord', icon: '📊', all: true },
  { id: 'participations', label: 'Participations',  icon: '💶', all: true },
  { id: 'meetings',       label: 'Rencontres',       icon: '🙏', all: true },
  { id: 'members',        label: 'Membres',          icon: '👥', adminOnly: true },
  { id: 'account',        label: 'Mon compte',       icon: '👤', all: true },
];

export default function App() {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage]       = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      api.me()
        .then(u => { setUser(u); setLoading(false); })
        .catch(() => { localStorage.removeItem('token'); setLoading(false); });
    } else {
      setLoading(false);
    }
  }, []);

  // Close sidebar on resize to desktop
  useEffect(() => {
    const onResize = () => { if (window.innerWidth >= 768) setMenuOpen(false); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await api.login(email, password);
    localStorage.setItem('token', token);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
    setPage('dashboard');
  }, []);

  const navigate = (id) => {
    setPage(id);
    setMenuOpen(false);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontSize: '2.5rem' }}>
        🙏
      </div>
    );
  }

  if (!user) {
    return (
      <AuthContext.Provider value={{ user, login, logout }}>
        <Login />
      </AuthContext.Provider>
    );
  }

  const navItems = NAV.filter(n => n.all || (n.adminOnly && user.role === 'admin'));
  // Bottom nav shows max 5 items (all fit)
  const bottomNavItems = navItems;

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      <div className="app-layout">

        {/* ── Mobile top bar ── */}
        <header className="mobile-topbar">
          <button className="hamburger" onClick={() => setMenuOpen(o => !o)} aria-label="Menu">
            {menuOpen ? '✕' : '☰'}
          </button>
          <div className="topbar-logo">
            <span>🔥</span>
            <strong>Buisson Ardent</strong>
          </div>
          <button className="btn-icon" onClick={logout} style={{ background: 'rgba(239,68,68,.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,.3)', fontSize: '.8rem', padding: '6px 10px', borderRadius: 6 }}>
            Quitter
          </button>
        </header>

        {/* ── Sidebar overlay (mobile) ── */}
        <div className={`sidebar-overlay${menuOpen ? ' open' : ''}`} onClick={() => setMenuOpen(false)} />

        {/* ── Sidebar ── */}
        <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
          <div className="sidebar-logo">
            <span className="logo-emoji">🔥</span>
            <div>
              <div className="logo-text">Buisson Ardent</div>
              <div className="logo-sub">Comptabilité</div>
            </div>
          </div>
          <nav className="sidebar-nav">
            {navItems.map(n => (
              <button
                key={n.id}
                className={`nav-item${page === n.id ? ' active' : ''}`}
                onClick={() => navigate(n.id)}
              >
                <span className="nav-icon">{n.icon}</span>
                {n.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-footer">
            <div className="user-info">
              <div className="name">{user.name}</div>
              <div className="role">{user.role === 'admin' ? '⚡ Administrateur' : '👤 Membre'}</div>
            </div>
            <button className="btn-logout" onClick={logout}>Déconnexion</button>
          </div>
        </aside>

        {/* ── Main content ── */}
        <main className="main-content">
          <ErrorBoundary>
            {page === 'dashboard'      && <Dashboard />}
            {page === 'participations' && <Participations />}
            {page === 'meetings'       && <Meetings />}
            {page === 'members'        && user.role === 'admin' && <Members />}
            {page === 'account'        && <MyAccount />}
          </ErrorBoundary>
        </main>

        {/* ── Bottom navigation (mobile) ── */}
        <nav className="bottom-nav">
          <div className="bottom-nav-inner">
            {bottomNavItems.map(n => (
              <button
                key={n.id}
                className={`bottom-nav-item${page === n.id ? ' active' : ''}`}
                onClick={() => navigate(n.id)}
              >
                <span className="bnav-icon">{n.icon}</span>
                {n.label === 'Tableau de bord' ? 'Accueil' : n.label}
              </button>
            ))}
          </div>
        </nav>

      </div>
    </AuthContext.Provider>
  );
}
