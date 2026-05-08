// Script d'initialisation : crée le compte admin
// Usage: DATABASE_URL="postgresql://..." node seed.js
require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function seed() {
  // Créer les tables
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL, role TEXT DEFAULT 'member', phone TEXT,
      active INTEGER DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS meetings (
      id SERIAL PRIMARY KEY, date TEXT NOT NULL, title TEXT DEFAULT 'Rencontre de prière',
      location TEXT, notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS quetes (
      id SERIAL PRIMARY KEY, meeting_id INTEGER REFERENCES meetings(id) ON DELETE CASCADE,
      amount NUMERIC NOT NULL DEFAULT 0, validated INTEGER DEFAULT 0,
      validated_by INTEGER REFERENCES users(id), validated_at TIMESTAMP,
      notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS participations (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      month TEXT NOT NULL, amount NUMERIC DEFAULT 10, paid INTEGER DEFAULT 0,
      payment_date TIMESTAMP, validated INTEGER DEFAULT 0,
      validated_by INTEGER REFERENCES users(id), validated_at TIMESTAMP,
      notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, month)
    )
  `);

  // Compte admin
  const existing = await pool.query('SELECT id FROM users WHERE email=$1', ['admin@buissonardent.fr']);
  if (existing.rows.length === 0) {
    await pool.query(
      'INSERT INTO users (name, email, password, role) VALUES ($1,$2,$3,$4)',
      ['Administrateur', 'admin@buissonardent.fr', bcrypt.hashSync('Admin2024!', 10), 'admin']
    );
    console.log('✓ Compte admin créé');
    console.log('  Email    : admin@buissonardent.fr');
    console.log('  Mot de passe : Admin2024!');
  } else {
    console.log('ℹ Compte admin déjà existant');
  }

  console.log('\n✅ Base de données initialisée !');
  await pool.end();
}

seed().catch(e => { console.error('Erreur:', e.message); process.exit(1); });
