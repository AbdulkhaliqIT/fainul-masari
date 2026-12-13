const net = require('node:net');
const db = require('../config/db');

/**
 * استخراج عنوان IP صالح لنوع INET في PostgreSQL أو إرجاع null لتفادي خطأ 22P02
 * @param {import('express').Request | null} req
 * @returns {string | null}
 */
const extractSafeIp = (req) => {
  if (!req) {
    return null;
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  let candidate = null;

  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    candidate = forwarded.split(',')[0].trim();
  } else if (typeof req.ip === 'string' && req.ip.trim().length > 0) {
    candidate = req.ip.trim();
  } else if (req.socket?.remoteAddress) {
    candidate = String(req.socket.remoteAddress).trim();
  }

  if (!candidate) {
    return null;
  }

  // إزالة رقم المنفذ إن وُجد في IPv4 (مثل 127.0.0.1:54321)
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.split(':')[0];
  }

  return net.isIP(candidate) !== 0 ? candidate : null;
};

/**
 * تسجيل عملية إدارية في جدول admin_audit_logs (غير قابل للتعديل أو الحذف عبر المشغل trg_audit_block_update)
 * @param {{
 *   adminId: number | string,
 *   actionType: string,
 *   targetTable: string,
 *   targetId?: number | string | null,
 *   oldData?: Record<string, any> | null,
 *   newData?: Record<string, any> | null,
 *   req?: import('express').Request | null
 * }} entry
 * @param {import('pg').Pool | import('pg').PoolClient} [executor=db]
 */
const logAdminAction = async (
  { adminId, actionType, targetTable, targetId = null, oldData = null, newData = null, req = null },
  executor = db
) => {
  const ipAddress = extractSafeIp(req);
  const userAgent =
    typeof req?.headers?.['user-agent'] === 'string' && req.headers['user-agent'].trim().length > 0
      ? req.headers['user-agent'].trim()
      : null;

  const { rows } = await executor.query(
    `
    INSERT INTO admin_audit_logs (
      admin_id,
      action_type,
      target_table,
      target_id,
      old_data,
      new_data,
      ip_address,
      user_agent
    )
    VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::inet, $8)
    RETURNING
      log_id,
      admin_id,
      action_type,
      target_table,
      target_id,
      old_data,
      new_data,
      ip_address::text AS ip_address,
      user_agent,
      created_at
    `,
    [
      adminId,
      actionType,
      targetTable,
      targetId !== null && targetId !== undefined ? Number(targetId) : null,
      oldData !== null && oldData !== undefined ? JSON.stringify(oldData) : null,
      newData !== null && newData !== undefined ? JSON.stringify(newData) : null,
      ipAddress,
      userAgent
    ]
  );

  const row = rows[0];
  return {
    log_id: Number(row.log_id),
    admin_id: Number(row.admin_id),
    action_type: row.action_type,
    target_table: row.target_table,
    target_id: row.target_id !== null ? Number(row.target_id) : null,
    old_data: row.old_data,
    new_data: row.new_data,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    created_at: row.created_at
  };
};

/**
 * جلب سجل التدقيق الإداري مع التقسيم إلى صفحات (Pagination) والفلترة الاختيارية
 */
const listAuditLogs = async ({
  page = 1,
  limit = 20,
  admin_id: adminId = null,
  target_table: targetTable = null,
  action_type: actionType = null
} = {}) => {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (adminId !== null && adminId !== undefined && String(adminId).trim() !== '') {
    params.push(Number(adminId));
    conditions.push(`a.admin_id = $${params.length}`);
  }

  if (typeof targetTable === 'string' && targetTable.trim() !== '') {
    params.push(targetTable.trim());
    conditions.push(`a.target_table = $${params.length}`);
  }

  if (typeof actionType === 'string' && actionType.trim() !== '') {
    params.push(actionType.trim());
    conditions.push(`a.action_type = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM admin_audit_logs a ${whereClause}`,
    params
  );
  const total = countResult.rows[0]?.total || 0;

  const listParams = [...params, safeLimit, offset];
  const { rows } = await db.query(
    `
    SELECT
      a.log_id,
      a.admin_id,
      u.full_name AS admin_name,
      u.email AS admin_email,
      a.action_type,
      a.target_table,
      a.target_id,
      a.old_data,
      a.new_data,
      a.ip_address::text AS ip_address,
      a.user_agent,
      a.created_at
    FROM admin_audit_logs a
    JOIN users u ON u.user_id = a.admin_id
    ${whereClause}
    ORDER BY a.created_at DESC, a.log_id DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  const items = rows.map((row) => ({
    log_id: Number(row.log_id),
    admin_id: Number(row.admin_id),
    admin_name: row.admin_name,
    admin_email: row.admin_email,
    action_type: row.action_type,
    target_table: row.target_table,
    target_id: row.target_id !== null ? Number(row.target_id) : null,
    old_data: row.old_data,
    new_data: row.new_data,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    created_at: row.created_at
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit
  };
};

module.exports = {
  extractSafeIp,
  logAdminAction,
  listAuditLogs
};

