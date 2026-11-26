const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');
const { getPermissionKey } = require('../config/permissions');
const { readAuthCookie } = require('../utils/authCookie');

async function authenticate(req, res, next) {
  const token = readAuthCookie(req.headers.cookie);
  if (!token) {
    return next(new HttpError(401, 'Authentication token is required.'));
  }

  let tokenUser;
  try {
    tokenUser = jwt.verify(token, env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, 'Your session is invalid or has expired.'));
  }
  if (tokenUser.purpose && tokenUser.purpose !== 'access') {
    return next(new HttpError(401, 'Your session is invalid or has expired.'));
  }

  try {
    const result = await pool.query(
      `SELECT u.id, u.branch_id, r.id AS role_id, r.name AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1 AND u.is_active = TRUE`,
      [tokenUser.sub]
    );

    if (!result.rowCount) {
      return next(new HttpError(401, 'Your account is no longer active.'));
    }

    const permissionsResult = await pool.query(
      `SELECT permission_key, granted
       FROM role_permissions
       WHERE role_id = $1`,
      [result.rows[0].role_id]
    );

    req.user = {
      ...tokenUser,
      role: result.rows[0].role,
      roleId: result.rows[0].role_id,
      branchId: result.rows[0].branch_id,
      permissions: Object.fromEntries(
        permissionsResult.rows.map(({ permission_key, granted }) => [
          permission_key,
          granted
        ])
      )
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    const permissionKey = getPermissionKey(req);
    const permissionGranted = permissionKey
      ? req.user?.permissions?.[permissionKey]
      : undefined;
    const allowed = req.user?.role === 'admin' ||
      (typeof permissionGranted === 'boolean'
        ? permissionGranted
        : allowedRoles.includes(req.user?.role));

    if (!allowed) {
      return next(new HttpError(403, 'You do not have permission to perform this action.'));
    }
    next();
  };
}

module.exports = { authenticate, authorize };
