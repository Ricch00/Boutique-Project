const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/database');
const env = require('../config/env');
const { insertAuditLog } = require('../services/auditLogService');
const HttpError = require('../utils/httpError');
const { validatePassword } = require('../utils/passwordPolicy');
const { setAuthCookie } = require('../utils/authCookie');
const {
  createTotpSecret,
  encryptSecret,
  decryptSecret,
  verifyTotp
} = require('../utils/mfa');

function createAccessToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, purpose: 'access' },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

async function getPermissions(roleId) {
  const result = await pool.query(
    'SELECT permission_key, granted FROM role_permissions WHERE role_id = $1',
    [roleId]
  );
  return Object.fromEntries(
    result.rows.map(({ permission_key, granted }) => [permission_key, granted])
  );
}

async function getUserById(userId) {
  const result = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.branch_id, u.password_hash, u.theme, u.layout,
            u.mfa_enabled, u.mfa_secret_encrypted, u.locked_until,
            u.mfa_challenge_id,
            r.id AS role_id, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1 AND u.is_active = TRUE`,
    [userId]
  );
  return result.rows[0];
}

async function verifyMfaLogin(req, res, next) {
  try {
    let challenge;
    try {
      challenge = jwt.verify(req.body.challengeToken, env.JWT_SECRET);
    } catch {
      throw new HttpError(401, 'Your sign-in challenge is invalid or has expired.');
    }

    if (challenge.purpose !== 'mfa_challenge' || !challenge.jti) {
      throw new HttpError(401, 'Your sign-in challenge is invalid or has expired.');
    }

    const user = await getUserById(challenge.sub);
    if (
      !user ||
      !user.mfa_enabled ||
      user.mfa_challenge_id !== challenge.jti
    ) {
      throw new HttpError(401, 'Your sign-in challenge is no longer valid.');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new HttpError(423, 'This account is temporarily locked. Try again later.');
    }

    const secret = decryptSecret(user.mfa_secret_encrypted);
    if (!verifyTotp(secret, req.body.code)) {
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
      throw new HttpError(401, 'Invalid verification code.');
    }

    const consumed = await pool.query(
      `UPDATE users
       SET last_login_at = NOW(),
           failed_login_attempts = 0,
           locked_until = NULL,
           mfa_challenge_id = NULL
       WHERE id = $1 AND mfa_challenge_id = $2
       RETURNING id`,
      [user.id, challenge.jti]
    );
    if (!consumed.rowCount) {
      throw new HttpError(401, 'Your sign-in challenge has already been used.');
    }

    const permissions = await getPermissions(user.role_id);
    setAuthCookie(res, createAccessToken(user));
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
        mfaEnabled: true,
        theme: user.theme,
        layout: user.layout,
        permissions
      }
    });
  } catch (error) {
    next(error);
  }
}

async function startMfaSetup(req, res, next) {
  try {
    const user = await getUserById(req.user.sub);
    if (!user) throw new HttpError(401, 'User account is no longer active.');
    if (user.mfa_enabled) {
      throw new HttpError(409, 'Multi-factor authentication is already enabled.');
    }

    const secret = createTotpSecret();
    const encryptedSecret = encryptSecret(secret);
    await pool.query(
      `UPDATE users
       SET mfa_secret_encrypted = $1, mfa_challenge_id = NULL
       WHERE id = $2`,
      [encryptedSecret, user.id]
    );

    const label = encodeURIComponent(`BoutiquePro:${user.email}`);
    const issuer = encodeURIComponent('BoutiquePro');
    res.json({
      success: true,
      secret,
      provisioningUri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`
    });
  } catch (error) {
    next(error);
  }
}

