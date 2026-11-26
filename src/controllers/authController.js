const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { pool } = require('../config/database');
const env = require('../config/env');
const HttpError = require('../utils/httpError');
const { setAuthCookie, clearAuthCookie } = require('../utils/authCookie');

const loginSchema = z.object({
  email: z.email().transform((value) => value.toLowerCase().trim()),
  password: z.string().min(1)
});
const themeSchema = z.object({
  theme: z.enum(['emerald', 'ocean', 'orchid', 'terracotta'])
});
const layoutSchema = z.object({
  layout: z.enum(['classic', 'compact', 'wide', 'topnav'])
});

async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, 'Enter a valid email address and password.');

    const { email, password } = parsed.data;
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active,
              u.branch_id, u.failed_login_attempts, u.locked_until,
              u.mfa_enabled, u.theme, u.layout, r.id AS role_id, r.name AS role
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.email = $1 LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    if (!user || !user.is_active) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new HttpError(423, 'This account is temporarily locked. Try again later.');
    }

    if (!(await bcrypt.compare(password, user.password_hash))) {
      await pool.query(
        `UPDATE users
         SET failed_login_attempts = CASE
               WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
               ELSE failed_login_attempts + 1
             END,
             locked_until = CASE
               WHEN (CASE
                 WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
                 ELSE failed_login_attempts + 1
               END) >= 5
               THEN NOW() + INTERVAL '15 minutes'
               ELSE NULL
             END
         WHERE id = $1`,
        [user.id]
      );
      throw new HttpError(401, 'Invalid email or password.');
    }

    if (user.mfa_enabled) {
      const challengeId = randomUUID();
      await pool.query(
        'UPDATE users SET mfa_challenge_id = $1 WHERE id = $2',
        [challengeId, user.id]
      );
      const challengeToken = jwt.sign(
        { sub: user.id, purpose: 'mfa_challenge', jti: challengeId },
        env.JWT_SECRET,
        { expiresIn: '5m' }
      );
      return res.json({
        success: true,
        requiresMfa: true,
        challengeToken
      });
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role, email: user.email, purpose: 'access' },
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN }
    );

    await pool.query(
      `UPDATE users
       SET last_login_at = NOW(),
           failed_login_attempts = 0,
           locked_until = NULL
       WHERE id = $1`,
      [user.id]
    );
    const permissionsResult = await pool.query(
      'SELECT permission_key, granted FROM role_permissions WHERE role_id = $1',
      [user.role_id]
    );

    setAuthCookie(res, token);
    res.json({
      success: true,
      message: 'Login successful.',
      expiresIn: env.JWT_EXPIRES_IN,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        roleId: user.role_id,
        branchId: user.branch_id,
        mfaEnabled: user.mfa_enabled,
        theme: user.theme,
        layout: user.layout,
        permissions: Object.fromEntries(
          permissionsResult.rows.map(({ permission_key, granted }) => [
            permission_key,
            granted
          ])
        )
      }
    });
  } catch (error) {
    next(error);
  }
}

function logout(req, res) {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Signed out.' });
}

async function me(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.branch_id, u.mfa_enabled, u.theme, u.layout,
              r.id AS role_id, r.name AS role
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1 AND u.is_active = TRUE`,
      [req.user.sub]
    );
    if (!result.rowCount) throw new HttpError(401, 'User account is no longer active.');
    const user = result.rows[0];
    const permissionsResult = await pool.query(
      'SELECT permission_key, granted FROM role_permissions WHERE role_id = $1',
      [user.role_id]
    );
    res.json({ success: true, user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      roleId: user.role_id,
      branchId: user.branch_id,
      mfaEnabled: user.mfa_enabled,
      theme: user.theme,
      layout: user.layout,
      permissions: Object.fromEntries(
        permissionsResult.rows.map(({ permission_key, granted }) => [
          permission_key,
          granted
        ])
      )
    }});
  } catch (error) {
    next(error);
  }
}

async function updateTheme(req, res, next) {
  try {
    const parsed = themeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Choose a supported appearance theme.');
    }

    const result = await pool.query(
      `UPDATE users
       SET theme = $1, updated_at = NOW()
       WHERE id = $2 AND is_active = TRUE
       RETURNING theme`,
      [parsed.data.theme, req.user.sub]
    );
    if (!result.rowCount) throw new HttpError(401, 'User account is no longer active.');

    res.json({ success: true, theme: result.rows[0].theme });
  } catch (error) {
    next(error);
  }
}

async function updateLayout(req, res, next) {
  try {
    const parsed = layoutSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Choose a supported workspace layout.');
    }

    const result = await pool.query(
      `UPDATE users
       SET layout = $1, updated_at = NOW()
       WHERE id = $2 AND is_active = TRUE
       RETURNING layout`,
      [parsed.data.layout, req.user.sub]
    );
    if (!result.rowCount) throw new HttpError(401, 'User account is no longer active.');

    res.json({ success: true, layout: result.rows[0].layout });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  login,
  logout,
  me,
  updateTheme,
  updateLayout,
  themeSchema,
  layoutSchema
};
