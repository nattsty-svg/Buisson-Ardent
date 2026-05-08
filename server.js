const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'prayer_group_secret_2024_buisson_ardent';

// Sur Render, les données persistantes sont dans /data (volume monté)
// En local, on utilise le dossier du projet
const DATA_DIR = process.env.DATA_DIR || __dirname;
const db = new DatabaseSync(path.join(DATA_DIR, 'prayer_group.db'));

db.exec('PRAGMA foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'member',
    phone TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS meetings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    title TEXT DEFAULT 'Rencontre de prière',
    location TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS quetes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id INTEGER REFERENCES meetings(id) ON DELETE CASCADE,
    amount REAL NOT NULL DEFAULT 0,
    validated INTEGER DEFAULT 0,
    validated_by INTEGER REFERENCES users(id),
    validated_at DATETIME,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS participations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    amount REAL DEFAULT 10,
    paid INTEGER DEFAULT 0,
    payment_date DATETIME,
    validated INTEGER DEFAULT 0,
    validated_by INTEGER REFERENCES users(id),
    validated_at DATETIME,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
  );
`);

app.use(cors());
app.use(express.json());

// Auth middleware
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token manquant' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token invalide' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Accès réservé à l\'administrateur' });
  next();
}

// ─── AUTH ───────────────────────────────────────────────────────────────────

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
  const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/me', auth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, role, phone, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

app.put('/api/me/password', auth, (req, res) => {
  const { current, newPassword } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(current, user.password))
    return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  res.json({ message: 'Mot de passe modifié' });
});

// ─── MEMBERS ─────────────────────────────────────────────────────────────────

app.get('/api/members', auth, (req, res) => {
  const members = db.prepare('SELECT id, name, email, role, phone, active, created_at FROM users ORDER BY name').all();
  res.json(members);
});

app.post('/api/members', auth, adminOnly, (req, res) => {
  const { name, email, password, phone, role } = req.body;
  try {
    const hashed = bcrypt.hashSync(password || '123456', 10);
    const result = db.prepare('INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)').run(name, email, hashed, phone || '', role || 'member');
    res.json({ id: result.lastInsertRowid, message: 'Membre ajouté' });
  } catch (e) {
    res.status(400).json({ error: 'Email déjà utilisé' });
  }
});

app.put('/api/members/:id', auth, adminOnly, (req, res) => {
  const { name, email, phone, role, active } = req.body;
  db.prepare('UPDATE users SET name=?, email=?, phone=?, role=?, active=? WHERE id=?').run(name, email, phone, role, active ? 1 : 0, req.params.id);
  res.json({ message: 'Membre modifié' });
});

app.put('/api/members/:id/reset-password', auth, adminOnly, (req, res) => {
  const { password } = req.body;
  db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(password, 10), req.params.id);
  res.json({ message: 'Mot de passe réinitialisé' });
});

app.delete('/api/members/:id', auth, adminOnly, (req, res) => {
  db.prepare('UPDATE users SET active=0 WHERE id=?').run(req.params.id);
  res.json({ message: 'Membre désactivé' });
});

// ─── MEETINGS ────────────────────────────────────────────────────────────────

app.get('/api/meetings', auth, (req, res) => {
  const meetings = db.prepare(`
    SELECT m.*, q.id as quete_id, q.amount as quete_amount, q.validated as quete_validated,
           u.name as validated_by_name
    FROM meetings m
    LEFT JOIN quetes q ON q.meeting_id = m.id
    LEFT JOIN users u ON u.id = q.validated_by
    ORDER BY m.date DESC
  `).all();
  res.json(meetings);
});

app.post('/api/meetings', auth, adminOnly, (req, res) => {
  const { date, title, location, notes } = req.body;
  const result = db.prepare('INSERT INTO meetings (date, title, location, notes) VALUES (?, ?, ?, ?)').run(date, title || 'Rencontre de prière', location || '', notes || '');
  res.json({ id: result.lastInsertRowid, message: 'Rencontre créée' });
});

app.put('/api/meetings/:id', auth, adminOnly, (req, res) => {
  const { date, title, location, notes } = req.body;
  db.prepare('UPDATE meetings SET date=?, title=?, location=?, notes=? WHERE id=?').run(date, title, location, notes, req.params.id);
  res.json({ message: 'Rencontre modifiée' });
});

app.delete('/api/meetings/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM meetings WHERE id=?').run(req.params.id);
  res.json({ message: 'Rencontre supprimée' });
});

// ─── QUETES ──────────────────────────────────────────────────────────────────

app.post('/api/quetes', auth, adminOnly, (req, res) => {
  const { meeting_id, amount, notes } = req.body;
  const existing = db.prepare('SELECT id FROM quetes WHERE meeting_id=?').get(meeting_id);
  if (existing) {
    db.prepare('UPDATE quetes SET amount=?, notes=?, validated=0, validated_by=NULL, validated_at=NULL WHERE meeting_id=?').run(amount, notes || '', meeting_id);
    return res.json({ message: 'Quête mise à jour' });
  }
  const result = db.prepare('INSERT INTO quetes (meeting_id, amount, notes) VALUES (?, ?, ?)').run(meeting_id, amount, notes || '');
  res.json({ id: result.lastInsertRowid, message: 'Quête enregistrée' });
});

app.put('/api/quetes/:id/validate', auth, adminOnly, (req, res) => {
  const { validated } = req.body;
  if (validated) {
    db.prepare('UPDATE quetes SET validated=1, validated_by=?, validated_at=CURRENT_TIMESTAMP WHERE id=?').run(req.user.id, req.params.id);
  } else {
    db.prepare('UPDATE quetes SET validated=0, validated_by=NULL, validated_at=NULL WHERE id=?').run(req.params.id);
  }
  res.json({ message: validated ? 'Quête validée' : 'Validation annulée' });
});

app.get('/api/quetes/summary', auth, (req, res) => {
  const total = db.prepare('SELECT COALESCE(SUM(amount),0) as total FROM quetes WHERE validated=1').get();
  const pending = db.prepare('SELECT COALESCE(SUM(amount),0) as total FROM quetes WHERE validated=0').get();
  res.json({ validated: total.total, pending: pending.total });
});

// ─── PARTICIPATIONS ──────────────────────────────────────────────────────────

app.get('/api/participations', auth, (req, res) => {
  const { month, user_id } = req.query;
  let query = `
    SELECT p.*, u.name as member_name, u.email as member_email,
           a.name as validated_by_name
    FROM participations p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN users a ON a.id = p.validated_by
    WHERE 1=1
  `;
  const params = [];
  if (month) { query += ' AND p.month=?'; params.push(month); }
  if (user_id) { query += ' AND p.user_id=?'; params.push(user_id); }
  if (req.user.role !== 'admin') { query += ' AND p.user_id=?'; params.push(req.user.id); }
  query += ' ORDER BY p.month DESC, u.name';
  res.json(db.prepare(query).all(...params));
});

app.post('/api/participations', auth, adminOnly, (req, res) => {
  const { user_id, month, amount, notes } = req.body;
  try {
    const result = db.prepare('INSERT INTO participations (user_id, month, amount, notes) VALUES (?, ?, ?, ?)').run(user_id, month, amount || 10, notes || '');
    res.json({ id: result.lastInsertRowid, message: 'Participation enregistrée' });
  } catch {
    res.status(400).json({ error: 'Participation déjà enregistrée pour ce mois' });
  }
});

app.put('/api/participations/:id', auth, adminOnly, (req, res) => {
  const { amount, notes, paid, payment_date } = req.body;
  db.prepare('UPDATE participations SET amount=?, notes=?, paid=?, payment_date=? WHERE id=?').run(amount, notes, paid ? 1 : 0, payment_date || null, req.params.id);
  res.json({ message: 'Participation modifiée' });
});

app.put('/api/participations/:id/validate', auth, adminOnly, (req, res) => {
  const { validated } = req.body;
  if (validated) {
    db.prepare('UPDATE participations SET validated=1, paid=1, validated_by=?, validated_at=CURRENT_TIMESTAMP, payment_date=COALESCE(payment_date, CURRENT_TIMESTAMP) WHERE id=?').run(req.user.id, req.params.id);
  } else {
    db.prepare('UPDATE participations SET validated=0, validated_by=NULL, validated_at=NULL WHERE id=?').run(req.params.id);
  }
  res.json({ message: validated ? 'Participation validée' : 'Validation annulée' });
});

app.delete('/api/participations/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM participations WHERE id=?').run(req.params.id);
  res.json({ message: 'Participation supprimée' });
});

// Generate participations for all active members for a given month
app.post('/api/participations/generate', auth, adminOnly, (req, res) => {
  const { month } = req.body;
  const members = db.prepare('SELECT id FROM users WHERE active=1 AND role=\'member\'').all();
  const insert = db.prepare('INSERT OR IGNORE INTO participations (user_id, month, amount) VALUES (?, ?, 10)');
  let created = 0;
  members.forEach(m => {
    const r = insert.run(m.id, month);
    if (r.changes) created++;
  });
  res.json({ message: `${created} participation(s) générée(s)` });
});

// ─── STATS ───────────────────────────────────────────────────────────────────

app.get('/api/stats', auth, (req, res) => {
  const totalMembers = db.prepare('SELECT COUNT(*) as c FROM users WHERE active=1 AND role=\'member\'').get().c;
  const totalMeetings = db.prepare('SELECT COUNT(*) as c FROM meetings').get().c;
  const totalQuetes = db.prepare('SELECT COALESCE(SUM(amount),0) as t FROM quetes WHERE validated=1').get().t;
  const totalParticipations = db.prepare('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE validated=1').get().t;
  const pendingParticipations = db.prepare('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE paid=0').get().t;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthStats = db.prepare(`
    SELECT COUNT(*) as total, SUM(CASE WHEN paid=1 THEN 1 ELSE 0 END) as paid
    FROM participations WHERE month=?
  `).get(currentMonth);
  res.json({ totalMembers, totalMeetings, totalQuetes, totalParticipations, pendingParticipations, monthStats, currentMonth });
});

app.get('/api/stats/member/:id', auth, (req, res) => {
  const uid = req.user.role === 'admin' ? req.params.id : req.user.id;
  const paid = db.prepare('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE user_id=? AND validated=1').get(uid).t;
  const pending = db.prepare('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE user_id=? AND paid=0').get(uid).t;
  const history = db.prepare('SELECT * FROM participations WHERE user_id=? ORDER BY month DESC').all(uid);
  res.json({ paid, pending, history });
});

// Serve frontend (production build)
app.use(express.static(path.join(__dirname, 'client/dist')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Route introuvable' });
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

app.listen(PORT, '0.0.0.0', () => console.log(`Serveur Buisson Ardent démarré sur le port ${PORT}`));