async function enableMfa(req, res, next) {
  const client = await pool.connect();
  try {
    const user = await getUserById(req.user.sub);
    if (!user) throw new HttpError(401, 'User account is no longer active.');
    if (!user.mfa_secret_encrypted) {
      throw new HttpError(400, 'Start MFA setup before verifying a code.');
    }
    if (!verifyTotp(decryptSecret(user.mfa_secret_encrypted), req.body.code)) {
      throw new HttpError(400, 'Invalid verification code.');
    }

    await client.query('BEGIN');
    await client.query(
      'UPDATE users SET mfa_enabled = TRUE WHERE id = $1',
      [user.id]
    );
    await insertAuditLog(
      client,
      req,
      'security.mfa_enabled',
      'settings',
      user.id,
      {}
    );
    await client.query('COMMIT');

    res.json({ success: true, message: 'Multi-factor authentication enabled.' });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('MFA enable rollback error:', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}

async function disableMfa(req, res, next) {
  const client = await pool.connect();
  try {
    const user = await getUserById(req.user.sub);
    if (!user || !(await bcrypt.compare(req.body.password || '', user.password_hash))) {
      throw new HttpError(401, 'Current password is incorrect.');
    }
    if (
      !user.mfa_enabled ||
      !verifyTotp(decryptSecret(user.mfa_secret_encrypted), req.body.code)
    ) {
      throw new HttpError(400, 'Invalid multi-factor verification code.');
    }

    await client.query('BEGIN');
    await client.query(
      `UPDATE users
       SET mfa_enabled = FALSE,
           mfa_secret_encrypted = NULL,
           mfa_challenge_id = NULL
       WHERE id = $1`,
      [user.id]
    );
    await insertAuditLog(
      client,
      req,
      'security.mfa_disabled',
      'settings',
      user.id,
      {}
    );
    await client.query('COMMIT');

    res.json({ success: true, message: 'Multi-factor authentication disabled.' });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('MFA disable rollback error:', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}

async function changePassword(req, res, next) {
  const client = await pool.connect();
  try {
    const { currentPassword, newPassword, code } = req.body;
    if (!validatePassword(newPassword)) {
      throw new HttpError(
        400,
        'Use 12 to 128 characters with uppercase and lowercase letters, a number, and a symbol.'
      );
    }

    const user = await getUserById(req.user.sub);
    if (!user || !(await bcrypt.compare(currentPassword || '', user.password_hash))) {
      throw new HttpError(401, 'Current password is incorrect.');
    }
    if (currentPassword === newPassword) {
      throw new HttpError(400, 'Choose a password different from your current password.');
    }
    if (
      user.mfa_enabled &&
      !verifyTotp(decryptSecret(user.mfa_secret_encrypted), code)
    ) {
      throw new HttpError(401, 'A valid authenticator code is required.');
    }

    const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
    await client.query('BEGIN');
    await client.query(
      `UPDATE users
       SET password_hash = $1,
           password_changed_at = NOW(),
           failed_login_attempts = 0,
           locked_until = NULL,
           mfa_challenge_id = NULL
       WHERE id = $2`,
      [passwordHash, user.id]
    );
    await insertAuditLog(
      client,
      req,
      'security.password_changed',
      'settings',
      user.id,
      {}
    );
    await client.query('COMMIT');

    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Password change rollback error:', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}

async function resetStaffSecurity(req, res, next) {
  const client = await pool.connect();
  try {
    const user = await client.query(
      `SELECT id, email FROM users
       WHERE id = $1 AND branch_id = (
         SELECT branch_id FROM users WHERE id = $2
       )`,
      [req.params.id, req.user.sub]
    );
    if (!user.rowCount) throw new HttpError(404, 'Staff member not found.');
    if (user.rows[0].id === req.user.sub) {
      throw new HttpError(400, 'You cannot reset your own security settings here.');
    }

    await client.query('BEGIN');
    await client.query(
      `UPDATE users
       SET mfa_enabled = FALSE,
           mfa_secret_encrypted = NULL,
           mfa_challenge_id = NULL,
           failed_login_attempts = 0,
           locked_until = NULL
       WHERE id = $1`,
      [req.params.id]
    );
    await client.query('COMMIT');

    res.json({ success: true, message: 'Staff MFA and lockout were reset.' });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Staff security reset rollback error:', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}

module.exports = {
  verifyMfaLogin,
  startMfaSetup,
  enableMfa,
  disableMfa,
  changePassword,
  resetStaffSecurity
};
