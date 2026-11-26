const { Pool } = require('pg');
const env = require('./env');

const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: env.DB_SSL
    ? {
        rejectUnauthorized: true,
        ...(env.DB_SSL_CA ? { ca: env.DB_SSL_CA } : {})
      }
    : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

async function checkDatabase() {
  const result = await pool.query('SELECT current_database() AS database, NOW() AS server_time');
  return result.rows[0];
}

module.exports = { pool, checkDatabase };
