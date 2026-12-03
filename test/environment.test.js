const test = require('node:test');
const assert = require('node:assert/strict');
const { parseEnvironment } = require('../src/config/env');

const validEnvironment = {
  DB_HOST: 'localhost',
  DB_NAME: 'boutiquepro_test',
  DB_USER: 'boutiquepro',
  DB_PASSWORD: 'local-test-password',
  JWT_SECRET: 'test-secret-with-more-than-thirty-two-characters',
  MFA_ENCRYPTION_KEY: '',
  NODE_ENV: 'test'
};

test('environment parsing keeps local development defaults', () => {
  const parsed = parseEnvironment(validEnvironment);

  assert.equal(parsed.HOST, '127.0.0.1');
  assert.equal(parsed.DB_SSL, false);
  assert.equal(
    parsed.CORS_ORIGIN,
    'http://127.0.0.1:5173,http://localhost:5173'
  );
});

test('production requires TLS, a non-loopback bind address, and HTTPS CORS origins', () => {
  const production = {
    ...validEnvironment,
    NODE_ENV: 'production',
    HOST: '0.0.0.0',
    DB_SSL: 'true',
    DB_SSL_CA: '-----BEGIN CERTIFICATE-----\nexample\n-----END CERTIFICATE-----',
    CORS_ORIGIN: 'https://admin.example.com'
  };

  assert.equal(parseEnvironment(production).DB_SSL, true);
  assert.equal(parseEnvironment(production).DB_SSL_CA, production.DB_SSL_CA);
  assert.throws(
    () => parseEnvironment({ ...production, DB_SSL: 'false' }),
    /Invalid environment configuration/
  );
  assert.throws(
    () => parseEnvironment({ ...production, CORS_ORIGIN: 'http://localhost:5173' }),
    /Invalid environment configuration/
  );
  assert.throws(
    () => parseEnvironment({ ...production, HOST: '127.0.0.1' }),
    /Invalid environment configuration/
  );
});
