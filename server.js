// Force IPv4 pour la connexion à la base de données (Render/Supabase)
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

// Patch dns.lookup pour forcer IPv4 sur toutes les connexions (pg inclus)
const _originalLookup = dns.lookup.bind(dns);
dns.lookup = function (hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = { family: 4 };
  } else if (typeof options === 'object' && options !== null) {
    options = Object.assign({}, options, { family: 4 });
  } else {
    options = { family: 4 };
  }
  _originalLookup(hostname, options, callback);
};

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'buisson_ardent_secret_2024';

// PostgreSQL connection (Supabase ou local)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

// Helper: raccourcis pour les requêtes
const q = (sql, params) => pool.query(sql, params);
const one = async (sql, params) => (await pool.query(sql, params)).rows[0];
const all = async (sql, params) => (await pool.query(sql, params)).rows;

// Initialisation du schéma
async function initDB() {
  await q(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      phone TEXT,
      active INTEGER DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS meetings (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      title TEXT DEFAULT 'Rencontre de prière',
      location TEXT,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS quetes (
      id SERIAL PRIMARY KEY,
      meeting_id INTEGER REFERENCES meetings(id) ON DELETE CASCADE,
      amount NUMERIC NOT NULL DEFAULT 0,
      validated INTEGER DEFAULT 0,
      validated_by INTEGER REFERENCES users(id),
      validated_at TIMESTAMP,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS participations (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      amount NUMERIC DEFAULT 10,
      paid INTEGER DEFAULT 0,
      payment_date TIMESTAMP,
      validated INTEGER DEFAULT 0,
      validated_by INTEGER REFERENCES users(id),
      validated_at TIMESTAMP,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, month)
    )
  `);
  console.log('✓ Base de données prête');
}

app.use(cors());
app.use(express.json());

// ── Auth middleware ──────────────────────────────────────────────────────────

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token manquant' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Token invalide' }); }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Accès réservé à l\'administrateur' });
  next();
}

// ── AUTH ─────────────────────────────────────────────────────────────────────

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await one('SELECT * FROM users WHERE email=$1 AND active=1', [email]);
    if (!user || !bcrypt.compareSync(password, user.password))
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      JWT_SECRET, { expiresIn: '7d' }
    );
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/me', auth, async (req, res) => {
  try {
    const user = await one(
      'SELECT id, name, email, role, phone, created_at FROM users WHERE id=$1',
      [req.user.id]
    );
    res.json(user);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/me/password', auth, async (req, res) => {
  try {
    const { current, newPassword } = req.body;
    const user = await one('SELECT * FROM users WHERE id=$1', [req.user.id]);
    if (!bcrypt.compareSync(current, user.password))
      return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
    await q('UPDATE users SET password=$1 WHERE id=$2', [bcrypt.hashSync(newPassword, 10), req.user.id]);
    res.json({ message: 'Mot de passe modifié' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── MEMBERS ──────────────────────────────────────────────────────────────────

app.get('/api/members', auth, async (req, res) => {
  try {
    const members = await all('SELECT id, name, email, role, phone, active, created_at FROM users ORDER BY name');
    res.json(members);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/members', auth, adminOnly, async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;
    const hashed = bcrypt.hashSync(password || '123456', 10);
    const row = await one(
      'INSERT INTO users (name, email, password, phone, role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, email, hashed, phone || '', role || 'member']
    );
    res.json({ id: row.id, message: 'Membre ajouté' });
  } catch (e) {
    res.status(400).json({ error: 'Email déjà utilisé' });
  }
});

app.put('/api/members/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, email, phone, role, active } = req.body;
    await q(
      'UPDATE users SET name=$1, email=$2, phone=$3, role=$4, active=$5 WHERE id=$6',
      [name, email, phone, role, active ? 1 : 0, req.params.id]
    );
    res.json({ message: 'Membre modifié' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/members/:id/reset-password', auth, adminOnly, async (req, res) => {
  try {
    const { password } = req.body;
    await q('UPDATE users SET password=$1 WHERE id=$2', [bcrypt.hashSync(password, 10), req.params.id]);
    res.json({ message: 'Mot de passe réinitialisé' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/members/:id', auth, adminOnly, async (req, res) => {
  try {
    await q('UPDATE users SET active=0 WHERE id=$1', [req.params.id]);
    res.json({ message: 'Membre désactivé' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── MEETINGS ─────────────────────────────────────────────────────────────────

app.get('/api/meetings', auth, async (req, res) => {
  try {
    const meetings = await all(`
      SELECT m.*, q.id as quete_id, q.amount as quete_amount, q.validated as quete_validated,
             u.name as validated_by_name
      FROM meetings m
      LEFT JOIN quetes q ON q.meeting_id = m.id
      LEFT JOIN users u ON u.id = q.validated_by
      ORDER BY m.date DESC
    `);
    res.json(meetings);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/meetings', auth, adminOnly, async (req, res) => {
  try {
    const { date, title, location, notes } = req.body;
    const row = await one(
      'INSERT INTO meetings (date, title, location, notes) VALUES ($1,$2,$3,$4) RETURNING id',
      [date, title || 'Rencontre de prière', location || '', notes || '']
    );
    res.json({ id: row.id, message: 'Rencontre créée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/meetings/:id', auth, adminOnly, async (req, res) => {
  try {
    const { date, title, location, notes } = req.body;
    await q('UPDATE meetings SET date=$1, title=$2, location=$3, notes=$4 WHERE id=$5',
      [date, title, location, notes, req.params.id]);
    res.json({ message: 'Rencontre modifiée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/meetings/:id', auth, adminOnly, async (req, res) => {
  try {
    await q('DELETE FROM meetings WHERE id=$1', [req.params.id]);
    res.json({ message: 'Rencontre supprimée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── QUETES ───────────────────────────────────────────────────────────────────

app.post('/api/quetes', auth, adminOnly, async (req, res) => {
  try {
    const { meeting_id, amount, notes } = req.body;
    const existing = await one('SELECT id FROM quetes WHERE meeting_id=$1', [meeting_id]);
    if (existing) {
      await q('UPDATE quetes SET amount=$1, notes=$2, validated=0, validated_by=NULL, validated_at=NULL WHERE meeting_id=$3',
        [amount, notes || '', meeting_id]);
      return res.json({ message: 'Quête mise à jour' });
    }
    const row = await one(
      'INSERT INTO quetes (meeting_id, amount, notes) VALUES ($1,$2,$3) RETURNING id',
      [meeting_id, amount, notes || '']
    );
    res.json({ id: row.id, message: 'Quête enregistrée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/quetes/:id/validate', auth, adminOnly, async (req, res) => {
  try {
    const { validated } = req.body;
    if (validated) {
      await q('UPDATE quetes SET validated=1, validated_by=$1, validated_at=NOW() WHERE id=$2',
        [req.user.id, req.params.id]);
    } else {
      await q('UPDATE quetes SET validated=0, validated_by=NULL, validated_at=NULL WHERE id=$1', [req.params.id]);
    }
    res.json({ message: validated ? 'Quête validée' : 'Validation annulée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/quetes/summary', auth, async (req, res) => {
  try {
    const val = await one('SELECT COALESCE(SUM(amount),0) as total FROM quetes WHERE validated=1');
    const pend = await one('SELECT COALESCE(SUM(amount),0) as total FROM quetes WHERE validated=0');
    res.json({ validated: parseFloat(val.total), pending: parseFloat(pend.total) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── PARTICIPATIONS ───────────────────────────────────────────────────────────

app.get('/api/participations', auth, async (req, res) => {
  try {
    const { month, user_id } = req.query;
    let sql = `
      SELECT p.*, u.name as member_name, u.email as member_email,
             a.name as validated_by_name
      FROM participations p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN users a ON a.id = p.validated_by
      WHERE 1=1
    `;
    const params = [];
    if (month)   { params.push(month);   sql += ` AND p.month=$${params.length}`; }
    if (user_id) { params.push(user_id); sql += ` AND p.user_id=$${params.length}`; }
    if (req.user.role !== 'admin') { params.push(req.user.id); sql += ` AND p.user_id=$${params.length}`; }
    sql += ' ORDER BY p.month DESC, u.name';
    const rows = await all(sql, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/participations', auth, adminOnly, async (req, res) => {
  try {
    const { user_id, month, amount, notes } = req.body;
    const row = await one(
      'INSERT INTO participations (user_id, month, amount, notes) VALUES ($1,$2,$3,$4) RETURNING id',
      [user_id, month, amount || 10, notes || '']
    );
    res.json({ id: row.id, message: 'Participation enregistrée' });
  } catch (e) {
    res.status(400).json({ error: 'Participation déjà enregistrée pour ce mois' });
  }
});

app.put('/api/participations/:id', auth, adminOnly, async (req, res) => {
  try {
    const { amount, notes, paid, payment_date } = req.body;
    await q('UPDATE participations SET amount=$1, notes=$2, paid=$3, payment_date=$4 WHERE id=$5',
      [amount, notes, paid ? 1 : 0, payment_date || null, req.params.id]);
    res.json({ message: 'Participation modifiée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/participations/:id/validate', auth, adminOnly, async (req, res) => {
  try {
    const { validated } = req.body;
    if (validated) {
      await q(`UPDATE participations SET validated=1, paid=1, validated_by=$1,
               validated_at=NOW(), payment_date=COALESCE(payment_date, NOW()) WHERE id=$2`,
        [req.user.id, req.params.id]);
    } else {
      await q('UPDATE participations SET validated=0, validated_by=NULL, validated_at=NULL WHERE id=$1', [req.params.id]);
    }
    res.json({ message: validated ? 'Participation validée' : 'Validation annulée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/participations/:id', auth, adminOnly, async (req, res) => {
  try {
    await q('DELETE FROM participations WHERE id=$1', [req.params.id]);
    res.json({ message: 'Participation supprimée' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/participations/generate', auth, adminOnly, async (req, res) => {
  try {
    const { month } = req.body;
    const members = await all("SELECT id FROM users WHERE active=1 AND role='member'");
    let created = 0;
    for (const m of members) {
      const r = await q(
        'INSERT INTO participations (user_id, month, amount) VALUES ($1,$2,10) ON CONFLICT (user_id, month) DO NOTHING',
        [m.id, month]
      );
      if (r.rowCount > 0) created++;
    }
    res.json({ message: `${created} participation(s) générée(s)` });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── STATS ────────────────────────────────────────────────────────────────────

app.get('/api/stats', auth, async (req, res) => {
  try {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const [mem, meet, quetes, parts, pending, monthStats] = await Promise.all([
      one("SELECT COUNT(*) as c FROM users WHERE active=1 AND role='member'"),
      one('SELECT COUNT(*) as c FROM meetings'),
      one('SELECT COALESCE(SUM(amount),0) as t FROM quetes WHERE validated=1'),
      one('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE validated=1'),
      one('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE paid=0'),
      one(`SELECT COUNT(*) as total,
           SUM(CASE WHEN paid=1 THEN 1 ELSE 0 END) as paid
           FROM participations WHERE month=$1`, [currentMonth]),
    ]);
    res.json({
      totalMembers: parseInt(mem.c),
      totalMeetings: parseInt(meet.c),
      totalQuetes: parseFloat(quetes.t),
      totalParticipations: parseFloat(parts.t),
      pendingParticipations: parseFloat(pending.t),
      monthStats: {
        total: parseInt(monthStats.total),
        paid: parseInt(monthStats.paid) || 0,
      },
      currentMonth,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/stats/member/:id', auth, async (req, res) => {
  try {
    const uid = req.user.role === 'admin' ? req.params.id : req.user.id;
    const [paid, pending, history] = await Promise.all([
      one('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE user_id=$1 AND validated=1', [uid]),
      one('SELECT COALESCE(SUM(amount),0) as t FROM participations WHERE user_id=$1 AND paid=0', [uid]),
      all('SELECT * FROM participations WHERE user_id=$1 ORDER BY month DESC', [uid]),
    ]);
    res.json({ paid: parseFloat(paid.t), pending: parseFloat(pending.t), history });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Frontend ──────────────────────────────────────────────────────────────────

app.use(express.static(path.join(__dirname, 'client/dist')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Route introuvable' });
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────

initDB()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () =>
      console.log(`🔥 Buisson Ardent démarré sur le port ${PORT}`)
    );
  })
  .catch(err => {
    console.error('Erreur de connexion à la base de données:', err.message);
    process.exit(1);
  });
