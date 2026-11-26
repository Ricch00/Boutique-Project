const crypto = require('node:crypto');
const env = require('../config/env');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function getEncryptionKey() {
  if (env.MFA_ENCRYPTION_KEY) {
    return Buffer.from(env.MFA_ENCRYPTION_KEY, 'hex');
  }
  return Buffer.from(crypto.hkdfSync(
    'sha256',
    Buffer.from(env.JWT_SECRET),
    Buffer.from('BoutiquePro MFA'),
    Buffer.from('TOTP secret encryption'),
    32
  ));
}

function encodeBase32(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value) {
  let bits = 0;
  let buffer = 0;
  const output = [];

  for (const character of value.toUpperCase().replace(/=+$/, '')) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index < 0) throw new Error('Invalid MFA secret.');
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function createTotpSecret() {
  return encodeBase32(crypto.randomBytes(20));
}

function encryptSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final()
  ]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString('hex'))
    .join(':');
}

function decryptSecret(value) {
  const [ivHex, tagHex, encryptedHex] = String(value).split(':');
  if (!ivHex || !tagHex || !encryptedHex) throw new Error('Invalid encrypted MFA secret.');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final()
  ]).toString('utf8');
}

function createTotp(secret, timestamp = Date.now()) {
  const counter = Math.floor(timestamp / 30000);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', decodeBase32(secret))
    .update(counterBuffer)
    .digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1000000).padStart(6, '0');
}

function verifyTotp(secret, token, timestamp = Date.now()) {
  if (!/^\d{6}$/.test(String(token))) return false;
  const submitted = Buffer.from(String(token));

  for (const step of [-1, 0, 1]) {
    const expected = Buffer.from(
      createTotp(secret, timestamp + step * 30000)
    );
    if (crypto.timingSafeEqual(submitted, expected)) return true;
  }
  return false;
}

module.exports = {
  createTotpSecret,
  createTotp,
  encryptSecret,
  decryptSecret,
  verifyTotp
};
