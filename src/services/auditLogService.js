const { pool } = require('../config/database');

async function insertAuditLog(client, req, eventType, resourceType, resourceId = null, details = {}) {
  await client.query(
    `INSERT INTO audit_logs (
       user_id,
       actor_email,
       action,
       event_type,
       entity_type,
       resource_type,
       entity_id,
       resource_id,
       ip_address,
       user_agent,
       details
     )
     VALUES (
       $1, $2, $3, $3, $4, $4,
       CASE WHEN $5::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN $5::uuid ELSE NULL END,
       $5, $6, $7, $8::jsonb
     )`,
    [
      req.user?.sub || null,
      req.user?.email || null,
      eventType,
      resourceType,
      resourceId,
      req.ip || null,
      req.get('user-agent') || null,
      JSON.stringify(details)
    ]
  );
}

function auditWrites(resourceType) {
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next();
    }

    const sendJson = res.json.bind(res);
    let logged = false;

    res.json = (body) => {
      if (res.statusCode >= 400 || logged) {
        return sendJson(body);
      }

      logged = true;
      const operation = req.method === 'POST'
        ? 'created'
        : req.method === 'DELETE'
          ? 'deleted'
          : 'updated';
      const eventOperation = req.path.endsWith('/security-reset')
        ? 'security_reset'
        : operation;
      const resourceId = body?.sale?.id ||
        body?.return?.id ||
        body?.staff?.id ||
        req.params.id ||
        req.params.saleId ||
        null;

      pool.query(
        `INSERT INTO audit_logs (
           user_id,
           actor_email,
           action,
           event_type,
           entity_type,
           resource_type,
           entity_id,
           resource_id,
           ip_address,
           user_agent,
           details
         )
         VALUES (
           $1, $2, $3, $3, $4, $4,
           CASE WHEN $5::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN $5::uuid ELSE NULL END,
           $5, $6, $7, $8::jsonb
         )`,
        [
          req.user?.sub || null,
          req.user?.email || null,
          `${resourceType}.${eventOperation}`,
          resourceType,
          resourceId,
          req.ip || null,
          req.get('user-agent') || null,
          JSON.stringify({
            method: req.method,
            route: `${req.baseUrl}${req.route?.path || req.path}`,
            statusCode: res.statusCode
          })
        ]
      )
        .then(() => sendJson(body))
        .catch(next);

      return res;
    };

    return next();
  };
}

module.exports = { insertAuditLog, auditWrites };
