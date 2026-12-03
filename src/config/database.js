
const { Pool } = require('pg');
const fs = require('fs');
const env = require('./env');

const sslConfig = env.DB_SSL
  ? {
      ca: fs.readFileSync(env.DB_SSL_CA, 'utf8'),
      rejectUnauthorized: true
    }
  : false;

const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: sslConfig,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

async function checkDatabase() {
  const result = await pool.query(
    'SELECT current_database() AS database, NOW() AS server_time'
  );
  return result.rows[0];
}

module.exports = { pool, checkDatabase };
