const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseCorsOrigin = (rawOrigin) => {
  if (!rawOrigin || rawOrigin.trim() === '*') {
    return '*';
  }
  const origins = rawOrigin
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return origins.length === 1 ? origins[0] : origins;
};

const jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret) {
  throw new Error('متغير البيئة JWT_SECRET مطلوب لتشغيل الخادم');
}

const deriveRefreshSecret = (secret) =>
  crypto.createHmac('sha256', secret).update('masari-refresh-secret').digest('hex');

const env = Object.freeze({
  host: process.env.HOST?.trim() || '0.0.0.0',
  port: parsePositiveInt(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: (process.env.NODE_ENV || 'development') === 'development',
  appName: process.env.APP_NAME || 'masari-backend',
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  db: Object.freeze({
    connectionString: process.env.DATABASE_URL || '',
    ssl:
      process.env.DB_SSL === 'true' ||
      Boolean(process.env.DATABASE_URL && process.env.DB_SSL !== 'false'),
    host: process.env.DB_HOST || '127.0.0.1',
    port: parsePositiveInt(process.env.DB_PORT, 5432),
    name: process.env.DB_NAME || 'masari_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD ?? '',
    max: parsePositiveInt(process.env.DB_CONNECTION_LIMIT, 20),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    statementTimeoutMs: 15000
  }),
  jwt: Object.freeze({
    secret: jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    refreshSecret: process.env.JWT_REFRESH_SECRET || deriveRefreshSecret(jwtSecret),
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d'
  }),
  bcryptSaltRounds: parsePositiveInt(process.env.BCRYPT_SALT_ROUNDS, 10)
});

if (!env.db.connectionString && (!env.db.name || !env.db.user)) {
  throw new Error('إعدادات قاعدة البيانات (DATABASE_URL أو DB_NAME/DB_USER) مطلوبة لتشغيل الخادم');
}

module.exports = env;

