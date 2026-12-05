const express = require('express');
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const { sendSuccess } = require('../utils/apiResponse');
const { logAdminAction } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate);
const id = value => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new AppError('المعرّف غير صالح', 400, 'INVALID_ID');
  return n;
};
const text = (value, min = 2, max = 250) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw new AppError(`النص مطلوب بطول ${min} إلى ${max} حرف`, 400, 'INVALID_TEXT');
  return value.trim();
};
const stops = value => {
  if (!Array.isArray(value) || value.length < 2 || value.length > 100)
    throw new AppError('المسار يحتاج محطتين إلى 100 محطة مرتبة', 400, 'INVALID_STOPS');
  return value.map((s, i) => {
    const latitude = Number(s?.latitude), longitude = Number(s?.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180)
      throw new AppError(`إحداثيات المحطة ${i + 1} غير صالحة`, 400, 'INVALID_STOP');
    return { name: text(s.name, 2, 100), latitude, longitude };
  });
};
const audit = (client, req, actionType, targetTable, targetId, oldData, newData) =>
  logAdminAction({ adminId: req.user.userId, actionType, targetTable, targetId, oldData, newData, req }, client);

router.get('/bus-routes', requirePermission(PERMISSIONS.BUS_ROUTES_MANAGE), asyncHandler(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM bus_routes ORDER BY route_id DESC');
  return sendSuccess(res, { data: rows });
}));
router.post('/bus-routes', requirePermission(PERMISSIONS.BUS_ROUTES_MANAGE), asyncHandler(async (req, res) => {
  const routeCode = text(req.body.route_code, 2, 30);
  if (!/^[A-Za-z0-9_-]+$/.test(routeCode)) throw new AppError('رمز الخط غير صالح', 400, 'INVALID_ROUTE_CODE');
  const name = text(req.body.route_name, 3, 150);
  const routeStops = stops(req.body.stops);
  const row = await db.withTransaction(async client => {
    const { rows } = await client.query(`INSERT INTO bus_routes (route_code,route_name,stops,updated_by)
      VALUES ($1,$2,$3::jsonb,$4) RETURNING *`, [routeCode, name, JSON.stringify(routeStops), req.user.userId]);
    await audit(client, req, 'CREATE_BUS_ROUTE', 'bus_routes', rows[0].route_id, null, rows[0]);
    return rows[0];
  });
  return sendSuccess(res, { statusCode: 201, data: row });
}));
router.patch('/bus-routes/:id', requirePermission(PERMISSIONS.BUS_ROUTES_MANAGE), asyncHandler(async (req, res) => {
  const routeId = id(req.params.id);
  const keys = ['route_name', 'stops', 'is_active'];
  if (!keys.some(key => Object.hasOwn(req.body, key))) throw new AppError('لا يوجد تغيير محدد', 400, 'EMPTY_UPDATE');
  const name = req.body.route_name === undefined ? null : text(req.body.route_name, 3, 150);
  const routeStops = req.body.stops === undefined ? null : stops(req.body.stops);
  if (req.body.is_active !== undefined && typeof req.body.is_active !== 'boolean')
    throw new AppError('حالة الخط يجب أن تكون true أو false', 400, 'INVALID_STATUS');
  const row = await db.withTransaction(async client => {
    const old = (await client.query('SELECT * FROM bus_routes WHERE route_id=$1 FOR UPDATE', [routeId])).rows[0];
    if (!old) throw new AppError('خط الباص غير موجود', 404, 'ROUTE_NOT_FOUND');
    const { rows } = await client.query(`UPDATE bus_routes SET route_name=COALESCE($2,route_name),
      stops=COALESCE($3::jsonb,stops),is_active=COALESCE($4,is_active),updated_by=$5,updated_at=now()
      WHERE route_id=$1 RETURNING *`, [routeId, name, routeStops && JSON.stringify(routeStops), req.body.is_active ?? null, req.user.userId]);
    await audit(client, req, 'UPDATE_BUS_ROUTE', 'bus_routes', routeId, old, rows[0]);
    return rows[0];
  });
  return sendSuccess(res, { data: row });
}));

