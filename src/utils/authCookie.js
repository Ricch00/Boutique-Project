const jwt = require('jsonwebtoken');

const AUTH_COOKIE_NAME = 'boutiquepro_session';

function cookieAttributes(nodeEnv) {
  const isProduction = nodeEnv === 'production';
  return `Path=/api; HttpOnly; SameSite=${isProduction ? 'None' : 'Lax'}${
    isProduction ? '; Secure' : ''
  }`;
}

function serializeAuthCookie(token, nodeEnv = process.env.NODE_ENV) {
  const payload = jwt.decode(token);
  if (!payload || typeof payload !== 'object' || typeof payload.exp !== 'number') {
    throw new Error('Cannot create a session cookie for a token without an expiry.');
  }

  const maxAge = Math.max(0, Math.floor(payload.exp - Date.now() / 1000));
  return `${AUTH_COOKIE_NAME}=${token}; Max-Age=${maxAge}; ${cookieAttributes(nodeEnv)}`;
}

function serializeClearedAuthCookie(nodeEnv = process.env.NODE_ENV) {
  return `${AUTH_COOKIE_NAME}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; ${cookieAttributes(nodeEnv)}`;
}

function readAuthCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string') return null;

  const prefix = `${AUTH_COOKIE_NAME}=`;
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return cookie ? cookie.slice(prefix.length) || null : null;
}

function setAuthCookie(res, token) {
  res.setHeader('Set-Cookie', serializeAuthCookie(token));
  res.set('Cache-Control', 'no-store');
}

function clearAuthCookie(res) {
  res.setHeader('Set-Cookie', serializeClearedAuthCookie());
  res.set('Cache-Control', 'no-store');
}

module.exports = {
  AUTH_COOKIE_NAME,
  serializeAuthCookie,
  serializeClearedAuthCookie,
  readAuthCookie,
  setAuthCookie,
  clearAuthCookie
};
