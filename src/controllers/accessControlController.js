const { pool } = require('../config/database');
const { permissionDefinitions, permissionByKey } = require('../config/permissions');
const { insertAuditLog } = require('../services/auditLogService');
const HttpError = require('../utils/httpError');

async function getRolePermissions(req, res, next) {
  try {
    const [roles, grants] = await Promise.all([
      pool.query('SELECT id, name, description FROM roles ORDER BY id'),
      pool.query(
        `SELECT role_id, permission_key, granted
         FROM role_permissions`
      )
    ]);
    const grantsByRole = new Map();

    for (const grant of grants.rows) {
      if (!grantsByRole.has(grant.role_id)) {
        grantsByRole.set(grant.role_id, new Map());
      }
      grantsByRole.get(grant.role_id).set(grant.permission_key, grant.granted);
    }

    res.json({
      success: true,
      permissions: permissionDefinitions.map(({ key, label }) => ({ key, label })),
      roles: roles.rows.map((role) => ({
        ...role,
        permissions: Object.fromEntries(
          permissionDefinitions.map((permission) => [
            permission.key,
            grantsByRole.get(role.id)?.get(permission.key) ??
              permission.defaultRoles.includes(role.name)
          ])
        )
      }))
    });
  } catch (error) {
    next(error);
  }
}

async function updateRolePermission(req, res, next) {
  const client = await pool.connect();
  try {
    const { roleId, permissionKey, granted } = req.body;

    if (!Number.isInteger(Number(roleId)) || !permissionByKey.has(permissionKey) || typeof granted !== 'boolean') {
      throw new HttpError(400, 'Provide a valid role, permission, and access value.');
    }

    if (Number(roleId) === Number(req.user.roleId)) {
      throw new HttpError(400, 'You cannot change permissions for your own role.');
    }

    const role = await client.query(
      'SELECT id, name FROM roles WHERE id = $1',
      [roleId]
    );
    if (!role.rowCount) throw new HttpError(404, 'Role not found.');

    await client.query('BEGIN');
    await client.query(
      `INSERT INTO role_permissions (role_id, permission_key, granted, updated_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (role_id, permission_key)
       DO UPDATE SET granted = EXCLUDED.granted,
                     updated_by = EXCLUDED.updated_by,
                     updated_at = NOW()`,
      [roleId, permissionKey, granted, req.user.sub]
    );
    await insertAuditLog(
      client,
      req,
      'access_control.permission_updated',
      'settings',
      String(roleId),
      { role: role.rows[0].name, permissionKey, granted }
    );
    await client.query('COMMIT');

    res.json({ success: true, message: 'Role permission updated.' });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Permission update rollback error:', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}

module.exports = { getRolePermissions, updateRolePermission };
