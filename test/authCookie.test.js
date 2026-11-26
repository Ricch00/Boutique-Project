const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const {
  AUTH_COOKIE_NAME,
  serializeAuthCookie,
  serializeClearedAuthCookie,
  readAuthCookie
} = require('../src/utils/authCookie');

function createToken() {
  return jwt.sign({ sub: 'staff-id', purpose: 'access' }, 'a'.repeat(32), {
    expiresIn: '1h'
  });
}

test('session cookies are HttpOnly and scoped to the API', () => {
  const cookie = serializeAuthCookie(createToken(), 'development');

  assert.ok(cookie.startsWith(`${AUTH_COOKIE_NAME}=`));
  assert.match(cookie, /Path=\/api/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /;\s*Secure/);
});

test('production session cookies use Secure and cross-origin SameSite settings', () => {
  const cookie = serializeAuthCookie(createToken(), 'production');

  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=None/);
  assert.match(cookie, /;\s*Secure/);
});

test('session cookies can be cleared with matching scope and security attributes', () => {
  const cookie = serializeClearedAuthCookie('production');

  assert.ok(cookie.startsWith(`${AUTH_COOKIE_NAME}=`));
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /Path=\/api/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=None/);
  assert.match(cookie, /;\s*Secure/);
});

test('session authentication reads only the named cookie', () => {
  assert.equal(
    readAuthCookie(`other=value; ${AUTH_COOKIE_NAME}=session-value; extra=yes`),
    'session-value'
  );
  assert.equal(readAuthCookie('boutiquepro_session_backup=wrong'), null);
  assert.equal(readAuthCookie(undefined), null);
});
