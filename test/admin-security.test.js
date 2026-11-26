const test = require('node:test');
const assert = require('node:assert/strict');
const { permissionByKey, getPermissionKey } = require('../src/config/permissions');
const { authorize } = require('../src/middleware/auth');
const { themeSchema, layoutSchema } = require('../src/controllers/authController');
const {
  createTotp,
  verifyTotp,
  createTotpSecret,
  encryptSecret,
  decryptSecret
} = require('../src/utils/mfa');
const { validatePassword } = require('../src/utils/passwordPolicy');
const { getDateRange } = require('../src/controllers/reportsController');

test('permission routing distinguishes reads, writes, barcode lookups, and refunds', () => {
  assert.equal(
    getPermissionKey({ baseUrl: '/api/products', path: '/', method: 'GET' }),
    'products.read'
  );
  assert.equal(
    getPermissionKey({ baseUrl: '/api/products', path: '/barcode/123', method: 'GET' }),
    'products.barcode'
  );
  assert.equal(
    getPermissionKey({ baseUrl: '/api/returns', path: '/45/refund/complete', method: 'POST' }),
    'returns.refund'
  );
  assert.equal(permissionByKey.has('returns.refund'), true);
});

test('explicit role permissions override defaults and administrators retain full access', () => {
  function authorizeRequest(role, permissions) {
    let error;
    authorize('admin')(
      {
        baseUrl: '/api/staff',
        path: '/',
        method: 'GET',
        user: { role, permissions }
      },
      {},
      (nextError) => { error = nextError; }
    );
    return error;
  }

  assert.equal(authorizeRequest('manager', { 'staff.read': true }), undefined);
  assert.equal(authorizeRequest('admin', { 'staff.read': false }), undefined);
  assert.equal(authorizeRequest('manager', { 'staff.read': false }).statusCode, 403);
});

test('TOTP accepts the current and adjacent time steps but rejects invalid codes', () => {
  const secret = createTotpSecret();
  const timestamp = 1_800_000_000_000;
  const currentCode = createTotp(secret, timestamp);

  assert.equal(verifyTotp(secret, currentCode, timestamp), true);
  assert.equal(verifyTotp(secret, createTotp(secret, timestamp - 30000), timestamp), true);
  assert.equal(verifyTotp(secret, '000000', timestamp), false);
  assert.equal(verifyTotp(secret, '12x456', timestamp), false);
});

test('MFA secrets are encrypted at rest and decrypt to the original secret', () => {
  const secret = createTotpSecret();
  const encrypted = encryptSecret(secret);

  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);
});

test('password policy requires length and character variety', () => {
  assert.equal(validatePassword('Strong-Password-2048'), true);
  assert.equal(validatePassword('password123'), false);
  assert.equal(validatePassword('SHORT!1a'), false);
});

test('theme preferences accept supported palettes and reject unknown values', () => {
  for (const theme of ['emerald', 'ocean', 'orchid', 'terracotta']) {
    assert.equal(themeSchema.safeParse({ theme }).success, true);
  }
  assert.equal(themeSchema.safeParse({ theme: 'unknown' }).success, false);
});

test('workspace layouts accept the available layouts and reject unknown values', () => {
  for (const layout of ['classic', 'compact', 'wide', 'topnav']) {
    assert.equal(layoutSchema.safeParse({ layout }).success, true);
  }
  assert.equal(layoutSchema.safeParse({ layout: 'unknown' }).success, false);
});

test('report date ranges require real calendar dates in ascending order', () => {
  assert.deepEqual(
    getDateRange({ startDate: '2026-02-01', endDate: '2026-02-28' }),
    { start: '2026-02-01', end: '2026-02-28' }
  );
  assert.throws(
    () => getDateRange({ startDate: '2026-02-31', endDate: '2026-03-01' }),
    { statusCode: 400 }
  );
  assert.throws(
    () => getDateRange({ startDate: '2026-03-02', endDate: '2026-03-01' }),
    { statusCode: 400 }
  );
});

test('checkout and payment reports use the database successful payment status', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const checkout = fs.readFileSync(
    path.join(__dirname, '../src/controllers/salesControllers.js'),
    'utf8'
  );
  const reports = fs.readFileSync(
    path.join(__dirname, '../src/controllers/reportsController.js'),
    'utf8'
  );
  const dashboard = fs.readFileSync(
    path.join(__dirname, '../src/controllers/dashboardController.js'),
    'utf8'
  );

  assert.match(checkout, /VALUES \(\$1, \$2, \$3, 'successful', NOW\(\)\)/);
  assert.match(reports, /p\.status = 'successful'/);
  assert.match(dashboard, /pay\.status = 'successful'/);
  assert.doesNotMatch(reports, /p\.status = 'paid'/);
  assert.doesNotMatch(dashboard, /pay\.status = 'paid'/);
});
