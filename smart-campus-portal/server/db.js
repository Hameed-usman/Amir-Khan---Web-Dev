/**
 * PostgreSQL connection pool using the 'pg' package.
 * Supports two modes:
 *   1. DATABASE_URL (cloud — Neon, Supabase, ElephantSQL etc.)
 *   2. Individual DB_HOST/DB_USER/etc. fields (local development)
 */

const { Pool } = require('pg');

let poolConfig;

if (process.env.DATABASE_URL) {
  // ─── Cloud mode: single connection string ────────────
  poolConfig = {
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  };
  console.log('🌐 Using cloud PostgreSQL (DATABASE_URL)');
} else {
  // ─── Local mode: individual fields ───────────────────
  poolConfig = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  };
  console.log('💻 Using local PostgreSQL');
}

const pool = new Pool(poolConfig);

// Log successful connection on first query
pool.on('connect', () => {
  console.log('📦 PostgreSQL pool client connected');
});

pool.on('error', (err) => {
  console.error('❌ PostgreSQL pool error:', err.message);
});

module.exports = pool;

