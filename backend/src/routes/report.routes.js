const express = require('express');
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const { sendSuccess } = require('../utils/apiResponse');
const AppError = require('../utils/AppError');

const router = express.Router();
router.use(authenticate, requirePermission(PERMISSIONS.REPORTS_VIEW));

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const validDate = value => datePattern.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const statuses = new Set(['accepted', 'arriving', 'in_progress', 'completed', 'cancelled']);
const reportTimeZone = 'Asia/Aden';
const reportDay = new Intl.DateTimeFormat('sv-SE', { timeZone: reportTimeZone, dateStyle: 'short' });
const reportTimestamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: reportTimeZone, dateStyle: 'short', timeStyle: 'medium'
});

const readFilters = query => {
  const from = query.from || reportDay.format(new Date());
  const to = query.to || from;
  const status = query.status || '';
  if (!validDate(from) || !validDate(to) || from > to ||
      (status && !statuses.has(status)) ||
      (query.format && query.format !== 'csv')) {
    throw new AppError('الفترة أو حالة الرحلة أو صيغة التصدير غير صالحة', 400, 'INVALID_REPORT_FILTER');
  }
  return { from, to, status };
};

const csvCell = value => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

router.get('/rides', asyncHandler(async (req, res) => {
  const filters = readFilters(req.query);
  const params = [filters.from, filters.to, filters.status, reportTimeZone];
  const where = `r.created_at >= ($1::date::timestamp AT TIME ZONE $4)
    AND r.created_at < (($2::date + 1)::timestamp AT TIME ZONE $4)
    AND ($3::text = '' OR r.ride_status::text = $3::text)`;
  const { rows: matches } = await db.query(`
    SELECT r.ride_id, r.created_at, r.ride_status, r.final_fare,
           pu.full_name AS passenger_name, du.full_name AS driver_name,
           v.plate_number, SUM(r.final_fare) OVER () AS report_total_fare
    FROM rides r
    JOIN users pu ON pu.user_id = r.passenger_id
    JOIN users du ON du.user_id = r.driver_id
    JOIN vehicles v ON v.vehicle_id = r.vehicle_id
    WHERE ${where}
    ORDER BY r.created_at DESC, r.ride_id DESC
    LIMIT 5001`, params);
  if (matches.length > 5000) throw new AppError('التقرير يتجاوز 5000 سجل؛ ضيّق الفترة', 413, 'REPORT_TOO_LARGE');
  const totalFare = Number(matches[0]?.report_total_fare ?? 0);
  const rows = matches.map(({ report_total_fare, ...row }) => row);
  if (req.query.format === 'csv') {
    const header = ['رقم الرحلة', 'وقت الإنشاء (بتوقيت عدن)', 'الحالة', 'الراكب', 'السائق', 'رقم اللوحة', 'الأجرة (ريال)'];
    const lines = [header, ...rows.map(r => [r.ride_id, reportTimestamp.format(new Date(r.created_at)),
      r.ride_status, r.passenger_name, r.driver_name, r.plate_number, r.final_fare ?? ''])];
    const footer = ['عدد الرحلات', rows.length, 'إجمالي الأجرة', totalFare.toFixed(2)];
    const content = '\uFEFF' + [...lines, footer].map(line => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="masari-rides-${filters.from}-${filters.to}.csv"`);
    res.set('Cache-Control', 'no-store');
    return res.status(200).send(content);
  }
  return sendSuccess(res, { data: { filters, total: rows.length, total_fare: totalFare, rows } });
}));

router.get('/ratings', asyncHandler(async (req, res) => {
  const { rows } = await db.query(`
    SELECT rat.rating_id, rat.ride_id, rat.rating_value, rat.comment, rat.created_at,
           rater.user_id AS rater_id, rater.full_name AS rater_name,
           rated.user_id AS rated_user_id, rated.full_name AS rated_name
    FROM ratings rat
    JOIN users rater ON rater.user_id = rat.rater_id
    JOIN users rated ON rated.user_id = rat.rated_user_id
    ORDER BY rat.created_at DESC, rat.rating_id DESC LIMIT 100`);
  return sendSuccess(res, { data: rows });
}));

module.exports = router;
