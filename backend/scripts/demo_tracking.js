// من backend: node scripts/demo_tracking.js [http://localhost:3001]
// بيانات تأسيسية فقط؛ لا يستخدم GPS حقيقياً ولا يغير رحلة. شغّل على قاعدة تطوير.
const base = process.argv[2] || 'http://localhost:3000';

const call = async (method, path, token, body) => {
  const response = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: response.status, body: await response.json() };
};

(async () => {
  const login = await call('POST', '/auth/login', null, {
    identifier: 'driver1@masari.ye', password: 'Password@123'
  });
  const admin = await call('POST', '/auth/login', null, {
    identifier: 'admin@masari.ye', password: 'Password@123'
  });
  if (!login.body.success || !admin.body.success) throw new Error('تعذر دخول الحسابات التأسيسية');
  const driverToken = login.body.data.tokens.access_token;
  const adminToken = admin.body.data.tokens.access_token;
  const now = Date.now();
  const A = { latitude: 13.9667, longitude: 44.1833, heading: 90,
    observed_at: new Date(now - 5000).toISOString() };
  const B = { latitude: 13.9755, longitude: 44.1922, heading: 110,
    observed_at: new Date(now - 3000).toISOString() };
  for (const [label, point] of [['A', A], ['B', B], ['B again', B],
    ['older', { ...A, observed_at: new Date(now - 10000).toISOString() }]]) {
    const response = await call('PUT', '/drivers/me/location', driverToken, point);
    console.log(JSON.stringify({ label, status: response.status, point,
      result: response.body.data || response.body.error }, null, 2));
  }
  const list = await call('GET', '/admin/live-locations', adminToken);
  const current = list.body.data?.find(row => row.driver_id === login.body.data.user?.user_id);
  console.log(JSON.stringify({ listStatus: list.status, driver: current || 'راجع قائمة المواقع' }, null, 2));
})().catch(err => { console.error(err.message); process.exitCode = 1; });
