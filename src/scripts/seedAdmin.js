const bcrypt = require('bcrypt');
const { pool } = require('../config/database');
const env = require('../config/env');
const { validatePassword } = require('../utils/passwordPolicy');

async function seedAdmin() {
  const name = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !validatePassword(password)) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and a strong ADMIN_PASSWORD in .env.');
  }

  const role = await pool.query("SELECT id FROM roles WHERE name = 'admin'");
  if (!role.rowCount) throw new Error('Roles are missing. Run npm run migrate first.');

  const branch = await pool.query(
    "SELECT id FROM branches WHERE code = 'MAIN' AND is_active = TRUE"
  );
  if (!branch.rowCount) throw new Error('The active MAIN branch is missing. Run npm run migrate first.');

  const hash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);

  if (existing.rowCount) {
    await pool.query(
      `UPDATE users
       SET full_name = $1, password_hash = $2, role_id = $3,
           branch_id = $4, is_active = TRUE
       WHERE email = $5`,
      [name, hash, role.rows[0].id, branch.rows[0].id, email]
    );
    console.log(`Reset administrator account: ${email}`);
    return;
  }

  await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role_id, branch_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [name, email, hash, role.rows[0].id, branch.rows[0].id]
  );
  console.log(`Created administrator account: ${email}`);
}

seedAdmin()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => pool.end());
