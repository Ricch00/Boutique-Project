const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../config/database');

function findSqlFiles(directory, relativeDirectory = '') {
  return fs.readdirSync(path.join(directory, relativeDirectory), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const relativePath = path.join(relativeDirectory, entry.name);
      if (entry.isDirectory()) {
        return findSqlFiles(directory, relativePath);
      }
      if (entry.isFile() && entry.name.endsWith('.sql')) {
        return [{
          filename: relativePath.split(path.sep).join('/'),
          fullPath: path.join(directory, relativePath)
        }];
      }
      return [];
    });
}

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id BIGSERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const directory = path.join(__dirname, '../../migrations');
    const files = findSqlFiles(directory);

    for (const { filename, fullPath } of files) {
      const exists = await client.query('SELECT 1 FROM schema_migrations WHERE filename = $1', [filename]);
      if (exists.rowCount) {
        console.log(`Skipped ${filename} (already applied)`);
        continue;
      }

      const sql = fs.readFileSync(fullPath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
        await client.query('COMMIT');
        console.log(`Applied ${filename}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