router.get('/violations', requirePermission(PERMISSIONS.VIOLATIONS_MANAGE), asyncHandler(async (req, res) => {
  const { rows } = await db.query(`SELECT v.*, d.full_name AS driver_name, a.full_name AS recorded_by_name,
    p.penalty_id, p.penalty_type, p.reason AS penalty_reason, p.issued_by, p.created_at AS penalty_at
    FROM driver_violations v JOIN users d ON d.user_id=v.driver_id
    JOIN users a ON a.user_id=v.recorded_by
    LEFT JOIN driver_penalties p ON p.violation_id=v.violation_id
    ORDER BY v.violation_id DESC LIMIT 200`);
  return sendSuccess(res, { data: rows });
}));
router.post('/violations', requirePermission(PERMISSIONS.VIOLATIONS_MANAGE), asyncHandler(async (req, res) => {
  const driverId = id(req.body.driver_id);
  const rideId = req.body.ride_id ? id(req.body.ride_id) : null;
  const complaintId = req.body.complaint_id ? id(req.body.complaint_id) : null;
  const description = text(req.body.description, 10, 2000);
  const row = await db.withTransaction(async client => {
    const driver = (await client.query('SELECT user_id FROM drivers WHERE user_id=$1', [driverId])).rows[0];
    if (!driver) throw new AppError('السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
    if (rideId && !(await client.query('SELECT 1 FROM rides WHERE ride_id=$1 AND driver_id=$2', [rideId, driverId])).rows.length)
      throw new AppError('الرحلة لا تخص السائق المحدد', 400, 'RIDE_DRIVER_MISMATCH');
    if (complaintId) {
      const complaint = (await client.query('SELECT ride_id FROM complaints WHERE complaint_id=$1', [complaintId])).rows[0];
      if (!complaint || (complaint.ride_id && Number(complaint.ride_id) !== rideId))
        throw new AppError('الشكوى لا تطابق الرحلة المحددة', 400, 'COMPLAINT_RIDE_MISMATCH');
    }
    const { rows } = await client.query(`INSERT INTO driver_violations
      (driver_id,ride_id,complaint_id,description,recorded_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [driverId, rideId, complaintId, description, req.user.userId]);
    await audit(client, req, 'REGISTER_VIOLATION', 'driver_violations', rows[0].violation_id, null, rows[0]);
    return rows[0];
  });
  return sendSuccess(res, { statusCode: 201, data: row });
}));
router.patch('/violations/:id', requirePermission(PERMISSIONS.VIOLATIONS_MANAGE), asyncHandler(async (req, res) => {
  const violationId = id(req.params.id);
  const status = req.body.status;
  if (!['confirmed','dismissed'].includes(status)) throw new AppError('قرار المراجعة غير صالح', 400, 'INVALID_REVIEW');
  const notes = text(req.body.review_notes, 10, 2000);
  const row = await db.withTransaction(async client => {
    const old = (await client.query('SELECT * FROM driver_violations WHERE violation_id=$1 FOR UPDATE', [violationId])).rows[0];
    if (!old) throw new AppError('المخالفة غير موجودة', 404, 'VIOLATION_NOT_FOUND');
    if (old.status === status && old.review_notes === notes) return old;
    if (old.status !== 'recorded') throw new AppError('المخالفة تمت مراجعتها سابقاً', 409, 'ALREADY_REVIEWED');
    const { rows } = await client.query(`UPDATE driver_violations SET status=$2,review_notes=$3,
      reviewed_by=$4,reviewed_at=now() WHERE violation_id=$1 RETURNING *`,
    [violationId, status, notes, req.user.userId]);
    await audit(client, req, 'REVIEW_VIOLATION', 'driver_violations', violationId, old, rows[0]);
    return rows[0];
  });
  return sendSuccess(res, { data: row });
}));
router.post('/violations/:id/penalties', requirePermission(PERMISSIONS.VIOLATIONS_MANAGE), asyncHandler(async (req, res) => {
  const violationId = id(req.params.id);
  const type = req.body.penalty_type;
  if (!['warning', 'suspension'].includes(type)) throw new AppError('نوع العقوبة غير صالح', 400, 'INVALID_PENALTY');
  const reason = text(req.body.reason, 10, 2000);
  const row = await db.withTransaction(async client => {
    const violation = (await client.query('SELECT * FROM driver_violations WHERE violation_id=$1 FOR UPDATE', [violationId])).rows[0];
    if (!violation) throw new AppError('المخالفة غير موجودة', 404, 'VIOLATION_NOT_FOUND');
    if (violation.status !== 'confirmed') throw new AppError('لا عقوبة دون إثبات المخالفة', 422, 'VIOLATION_NOT_CONFIRMED');
    if ((await client.query('SELECT 1 FROM driver_penalties WHERE violation_id=$1', [violationId])).rows.length)
      throw new AppError('صدرت عقوبة لهذه المخالفة سابقاً', 409, 'PENALTY_EXISTS');
    if (type === 'suspension') {
      const driver = (await client.query('SELECT availability_status FROM drivers WHERE user_id=$1 FOR UPDATE', [violation.driver_id])).rows[0];
      if (driver.availability_status === 'on_trip') throw new AppError('لا يمكن تعليق سائق أثناء رحلة جارية', 422, 'DRIVER_ON_ACTIVE_TRIP');
      await client.query(`UPDATE drivers SET approval_status='suspended', availability_status='offline'
        WHERE user_id=$1`, [violation.driver_id]);
    }
    const { rows } = await client.query(`INSERT INTO driver_penalties (violation_id,driver_id,penalty_type,reason,issued_by)
      VALUES ($1,$2,$3,$4,$5) RETURNING *`, [violationId, violation.driver_id, type, reason, req.user.userId]);
    await audit(client, req, 'ISSUE_PENALTY', 'driver_penalties', rows[0].penalty_id,
      null, { ...rows[0], driver_approval_status: type === 'suspension' ? 'suspended' : undefined });
    return rows[0];
  });
  return sendSuccess(res, { statusCode: 201, data: row });
}));

module.exports = router;
