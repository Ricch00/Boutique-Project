const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const env = require('../src/config/env');
const { AUTH_COOKIE_NAME } = require('../src/utils/authCookie');

test(
  'API health, authentication, theme, access, audit, and report routes integrate with PostgreSQL',
  { skip: process.env.RUN_DB_INTEGRATION_TESTS !== 'true' },
  async (t) => {
    const app = require('../src/app');
    const { pool } = require('../src/config/database');
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    t.after(async () => {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
      await pool.end();
    });

    const address = server.address();
    const origin = `http://127.0.0.1:${address.port}`;

    const health = await fetch(`${origin}/api/health`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.status, 'healthy');
    assert.equal(healthBody.database, 'connected');

    const malformedBody = await fetch(`${origin}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid'
    });
    assert.equal(malformedBody.status, 400);
    assert.equal(
      (await malformedBody.json()).message,
      'Request body must contain valid JSON.'
    );

    const unauthenticated = await fetch(`${origin}/api/auth/me`);
    assert.equal(unauthenticated.status, 401);
    assert.equal((await unauthenticated.json()).success, false);

    const logout = await fetch(`${origin}/api/auth/logout`, { method: 'POST' });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie') || '', /Max-Age=0/);

    const admin = await pool.query(
      `            SELECT u.id, u.theme, u.layout
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.is_active = TRUE
         AND u.branch_id IS NOT NULL
        AND r.name = 'admin'
       LIMIT 1`
    );
    assert.equal(admin.rowCount, 1, 'Seed an active admin with a branch for integration tests.');
    const token = jwt.sign(
      { sub: admin.rows[0].id, purpose: 'access' },
      env.JWT_SECRET,
      { expiresIn: '1m' }
    );
    const bearerOnly = await fetch(`${origin}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(bearerOnly.status, 401, 'Access tokens must not be accepted from authorization headers.');

    const headers = { Cookie: `${AUTH_COOKIE_NAME}=${token}` };
    const today = new Date().toISOString().slice(0, 10);
    const query = `startDate=${today}&endDate=${today}`;

    const me = await fetch(`${origin}/api/auth/me`, { headers });
    assert.equal(me.status, 200);
    const user = (await me.json()).user;
    assert.equal(typeof user.theme, 'string');
    assert.equal(typeof user.layout, 'string');

    const originalTheme = admin.rows[0].theme || 'emerald';
    const testTheme = originalTheme === 'ocean' ? 'emerald' : 'ocean';
    try {
      const themeResponse = await fetch(`${origin}/api/auth/theme`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: testTheme })
      });
      assert.equal(themeResponse.status, 200);
      assert.equal((await themeResponse.json()).theme, testTheme);
    } finally {
      const restoreTheme = await fetch(`${origin}/api/auth/theme`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: originalTheme })
      });
      assert.equal(restoreTheme.status, 200, 'Restore the admin theme after the integration check.');
    }

    const originalLayout = admin.rows[0].layout || 'classic';
    const testLayout = originalLayout === 'compact' ? 'topnav' : 'compact';
    try {
      const layoutResponse = await fetch(`${origin}/api/auth/layout`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout: testLayout })
      });
      assert.equal(layoutResponse.status, 200);
      assert.equal((await layoutResponse.json()).layout, testLayout);
    } finally {
      const restoreLayout = await fetch(`${origin}/api/auth/layout`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout: originalLayout })
      });
      assert.equal(restoreLayout.status, 200, 'Restore the admin layout after the integration check.');
    }

    const accessControl = await fetch(`${origin}/api/access-control`, { headers });
    assert.equal(accessControl.status, 200);
    const accessBody = await accessControl.json();
    assert.equal(accessBody.success, true);
    assert.ok(Array.isArray(accessBody.roles));

    const auditLogs = await fetch(
      `${origin}/api/audit-logs?page=1&limit=25&search=&resourceType=`,
      { headers }
    );
    assert.equal(auditLogs.status, 200);
    const auditBody = await auditLogs.json();
    assert.equal(auditBody.success, true);
    assert.equal(auditBody.pagination.page, 1);
    assert.ok(Array.isArray(auditBody.logs));

    const reports = [
      `/api/reports/sales?${query}`,
      `/api/reports/sales/trend?${query}`,
      `/api/reports/cashiers?${query}`,
      `/api/reports/payment-methods?${query}`,
      `/api/reports/products?${query}`,
      '/api/reports/inventory',
      `/api/reports/expenses?${query}`,
      `/api/reports/profit-loss?${query}`
    ];
    for (const path of reports) {
      const response = await fetch(`${origin}${path}`, { headers });
      assert.equal(response.status, 200, `${path} should return HTTP 200`);
      assert.equal((await response.json()).success, true, `${path} should return success`);
    }

    const invalidTheme = await fetch(`${origin}/api/auth/theme`, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: 'not-a-theme' })
    });
    assert.equal(invalidTheme.status, 400);

    const invalidLayout = await fetch(`${origin}/api/auth/layout`, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ layout: 'not-a-layout' })
    });
    assert.equal(invalidLayout.status, 400);

    const disallowedOrigin = await fetch(`${origin}/api/auth/theme`, {
      method: 'PUT',
      headers: {
        ...headers,
        Origin: 'https://untrusted.example',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ theme: originalTheme })
    });
    assert.equal(disallowedOrigin.status, 403);
  }
);
