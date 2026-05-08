const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'prayer_group.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
    role TEXT DEFAULT 'member', phone TEXT, active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS meetings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL, title TEXT DEFAULT 'Rencontre de prière',
    location TEXT, notes TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS quetes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id INTEGER, amount REAL NOT NULL DEFAULT 0,
    validated INTEGER DEFAULT 0, validated_by INTEGER, validated_at DATETIME,
    notes TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS participations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, month TEXT NOT NULL, amount REAL DEFAULT 10,
    paid INTEGER DEFAULT 0, payment_date DATETIME, validated INTEGER DEFAULT 0,
    validated_by INTEGER, validated_at DATETIME, notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
  );
`);

// Create admin account
const adminExists = db.prepare('SELECT id FROM users WHERE email=?').get('admin@groupe-priere.fr');
if (!adminExists) {
  db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)').run(
    'Administrateur', 'admin@groupe-priere.fr', bcrypt.hashSync('Admin2024!', 10), 'admin'
  );
  console.log('✓ Compte admin créé: admin@groupe-priere.fr / Admin2024!');
}

// Sample members
const sampleMembers = [
  { name: 'Marie Dupont', email: 'marie@exemple.fr', phone: '06 12 34 56 78' },
  { name: 'Jean Martin', email: 'jean@exemple.fr', phone: '06 23 45 67 89' },
  { name: 'Sophie Bernard', email: 'sophie@exemple.fr', phone: '06 34 56 78 90' },
];

sampleMembers.forEach(m => {
  const exists = db.prepare('SELECT id FROM users WHERE email=?').get(m.email);
  if (!exists) {
    db.prepare('INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)').run(
      m.name, m.email, bcrypt.hashSync('123456', 10), m.phone, 'member'
    );
    console.log(`✓ Membre créé: ${m.email} / 123456`);
  }
});

console.log('\n✅ Base de données initialisée avec succès!');
console.log('📧 Connexion admin: admin@groupe-priere.fr');
console.log('🔑 Mot de passe admin: Admin2024!');
console.log('\nDémarrez l\'application avec: npm run dev');
