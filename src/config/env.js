const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  HOST: z.string().default('127.0.0.1'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_SSL: z.enum(['true', 'false']).default('false'),
  DB_SSL_CA: z.string().default(''),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  MFA_ENCRYPTION_KEY: z.string()
    .regex(/^([0-9a-f]{64})?$/i, 'MFA_ENCRYPTION_KEY must be 64 hexadecimal characters')
    .default(''),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGIN: z.string().default('http://127.0.0.1:5173,http://localhost:5173')
}).superRefine((config, context) => {
  if (config.NODE_ENV !== 'production') return;

  if (config.DB_SSL !== 'true') {
    context.addIssue({
      code: 'custom',
      path: ['DB_SSL'],
      message: 'DB_SSL must be true in production.'
    });
  }

  if (['127.0.0.1', 'localhost', '::1'].includes(config.HOST)) {
    context.addIssue({
      code: 'custom',
      path: ['HOST'],
      message: 'Set HOST to a non-loopback interface (typically 0.0.0.0) in production.'
    });
  }

  const origins = config.CORS_ORIGIN.split(',').map((origin) => origin.trim());
  for (const origin of origins) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'Provide valid HTTPS origin(s) in production.'
      });
      continue;
    }

    if (
      parsedOrigin.protocol !== 'https:' ||
      parsedOrigin.origin !== origin ||
      ['localhost', '127.0.0.1', '::1'].includes(parsedOrigin.hostname)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'Production CORS origins must be HTTPS origins without a path or localhost.'
      });
    }
  }
});

function parseEnvironment(environment) {
  const parsed = schema.safeParse(environment);
  if (!parsed.success) {
    const error = new Error('Invalid environment configuration.');
    error.fieldErrors = parsed.error.flatten().fieldErrors;
    throw error;
  }
  return {
    ...parsed.data,
    DB_SSL: parsed.data.DB_SSL === 'true'
  };
}

let config;
try {
  config = parseEnvironment(process.env);
} catch (error) {
  console.error('Invalid environment configuration:', error.fieldErrors);
  process.exit(1);
}

module.exports = { ...config, parseEnvironment };
