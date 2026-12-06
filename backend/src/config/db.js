const { Pool } = require('pg');
const env = require('./env');

const poolConfig = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : false,
      max: env.db.max,
      idleTimeoutMillis: env.db.idleTimeoutMillis,
      connectionTimeoutMillis: env.db.connectionTimeoutMillis,
      statement_timeout: env.db.statementTimeoutMs,
      application_name: env.appName
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : false,
      max: env.db.max,
      idleTimeoutMillis: env.db.idleTimeoutMillis,
      connectionTimeoutMillis: env.db.connectionTimeoutMillis,
      statement_timeout: env.db.statementTimeoutMs,
      application_name: env.appName,
      options: '-c TimeZone=Asia/Aden'
    };

const pool = new Pool(poolConfig);

// مراقبة أخطاء الاتصالات الخاملة لمنع انهيار التطبيق
pool.on('error', (err) => {
  console.error('❌ خطأ غير متوقع في تجمع اتصالات PostgreSQL:', err.message);
});

/**
 * تنفيذ استعلام قياسي باستخدام Parameterized Queries مع قياس زمن التنفيذ
 * @param {string} text
 * @param {any[]} [params]
 */
const query = async (text, params = []) => {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;

  if (env.isDevelopment && duration > 500) {
    console.warn(`🐢 استعلام بطيء (${duration}ms):`, text);
  }
  return res;
};

/**
 * تنفيذ معاملة ذرية كاملة (ACID Transaction)
 * تدعم قيود DEFERRABLE INITIALLY DEFERRED الخاصة بـ fn_check_user_profile
 * وتنفذ COMMIT عند النجاح أو ROLLBACK تلقائياً عند أي خطأ.
 *
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
const withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('❌ فشل تنفيذ ROLLBACK:', rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
};

/**
 * اختبار الاتصال المبدئي والتحقق من هوية وبيئة قاعدة البيانات
 */
const testDbConnection = async () => {
  const client = await pool.connect();
  try {
    const res = await client.query(`
      SELECT
        NOW() AS current_time,
        current_database() AS db_name,
        current_setting('TIMEZONE') AS timezone,
        (SELECT count(*)::int FROM information_schema.tables
         WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS tables_count
    `);
    const info = res.rows[0];
    console.log(
      `✅ تم الاتصال بقاعدة بيانات مساري (${info.db_name} | ${info.tables_count} جدولاً | التوقيت: ${info.timezone}) في: ${info.current_time}`
    );
    return info;
  } finally {
    client.release();
  }
};

/**
 * إحصائيات حالة تجمع الاتصالات (تُستخدم في مسار /health)
 */
const getPoolStats = () => ({
  total_connections: pool.totalCount,
  idle_connections: pool.idleCount,
  waiting_requests: pool.waitingCount
});

module.exports = {
  query,
  withTransaction,
  testDbConnection,
  getPoolStats,
  pool
};
