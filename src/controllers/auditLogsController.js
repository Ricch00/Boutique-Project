const { pool } = require('../config/database');

async function getAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const offset = (page - 1) * limit;
    const search = String(req.query.search || '').trim();
    const resourceType = String(req.query.resourceType || '').trim();
    const values = [search, resourceType || null];

    const [logs, count] = await Promise.all([
      pool.query(
        `SELECT id, user_id AS actor_id, actor_email, event_type, resource_type,
                resource_id, ip_address, user_agent, details, created_at
         FROM audit_logs
         WHERE ($1 = '' OR actor_email ILIKE '%' || $1 || '%'
                OR event_type ILIKE '%' || $1 || '%'
                OR resource_type ILIKE '%' || $1 || '%'
                OR COALESCE(resource_id, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR resource_type = $2)
         ORDER BY created_at DESC, id DESC
         LIMIT $3 OFFSET $4`,
        [...values, limit, offset]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM audit_logs
         WHERE ($1 = '' OR actor_email ILIKE '%' || $1 || '%'
                OR event_type ILIKE '%' || $1 || '%'
                OR resource_type ILIKE '%' || $1 || '%'
                OR COALESCE(resource_id, '') ILIKE '%' || $1 || '%')
           AND ($2::text IS NULL OR resource_type = $2)`,
        values
      )
    ]);

    res.json({
      success: true,
      logs: logs.rows,
      pagination: {
        page,
        limit,
        total: count.rows[0].total,
        totalPages: Math.ceil(count.rows[0].total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getAuditLogs };
